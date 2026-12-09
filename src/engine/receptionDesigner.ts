/**
 * Starter design for the reception sign: the logo filling the letter set (the variants cycle the
 * lockup, the stacked logo and the wordmark). The letters take their shapes from the artwork and
 * their colour from the material, so the artwork is drawn in a tone close to that material and
 * reads as the sign in the Design view; printed acrylic faces keep the brand's own colours.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { LogoVariant } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { receptionGeometry } from '../products/reception';
import { makeCanvas, logoIn } from './promo/kit';

/** The tone each material shows as in the flat artwork. */
const TONE: Record<string, string> = { brushed: '#8a8f95', brass: '#b08d45', black: '#1b1b1d', white: '#cfcac0', oak: '#a5784b' };

export function designReception(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = receptionGeometry(optionsOf(product));
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: 0, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal } = pc;
  const variant: LogoVariant = (['lockup', 'stacked', 'wordmark'] as const)[input.variant % 3];
  const printed = g.material.value === 'printed';
  const ink = printed ? pal.primary : TONE[g.material.value] ?? '#1b1b1d';
  const second = printed ? pal.pop(pal.background) : ink;
  const m = Math.min(W, H) * 0.04;
  const box = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  logoIn(pc, variant, box, box.h, 'center', ink, second);
  return { elements: pc.els, background: null };
}
