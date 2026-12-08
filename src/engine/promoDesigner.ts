/**
 * Starter designs for promotional formats: social posts, stories, covers, banners, ads, posters,
 * roll-up banners and flyers. Laid out from the brand kit, its copy and look, adapting to the
 * format's proportions (square, tall, wide, very wide strips).
 */
import type { Element, Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { Palette, txt } from './designer';
import { makeLogo, makePattern } from '../model/factory';

/** Templates laid out here rather than by the packaging designer. */
export const PROMO_TEMPLATES = new Set(['social', 'poster', 'rollup', 'flyer']);

export function designPromo(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const pal = new Palette(input.kit);
  const W = surface.w, H = surface.h;
  const ground = surface.id === 'back' ? pal.background : pal.primary;
  const ink = pal.ink(ground);
  const els: Element[] = [];
  if (input.look.pattern) {
    els.push(makePattern({ name: 'Ground pattern', kind: input.look.pattern, x: 0, y: 0, w: W, h: H, color: pal.pop(ground), color2: pal.secondary, scale: input.look.patternScale * Math.max(1, Math.min(W, H) / 400), density: 0.4, opacity: input.look.patternOpacity * 0.8, seed: 21 + input.variant, locked: true }));
  }
  const m = Math.min(W, H) * 0.08;
  const fs = Math.min(W, H) * 0.06;
  els.push(makeLogo({ name: 'Logo', variant: W / H > 2.2 ? 'lockup' : 'stacked', x: m, y: m, w: W - 2 * m, h: (H - 2 * m) * 0.55, color: ink, color2: pal.pop(ground) }));
  els.push(txt(input.kit.tagline, m, H * 0.7, W - 2 * m, fs * 3, { fontFamily: input.kit.fonts.body, fontSize: fs, leading: fs * 1.2, align: 'center', color: ink, weight: 600 }, { name: 'Tagline' }));
  void product;
  return { elements: els, background: ground };
}
