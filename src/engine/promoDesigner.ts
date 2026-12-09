/**
 * Starter designs for promotional formats: social posts, stories, covers, banners, ads, posters,
 * roll-up banners and flyers. Laid out from the brand kit, its copy and look, adapting to the
 * format's proportions (square, 4:5, 9:16 with the platform's safe zones, landscape, very wide
 * strips, skyscrapers, tiny ads) in one of several layout families picked by the variant.
 */
import type { BrandKit, Element, Product, SurfaceArt } from '../model/types';
import type { BrandLook } from '../model/brands';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { socialFormat } from '../products/social';
import { rollupGeometry } from '../products/signage';
import { makeLogo } from '../model/factory';
import { mm } from '../model/units';
import { ensureFamily } from './fonts';
import { makeCanvas, type Box } from './promo/kit';
import { FAMILIES } from './promo/families';
import { flyerBack, rollup } from './promo/signage';
import { backdrop, backdropOf } from './promo/backdrop';

/** Templates laid out here rather than by the packaging designer. */
export const PROMO_TEMPLATES = new Set(['social', 'poster', 'rollup', 'flyer', 'billboard']);

/** Layout families, in the order the variants step through them. */
export const PROMO_FAMILIES = FAMILIES.map((f) => ({ id: f.id, label: f.label }));

/** Each look starts with the family that suits it best. */
const ORDER: Record<BrandLook['layout'], string[]> = {
  circle: ['hero', 'statement', 'block', 'cta', 'editorial'],
  frame: ['editorial', 'hero', 'statement', 'block', 'cta'],
  stack: ['statement', 'editorial', 'hero', 'block', 'cta'],
  band: ['block', 'statement', 'hero', 'cta', 'editorial'],
  split: ['block', 'statement', 'cta', 'hero', 'editorial'],
};

/** The layout family a variant gets for a product (display ads lead with a call to action). */
export function promoFamily(product: Product, look: BrandLook, variant: number): { id: string; label: string } {
  // Video call backgrounds have backdrop styles of their own.
  if (product.template === 'social' && socialFormat(optionsOf(product)).id === 'video-bg') return backdropOf(variant);
  let order = ORDER[look.layout] ?? ORDER.circle;
  if (product.template === 'social' && socialFormat(optionsOf(product)).group === 'Display ads') order = ['cta', ...order.filter((f) => f !== 'cta')];
  const id = order[((variant % order.length) + order.length) % order.length];
  return PROMO_FAMILIES.find((f) => f.id === id) ?? PROMO_FAMILIES[0];
}

/** Load the brand's typefaces first: layouts measure the type (call before designing). */
export async function preparePromoFonts(kit: BrandKit): Promise<void> {
  await Promise.all([kit.fonts.headline, kit.fonts.body, 'inter'].map((f) => ensureFamily(f).catch(() => undefined)));
}

export function designPromo(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  try {
    return layout(product, surface, input);
  } catch (e) {
    // A layout must never take the app down: a plain centred logo instead.
    console.error('Promo layout failed', e);
    const W = surface.w, H = surface.h, s = Math.min(W, H) * 0.5;
    const els: Element[] = [makeLogo({ name: 'Logo', variant: 'stacked', x: (W - s * 1.6) / 2, y: (H - s) / 2, w: s * 1.6, h: s })];
    return { elements: els, background: '#ffffff' };
  }
}

function layout(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const o = optionsOf(product);
  const W = surface.w, H = surface.h;
  const familyOf = (v: number) => FAMILIES.find((f) => f.id === promoFamily(product, input.look, v).id) ?? FAMILIES[0];
  const safe = surface.panels[0]?.safe ?? 0;
  if (product.template === 'social') {
    const f = socialFormat(o);
    const zones: Box[] = (f.safe ?? []).map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h }));
    const pc = makeCanvas(input, { W, H, bleed: 0, zones, print: false });
    if (f.id === 'video-bg') backdrop(pc);
    else familyOf(input.variant).run(pc);
    return { elements: pc.els, background: pc.background };
  }
  if (product.template === 'rollup') {
    const g = rollupGeometry(o);
    const visible = H - g.hidden;
    const keyH = visible - mm(800);
    const m = Math.max(safe, W * 0.08);
    // Read from two or three metres: captions about 24 mm, body copy about 29 mm.
    const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe, live: { x: m, y: m * 1.1, w: W - 2 * m, h: keyH - m * 1.1 }, type: { small: Math.min(W * 0.028, mm(26)), body: Math.min(W * 0.034, mm(32)) } });
    rollup(pc, visible, keyH);
    return { elements: pc.els, background: pc.background };
  }
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe });
  if (product.template === 'flyer' && surface.id === 'back') flyerBack(pc);
  else familyOf(input.variant).run(pc);
  return { elements: pc.els, background: pc.background };
}
