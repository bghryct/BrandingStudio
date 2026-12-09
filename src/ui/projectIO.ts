import type { Project } from '../model/types';
import { useStore } from '../store/store';
import { normalizeProject } from '../model/normalize';
import { idbGet, idbKeys } from '../lib/idb';
import { faceBytes, restoreUploadedFont, getFace, hasFamily, familiesUsed, aliasLegacyFamily } from '../engine/fonts';
import { mediaBlob, putMedia } from '../engine/media';

/** Portable project file: the project (images embedded as data URLs) plus uploaded font bytes and the film's video and music. */
interface ProjectFile {
  format: 'branding-studio';
  version: 1;
  savedAt: string;
  project: Project;
  fonts: { id: string; fileName: string; data: string }[];
  media?: { id: string; mime: string; data: string }[];
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const safeName = (s: string) => (s || 'brand').replace(/[^\w\-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'brand';

/** Save the project — including uploaded fonts and images — as one portable file. */
export function saveProjectFile(project: Project): Promise<void> {
  return writeProjectFile(project).catch((e) => {
    console.error(e);
    useStore.getState().notify(`The project file couldn't be saved: ${(e as Error)?.message ?? e}`, 'error');
  });
}

/**
 * The project file (.brand.json) as a Blob: the project with its uploaded fonts. Fonts that aren't
 * in this browser are left out and their names pushed to `missing` when given.
 */
export async function projectFileBlob(project: Project, missing?: string[]): Promise<Blob> {
  // Font bytes come from memory, or from this browser's storage for a face not loaded yet (a save
  // right after opening used to leave those fonts out without a word).
  const fonts: ProjectFile['fonts'] = [];
  for (const f of Array.isArray(project.fonts) ? project.fonts : []) {
    let bytes = faceBytes(f.id);
    if (!bytes) bytes = (await idbGet<{ bytes: Uint8Array }>('fonts', f.id).catch(() => undefined))?.bytes ?? null;
    if (bytes) fonts.push({ id: f.id, fileName: f.fileName, data: toBase64(new Uint8Array(bytes)) });
    else missing?.push(f.family || f.fileName);
  }
  // The film's videos and music: the ones it uses and this browser has (others are left out of the file).
  const used = new Set<string>([...(project.reel?.clips ?? []).map((c) => c.mediaId ?? ''), project.reel?.music ?? ''].filter(Boolean));
  const media: NonNullable<ProjectFile['media']> = [];
  for (const m of project.media ?? []) {
    if (!used.has(m.id)) continue;
    const blob = await mediaBlob(m.id).catch(() => null);
    if (blob) media.push({ id: m.id, mime: blob.type || m.mime, data: toBase64(new Uint8Array(await blob.arrayBuffer())) });
    else missing?.push(m.name);
  }
  const kept = new Set(media.map((m) => m.id));
  const saved = project.media ? { ...project, media: project.media.filter((m) => kept.has(m.id)) } : project;
  const file: ProjectFile = { format: 'branding-studio', version: 1, savedAt: new Date().toISOString(), project: saved, fonts, media };
  let json: string;
  try { json = JSON.stringify(file); } catch { throw new Error('the project is too large to write as one file'); }
  return new Blob([json], { type: 'application/json' });
}

async function writeProjectFile(project: Project) {
  const left: string[] = [];
  downloadBlob(await projectFileBlob(project, left), `${safeName(project.name)}.brand.json`);
  if (left.length) useStore.getState().notify(`Saved, but without ${left.join(', ')}: ${left.length === 1 ? 'it isn’t' : 'they aren’t'} in this browser. Upload ${left.length === 1 ? 'it' : 'them'} again to include ${left.length === 1 ? 'it' : 'them'}.`, 'error');
}

export async function loadProjectFile(file: File) {
  const text = await file.text();
  if (!text.trim()) throw new Error(`${file.name} is empty.`);
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error(`${file.name} is not a Branding Studio project file (it isn't valid JSON — it may be cut short).`); }
  await openProjectData(data, file.name);
}

/**
 * Open project data (a project file, a bare project, or one safe mode kept): repaired, its fonts
 * restored, and undoable — Undo brings back the project it replaced.
 */
export async function openProjectData(data: unknown, label = 'the project') {
  if (!data || typeof data !== 'object') throw new Error(`${label} is not a Branding Studio project file.`);
  const pf: ProjectFile = 'format' in data ? data as ProjectFile : { format: 'branding-studio', version: 1, savedAt: '', project: data as Project, fonts: [] };
  const repairs = { count: 0 };
  const project = normalizeProject(pf.project, repairs);
  // A damaged font must not stop the project from opening: its text uses a stand-in, and it's named.
  const bad: string[] = [];
  for (const f of Array.isArray(pf.fonts) ? pf.fonts : []) {
    if (!f || typeof f.id !== 'string' || typeof f.data !== 'string') continue;
    try { await restoreUploadedFont(f.id, { bytes: fromBase64(f.data), fileName: f.fileName }); } catch { bad.push(f.fileName || f.id); }
  }
  for (const m of Array.isArray(pf.media) ? pf.media : []) {
    if (!m || typeof m.id !== 'string' || typeof m.data !== 'string') continue;
    try { await putMedia(m.id, new Blob([fromBase64(m.data).buffer as ArrayBuffer], { type: typeof m.mime === 'string' ? m.mime : '' })); } catch { /* the clip shows what's missing */ }
  }
  useStore.getState().replaceProject(project, { undoable: true });
  if (repairs.count) useStore.getState().notify(`Repaired ${repairs.count} problem${repairs.count === 1 ? '' : 's'} in ${label}.`);
  await restoreProjectFonts(project, bad);
}

/**
 * Re-register the uploaded fonts a project references (bytes from IndexedDB), and say which are
 * missing in this browser (a project opened on another machine without its project file).
 */
/** Style words a face key's middle part is made of (`up-<family>-<style>-<random>`). */
const STYLE_KEY = new RegExp(`^(?:(?:regular|italic|oblique|bold|semibold|demibold|extrabold|ultrabold|black|heavy|medium|light|extralight|ultralight|thin|hairline|book|normal|roman|condensed|narrow|compressed|expanded|extended|wide|semi|extra|ultra|demi|display|text|caption|subhead|font|\\d{3}|[^\\x00-\\x7f]+)-)+[a-z0-9]{5}$`);

export async function restoreProjectFonts(project: Project, alreadyBad: string[] = []) {
  const missing = new Set(alreadyBad);
  for (const f of Array.isArray(project.fonts) ? project.fonts : []) {
    if (!f || getFace(f.id)?.status === 'ready') continue;
    const r = await restoreUploadedFont(f.id).catch(() => null);
    if (!r && getFace(f.id)?.status !== 'ready') missing.add(f.family || f.fileName || f.id);
  }
  const used = familiesUsed(project);
  // A family the designs use but the font list lacks (applied after being uploaded in another
  // project): its faces are in this browser's storage under keys that start with its id and go
  // on with style words only ("up-noto-sans-" must not pick up "up-noto-sans-kr-…").
  const lacking = [...used].filter((f) => f.startsWith('up-') && !hasFamily(f));
  if (lacking.length) {
    const keys = ((await idbKeys('fonts').catch(() => [])) as IDBValidKey[]).map(String);
    for (const fam of lacking) {
      for (const key of keys) {
        if (key.startsWith(`${fam}-`) && STYLE_KEY.test(key.slice(fam.length + 1))) await restoreUploadedFont(key).catch(() => null);
      }
    }
  }
  // Old ids of uploaded families (from earlier versions) keep working.
  for (const f of Array.isArray(project.fonts) ? project.fonts : []) {
    if (f && typeof f.family === 'string' && getFace(f.id)?.status === 'ready') aliasLegacyFamily(f.family, f.id);
  }
  // Families named in the designs that no uploaded font provides (e.g. a font removed from
  // storage), by the name the project recorded for them when it has one.
  const recorded = new Map((Array.isArray(project.fonts) ? project.fonts : []).filter((f) => f?.family).map((f) => [`up-${legacySlugOf(f.family)}`, f.family]));
  for (const fam of used) if (!hasFamily(fam)) missing.add(recorded.get(fam) ?? fam.replace(/^up-/, ''));
  if (missing.size) {
    const names = [...missing];
    useStore.getState().notify(`${names.length === 1 ? 'A font is' : `${names.length} fonts are`} missing in this browser (${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}): ${names.length === 1 ? 'its' : 'their'} text uses a stand-in. Upload ${names.length === 1 ? 'it' : 'them'} again in the Fonts tab.`, 'error');
  }
}

/** The id rule of earlier versions for uploaded families (ASCII letters and digits). */
const legacySlugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
