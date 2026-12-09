/**
 * Font registry & shaping.
 *
 * One shaping engine (fontkit) measures every word, using exactly the same font files the
 * browser renders with. That keeps the editor (SVG text), the canvas back-end (glyph outlines)
 * and the PDF writer (embedded or outlined glyphs) in agreement down to the glyph.
 *
 * Built-in families are OFL fonts shipped in /public/fonts and loaded lazily on first use.
 * Uploaded fonts (OTF/TTF/WOFF/WOFF2, static or variable, and TTC/OTC collections) are normalised
 * to one SFNT per face.
 *
 * A font the shaping engine cannot read (an unsupported table, a damaged file) must never take the
 * app down: its face falls back to the browser, which measures and draws it like a system font,
 * and the PDF rasterises it at print resolution.
 */
import fontkit from '@pdf-lib/fontkit';
import type { Font as FkFont, TypeFeatures } from '@pdf-lib/fontkit';
import { create } from 'zustand';
import type { FontRef } from '../render/primitives';
import type { Project } from '../model/types';
import { idbGet, idbSet } from '../lib/idb';
import { buildSfnt, collectionFaces, isCollection, isSfnt } from '../lib/sfnt';

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export interface AxisInfo { tag: string; name: string; min: number; default: number; max: number }

export interface FontMetrics {
  unitsPerEm: number;
  /** As fractions of the em. */
  ascender: number;
  descender: number; // negative
  capHeight: number;
  xHeight: number;
  lineGap: number;
}

export interface FaceDef {
  key: string;
  file?: string;          // built-in: path under /fonts
  weight: number | [number, number];
  italic: boolean;
}

export interface FamilyDef {
  id: string;
  name: string;
  /** CSS family name registered with document.fonts. */
  css: string;
  fallback: string;
  category: 'serif' | 'sans' | 'mono' | 'display' | 'blackletter' | 'cjk' | 'script';
  /** Vox-ATypI / Caflisch classification. */
  classification: string;
  note: string;
  faces: FaceDef[];
  builtin: boolean;
  /** System font: rendered by the browser, no bytes for shaping/outlining. */
  system?: boolean;
}

interface FontkitFont extends FkFont {
  variationAxes?: Record<string, { name: string; min: number; default: number; max: number }>;
  namedVariations?: Record<string, Record<string, number>>;
  getVariation?: (settings: Record<string, number>) => FontkitFont;
}

export interface FaceState {
  def: FaceDef;
  family: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  bytes: Uint8Array | null;
  fk: FontkitFont | null;
  axes: AxisInfo[];
  features: string[];
  named: Record<string, Record<string, number>>;
  metrics: FontMetrics;
  error?: string;
  /** The shaping engine can't read this face: the browser measures and draws it instead. */
  browserOnly?: boolean;
  /** Scripts the face covers beyond Latin (for specimens and fallbacks). */
  scripts?: Script[];
  /** Uploaded faces: the file they came from. */
  fileName?: string;
  /** PostScript name: the same name in a different file is a revised version of this face. */
  psName?: string | null;
  /** Texts the shaping engine failed on: three and the face goes to the browser. */
  failures?: number;
}

export type Script = 'hangul' | 'kana' | 'han' | 'cyrillic' | 'greek' | 'arabic' | 'hebrew' | 'thai' | 'devanagari';

/* -------------------------------------------------------------------------- */
/* Built-in catalogue                                                          */
/* -------------------------------------------------------------------------- */

const SERIF_FALLBACK = ', "Iowan Old Style", Georgia, serif';
const SANS_FALLBACK = ', "Helvetica Neue", Arial, sans-serif';

export const BUILTIN_FAMILIES: FamilyDef[] = [
  {
    id: 'inter', name: 'Inter', css: 'BRS Inter', fallback: SANS_FALLBACK,
    category: 'sans', classification: 'Neo-grotesque', builtin: true,
    note: 'Neutral workhorse sans, weights 100–900 with optical sizes and tabular figures: legal copy, nutrition panels and clean wordmarks.',
    faces: [
      { key: 'inter-r', file: 'Inter-VF.ttf', weight: [100, 900], italic: false },
      { key: 'inter-i', file: 'Inter-Italic-VF.ttf', weight: [100, 900], italic: true },
    ],
  },
  {
    id: 'red-hat-display', name: 'Red Hat Display', css: 'BRS Red Hat Display', fallback: SANS_FALLBACK,
    category: 'sans', classification: 'Geometric-humanist display sans', builtin: true,
    note: 'Friendly geometric display sans (300–900) for confident headlines and product names.',
    faces: [
      { key: 'red-hat-display-r', file: 'RedHatDisplay-VF.ttf', weight: [300, 900], italic: false },
      { key: 'red-hat-display-i', file: 'RedHatDisplay-Italic-VF.ttf', weight: [300, 900], italic: true },
    ],
  },
  {
    id: 'oswald', name: 'Oswald', css: 'BRS Oswald', fallback: SANS_FALLBACK,
    category: 'sans', classification: 'Condensed gothic', builtin: true,
    note: 'Narrow gothic (200–700): tall can type, beer labels and stacked headlines on slim panels.',
    faces: [{ key: 'oswald-r', file: 'Oswald-VF.ttf', weight: [200, 700], italic: false }],
  },
  {
    id: 'space-grotesk', name: 'Space Grotesk', css: 'BRS Space Grotesk', fallback: SANS_FALLBACK,
    category: 'sans', classification: 'Geometric grotesque', builtin: true,
    note: 'Constructed, slightly mechanical forms: tech, streetwear and systematic layouts.',
    faces: [{ key: 'space-grotesk-r', file: 'SpaceGrotesk-VF.ttf', weight: [300, 700], italic: false }],
  },
  {
    id: 'syne', name: 'Syne', css: 'BRS Syne', fallback: SANS_FALLBACK,
    category: 'display', classification: 'Expressive display grotesque', builtin: true,
    note: 'Widens dramatically toward ExtraBold (400–800): fashion, art and statement wordmarks.',
    faces: [{ key: 'syne-r', file: 'Syne-VF.ttf', weight: [400, 800], italic: false }],
  },
  {
    id: 'bungee', name: 'Bungee', css: 'BRS Bungee', fallback: SANS_FALLBACK,
    category: 'display', classification: 'Signage display capitals', builtin: true,
    note: 'Bold urban signage capitals: snacks, energy drinks and playful merch.',
    faces: [{ key: 'bungee-r', file: 'Bungee-Regular.ttf', weight: 400, italic: false }],
  },
  {
    id: 'madimi-one', name: 'Madimi One', css: 'BRS Madimi One', fallback: SANS_FALLBACK,
    category: 'display', classification: 'Rounded informal display', builtin: true,
    note: 'Soft, bouncy rounded letters: confectionery, kids and friendly beverage brands.',
    faces: [{ key: 'madimi-one-r', file: 'MadimiOne-Regular.ttf', weight: 400, italic: false }],
  },
  {
    id: 'fraunces', name: 'Fraunces', css: 'BRS Fraunces', fallback: SERIF_FALLBACK,
    category: 'serif', classification: 'Soft old-style display', builtin: true,
    note: 'Variable optical size 9–144, weight, SOFT and WONK axes: warm, characterful food and craft brands.',
    faces: [
      { key: 'fraunces-r', file: 'Fraunces-VF.ttf', weight: [100, 900], italic: false },
      { key: 'fraunces-i', file: 'Fraunces-Italic-VF.ttf', weight: [100, 900], italic: true },
    ],
  },
  {
    id: 'eb-garamond', name: 'EB Garamond', css: 'BRS EB Garamond', fallback: SERIF_FALLBACK,
    category: 'serif', classification: 'Garalde (old-style)', builtin: true,
    note: 'Classic Garamond with true small caps and old-style figures: wine, books and heritage brands.',
    faces: [
      { key: 'eb-garamond-r', file: 'EBGaramond-VF.ttf', weight: [400, 800], italic: false },
      { key: 'eb-garamond-i', file: 'EBGaramond-Italic-VF.ttf', weight: [400, 800], italic: true },
    ],
  },
  {
    id: 'cinzel', name: 'Cinzel', css: 'BRS Cinzel', fallback: SERIF_FALLBACK,
    category: 'display', classification: 'Glyphic (inscriptional capitals)', builtin: true,
    note: 'Roman inscriptional capitals: perfume, spirits and luxury goods.',
    faces: [{ key: 'cinzel-r', file: 'Cinzel-VF.ttf', weight: [400, 900], italic: false }],
  },
  {
    id: 'ibm-plex-mono', name: 'IBM Plex Mono', css: 'BRS IBM Plex Mono', fallback: ', ui-monospace, Menlo, monospace',
    category: 'mono', classification: 'Monospaced grotesque', builtin: true,
    note: 'Engineered monospace: batch codes, specs and technical labelling.',
    faces: [
      { key: 'plex-mono-r', file: 'IBMPlexMono-Regular.ttf', weight: 400, italic: false },
      { key: 'plex-mono-i', file: 'IBMPlexMono-Italic.ttf', weight: 400, italic: true },
      { key: 'plex-mono-b', file: 'IBMPlexMono-Bold.ttf', weight: 700, italic: false },
    ],
  },
  {
    id: 'unifraktur', name: 'UnifrakturMaguntia', css: 'BRS UnifrakturMaguntia', fallback: SERIF_FALLBACK,
    category: 'blackletter', classification: 'Blackletter (Fraktur)', builtin: true,
    note: 'Blackletter for craft beer, streetwear and old-world labels.',
    faces: [{ key: 'unifraktur-r', file: 'UnifrakturMaguntia.ttf', weight: 400, italic: false }],
  },
];

/* -------------------------------------------------------------------------- */
/* Registry state                                                              */
/* -------------------------------------------------------------------------- */

const families = new Map<string, FamilyDef>();
const faces = new Map<string, FaceState>();
const familyLoads = new Map<string, Promise<void>>();
/**
 * Family ids that earlier versions gave uploaded fonts (from the legacy name, so "Noto Sans KR Thin"
 * or the file name of a collection), mapped to today's family and the faces that old family had:
 * projects saved then keep their type exactly.
 */
const aliases = new Map<string, { family: string; faces: Set<string> }>();

const DEFAULT_METRICS: FontMetrics = { unitsPerEm: 1000, ascender: 0.8, descender: -0.22, capHeight: 0.68, xHeight: 0.45, lineGap: 0 };

for (const f of BUILTIN_FAMILIES) registerFamilyDef(f);

function registerFamilyDef(def: FamilyDef) {
  families.set(def.id, def);
  for (const face of def.faces) {
    if (!faces.has(face.key)) {
      faces.set(face.key, {
        def: face, family: def.id, status: def.system ? 'ready' : 'idle', bytes: null, fk: null,
        axes: [], features: [], named: {}, metrics: DEFAULT_METRICS,
      });
    }
  }
}

/** Reactive version counter: bumps whenever a face finishes loading so layouts recompute. */
export const useFontStore = create<{ version: number; loading: number; bump: () => void }>((set) => ({
  version: 0,
  loading: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));

export const getFamilies = () => [...families.values()];
export const getFamily = (id: string) => families.get(id) ?? familyOfAlias(id) ?? families.get('inter')!;
const familyOfAlias = (id: string) => { const a = aliases.get(id); return a ? families.get(a.family) : undefined; };
/** True when a family id (or an old id of an uploaded family) is known. */
export const hasFamily = (id: string) => families.has(id) || !!familyOfAlias(id);
export const getFace = (key: string | null) => (key ? faces.get(key) : undefined);
export const isFamilyReady = (id: string) => getFamily(id).faces.every((f) => faces.get(f.key)?.status === 'ready' || faces.get(f.key)?.status === 'error');

/* -------------------------------------------------------------------------- */
/* Loading                                                                     */
/* -------------------------------------------------------------------------- */

const baseUrl = () => (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');

const finite = (v: number, d: number) => (Number.isFinite(v) ? v : d);

function inspect(state: FaceState, fk: FontkitFont) {
  state.fk = fk;
  let axes: NonNullable<FontkitFont['variationAxes']> = {};
  try { axes = fk.variationAxes ?? {}; } catch { axes = {}; }
  state.axes = Object.entries(axes)
    .filter(([, a]) => Number.isFinite(a.min) && Number.isFinite(a.max) && Number.isFinite(a.default))
    .map(([tag, a]) => ({ tag, name: a.name || tag, min: a.min, default: a.default, max: a.max }));
  try { state.features = [...new Set((fk.availableFeatures ?? []).map(String))].sort(); } catch { state.features = []; }
  try { state.named = fk.namedVariations ?? {}; } catch { state.named = {}; }
  const upm = fk.unitsPerEm > 0 ? fk.unitsPerEm : 1000;
  const asc = finite(fk.ascent / upm, DEFAULT_METRICS.ascender);
  state.metrics = {
    unitsPerEm: upm,
    ascender: asc,
    descender: finite(fk.descent / upm, DEFAULT_METRICS.descender),
    capHeight: finite((fk.capHeight || fk.ascent * 0.7) / upm, asc * 0.85),
    xHeight: finite((fk.xHeight || fk.ascent * 0.5) / upm, asc * 0.6),
    lineGap: finite((fk.lineGap || 0) / upm, 0),
  };
  state.scripts = coveredScripts(fk);
  // Shape a little text of every kind once: a face fontkit can open but not shape (a cmap, kern,
  // morx or GSUB format it doesn't support) is handed to the browser now, not mid-render.
  const why = probe(fk, state.scripts);
  if (why) giveToBrowser(state, why, false);
}

/** Sample text per script: fontkit picks its shaper from the first strong script of a run. */
const PROBE_TEXT: Record<Script | 'latin', string> = {
  latin: 'Hamburg 0123 — “ä” fi', hangul: '가나 한글', kana: 'かな カナ', han: '漢字', cyrillic: 'Привет', greek: 'Ωμέγα',
  arabic: 'سلام عليكم', hebrew: 'שלום', thai: 'สวัสดี', devanagari: 'नमस्ते',
};

/** Why fontkit can't shape this face, or null when it can: each script it covers, one by one. */
function probe(fk: FontkitFont, scripts: Script[] = []): string | null {
  try {
    if (typeof fk.layout !== 'function') return 'not a single font';
    if (!(fk.unitsPerEm > 0)) return 'no units per em';
    for (const sc of ['latin' as const, ...scripts]) {
      const run = fk.layout(PROBE_TEXT[sc], {});
      for (const g of run.glyphs.slice(0, 6)) void fk.getGlyph(g.id).path;
    }
    fk.hasGlyphForCodePoint(0x41);
    return null;
  } catch (e) {
    return (e as Error)?.message || String(e);
  }
}

const SCRIPT_PROBES: [Script, number][] = [
  ['hangul', 0xac00], ['kana', 0x3042], ['han', 0x6c38], ['cyrillic', 0x0416], ['greek', 0x03a9],
  ['arabic', 0x0628], ['hebrew', 0x05d0], ['thai', 0x0e01], ['devanagari', 0x0915],
];
function coveredScripts(fk: FontkitFont): Script[] {
  const out: Script[] = [];
  for (const [s, cp] of SCRIPT_PROBES) { try { if (fk.hasGlyphForCodePoint(cp)) out.push(s); } catch { /* unreadable cmap */ } }
  return out;
}

/**
 * Stop shaping a face with fontkit: the browser measures and draws it from now on (canvas, SVG
 * text, rasterised in PDFs). Layouts are redone once the current render is over.
 */
function giveToBrowser(state: FaceState, why: string, relayout: boolean) {
  if (state.browserOnly) return;
  console.warn(`Branding Studio: the shaping engine can't read “${families.get(state.family)?.name ?? state.family}” (${why}); the browser sets it instead.`);
  state.browserOnly = true;
  state.fk = null;
  state.error = why;
  if (relayout) {
    clearShapes();
    variationCache.clear();
    queueMicrotask(() => useFontStore.getState().bump());
  }
}

/** The FontFace each face registered, so a replaced face can be taken out of the document. */
const fontFaces = new Map<string, FontFace>();

async function registerWithDocument(def: FamilyDef, face: FaceDef, bytes: Uint8Array) {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const w = (v: number) => Math.max(1, Math.min(1000, Math.round(finite(v, 400))));
  const weight = Array.isArray(face.weight) ? `${w(Math.min(...face.weight))} ${w(Math.max(...face.weight))}` : String(w(face.weight));
  const ff = new FontFace(def.css, bytes.slice().buffer as ArrayBuffer, { weight, style: face.italic ? 'italic' : 'normal' });
  await ff.load();
  document.fonts.add(ff);
  fontFaces.set(face.key, ff);
}

async function loadFace(def: FamilyDef, state: FaceState): Promise<void> {
  if (state.status === 'ready' || state.status === 'loading' || def.system) return;
  state.status = 'loading';
  useFontStore.setState((s) => ({ loading: s.loading + 1 }));
  try {
    let bytes = state.bytes;
    if (!bytes) {
      const res = await fetch(`${baseUrl()}fonts/${state.def.file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bytes = new Uint8Array(await res.arrayBuffer());
      state.bytes = bytes;
    }
    let fk: FontkitFont | null = null;
    try { fk = fontkit.create(bytes) as FontkitFont; } catch (e) { giveToBrowser(state, (e as Error).message, false); }
    if (fk) inspect(state, fk);
    await registerWithDocument(def, state.def, bytes);
    state.status = 'ready';
  } catch (e) {
    state.status = 'error';
    state.error = (e as Error).message;
  } finally {
    useFontStore.setState((s) => ({ loading: s.loading - 1 }));
    clearShapes();
    useFontStore.getState().bump();
  }
}

/** Load every face of a family (idempotent). */
export function ensureFamily(id: string): Promise<void> {
  const def = getFamily(id);
  if (def.system) return Promise.resolve();
  let p = familyLoads.get(def.id);
  if (!p) {
    // Started on a microtask: compile calls this while React renders, and loading updates the font store.
    p = Promise.resolve().then(() => Promise.all(def.faces.map((f) => loadFace(def, faces.get(f.key)!)))).then(() => undefined);
    familyLoads.set(def.id, p);
  }
  return p;
}

/**
 * Wait for every family load started so far, and for those they start in turn (an export asks for
 * the fonts its pages use, then waits here before drawing).
 */
export async function fontsSettled(timeoutMs = 15000): Promise<void> {
  // A font that never arrives (a stalled download) must not hold an export forever.
  const deadline = new Promise<void>((r) => setTimeout(r, timeoutMs));
  const all = (async () => {
    for (let round = 0; round < 4; round++) {
      const pending = [...familyLoads.values()];
      await Promise.allSettled(pending);
      await Promise.resolve();
      if (familyLoads.size === pending.length) return;
    }
  })();
  await Promise.race([all, deadline]);
}

/** Families with a face still downloading (after an export waited its 15 s, set with stand-ins). */
export function fontsStillLoading(): string[] {
  const out = new Set<string>();
  for (const st of faces.values()) if (st.status === 'loading') out.add(families.get(st.family)?.name ?? st.family);
  return [...out];
}

/* -------------------------------------------------------------------------- */
/* Uploads (OTF / TTF / WOFF / WOFF2 / TTC / OTC, static or variable)          */
/* -------------------------------------------------------------------------- */

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate');
  const out = new Response(new Blob([data.slice().buffer as ArrayBuffer]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** WOFF 1.0 → SFNT: inflate each zlib-compressed table and rebuild the table directory. */
async function woff1ToSfnt(buf: Uint8Array): Promise<Uint8Array> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const flavor = dv.getUint32(4);
  const numTables = dv.getUint16(12);
  const tables: { tag: number; checksum: number; data: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const o = 44 + i * 20;
    const tag = dv.getUint32(o), offset = dv.getUint32(o + 4), compLen = dv.getUint32(o + 8), origLen = dv.getUint32(o + 12), checksum = dv.getUint32(o + 16);
    if (offset + compLen > buf.length) throw new Error('the WOFF file is damaged');
    const raw = buf.subarray(offset, offset + compLen);
    tables.push({ tag, checksum, data: compLen < origLen ? await inflate(raw) : raw });
  }
  return buildSfnt(flavor, tables);
}

/** Normalise any supported web-font container to raw SFNT (TTF/OTF/TTC) bytes. */
export async function toSfnt(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.length < 12) throw new Error('the file is empty or not a font');
  const sig = String.fromCharCode(...bytes.subarray(0, 4));
  if (sig === 'wOFF') return woff1ToSfnt(bytes);
  // wawoff2's own entry point waits for a Node-only export and never settles in a browser.
  if (sig === 'wOF2') return (await import('../lib/woff2')).woff2ToSfnt(bytes);
  if (isSfnt(bytes) || isCollection(bytes)) return bytes;
  throw new Error('not a TrueType, OpenType or WOFF font');
}

/**
 * The faces in a font file, each extracted on demand: a collection (.ttc / .otc, or a WOFF2 of
 * one) gives each of its fonts. Extraction copies tables the fonts share, so a big collection is
 * taken face by face rather than all at once.
 */
export async function sfntFaces(raw: Uint8Array): Promise<{ size: number; extract: () => Uint8Array }[]> {
  const bytes = await toSfnt(raw);
  return isCollection(bytes) ? collectionFaces(bytes) : [{ size: bytes.length, extract: () => bytes }];
}

/** Uploaded faces extracted from one collection, at most (memory: each copy is kept three times). */
const COLLECTION_BUDGET = 160 * 1024 * 1024;

export interface UploadResult {
  familyId: string; family: string; faceKey: string; weight: number; italic: boolean; variable: boolean;
  /** The very same font was already loaded: nothing new was registered or stored. */
  existing?: boolean;
  /** A different file of the same face (a revised version) took over from this face. */
  replaced?: string;
  /** Loaded, but set by the browser (the shaping engine can't read it). */
  browserOnly?: boolean;
}

/** Ids keep letters of every script (a Korean name used to slug to nothing, merging fonts). */
const slug = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'font';
/** The id rule of earlier versions (ASCII only), kept to recognise the fonts of older projects. */
const legacySlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, '') || 'Font';

type NameKey = 'fontFamily' | 'fontSubfamily' | 'preferredFamily' | 'preferredSubfamily' | 'postscriptName';
/** A name-table entry in English, else in whatever language the font has it (Korean-only names). */
function nameOf(fk: FontkitFont | null, key: NameKey): string | null {
  if (!fk) return null;
  try {
    const rec = (fk as unknown as { name?: { records?: Record<string, Record<string, unknown>> } }).name?.records?.[key];
    if (!rec) return null;
    const v = rec.en ?? Object.values(rec).find((x) => typeof x === 'string' && x.trim());
    return typeof v === 'string' && v.trim() ? v.replace(/\0/g, '').trim() : null;
  } catch {
    return null;
  }
}

interface Os2 { usWeightClass?: number; sFamilyClass?: number; panose?: number[]; fsSelection?: { italic?: boolean; oblique?: boolean } }
const os2Of = (fk: FontkitFont | null): Os2 | undefined => {
  try { return (fk as unknown as { 'OS/2'?: Os2 } | null)?.['OS/2']; } catch { return undefined; }
};

const CJK_FALLBACK: Record<'hangul' | 'kana' | 'han', { sans: string; serif: string }> = {
  hangul: { sans: ', "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", sans-serif', serif: ', AppleMyungjo, "Nanum Myeongjo", Batang, "Noto Serif KR", "Noto Serif CJK KR", serif' },
  kana: { sans: ', "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", YuGothic, "Noto Sans JP", sans-serif', serif: ', "Hiragino Mincho ProN", "Yu Mincho", YuMincho, "Noto Serif JP", serif' },
  han: { sans: ', "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif', serif: ', "Songti SC", SimSun, "Noto Serif SC", serif' },
};

/** Category and CSS fallbacks for an uploaded family, from its coverage, OS/2 class and name. */
function classify(fk: FontkitFont | null, family: string, scripts: Script[]): Pick<FamilyDef, 'category' | 'fallback'> {
  const os2 = os2Of(fk);
  const cls = ((os2?.sFamilyClass ?? 0) >> 8) & 0xff;
  const n = family.toLowerCase();
  const serif = (cls >= 1 && cls <= 7) || (/serif|myeongjo|myungjo|batang|mincho|song|ming|garamond|roman|times|antiqua/.test(n) && !/sans/.test(n));
  const cjk = scripts.includes('hangul') ? 'hangul' : scripts.includes('kana') ? 'kana' : scripts.includes('han') ? 'han' : null;
  if (cjk) return { category: 'cjk', fallback: CJK_FALLBACK[cjk][serif ? 'serif' : 'sans'] };
  if ((os2?.panose?.[0] === 2 && os2.panose[3] === 9) || /\bmono|coding|\bcode\b/.test(n)) return { category: 'mono', fallback: ', ui-monospace, Menlo, monospace' };
  if (cls === 10 || /script|hand|brush/.test(n)) return { category: 'script', fallback: SERIF_FALLBACK };
  if (cls === 9 || cls === 12) return { category: 'display', fallback: SANS_FALLBACK };
  return serif ? { category: 'serif', fallback: SERIF_FALLBACK } : { category: 'sans', fallback: SANS_FALLBACK };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

const openFont = (bytes: Uint8Array): FontkitFont | null => {
  try {
    const fk = fontkit.create(bytes) as FontkitFont;
    return typeof fk?.layout === 'function' ? fk : null;
  } catch {
    return null;
  }
};

/**
 * Register one face (standalone SFNT bytes). Faces are grouped by their typographic family name, so
 * the weights of a family arrive as one family. `id` (a restore) keeps the face key the project uses
 * and the bytes stored under it; `legacyFamilyId` is the id earlier versions gave this font.
 */
/*
 * Registrations run one at a time: two overlapping uploads of a new family each made the family
 * and the second orphaned the first one's face.
 */
let registering: Promise<unknown> = Promise.resolve();
function registerFace(bytes: Uint8Array, fileName: string, id?: string, legacyFamilyId?: string, batch?: Set<string>): Promise<UploadResult> {
  const run = registering.then(() => registerFaceNow(bytes, fileName, id, legacyFamilyId, batch), () => registerFaceNow(bytes, fileName, id, legacyFamilyId, batch));
  registering = run.catch(() => undefined);
  return run;
}

const WIDTH_CLASS = ['', 'Ultra Condensed', 'Extra Condensed', 'Condensed', 'Semi Condensed', '', 'Semi Expanded', 'Expanded', 'Extra Expanded', 'Ultra Expanded'];
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());

async function registerFaceNow(bytes: Uint8Array, fileName: string, id?: string, legacyFamilyId?: string, batch?: Set<string>): Promise<UploadResult> {
  const fk = openFont(bytes);
  const baseFamily = nameOf(fk, 'preferredFamily') ?? nameOf(fk, 'fontFamily') ?? baseName(fileName);
  const sub = nameOf(fk, 'preferredSubfamily') ?? nameOf(fk, 'fontSubfamily') ?? 'Regular';
  const os2 = os2Of(fk) as (Os2 & { usWidthClass?: number }) | undefined;
  // Width styles (Condensed, Extended …) are families of their own: within one family a face is
  // found by weight and italic alone, so "Condensed Bold" took the place of "Bold".
  let wdthAxis = false;
  try { wdthAxis = !!fk?.variationAxes?.wdth; } catch { /* no fvar */ }
  const widthWord = sub.match(/\b(?:(?:ultra|extra|semi)[\s-]?)?(?:condensed|narrow|compressed|expanded|extended|wide)\b/i)?.[0];
  const wc = Number(os2?.usWidthClass);
  const width = wdthAxis ? '' : widthWord ? titleCase(widthWord) : Number.isInteger(wc) && wc >= 1 && wc <= 9 ? WIDTH_CLASS[wc] : '';
  const familyName = width && !baseFamily.toLowerCase().includes(width.toLowerCase()) ? `${baseFamily} ${width}` : baseFamily;
  const psName = nameOf(fk, 'postscriptName');
  let italic = /italic|oblique|kursiv/i.test(sub);
  try { italic ||= !!fk?.head?.macStyle?.italic || !!os2?.fsSelection?.italic; } catch { /* no head */ }
  let axes: NonNullable<FontkitFont['variationAxes']> = {};
  try { axes = fk?.variationAxes ?? {}; } catch { axes = {}; }
  const variable = Object.keys(axes).length > 0;
  const wclass = Number(os2?.usWeightClass);
  const staticWeight = Number.isFinite(wclass) && wclass >= 1 && wclass <= 1000 ? wclass : /bold/i.test(sub) ? 700 : 400;
  const weight = variable && axes.wght ? axes.wght.default : staticWeight;
  const weightDef: FaceDef['weight'] = variable && axes.wght ? [axes.wght.min, axes.wght.max] : staticWeight;
  const familyId = `up-${slug(familyName)}`;

  let def = families.get(familyId);
  // An upload (not a restore) of a font already loaded is that face again; a different file with
  // the same PostScript name (a revised version) replaces it — never a face of the same upload.
  let replaced: string | undefined;
  if (!id && def) {
    for (const f of def.faces) {
      const st = faces.get(f.key);
      if (st?.bytes && sameBytes(st.bytes, bytes)) return { familyId, family: familyName, faceKey: f.key, weight, italic, variable, existing: true, browserOnly: st.browserOnly };
    }
    if (psName) replaced = def.faces.find((f) => !batch?.has(f.key) && faces.get(f.key)?.psName === psName && f.italic === italic)?.key;
  }
  const faceKey = id ?? `${familyId}-${slug(sub)}-${Math.random().toString(36).slice(2, 7)}`;
  const state: FaceState = {
    def: { key: faceKey, weight: weightDef, italic }, family: familyId, status: 'loading', bytes, fk: null, axes: [], features: [], named: {}, metrics: DEFAULT_METRICS, fileName, psName,
  };
  if (fk) inspect(state, fk);
  else giveToBrowser(state, 'the shaping engine could not open it', false);
  if (!def) {
    def = {
      id: familyId, name: familyName, css: `BRS Up ${familyName.replace(/["\\]/g, '')}`,
      ...classify(state.fk ?? fk, familyName, state.scripts ?? []),
      classification: variable ? 'Uploaded variable font' : 'Uploaded font', builtin: false,
      note: `Uploaded from ${fileName}.`, faces: [],
    };
  }
  // The browser must accept the font before anything refers to it (a file it rejects is not a font).
  try {
    await registerWithDocument(def, state.def, bytes);
  } catch {
    throw new Error('the browser could not load this font (it may be damaged or in an unsupported format)');
  }
  if (replaced) {
    def.faces = def.faces.filter((f) => f.key !== replaced);
    faces.delete(replaced);
    const old = fontFaces.get(replaced);
    if (old) { document.fonts.delete(old); fontFaces.delete(replaced); }
  }
  families.set(familyId, def);
  if (!def.faces.some((f) => f.key === faceKey)) def.faces.push(state.def);
  faces.set(faceKey, state);
  state.status = 'ready';
  familyLoads.set(familyId, Promise.resolve());
  if (legacyFamilyId && legacyFamilyId !== familyId && !families.has(legacyFamilyId)) {
    const a = aliases.get(legacyFamilyId) ?? { family: familyId, faces: new Set<string>() };
    a.faces.add(faceKey);
    aliases.set(legacyFamilyId, a);
  }
  clearShapes();
  useFontStore.getState().bump();
  if (!id) await idbSet('fonts', faceKey, { bytes, fileName }).catch(() => undefined);
  batch?.add(faceKey);
  return { familyId, family: familyName, faceKey, weight, italic, variable, replaced, browserOnly: state.browserOnly };
}

/**
 * Let an old family id keep working: projects name uploaded families by the id earlier versions
 * derived from the family name they recorded (`fonts[].family`), which may differ from today's
 * (typographic names, collections, non-Latin names). The face keeps its place in that old family.
 */
export function aliasLegacyFamily(recordedFamily: string, faceKey: string): string | null {
  const st = faces.get(faceKey);
  if (!st || typeof recordedFamily !== 'string') return null;
  const legacyId = `up-${legacySlug(recordedFamily)}`;
  if (legacyId === st.family || families.has(legacyId)) return null;
  const a = aliases.get(legacyId) ?? { family: st.family, faces: new Set<string>() };
  if (a.family !== st.family) return null;
  if (!a.faces.has(faceKey)) { a.faces.add(faceKey); aliases.set(legacyId, a); clearShapes(); queueMicrotask(() => useFontStore.getState().bump()); }
  return legacyId;
}

/** Apple-style hidden faces (names starting with a dot) are system UI fonts, not for users. */
const isHidden = (bytes: Uint8Array) => {
  const fk = openFont(bytes);
  return !!(nameOf(fk, 'preferredFamily') ?? nameOf(fk, 'fontFamily'))?.startsWith('.');
};

/**
 * Register an uploaded font file: every face of it (a collection gives all its fonts). Faces
 * sharing a family name are grouped into one family.
 */
export async function registerUploadedFonts(raw: Uint8Array, fileName: string): Promise<UploadResult[] & { skipped?: number }> {
  const list = await sfntFaces(raw);
  const results: UploadResult[] & { skipped?: number } = [];
  const batch = new Set<string>();
  let firstError: unknown = null;
  let used = 0, skipped = 0, hidden: Uint8Array | null = null;
  for (const face of list) {
    // Past the budget (a "super" CJK collection holds dozens of 20 MB faces) the rest are left out.
    if (list.length > 1 && used + face.size > COLLECTION_BUDGET && results.length) { skipped++; continue; }
    let bytes: Uint8Array;
    try { bytes = face.extract(); } catch (e) { firstError ??= e; continue; }
    if (list.length > 1 && isHidden(bytes)) { hidden ??= bytes; continue; }
    used += face.size;
    try { results.push(await registerFace(bytes, fileName, undefined, undefined, batch)); } catch (e) { firstError ??= e; }
  }
  // A collection of nothing but hidden faces: take them after all.
  if (!results.length && hidden) {
    try { results.push(await registerFace(hidden, fileName, undefined, undefined, batch)); } catch (e) { firstError ??= e; }
  }
  if (!results.length) throw firstError ?? new Error('no usable fonts in this file');
  if (skipped) results.skipped = skipped;
  return results;
}

/** Register one uploaded font (the first face of a collection). */
export async function registerUploadedFont(raw: Uint8Array, fileName: string, id?: string): Promise<UploadResult> {
  const list = await sfntFaces(raw);
  let bytes: Uint8Array | null = null;
  if (list.length > 1) for (const f of list) { const b = f.extract(); if (!isHidden(b)) { bytes = b; break; } }
  bytes ??= list[0].extract();
  // The id earlier versions gave this font: from its legacy (English, name ID 1) family name, or
  // the file name for a collection, which they could not read.
  const legacyName = isCollection(raw) || list.length > 1 ? null : (() => { try { return (fontkit.create(bytes) as FontkitFont).familyName || null; } catch { return null; } })();
  const legacyId = `up-${legacySlug(legacyName || baseName(fileName))}`;
  const r = await registerFace(bytes, fileName, id, id ? legacyId : undefined);
  // A record stored before collections were split holds the whole collection: keep only this face.
  if (id && list.length > 1) await idbSet('fonts', id, { bytes, fileName }).catch(() => undefined);
  return r;
}

/** Restore uploaded faces from IndexedDB (or from bytes embedded in a project file). */
export async function restoreUploadedFont(faceKey: string, embedded?: { bytes: Uint8Array; fileName: string }): Promise<UploadResult | null> {
  if (faces.has(faceKey) && faces.get(faceKey)!.status === 'ready') return null;
  const rec = embedded ?? (await idbGet<{ bytes: Uint8Array; fileName: string }>('fonts', faceKey).catch(() => undefined));
  if (!rec?.bytes) return null;
  const r = await registerUploadedFont(new Uint8Array(rec.bytes), rec.fileName || 'font', faceKey);
  // Bytes that came inside a project file are kept in this browser too.
  if (embedded) await idbSet('fonts', faceKey, { bytes: faceBytes(faceKey) ?? rec.bytes, fileName: rec.fileName }).catch(() => undefined);
  return r;
}

/* -------------------------------------------------------------------------- */
/* Resolution                                                                  */
/* -------------------------------------------------------------------------- */

export interface FontRequest {
  family: string;
  weight?: number;
  italic?: boolean;
  axes?: Record<string, number>;
  features?: Record<string, boolean>;
  /** Font size in pt — drives automatic optical sizing (`opsz`). */
  size?: number;
}

function faceWeightDistance(f: FaceDef, w: number) {
  if (Array.isArray(f.weight)) return w < f.weight[0] ? f.weight[0] - w : w > f.weight[1] ? w - f.weight[1] : 0;
  return Math.abs(f.weight - w);
}

/** Pick the best face and build complete variation coordinates. */
export function resolveFont(req: FontRequest): FontRef {
  const fam = getFamily(req.family);
  const weight = Number.isFinite(+(req.weight ?? NaN)) ? Math.max(1, Math.min(1000, +req.weight!)) : 400;
  const italic = !!req.italic;
  // An old id of an uploaded family chooses among the faces that family had then (a project set in
  // "Gothic A1 Light" stays light, now that Light is one weight of "Gothic A1").
  const alias = families.has(req.family) ? undefined : aliases.get(req.family);
  const pinned = alias ? fam.faces.filter((f) => alias.faces.has(f.key)) : [];
  const all = pinned.length ? pinned : fam.faces;
  const candidates = all.filter((f) => f.italic === italic);
  const pool = candidates.length ? candidates : all;
  const face = pool.reduce((best, f) => (faceWeightDistance(f, weight) < faceWeightDistance(best, weight) ? f : best), pool[0]);
  const state = faces.get(face.key);
  // A family asked for anywhere (a generator, a style, a brand slot) loads itself: the text is set
  // again when it arrives (the font store's version changes).
  if (!fam.system && state?.status === 'idle') void ensureFamily(fam.id);
  const axes: Record<string, number> = {};
  if (state && state.axes.length) {
    for (const a of state.axes) {
      let v = a.default;
      if (a.tag === 'wght') v = weight;
      if (a.tag === 'opsz' && req.size) v = req.size;
      if (req.axes && req.axes[a.tag] != null) v = req.axes[a.tag];
      v = +v;
      axes[a.tag] = Number.isFinite(v) ? Math.max(a.min, Math.min(a.max, v)) : a.default;
    }
  } else if (Array.isArray(face.weight)) {
    // Not loaded yet: remember the requested weight so CSS is right once it arrives.
    axes.wght = weight;
  }
  return {
    family: fam.id,
    face: fam.system ? null : face.key,
    css: cssFamily(fam.id),
    weight,
    italic,
    axes,
    features: req.features ?? {},
    oblique: italic && !candidates.length,
  };
}

const GROUP: Record<FamilyDef['category'], string> = { serif: 'Serif', sans: 'Sans', mono: 'Mono', display: 'Display', blackletter: 'Blackletter', cjk: 'CJK', script: 'Script' };

/**
 * Options for a typeface picker. An old id of an uploaded family shows as that family; a family the
 * project names but this browser doesn't have (its font was never uploaded here) is listed as
 * missing instead of the picker silently showing another face.
 */
export function familyOptions(current: string, grouped = true): { value: string; label: string; group?: string }[] {
  const opts = getFamilies().filter((f) => !f.system).map((f) => ({ value: f.id, label: f.name, group: grouped ? (f.builtin ? GROUP[f.category] : 'Uploaded') : undefined }));
  if (current && !hasFamily(current)) opts.unshift({ value: current, label: `Missing font: ${current.replace(/^up-/, '')}`, group: grouped ? 'Missing' : undefined });
  return opts;
}
/** The picker value for a family id (an old uploaded-family id selects today's family). */
export const familyValue = (id: string) => (hasFamily(id) ? getFamily(id).id : id);

/** CSS font-family value for a family (handles system stacks). */
export function cssFamily(id: string): string {
  const fam = getFamily(id);
  return fam.system ? fam.css : `"${fam.css}"${fam.fallback}`;
}

export function fontFeatureCss(features: Record<string, boolean>): string {
  const parts = Object.entries(features).map(([k, v]) => `"${k}" ${v ? 1 : 0}`);
  return parts.length ? parts.join(', ') : 'normal';
}

export function fontVariationCss(axes: Record<string, number>): string {
  const parts = Object.entries(axes).filter(([, v]) => Number.isFinite(+v)).map(([k, v]) => `"${k}" ${+(+v).toFixed(2)}`);
  return parts.length ? parts.join(', ') : 'normal';
}

export function fontMetrics(ref: FontRef): FontMetrics {
  return getFace(ref.face)?.metrics ?? DEFAULT_METRICS;
}

export function faceSupports(ref: FontRef, feature: string): boolean {
  return !!getFace(ref.face)?.features.includes(feature);
}

/* -------------------------------------------------------------------------- */
/* Shaping & measurement                                                       */
/* -------------------------------------------------------------------------- */

const variationCache = new Map<string, FontkitFont>();

const axesKey = (axes: Record<string, number>) => Object.keys(axes).sort().map((k) => `${k}${(+axes[k]).toFixed(2)}`).join(',');

/** The fontkit instance for this exact variation (shared, cached). */
export function shaperFor(ref: FontRef): FontkitFont | null {
  const st = getFace(ref.face);
  if (!st || st.status !== 'ready' || !st.fk) return null;
  if (!st.axes.length) return st.fk;
  const isDefault = st.axes.every((a) => Math.abs((ref.axes[a.tag] ?? a.default) - a.default) < 1e-6);
  if (isDefault || !st.fk.getVariation) return st.fk;
  const key = `${ref.face}|${axesKey(ref.axes)}`;
  let v = variationCache.get(key);
  if (!v) {
    try {
      v = st.fk.getVariation(ref.axes);
    } catch {
      v = st.fk;
    }
    variationCache.set(key, v);
    if (variationCache.size > 200) variationCache.delete(variationCache.keys().next().value!);
  }
  return v;
}

export interface Shaped {
  /** Advance in em. */
  advance: number;
  /** `units`: UTF-16 code units of the text this glyph covers (ligatures cover several). */
  glyphs: { id: number; xAdvance: number; xOffset: number; yOffset: number; units: number }[];
  /** True when every code point had a glyph. */
  complete: boolean;
}

/*
 * Shaped runs in two generations: when the current one fills, it becomes the old one (still read,
 * and hits move back), so a project with more distinct runs than fit is not re-shaped from scratch
 * on every redraw, as clearing it all at once did.
 */
let shapeCache = new Map<string, Shaped>();
let shapeOld = new Map<string, Shaped>();
/** Runs the shaping engine failed on: not tried again (the browser sets them). */
const failedShapes = new Set<string>();
function clearShapes() { shapeCache.clear(); shapeOld.clear(); }
function remember(key: string, shaped: Shaped) {
  shapeCache.set(key, shaped);
  if (shapeCache.size > 60000) { shapeOld = shapeCache; shapeCache = new Map(); }
}
const featKey = (f: Record<string, boolean>) => Object.keys(f).sort().map((k) => (f[k] ? k : `-${k}`)).join(',');

export function shape(text: string, ref: FontRef): Shaped | null {
  const fk = shaperFor(ref);
  if (!fk) return null;
  const key = `${ref.face}|${axesKey(ref.axes)}|${featKey(ref.features)}|${text}`;
  const hit = shapeCache.get(key);
  if (hit) return hit;
  const old = shapeOld.get(key);
  if (old) { remember(key, old); return old; }
  if (failedShapes.has(key)) return null;
  try {
    const upm = fk.unitsPerEm;
    let complete = true;
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      if (cp > 32 && !fk.hasGlyphForCodePoint(cp)) { complete = false; break; }
    }
    // fontkit writes every feature it plans (frac, numr, dnom …) back into the object it is
    // given; pass a copy so the FontRef — and the CSS generated from it — stays clean.
    const run = fk.layout(text, { ...ref.features } as TypeFeatures);
    const glyphs = run.glyphs.map((g, i) => ({
      id: g.id,
      xAdvance: run.positions[i].xAdvance / upm,
      xOffset: run.positions[i].xOffset / upm,
      yOffset: run.positions[i].yOffset / upm,
      units: (g.codePoints ?? []).reduce((n: number, cp: number) => n + (cp > 0xffff ? 2 : 1), 0),
    }));
    const advance = glyphs.reduce((s, g) => s + g.xAdvance, 0);
    if (!Number.isFinite(advance)) throw new Error('the font gave no usable advance widths');
    const shaped: Shaped = { advance, glyphs, complete };
    remember(key, shaped);
    return shaped;
  } catch (e) {
    // Some text this font can't shape (a lookup or table format fontkit lacks): that run goes to
    // the browser; after three such runs the whole face does, rather than the app going down.
    if (failedShapes.size > 5000) failedShapes.clear();
    failedShapes.add(key);
    const st = getFace(ref.face);
    if (st && (st.failures = (st.failures ?? 0) + 1) >= 3) giveToBrowser(st, (e as Error)?.message || String(e), true);
    return null;
  }
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** Browser fallback measurement for system fonts or uncovered scripts. */
function measureWithCanvas(text: string, ref: FontRef, size: number): number {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * size * 0.5;
  measureCtx.font = `${ref.italic ? 'italic ' : ''}${ref.weight} ${size * 10}px ${ref.css}`;
  return measureCtx.measureText(text).width / 10;
}

/**
 * Whether a face can set small labels in spaced capitals. Blackletter and script capitals are made
 * to start words, not to run together, and a label of them can't be read; labels take another face.
 */
export function capsLabels(id: string): boolean {
  const f = getFamily(id);
  return f.category !== 'blackletter' && f.category !== 'script' && !/blackletter|fraktur|script/i.test(f.classification ?? '');
}

/** Advance width in pt (letter-spacing excluded). */
export function measure(text: string, ref: FontRef, size: number): number {
  if (!text) return 0;
  const s = shape(text, ref);
  if (s && s.complete) return s.advance * size;
  // Characters the face lacks, set in a face that has them (as `expandRun` draws them).
  const runs = s ? fallbackRuns(text, ref) : null;
  if (runs) return runs.reduce((w, r) => w + measureOne(text.slice(r.start, r.end), r.font, size), 0);
  return measureWithCanvas(text, ref, size);
}

function measureOne(text: string, ref: FontRef, size: number): number {
  const s = shape(text, ref);
  return s && s.complete ? s.advance * size : measureWithCanvas(text, ref, size);
}

/**
 * A text run split where its face lacks characters and a loaded face has them, each piece placed
 * after the one before. Back-ends draw runs through this, so text made outside the text engine
 * (logos, patterns, barcodes) uses fallback faces too. Rotated and compressed runs stay whole.
 */
export function expandRun<R extends { x: number; text: string; font: FontRef; size: number; width: number; letterSpacing?: number; kern?: number[]; rotate?: number; scaleX?: number }>(r: R): R[] {
  if (r.rotate || (r.scaleX && r.scaleX !== 1) || canOutline(r.text, r.font)) return [r];
  const runs = fallbackRuns(r.text, r.font);
  if (!runs) return [r];
  const ls = r.letterSpacing ?? 0;
  let x = r.x;
  return runs.map((run) => {
    const text = r.text.slice(run.start, run.end);
    const kern = r.kern?.slice(run.start, run.end);
    const w = measureOne(text, run.font, r.size) + ls * [...text].length + (kern ? kern.reduce((a, b) => a + b, 0) : 0);
    const piece = { ...r, x, text, font: run.font, width: w, kern };
    x += w;
    return piece;
  });
}

/* -------------------------------------------------------------------------- */
/* Fallback for characters a face lacks                                        */
/* -------------------------------------------------------------------------- */

/*
 * Text set in a face without some of its characters (Korean typed in a Latin brand face, an
 * accented capital a display font lacks) is split into runs: what the face covers stays in it, the
 * rest goes to a loaded face that has those characters, chosen once per character and preferring
 * uploaded fonts, matched for weight and italic. Those runs are then shaped, outlined and printed
 * as vectors like any other. With no loaded face to take them, the characters stay with the face
 * and the browser draws them as before.
 */
const fallbackFor = new Map<string, string | null>();
let fallbackVersion = -1;
const NEUTRAL = /[\p{Script=Common}\p{Script=Inherited}]/u;

function coversCp(fk: FontkitFont | null, cp: number): boolean {
  if (!fk) return false;
  try { return fk.hasGlyphForCodePoint(cp); } catch { return false; }
}

/** Families tried first for fallback (the brand kit's typefaces). */
let preferred: string[] = [];
/** Prefer these families (e.g. the brand kit's) when filling in characters a face lacks. */
export function preferFallbacks(ids: string[]) {
  // Kept as given and resolved when used: an uploaded brand face may still be loading now.
  const next = ids.filter((id) => typeof id === 'string' && id);
  if (next.join('|') === preferred.join('|')) return;
  preferred = next;
  fallbackFor.clear();
  queueMicrotask(() => useFontStore.getState().bump());
}

/** A family (other than `exclude`) with a loaded, shapeable face covering `cp`, or null. */
function familyCovering(cp: number, exclude: string): string | null {
  let builtin: string | null = null;
  const pref = preferred.filter(hasFamily).map(getFamily);
  const ordered = [...pref, ...families.values()];
  for (const fam of ordered) {
    if (fam.id === exclude || fam.system) continue;
    const st = fam.faces.map((f) => faces.get(f.key)).find((x) => x?.status === 'ready' && x.fk);
    if (!st || !coversCp(st.fk, cp)) continue;
    if (!fam.builtin || pref.includes(fam)) return fam.id;
    builtin ??= fam.id;
  }
  return builtin;
}

export interface FallbackRun { start: number; end: number; font: FontRef }

/**
 * Runs of `text` (UTF-16 offsets) and the face each is set in, or null when the face covers it all
 * (or can't tell: a browser-set or system face).
 */
export function fallbackRuns(text: string, ref: FontRef): FallbackRun[] | null {
  const fk = shaperFor(ref);
  if (!fk || !text) return null;
  const s = shape(text, ref);
  if (!s || s.complete) return null;
  const v = useFontStore.getState().version;
  if (v !== fallbackVersion) { fallbackFor.clear(); fallbackVersion = v; }
  const fonts = new Map<string, FontRef>([[ref.family, ref]]);
  const fontOf = (family: string) => {
    let f = fonts.get(family);
    if (!f) {
      f = resolveFont({ family, weight: ref.weight, italic: ref.italic, features: ref.features });
      fonts.set(family, f);
    }
    return f;
  };
  const runs: FallbackRun[] = [];
  let at = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    let family = ref.family;
    const prev = runs[runs.length - 1];
    if (prev && /\p{M}/u.test(ch)) {
      // A combining mark stays with the letter it sits on, whatever face that is.
      family = prev.font.family;
    } else if (cp > 32 && !coversCp(fk, cp)) {
      const key = `${ref.family}|${cp}`;
      let alt = fallbackFor.get(key);
      if (alt === undefined) { alt = familyCovering(cp, ref.family); fallbackFor.set(key, alt); }
      if (alt) family = alt;
    } else if (prev && prev.font.family !== ref.family && (cp <= 32 || NEUTRAL.test(ch)) && coversCp(shaperFor(prev.font), cp)) {
      // Spaces, punctuation and figures between characters of a fallback run stay in that run.
      family = prev.font.family;
    }
    if (prev && prev.font.family === family) prev.end = at + ch.length;
    else runs.push({ start: at, end: at + ch.length, font: fontOf(family) });
    at += ch.length;
  }
  return runs.length > 1 || runs[0]?.font.family !== ref.family ? runs : null;
}

/**
 * How a face copes with a text: the faces that set the characters it lacks, and the characters no
 * loaded face has (the browser draws those). Null when the face covers everything or can't tell.
 */
export function coverageReport(text: string, ref: FontRef): { fallbacks: string[]; missing: string[] } | null {
  const fk = shaperFor(ref);
  if (!fk || !text) return null;
  const fallbacks = new Set<string>(), missing = new Set<string>();
  for (const ch of new Set(text)) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 32 || coversCp(fk, cp)) continue;
    const key = `${ref.family}|${cp}`;
    let alt = fallbackFor.get(key);
    if (alt === undefined) { alt = familyCovering(cp, ref.family); fallbackFor.set(key, alt); }
    if (alt) fallbacks.add(families.get(alt)?.name ?? alt); else missing.add(ch);
  }
  return fallbacks.size || missing.size ? { fallbacks: [...fallbacks], missing: [...missing] } : null;
}

/** True when the canvas/PDF back-ends can draw this run from real glyph outlines. */
export function canOutline(text: string, ref: FontRef): boolean {
  const s = shape(text, ref);
  return !!s && s.complete;
}

/** Glyph outline path data (SVG syntax, font units, y up) for a glyph id in a variation. */
const glyphPathCache = new Map<string, string>();
export function glyphPath(ref: FontRef, glyphId: number): { d: string; upm: number } | null {
  const fk = shaperFor(ref);
  if (!fk) return null;
  const key = `${ref.face}|${axesKey(ref.axes)}|${glyphId}`;
  let d = glyphPathCache.get(key);
  if (d == null) {
    try {
      d = fk.getGlyph(glyphId).path.toSVG();
    } catch {
      d = '';
    }
    glyphPathCache.set(key, d);
    if (glyphPathCache.size > 20000) glyphPathCache.clear();
  }
  return { d, upm: fk.unitsPerEm };
}

/**
 * Extra advance after each glyph, pt, from a run's per-character kerning (`kern[i]` follows the
 * UTF-16 unit `i`). A ligature takes the kerning of every character it covers.
 */
export function glyphKerns(shaped: Shaped, kern: number[] | undefined): number[] | null {
  if (!kern || !kern.some((k) => k)) return null;
  let u = 0;
  return shaped.glyphs.map((g) => {
    let k = 0;
    for (let j = 0; j < Math.max(1, g.units); j++) k += kern[u + j] ?? 0;
    u += Math.max(1, g.units);
    return k;
  });
}

/* -------------------------------------------------------------------------- */
/* Optical kerning                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Optical kerning measures the white between two glyph outlines instead of trusting the kern
 * table: each glyph is cut into horizontal bands and the gap is averaged band by band, with
 * deep openings (the arm of a T, the bowl of an L) counted only up to a limit. The pair is then
 * moved toward the gap of two straight stems of the same case (nn / HH), so the colour of the
 * line is even: the eye judges letter spacing by area, not by distance.
 */
const BANDS = 14;
interface Profile { left: (number | null)[]; right: (number | null)[] }
const profileCache = new Map<string, Profile | null>();
const pairCache = new Map<string, number>();

function glyphProfile(ref: FontRef, glyphId: number, zone: number): Profile | null {
  const fk = shaperFor(ref);
  if (!fk) return null;
  const key = `${ref.face}|${axesKey(ref.axes)}|${glyphId}|${zone.toFixed(3)}`;
  if (profileCache.has(key)) return profileCache.get(key)!;
  let prof: Profile | null = null;
  try {
    const upm = fk.unitsPerEm;
    const cmds = (fk.getGlyph(glyphId).path as unknown as { commands: { command: string; args: number[] }[] }).commands;
    const left: (number | null)[] = Array(BANDS).fill(null);
    const right: (number | null)[] = Array(BANDS).fill(null);
    const top = zone * upm;
    const add = (x: number, y: number) => {
      if (y < 0 || y > top) return;
      const b = Math.min(BANDS - 1, Math.floor((y / top) * BANDS));
      const xe = x / upm;
      if (left[b] == null || xe < left[b]!) left[b] = xe;
      if (right[b] == null || xe > right[b]!) right[b] = xe;
    };
    let cx = 0, cy = 0, sx = 0, sy = 0;
    const line = (x1: number, y1: number) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - cx, y1 - cy) / (upm / 120)));
      for (let i = 1; i <= n; i++) add(cx + ((x1 - cx) * i) / n, cy + ((y1 - cy) * i) / n);
      cx = x1; cy = y1;
    };
    for (const c of cmds) {
      const a = c.args;
      if (c.command === 'moveTo') { cx = sx = a[0]; cy = sy = a[1]; add(cx, cy); }
      else if (c.command === 'lineTo') line(a[0], a[1]);
      else if (c.command === 'quadraticCurveTo') {
        const x0 = cx, y0 = cy;
        for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; line(u * u * x0 + 2 * u * t * a[0] + t * t * a[2], u * u * y0 + 2 * u * t * a[1] + t * t * a[3]); }
      } else if (c.command === 'bezierCurveTo') {
        const x0 = cx, y0 = cy;
        for (let i = 1; i <= 12; i++) {
          const t = i / 12, u = 1 - t;
          line(u * u * u * x0 + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4], u * u * u * y0 + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5]);
        }
      } else if (c.command === 'closePath') line(sx, sy);
    }
    prof = left.some((v) => v != null) ? { left, right } : null;
  } catch {
    prof = null;
  }
  profileCache.set(key, prof);
  if (profileCache.size > 20000) profileCache.clear();
  return prof;
}

/**
 * White between two profiles (em): the mean gap over the bands, each band counted only up to
 * `depth` beyond the pair's closest approach. Deep openings (the space under a T's arm, between
 * the diagonals of A and V) then read as open, as they do to the eye.
 */
function pairGap(L: Profile, R: Profile, advL: number, depth: number): number | null {
  const g: (number | null)[] = [];
  let min = Infinity;
  for (let b = 0; b < BANDS; b++) {
    const l = L.right[b], r = R.left[b];
    if (l == null && r == null) { g.push(null); continue; }
    if (l == null || r == null) { g.push(Infinity); continue; }
    const v = advL - l + r;
    g.push(v);
    if (v < min) min = v;
  }
  if (!Number.isFinite(min)) return null;
  let sum = 0, n = 0;
  for (const v of g) { if (v == null) continue; sum += Math.min(v, min + depth); n++; }
  return n >= BANDS / 3 ? sum / n : null;
}

const letterClass = (ch: string): 'lc' | 'uc' | null => (/\p{Ll}/u.test(ch) ? 'lc' : /[\p{Lu}\p{Lt}\p{N}]/u.test(ch) ? 'uc' : null);

/**
 * Optical kerning for a run: extra advance (em) after each UTF-16 unit, or null when nothing
 * changes. Each letter's share of white is what it has beside its own twin (as the type designer
 * spaced it); a pair is moved until its white equals the sum of the two shares.
 */
export function opticalKerning(text: string, ref: FontRef): number[] | null {
  const shaped = shape(text, ref);
  if (!shaped || !shaped.complete || shaped.glyphs.length < 2) return null;
  const m = fontMetrics(ref);
  const xH = m.xHeight || 0.45, capH = m.capHeight || 0.68;
  const depth = 0.15 * xH;
  const starts: number[] = [];
  let u = 0;
  for (const g of shaped.glyphs) { starts.push(u); u += Math.max(1, g.units); }
  const out = new Array<number>(text.length).fill(0);
  let any = false;
  const self = (id: number, adv: number, zone: number) => {
    const p = glyphProfile(ref, id, zone);
    return p ? pairGap(p, p, adv, depth) : null;
  };
  for (let i = 0; i + 1 < shaped.glyphs.length; i++) {
    const gl = shaped.glyphs[i], gr = shaped.glyphs[i + 1];
    const cl = letterClass(text[starts[i]] ?? ''), cr = letterClass(text[starts[i + 1]] ?? '');
    if (!cl || !cr) continue;
    const zone = cl === 'lc' || cr === 'lc' ? xH : capH;
    const key = `${ref.face}|${axesKey(ref.axes)}|${featKey(ref.features)}|${gl.id}|${gr.id}|${cl}${cr}`;
    let k = pairCache.get(key);
    if (k == null) {
      k = 0;
      const pl = glyphProfile(ref, gl.id, zone), pr = glyphProfile(ref, gr.id, zone);
      const gap = pl && pr ? pairGap(pl, pr, gl.xAdvance, depth) : null;
      const sl = self(gl.id, gl.xAdvance, cl === 'lc' ? xH : capH), sr = self(gr.id, gr.xAdvance, cr === 'lc' ? xH : capH);
      if (gap != null && sl != null && sr != null) {
        // Gentle, with a dead band: small differences between well-spaced letters are left alone.
        const d = ((sl + sr) / 2 - gap) * 0.6;
        k = Math.max(-0.12, Math.min(0.05, Math.sign(d) * Math.max(0, Math.abs(d) - 0.025)));
        k = Math.round(k * 500) / 500;
      }
      pairCache.set(key, k);
      if (pairCache.size > 50000) pairCache.clear();
    }
    if (k) {
      out[starts[i] + Math.max(1, gl.units) - 1] = k;
      any = true;
    }
  }
  return any ? out : null;
}

/** Bytes of a face (for PDF embedding / project export). */
export const faceBytes = (key: string | null) => getFace(key)?.bytes ?? null;

/**
 * The uploaded faces of the families a project uses that its font list doesn't have yet (a font
 * uploaded while another project was open, then applied here): added so they're restored, saved
 * in project files and reported when missing.
 */
export function unlistedFaces(project: Project): { id: string; family: string; fileName: string; weight: number; italic: boolean }[] {
  const listed = new Set((Array.isArray(project.fonts) ? project.fonts : []).map((f) => f?.id));
  const out: { id: string; family: string; fileName: string; weight: number; italic: boolean }[] = [];
  for (const id of familiesUsed(project)) {
    if (!id.startsWith('up-') || !hasFamily(id)) continue;
    const fam = getFamily(id);
    for (const f of fam.faces) {
      const st = faces.get(f.key);
      if (listed.has(f.key) || !st || st.status !== 'ready' || !st.bytes) continue;
      listed.add(f.key);
      out.push({ id: f.key, family: fam.name, fileName: st.fileName ?? fam.name, weight: Array.isArray(f.weight) ? f.weight[0] : f.weight, italic: f.italic });
    }
  }
  return out;
}

/** All uploaded faces (for project export). */
export function uploadedFaces(): { key: string; state: FaceState }[] {
  return [...faces.entries()].filter(([, s]) => s.family.startsWith('up-') && s.bytes).map(([key, state]) => ({ key, state }));
}

/* -------------------------------------------------------------------------- */
/* Fonts a project uses                                                         */
/* -------------------------------------------------------------------------- */

/** Every family the project names: text, drop caps, styles, patterns and the brand kit. */
export function familiesUsed(project: Project): Set<string> {
  const out = new Set<string>();
  const add = (f: unknown) => { if (typeof f === 'string' && f) out.add(f); };
  const b = project.brand?.fonts;
  if (b) { add(b.headline); add(b.body); add(b.accent); }
  for (const st of [...(project.paragraphStyles ?? []), ...(project.characterStyles ?? [])]) add(st?.props?.fontFamily);
  for (const prod of project.products ?? []) {
    for (const art of Object.values(prod.surfaces ?? {})) {
      for (const el of art?.elements ?? []) {
        if (el.type === 'text') { add(el.style?.fontFamily); add(el.style?.dropCap?.fontFamily); }
        else if (el.type === 'pattern') add(el.fontFamily);
      }
    }
  }
  return out;
}

/**
 * Load every font the project uses before an export draws it (fonts load on first use, so one
 * never shown on screen would otherwise be set in a stand-in). Returns the families that still had
 * not arrived after the wait.
 */
export async function ensureProjectFonts(project: Project): Promise<string[]> {
  for (const f of familiesUsed(project)) void ensureFamily(f);
  for (const f of ['inter', 'ibm-plex-mono']) void ensureFamily(f);
  await fontsSettled();
  return fontsStillLoading();
}
