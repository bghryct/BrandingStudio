/**
 * Starter designs for the umbrella and the lanyard.
 *
 * Umbrella panels (the variants cycle three schemes): colour blocks (the brand colour with the
 * logo, alternating with the brand's light ground), the canopy's own fabric with the logo and
 * colour panels between, or the brand colour throughout with its pattern on alternate panels.
 * The logo sits in the lower half of a panel, where it is widest, the right way up for someone
 * looking at the open umbrella.
 *
 * Lanyard: the strap repeats the logo along its length on the brand colour, the light ground or
 * the dark; the badge carries the logo in a band under the slot, then a name and role to change
 * for each person, and the website.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { umbrellaGeometry } from '../products/accessories';
import { mm } from '../model/units';
import { makeCanvas, logoIn, shape, text, texture, contrast, type Box } from './promo/kit';

export function designUmbrella(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = umbrellaGeometry(optionsOf(product));
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal } = pc;
  const scheme = input.variant % 3;
  // The panel colour: the brand's primary, unless it disappears into the canopy.
  const colour = [pal.primary, pal.secondary, pal.accent].find((c) => contrast(c, g.fabric) > 1.5) ?? pal.primary;
  const light = pal.background;
  const isB = surface.id === 'panel-b';
  // The logo's box: low on the panel, where it is widest, inside the width it has there.
  const y0 = H * 0.6, y1 = H * 0.9;
  const wAt = 2 * g.half(y0 / H) * 0.9;
  const box: Box = { x: (W - wAt) / 2, y: y0, w: wAt, h: y1 - y0 };
  const putLogo = (ground: string) => logoIn(pc, 'stacked', box, box.h, 'center', pal.ink(ground), pal.pop(ground));
  /** The mark alone, a little higher, for the panels between. */
  const putMark = (ground: string) => {
    const h = 2 * g.half(0.62) * 0.5;
    logoIn(pc, 'mark', { x: (W - h) / 2, y: H * 0.6 - h / 2, w: h, h }, h, 'center', contrast(pal.primary, ground) > 2.4 ? pal.primary : pal.ink(ground), pal.pop(ground));
  };

  if (scheme === 0) {
    // Colour blocks.
    const ground = isB ? light : colour;
    pc.background = ground;
    if (isB) putMark(ground);
    else putLogo(ground);
    return { elements: pc.els, background: ground };
  }
  if (scheme === 1) {
    // The canopy's fabric with the logo; colour panels between.
    if (isB) {
      pc.background = colour;
      return { elements: pc.els, background: colour };
    }
    const ink = contrast(colour, g.fabric) > 2.2 ? colour : pal.ink(g.fabric);
    logoIn(pc, 'stacked', box, box.h, 'center', ink, pal.pop(g.fabric));
    return { elements: pc.els, background: null };
  }
  // The brand colour throughout, its pattern on the alternate panels.
  pc.background = colour;
  if (isB) texture(pc, colour, pal.ink(colour), 0.9);
  else putLogo(colour);
  return { elements: pc.els, background: colour };
}

export function designLanyard(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal } = pc;
  const scheme = input.variant % 3;
  const ground = scheme === 0 ? pal.primary : scheme === 1 ? pal.background : pal.neutral;
  const ink = scheme === 1 ? (contrast(pal.primary, ground) > 2.4 ? pal.primary : pal.ink(ground)) : pal.ink(ground);
  const pop = pal.pop(ground);
  pc.background = ground;

  if (surface.id === 'strap') {
    // Thin lines along both edges on the light ground.
    if (scheme === 1) for (const y of [H * 0.1, H * 0.84]) shape(pc, 'rect', { x: -pc.bleed, y, w: W + 2 * pc.bleed, h: H * 0.06 }, pal.accent, { name: 'Edge line', locked: true });
    // The logo every 150 mm or so, clear of the ends sewn into the crimp.
    const end = mm(40);
    const n = Math.max(2, Math.round((W - 2 * end) / mm(150)));
    const step = (W - 2 * end) / n;
    for (let i = 0; i < n; i++) {
      const b: Box = { x: end + step * i + step * 0.1, y: 0, w: step * 0.8, h: H };
      logoIn(pc, 'lockup', b, H * 0.5, 'center', ink, pop, { name: `Logo ${i + 1}` });
    }
    return { elements: pc.els, background: ground };
  }

  // The badge: a band with the logo under the slot, the name and role, the website at the foot.
  const m = mm(4.5);
  const band = mm(30);
  const bandColour = scheme === 1 ? pal.primary : ground;
  const card = scheme === 1 ? ground : pal.background;
  pc.background = card;
  shape(pc, 'rect', { x: -pc.bleed, y: -pc.bleed, w: W + 2 * pc.bleed, h: band + pc.bleed }, bandColour, { name: 'Band', locked: true });
  logoIn(pc, 'lockup', { x: m, y: mm(11), w: W - 2 * m, h: band - mm(14) }, mm(10), 'center', pal.ink(bandColour), pal.pop(bandColour));
  const nameInk = contrast(pal.primary, card) > 3 ? pal.primary : pal.ink(card);
  const contact = pc.copy.contact;
  text(pc, contact?.name || 'Your name', { x: m, y: band + mm(10), w: W - 2 * m, h: mm(16) }, { name: 'Name', font: pc.head, weight: pc.headWeight, size: 15, lead: 16, color: nameInk, align: 'center', valign: 'bottom' });
  text(pc, contact?.title || 'Role', { x: m, y: band + mm(27), w: W - 2 * m, h: mm(10) }, { name: 'Role', font: pc.bodyFont, weight: 400, size: 7.5, lead: 9.5, color: pal.ink(card), align: 'center' });
  shape(pc, 'rect', { x: W / 2 - mm(6), y: band + mm(40), w: mm(12), h: mm(0.6) }, pal.accent, { name: 'Rule' });
  text(pc, pc.copy.web, { x: m, y: H - m - mm(5), w: W - 2 * m, h: mm(5) }, { name: 'Website', font: pc.bodyFont, weight: 500, size: 6, lead: 7.5, color: pal.ink(card), align: 'center', tracking: 40, valign: 'bottom' });
  return { elements: pc.els, background: card };
}
