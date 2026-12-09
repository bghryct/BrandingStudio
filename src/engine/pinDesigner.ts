/**
 * Starter designs for the enamel pin and its backing card.
 *
 * Pin (the variants cycle three): the mark on the brand colour, the mark in the brand colour on
 * the light ground inside a ring, or the monogram on the secondary colour. Cut to the artwork, the
 * pin is the mark alone. A few flat colours, because each one is a separate enamel fill.
 *
 * Backing card: the logo under the hanging slot, the pin's place in the middle (a soft disc
 * behind it on the brand colour), the claim under it and the website at the foot.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { pinGeometry } from '../products/pin';
import { mm } from '../model/units';
import { makeCanvas, logoIn, shape, text, texture } from './promo/kit';

export function designPin(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = pinGeometry(optionsOf(product));
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: 0 });
  const { pal } = pc;

  if (surface.id === 'card') {
    const scheme = input.variant % 2;
    const ground = scheme === 0 ? pal.background : pal.primary;
    pc.background = ground;
    if (scheme === 1) texture(pc, ground, pal.ink(ground), 0.6);
    const ink = pal.ink(ground);
    logoIn(pc, 'lockup', { x: mm(6), y: mm(12), w: W - mm(12), h: mm(8) }, mm(7), 'center', ink, pal.pop(ground));
    // The pin's place: a disc a little larger than the pin, in a tint of the ground.
    const r = Math.max(g.w, g.h) / 2 + mm(5);
    shape(pc, 'ellipse', { x: g.pinAt.x - r, y: g.pinAt.y - r, w: 2 * r, h: 2 * r }, scheme === 0 ? pal.primary : pal.background, { name: 'Pin place', opacity: scheme === 0 ? 0.14 : 0.2 });
    const fs = mm(2.6);
    text(pc, pc.copy.claim || pc.kit.tagline, { x: mm(6), y: g.pinAt.y + r + mm(4), w: W - mm(12), h: fs * 2.6 }, {
      name: 'Claim', font: pc.head, weight: pc.headWeight, size: fs, lead: fs * 1.15, color: ink, align: 'center', caps: pc.caps, autoFit: true,
    });
    const small = mm(1.9);
    text(pc, pc.copy.web, { x: mm(6), y: H - mm(6) - small * 1.4, w: W - mm(12), h: small * 1.5 }, {
      name: 'Website', font: pc.bodyFont, weight: 500, size: small, lead: small * 1.2, color: ink, align: 'center', tracking: 60, autoFit: false, opacity: 0.85,
    });
    return { elements: pc.els, background: ground };
  }

  if (g.shape.value === 'art') {
    // The mark alone: the pin is cut round it.
    const s = Math.min(W, H);
    logoIn(pc, 'mark', { x: (W - s) / 2, y: (H - s) / 2, w: s, h: s }, s, 'center', pal.primary, pal.accent);
    return { elements: pc.els, background: null };
  }

  const scheme = input.variant % 3;
  const ground = scheme === 0 ? pal.primary : scheme === 1 ? pal.background : pal.secondary;
  pc.background = ground;
  // The face's middle: a shield's is higher, where it is widest.
  const cy = g.shape.value === 'shield' ? H * 0.42 : H / 2;
  const s = Math.min(W, H) * (scheme === 1 ? 0.5 : 0.6);
  const box = { x: (W - s) / 2, y: cy - s / 2, w: s, h: s };
  if (scheme === 1) {
    // A ring inside the rim, in the brand colour.
    const ring = Math.min(W, H) * 0.8;
    shape(pc, g.shape.value === 'circle' ? 'ellipse' : 'rect', { x: (W - ring) / 2, y: cy - ring / 2, w: ring, h: ring }, null, { name: 'Ring', stroke: pal.primary, strokeWidth: mm(0.7), radius: g.shape.value === 'rounded' ? ring * 0.16 : 0 });
    logoIn(pc, 'mark', box, s, 'center', pal.primary, pal.accent);
  } else if (scheme === 0) {
    logoIn(pc, 'mark', box, s, 'center', pal.ink(ground), pal.pop(ground));
  } else {
    logoIn(pc, 'monogram', box, s, 'center', pal.ink(ground), pal.pop(ground));
  }
  return { elements: pc.els, background: ground };
}
