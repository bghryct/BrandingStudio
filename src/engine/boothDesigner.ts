/**
 * Starter designs for a trade show booth: the back wall and the counter's wrap.
 *
 * A back wall is read from the aisle, three to ten metres away, so it carries little: the logo,
 * one line (the brand's claim) and the website, all above the counter, which hides the lowest
 * metre of the wall's middle. Below that the wall is colour and pattern. The variants cycle three
 * schemes: the brand colour with its pattern; the light ground with a column of brand colour
 * carrying the mark; the dark ground with a band of colour at counter height.
 *
 * The counter's wrap keeps the logo on its front, between the ends that curve away.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { boothGeometry } from '../products/booth';
import { mm } from '../model/units';
import { makeCanvas, logoIn, shape, stack, texture, contrast, type Box, type PC } from './promo/kit';

export function designBooth(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = boothGeometry(optionsOf(product));
  const W = surface.w, H = surface.h;
  // Read from metres away: captions and body copy far larger than print's.
  const unit = Math.min(W, H);
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0, type: { small: unit * 0.022, body: unit * 0.03 } });
  return surface.id === 'counter' ? counter(pc, g) : wall(pc, g);
}

type G = ReturnType<typeof boothGeometry>;

/** The colour on a ground that reads, preferring the brand's primary. */
const brandInk = (pc: PC, ground: string) => (contrast(pc.pal.primary, ground) > 3 ? pc.pal.primary : pc.pal.ink(ground));

function wall(pc: PC, g: G): SurfaceArt {
  const { pal, W, H, m } = pc;
  const scheme = pc.variant % 3;
  const full: Box = { x: -pc.bleed, y: -pc.bleed, w: W + 2 * pc.bleed, h: H + 2 * pc.bleed };
  // Everything that matters sits above the counter (or in the top two-thirds without one).
  const counterTop = g.counter ? H - g.ch - mm(80) : H * 0.68;
  const zone: Box = { x: m, y: m, w: W - 2 * m, h: counterTop - mm(140) - m };
  const wide = W / H > 2;
  const claimSize = Math.min(H * 0.075, zone.h * 0.2);
  const claimItem = (color: string, size = claimSize) => ({
    kind: 'text' as const, name: 'Claim', text: pc.copy.claim, font: pc.head, weight: pc.headWeight, size, min: size * 0.5, lead: size * 1.04,
    maxLines: wide ? 1 : 2, color, caps: pc.caps, tracking: pc.caps ? 30 : -15, flex: true, balance: true,
  });
  const webItem = (color: string) => ({
    kind: 'text' as const, name: 'Website', text: pc.copy.web, font: pc.bodyFont, weight: 600, size: claimSize * 0.34, lead: claimSize * 0.42, maxLines: 1, color, tracking: 60,
  });

  if (scheme === 1) {
    // The light ground with a column of brand colour carrying the mark.
    const light = pal.background;
    pc.background = light;
    const colW = W * (wide ? 0.3 : 0.38);
    const col: Box = { x: W - colW, y: full.y, w: colW + pc.bleed, h: full.h };
    shape(pc, 'rect', col, pal.primary, { name: 'Colour column', locked: true });
    texture(pc, pal.primary, pal.ink(pal.primary), 0.7, col);
    const markH = Math.min(colW * 0.62, zone.h * 0.75);
    logoIn(pc, 'mark', { x: col.x, y: zone.y + (zone.h - markH) / 2, w: colW - pc.bleed, h: markH }, markH, 'center', pal.ink(pal.primary), pal.pop(pal.primary));
    const left: Box = { x: m, y: zone.y, w: W - colW - 2 * m, h: zone.h };
    stack(pc, left, [
      { kind: 'logo', variant: 'lockup', h: Math.min(H * 0.1, left.w * 0.16), color: brandInk(pc, light), color2: pal.pop(light) },
      { kind: 'gap', h: H * 0.05 },
      claimItem(pal.ink(light)),
      { kind: 'gap', h: H * 0.025 },
      webItem(brandInk(pc, light)),
    ], { align: 'left', anchor: 'middle' });
    return { elements: pc.els, background: light };
  }

  if (scheme === 2) {
    // The dark ground, a band of brand colour running behind the counter's top.
    const dark = pal.neutral;
    pc.background = dark;
    const bandH = mm(160);
    shape(pc, 'rect', { x: full.x, y: counterTop - bandH * 0.35, w: full.w, h: bandH }, pal.primary, { name: 'Colour band', locked: true });
    texture(pc, dark, pal.ink(dark), 0.5, { x: full.x, y: counterTop + bandH * 0.65, w: full.w, h: full.y + full.h - counterTop - bandH * 0.65 });
    stack(pc, zone, [
      { kind: 'logo', variant: wide ? 'lockup' : 'stacked', h: wide ? H * 0.12 : H * 0.2, color: pal.ink(dark), color2: pal.pop(dark) },
      { kind: 'gap', h: H * 0.045 },
      claimItem(pal.ink(dark)),
      { kind: 'gap', h: H * 0.02 },
      webItem(pal.ink(dark)),
    ], { align: 'center', anchor: 'middle' });
    return { elements: pc.els, background: dark };
  }

  // The brand colour with its pattern; the logo, the claim and the website centred above the counter.
  const ground = pal.primary;
  pc.background = ground;
  // The pattern below the copy, where the counter stands; the copy on the plain colour above.
  texture(pc, ground, pal.ink(ground), 1, { x: full.x, y: counterTop - mm(60), w: full.w, h: full.y + full.h - counterTop + mm(60) });
  stack(pc, zone, [
    { kind: 'logo', variant: wide ? 'lockup' : 'stacked', h: wide ? H * 0.13 : H * 0.22, color: pal.ink(ground), color2: pal.pop(ground) },
    { kind: 'gap', h: H * 0.045 },
    claimItem(pal.ink(ground)),
    { kind: 'gap', h: H * 0.02 },
    webItem(pal.ink(ground)),
  ], { align: 'center', anchor: 'middle' });
  return { elements: pc.els, background: ground };
}

function counter(pc: PC, g: G): SurfaceArt {
  const { pal, W, H } = pc;
  const scheme = pc.variant % 3;
  // The front, between the ends that curve away from the aisle.
  const end = (W - (g.cw - g.cd)) / 2;
  const front: Box = { x: end * 0.55, y: pc.m, w: W - end * 1.1, h: H - 2 * pc.m };
  const ground = scheme === 1 ? pal.primary : scheme === 2 ? pal.primary : pal.background;
  pc.background = ground;
  if (ground !== pal.background) texture(pc, ground, pal.ink(ground), scheme === 2 ? 1 : 0.5);
  const ink = ground === pal.background ? brandInk(pc, ground) : pal.ink(ground);
  stack(pc, { ...front, h: H * 0.72 }, [
    { kind: 'logo', variant: 'stacked', h: Math.min(front.w * 0.5, H * 0.34), color: ink, color2: pal.pop(ground) },
    { kind: 'gap', h: H * 0.05 },
    { kind: 'text', name: 'Website', text: pc.copy.web, font: pc.bodyFont, weight: 600, size: H * 0.045, lead: H * 0.055, maxLines: 1, color: pal.ink(ground), tracking: 60 },
  ], { align: 'center', anchor: 'middle' });
  // A band of colour along the foot on the light ground.
  if (ground === pal.background) shape(pc, 'rect', { x: -pc.bleed, y: H * 0.86, w: W + 2 * pc.bleed, h: H * 0.14 + pc.bleed }, pal.primary, { name: 'Foot band', locked: true });
  return { elements: pc.els, background: ground };
}
