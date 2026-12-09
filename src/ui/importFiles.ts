import type { Asset, Element, Project, SvgElement, ImageElement, UploadedFontMeta } from '../model/types';
import { useStore } from '../store/store';
import { makeImage, makeSvg, makeText } from '../model/factory';
import { uid } from '../lib/random';
import { registerUploadedFonts, type UploadResult } from '../engine/fonts';
import { surfaceElementsDraft, findElement } from '../model/surfaces';
import { parseSvg } from '../render/svgImport';
import { surfaceOf, surfaceKey } from '../products';
import { loadProjectFile } from './projectIO';

export interface ImportOptions {
  place?: { surfaceKey: string; x: number; y: number };
  replaceImageId?: string;
  /** Use the (single) image as the brand logo. */
  asLogo?: boolean;
  /** Only add the images to the project (the caller uses the returned asset ids). */
  assetOnly?: boolean;
}

const readAsDataUrl = (f: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result as string);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(f);
});

/** The size of an image, or null when this browser can't decode it (HEIC, TIFF, a damaged file). */
const imageSize = (src: string) => new Promise<{ w: number; h: number } | null>((res) => {
  const img = new Image();
  img.onload = () => res(img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth, h: img.naturalHeight } : null);
  img.onerror = () => res(null);
  img.src = src;
});

/** Text as UTF-8, or as Windows-1252 when it isn't valid UTF-8 (files saved by older Windows apps). */
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

const FONT_EXT = /\.(ttf|otf|woff2?|ttc|otc)$/i;

/**
 * Record uploaded faces in the project (a face already in it is not listed twice; a revised file
 * of a face takes its place) and say what happened.
 */
function fontMessage(results: UploadResult[] & { skipped?: number }, fileName: string): string {
  const s = useStore.getState();
  const fonts = s.project.fonts;
  const added: UploadResult[] = [];
  const updated: UploadResult[] = [];
  s.update((d) => {
    for (const r of results) {
      if (r.existing && fonts.some((f) => f.id === r.faceKey)) continue;
      const meta: UploadedFontMeta = { id: r.faceKey, family: r.family, fileName, weight: r.weight, italic: r.italic };
      const old = r.replaced ? d.fonts.findIndex((f) => f.id === r.replaced) : -1;
      if (old >= 0) { d.fonts[old] = meta; updated.push(r); }
      else if (!d.fonts.some((f) => f.id === meta.id)) { d.fonts.push(meta); added.push(r); }
    }
  });
  const fams = [...new Set(results.map((r) => r.family))];
  const name = fams.length === 1 ? `“${fams[0]}”` : fams.map((f) => `“${f}”`).join(', ');
  const variable = results.some((r) => r.variable) ? ' (variable)' : '';
  const styles = added.length > 1 ? ` · ${added.length} styles` : '';
  const browser = results.some((r) => r.browserOnly) ? ' The browser sets it (this app can’t shape it), and PDFs print it as an image.' : '';
  const skipped = results.skipped ? ` ${results.skipped} more style${results.skipped === 1 ? '' : 's'} in this very large collection were left out: upload the styles you need as separate fonts.` : '';
  if (!added.length && !updated.length) return `Font ${name} is already in this project.`;
  if (!added.length) return `Font ${name} updated from ${fileName}.${browser}${skipped}`;
  return `Font ${name}${variable}${styles} added.${browser}${skipped}`;
}

/** The middle of the surface being edited, in surface coordinates. */
function defaultPlace(): { surfaceKey: string; x: number; y: number } | null {
  const st = useStore.getState();
  const product = st.project.products.find((p) => p.id === st.product);
  const s = product ? surfaceOf(product, st.surface) : undefined;
  if (!product || !s) return null;
  return { surfaceKey: surfaceKey(product.id, s.id), x: Math.max(0, s.w / 2 - 100), y: Math.max(0, s.h / 2 - 80) };
}

/** Import dropped / picked files: images, SVG, fonts, text and project files. */
export async function importFiles(files: File[], opts: ImportOptions = {}): Promise<{ messages: string[]; errors: string[]; assetIds: string[] }> {
  const messages: string[] = [];
  const errors: string[] = [];
  const assetIds: string[] = [];
  const s = useStore.getState();
  let offset = 0;
  for (const file of files) {
    try {
      if (FONT_EXT.test(file.name) || /font/.test(file.type)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!bytes.length) { errors.push(`${file.name} is empty.`); continue; }
        messages.push(fontMessage(await registerUploadedFonts(bytes, file.name), file.name));
        continue;
      }
      if (/\.json$/i.test(file.name)) {
        await loadProjectFile(file);
        messages.push(`Opened ${file.name}.`);
        continue;
      }
      if (/\.(txt|md)$/i.test(file.name) || file.type === 'text/plain') {
        const text = (await readText(file)).trim();
        if (!text) { errors.push(`${file.name} is empty.`); continue; }
        // Picked from the File menu (no drop point): onto the middle of the surface being edited.
        const place = opts.place ?? defaultPlace();
        if (!place) { errors.push('Open a product surface, then import the text again (or drop the file onto the artwork).'); continue; }
        const el = makeText({ x: place.x, y: place.y, w: 200, h: 160, text });
        s.addElement(place.surfaceKey, el);
        messages.push('Text placed.');
        continue;
      }
      const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
      if (!isSvg && !file.type.startsWith('image/')) { errors.push(`Unsupported file: ${file.name}`); continue; }
      const svgText = isSvg ? await file.text() : '';
      const src = isSvg ? `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}` : await readAsDataUrl(file);
      let size = await imageSize(src);
      if (isSvg) {
        const parsed = parseSvg(svgText);
        if (parsed) size = { w: parsed.viewBox.w, h: parsed.viewBox.h };
      }
      if (!size || !(size.w > 0) || !(size.h > 0)) {
        errors.push(/\.(heic|heif|tiff?)$/i.test(file.name)
          ? `${file.name}: this browser can't show ${file.name.split('.').pop()!.toUpperCase()} images. Export it as JPEG or PNG first.`
          : `${file.name} couldn't be read as an image (it may be damaged).`);
        continue;
      }
      const asset: Asset = { id: uid('as'), kind: isSvg ? 'svg' : 'image', name: file.name, mime: file.type || (isSvg ? 'image/svg+xml' : 'image/png'), src, width: size.w, height: size.h };
      s.update((d) => { d.assets[asset.id] = asset; if (opts.asLogo) d.brand.logo.assetId = asset.id; });
      assetIds.push(asset.id);
      if (opts.asLogo) { messages.push('Logo uploaded — every logo item now shows it.'); continue; }
      if (opts.assetOnly) continue;
      if (opts.replaceImageId) {
        const loc = findElement(useStore.getState().project, opts.replaceImageId);
        if (loc && loc.el.type === 'image') s.updateElement(loc.el.id, { assetId: asset.id, placeholder: false } as Partial<ImageElement>);
        else if (loc && loc.el.type === 'svg') s.updateElement(loc.el.id, { assetId: asset.id } as Partial<SvgElement>);
        continue;
      }
      if (opts.place) {
        const maxW = 180;
        const k = Math.min(1, maxW / size.w);
        const w = Math.max(20, size.w * k), h = Math.max(20, size.h * k);
        const el: Element = isSvg
          ? makeSvg({ name: file.name, assetId: asset.id, x: opts.place.x - w / 2 + offset, y: opts.place.y - h / 2 + offset, w, h })
          : makeImage({ name: file.name, assetId: asset.id, x: opts.place.x - w / 2 + offset, y: opts.place.y - h / 2 + offset, w, h, fit: 'fill' });
        s.update((d) => { surfaceElementsDraft(d as Project, opts.place!.surfaceKey)?.push(el); });
        s.select([el.id]);
        offset += 10;
      } else {
        messages.push(`${file.name} added to assets.`);
      }
    } catch (e) {
      errors.push(`${file.name}: ${(e as Error).message}`);
    }
  }
  return { messages, errors, assetIds };
}
