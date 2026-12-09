/**
 * What the Social view does to the project: add designed formats (one, or a whole kit), restyle,
 * switch a post's format, export images, and place a 3D shot of another product into a post.
 */
import { create } from 'zustand';
import type { Asset, BrandCopy, Product, Project, SurfaceArt } from '../../model/types';
import { useStore } from '../../store/store';
import { makeProduct } from '../../model/factory';
import { designProduct, type DesignInput } from '../../engine/designer';
import { preparePromoFonts, promoFamily } from '../../engine/promoDesigner';
import { placeShot, shotTarget } from '../../engine/promo/shot';
import { BRAND_PRESETS, brandCopy, genericCopy, type BrandPreset } from '../../model/brands';
import { SOCIAL_FORMATS, SOCIAL_KIT, socialFormat, type SocialFormat } from '../../products/social';
import { dielineOf, getTemplate, optionsOf } from '../../products';
import { uid } from '../../lib/random';
import { exportSocialImage } from '../../export/social';
import { downloadBlob } from '../projectIO';
import { cropToContent } from '../../lib/crop';
import { packDescriptor } from '../../engine/flavours';
import { useDesignStyle } from '../panels/ProductPanel';

/** Posts with work under way (a 3D shot rendering), by id: their cards say so, whichever view started it. */
export const usePostBusy = create<{ busy: Record<string, string> }>(() => ({ busy: {} }));
export const markPost = (id: string, text: string | null) => usePostBusy.setState((st) => {
  const busy = { ...st.busy };
  if (text) busy[id] = text; else delete busy[id];
  return { busy };
});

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

/**
 * Render a transparent 3D still of a product, add it as an asset and place it in a post: on the
 * layout's product stage, or in the emptiest part of the post.
 */
/** `history: false` folds the shot into the last undo step (the kit it came with). */
export async function addProductShot(postId: string, sourceId: string, o: { history?: boolean; rename?: { from: string; to: string } } = {}): Promise<void> {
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
  const asset: Asset = { id: uid('img'), kind: 'image', name: `${src.name} · 3D shot`, mime: 'image/png', src: cut.toDataURL('image/png'), width: cut.width, height: cut.height, generated: true };
  // The post may have changed while the shot rendered: place it into the current design.
  const now = s().project.products.find((x) => x.id === postId);
  if (!now) return;
  const shown = placeShot(now.surfaces[surface.id] ?? art, surface, asset);
  const placed = sayWhatItIs(o.rename ? renamed(shown, o.rename) : shown, src, brandCopy(s().project.brand));
  s().update((d) => {
    d.assets[asset.id] = asset;
    const q = d.products.find((x) => x.id === postId);
    if (q) q.surfaces[surface.id] = placed as typeof q.surfaces[string];
  }, o);
}

/** The post's text with one product name swapped for another (the one on the pack it shows). */
function renamed(art: SurfaceArt, r: { from: string; to: string }): SurfaceArt {
  const from = r.from.toLowerCase();
  return {
    ...art,
    elements: art.elements.map((e) => {
      if (e.type !== 'text') return e;
      const i = e.text.toLowerCase().indexOf(from);
      return i < 0 ? e : { ...e, text: e.text.slice(0, i) + r.to + e.text.slice(i + r.from.length) };
    }),
  };
}

/**
 * A post says what the product on its stage is as that product's pack does: a candle cast onto a
 * post about Ambre Noir makes its "Eau de parfum · 50 ml" read "Scented candle". Only the copy's
 * own lines are swapped; anything typed into the post stays.
 */
function sayWhatItIs(art: SurfaceArt, src: Product, copy: BrandCopy): SurfaceArt {
  const lines = [copy.descriptor, ...(copy.variantDescriptors ?? [])].filter((d) => d && d.trim().length >= 3).sort((a, b) => b.length - a.length);
  let changed = false;
  const elements = art.elements.map((e) => {
    if (e.type !== 'text') return e;
    for (const d of lines) {
      const i = e.text.toLowerCase().indexOf(d.toLowerCase());
      if (i < 0) continue;
      const want = packDescriptor(src, d);
      if (want === d) return e;
      changed = true;
      return { ...e, text: e.text.slice(0, i) + want + e.text.slice(i + d.length) };
    }
    return e;
  });
  return changed ? { ...art, elements } : art;
}

/** Things a post can show in 3D: packs, bags, garments, drinkware and merchandise (not print or posts). */
const SHOWN = new Set(['Cans', 'Bottles', 'Beauty', 'Boxes', 'Packaging', 'Bags', 'Apparel', 'Drinkware', 'Merchandise']);

const texts = (p: Product): string[] => Object.values(p.surfaces).flatMap((a) => a.elements)
  .map((e) => ('text' in e && typeof e.text === 'string' ? e.text : ''))
  .map((t) => t.replace(/\s+/g, ' ').trim().toLowerCase())
  .filter((t) => t.length >= 4);

/** Packs: what a brand's posts show first (merchandise comes after them). */
const PACKS = new Set(['Cans', 'Bottles', 'Beauty', 'Boxes', 'Packaging']);

/**
 * Which of the brand's products stands on each post's product stage: the one whose own artwork
 * names what the post is about (a post saying "Meet Blood Orange" gets the Blood Orange can), else
 * the range in turn, packs before merchandise. Posts without a stage, and brands with nothing
 * designed to show, get none.
 */
export function stageCasting(project: Project, postIds: string[]): { postId: string; sourceId: string; rename?: { from: string; to: string } }[] {
  const range = project.products.filter((p) => !isSocial(p) && SHOWN.has(getTemplate(p.template).category)
    && Object.values(p.surfaces).some((a) => a.elements.length));
  if (!range.length) return [];
  const pack = (p: Product) => PACKS.has(getTemplate(p.template).category);
  range.sort((a, b) => Number(pack(b)) - Number(pack(a)));
  // Only words that are a product's own name it: the claim or "sparkling citrus water" is on every pack.
  const seen = new Map<string, number>();
  for (const p of range) for (const t of new Set(texts(p))) seen.set(t, (seen.get(t) ?? 0) + 1);
  const own = new Map(range.map((p) => [p.id, [...new Set(texts(p))].filter((t) => seen.get(t) === 1)]));
  // The range's names ("Blood Orange", "Yuzu Lime"…): a post about one shows that one, and a post
  // about one nobody has designed yet shows something that names none (a tote, not another flavour).
  const named = brandCopy(project.brand).variants.filter((v) => v.trim().length >= 3);
  const variants = named.map((v) => v.trim().toLowerCase());
  // Names the brand never chose (a new brand's stand-in copy, and the older "Limited edition").
  const standIn = new Set([...genericCopy(project.brand).variants.map((v) => v.toLowerCase()), 'limited edition']);
  const carries = new Map(range.map((p) => [p.id, variants.filter((v) => texts(p).some((t) => t.includes(v)))]));
  const used = new Map<string, number>();
  const cost = (p: Product) => (used.get(p.id) ?? 0) + (pack(p) ? 0 : 1);
  const out: { postId: string; sourceId: string; rename?: { from: string; to: string } }[] = [];
  for (const id of postIds) {
    const post = project.products.find((x) => x.id === id);
    if (!post) continue;
    const surface = dielineOf(post).surfaces[0];
    const art = surface && post.surfaces[surface.id];
    if (!art || !shotTarget(art, surface).stage) continue;
    const said = texts(post);
    const about = variants.filter((v) => said.some((t) => t.includes(v)));
    let pool: Product[];
    let rename: { from: string; to: string } | undefined;
    if (about.length) {
      pool = range.filter((p) => carries.get(p.id)!.some((v) => about.includes(v)));
      // A stand-in name no pack carries: the post is about a pack that has a name, and says it
      // ("Meet Reserve" over a mailer box becomes "Meet Signature" over the jar).
      if (!pool.length && about.every((v) => standIn.has(v))) {
        const packs = range.filter((p) => carries.get(p.id)!.length);
        if (packs.length) {
          pool = packs;
          const pickNamed = [...pool].sort((a, b) => cost(a) - cost(b))[0];
          const to = named[variants.indexOf(carries.get(pickNamed.id)![0])];
          const from = named[variants.indexOf(about[0])];
          if (to && from) rename = { from, to };
        }
      }
      if (!pool.length) pool = range.filter((p) => !carries.get(p.id)!.length);
    } else pool = range.filter((p) => own.get(p.id)!.some((t) => said.some((x) => x.includes(t))));
    if (!pool.length) pool = range;
    const pick = [...pool].sort((a, b) => cost(a) - cost(b))[0];
    used.set(pick.id, (used.get(pick.id) ?? 0) + 1);
    out.push({ postId: id, sourceId: pick.id, ...(rename ? { rename } : {}) });
  }
  return out;
}

/**
 * Add the social media kit (ten formats, one undo step), then render the brand's own products onto
 * the posts built round a product stage; the shots fold into the kit's undo step.
 */
export async function addSocialKit(look: string, o: {
  onAdded?: (ids: string[], shots: number) => void;
  mark?: (postId: string, text: string | null) => void;
  onError?: (e: unknown) => void;
} = {}): Promise<string[]> {
  const ids = await addFormats(SOCIAL_KIT, look);
  const cast = stageCasting(s().project, ids);
  o.onAdded?.(ids, cast.length);
  const mark = o.mark ?? markPost;
  for (const c of cast) mark(c.postId, 'Rendering the 3D shot…');
  for (const c of cast) {
    try { await addProductShot(c.postId, c.sourceId, { history: false, rename: c.rename }); }
    catch (e) { o.onError?.(e); }
    finally { mark(c.postId, null); }
  }
  return ids;
}

/** The notice for a kit just added. */
export const kitAddedNote = (n: number, shots: number) =>
  `Social media kit added: ${n} formats designed from your brand kit${shots ? `; ${shots === 1 ? 'one gets' : `${shots} get`} a 3D shot of your products` : ''}. ⌘Z to undo.`;
