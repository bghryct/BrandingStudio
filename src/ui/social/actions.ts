/**
 * What the Social view does to the project: add designed formats (one, or a whole kit), restyle,
 * switch a post's format, export images, and place a 3D shot of another product into a post.
 */
import type { Asset, Product, Project } from '../../model/types';
import { useStore } from '../../store/store';
import { makeProduct } from '../../model/factory';
import { designProduct, type DesignInput } from '../../engine/designer';
import { preparePromoFonts, promoFamily } from '../../engine/promoDesigner';
import { placeShot, shotTarget } from '../../engine/promo/shot';
import { BRAND_PRESETS, brandCopy, type BrandPreset } from '../../model/brands';
import { SOCIAL_FORMATS, socialFormat, type SocialFormat } from '../../products/social';
import { dielineOf, optionsOf } from '../../products';
import { uid } from '../../lib/random';
import { exportSocialImage } from '../../export/social';
import { downloadBlob } from '../projectIO';
import { useDesignStyle } from '../panels/ProductPanel';

/** Product option holding the layout variant of a promo design (no inspector control). */
export const VARIANT_KEY = 'promoVariant';

export const isSocial = (p: Product) => p.template === 'social';
export const formatOf = (p: Product): SocialFormat => socialFormat(optionsOf(p));
export const variantOf = (p: Product): number => {
  const v = p.options?.[VARIANT_KEY];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
};

/** The starter look whose brand this is, else the look chosen for redesigns. */
export function defaultLook(project: Project): string {
  return BRAND_PRESETS.find((b) => b.kit.name === project.brand.name)?.id ?? useDesignStyle.getState().style;
}

export const presetOf = (id: string): BrandPreset => BRAND_PRESETS.find((b) => b.id === id) ?? BRAND_PRESETS[0];

const inputFor = (project: Project, look: string, variant: number): DesignInput => {
  const preset = presetOf(look);
  return { kit: project.brand, copy: brandCopy(project.brand), look: preset.look, variant };
};

/** The layout family a post has (for its card). */
export const familyLabel = (p: Product, look: string) => promoFamily(p, presetOf(look).look, variantOf(p)).label;

const s = useStore.getState;

function uniqueName(project: Project, base: string): string {
  const names = new Set(project.products.map((p) => p.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Add designed social formats (in one undo step); returns their ids. */
export async function addFormats(formatIds: string[], look: string): Promise<string[]> {
  await preparePromoFonts(s().project.brand);
  const project = s().project;
  const start = project.products.filter(isSocial).length;
  const made: Product[] = [];
  const names = { ...project, products: [...project.products] };
  formatIds.forEach((id, i) => {
    const f = SOCIAL_FORMATS.find((x) => x.id === id);
    if (!f) return;
    const variant = start + i;
    const p = makeProduct('social', uniqueName(names, f.label), { format: f.id, [VARIANT_KEY]: variant });
    p.surfaces = designProduct(p, inputFor(project, look, variant));
    made.push(p);
    names.products.push(p);
  });
  if (!made.length) return [];
  s().update((d) => { d.products.push(...made); });
  s().setProduct(made[0].id);
  return made.map((p) => p.id);
}

/** Redesign a post (optionally with another variant or format). */
export async function redesign(productId: string, look: string, o: { variant?: number; format?: string } = {}) {
  await preparePromoFonts(s().project.brand);
  const project = s().project;
  const p = project.products.find((x) => x.id === productId);
  if (!p) return;
  const variant = o.variant ?? variantOf(p);
  const options = { ...p.options, [VARIANT_KEY]: variant, ...(o.format ? { format: o.format } : {}) };
  const next: Product = { ...p, options };
  const art = designProduct(next, inputFor(project, look, variant));
  // A new format also takes the format's name when the post still had the old one.
  const oldLabel = formatOf(p).label;
  const rename = o.format && (p.name === oldLabel || p.name.startsWith(`${oldLabel} `)) ? uniqueName(project, formatOf(next).label) : null;
  s().update((d) => {
    const q = d.products.find((x) => x.id === productId);
    if (!q) return;
    q.options = options;
    q.surfaces = art;
    if (rename) q.name = rename;
  });
}

/** Redesign every post with a look (one undo step). */
export async function restyleAll(look: string) {
  await preparePromoFonts(s().project.brand);
  const project = s().project;
  const arts = new Map(project.products.filter(isSocial).map((p) => [p.id, designProduct(p, inputFor(project, look, variantOf(p)))]));
  s().update((d) => { for (const q of d.products) { const a = arts.get(q.id); if (a) q.surfaces = a; } });
}

export function openInDesign(productId: string) {
  const p = s().project.products.find((x) => x.id === productId);
  if (!p) return;
  s().setProduct(productId, dielineOf(p).surfaces[0]?.id);
  s().setView('design');
  s().requestFit();
}

/** Export one post and download it. */
export async function downloadPost(productId: string, format: 'png' | 'jpg', scale: 1 | 2, name?: string) {
  const project = s().project;
  const p = project.products.find((x) => x.id === productId);
  if (!p) return;
  const out = await exportSocialImage(project, p, { format, scale });
  downloadBlob(out.blob, name ?? out.name);
  return out.name;
}

/** Export every post as its own file (names made unique when two posts share a format). */
export async function downloadAll(format: 'png' | 'jpg', scale: 1 | 2, onProgress?: (done: number, total: number) => void): Promise<number> {
  const project = s().project;
  const posts = project.products.filter(isSocial);
  const used = new Map<string, number>();
  let done = 0;
  for (const p of posts) {
    const out = await exportSocialImage(project, p, { format, scale });
    const n = (used.get(out.name) ?? 0) + 1;
    used.set(out.name, n);
    const name = n > 1 ? out.name.replace(/(@2x)?\.(png|jpg)$/, `-${n}$1.$2`) : out.name;
    downloadBlob(out.blob, name);
    onProgress?.(++done, posts.length);
    // Browsers drop downloads started in the same instant.
    await new Promise((r) => setTimeout(r, 350));
  }
  return done;
}

/** Products that can have a 3D shot taken (everything but social posts). */
export const shotSources = (project: Project) => project.products.filter((p) => !isSocial(p));

/** Crop a transparent render to what is drawn (with a little air). */
function cropToContent(src: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = src;
  const ctx = src.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > 10) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return src;
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Render a transparent 3D still of a product, add it as an asset and place it in a post: on the
 * layout's product stage, or in the emptiest part of the post.
 */
export async function addProductShot(postId: string, sourceId: string): Promise<void> {
  const project = s().project;
  const post = project.products.find((x) => x.id === postId);
  const src = project.products.find((x) => x.id === sourceId);
  if (!post || !src) return;
  const surface = dielineOf(post).surfaces[0];
  if (!surface) return;
  const art = post.surfaces[surface.id] ?? { elements: [], background: null };
  // Render at about 1.6× the size it will have in the post, in its proportions.
  const target = shotTarget(art, surface).box;
  const aspect = Math.max(0.55, Math.min(1.8, target.w / Math.max(1, target.h)));
  const long = Math.max(900, Math.min(2048, Math.max(target.w, target.h) * 1.6));
  const w = Math.round(aspect >= 1 ? long : long * aspect), h = Math.round(aspect >= 1 ? long / aspect : long);
  const { renderProductStill } = await import('../../three/offscreen');
  const still = await renderProductStill(project, src, w, h, { transparent: true, angle: 18 });
  const cut = cropToContent(still);
  const asset: Asset = { id: uid('img'), kind: 'image', name: `${src.name} · 3D shot`, mime: 'image/png', src: cut.toDataURL('image/png'), width: cut.width, height: cut.height };
  // The post may have changed while the shot rendered: place it into the current design.
  const now = s().project.products.find((x) => x.id === postId);
  if (!now) return;
  const placed = placeShot(now.surfaces[surface.id] ?? art, surface, asset);
  s().update((d) => {
    d.assets[asset.id] = asset;
    const q = d.products.find((x) => x.id === postId);
    if (q) q.surfaces[surface.id] = placed as typeof q.surfaces[string];
  });
}
