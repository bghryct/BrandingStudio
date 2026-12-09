/**
 * Starter liveries for the van: three schemes the variants cycle through, each carried across both
 * sides, the rear doors and the bonnet.
 *
 *  - Sweep: the brand colour fills the back of the van behind a curve that rises from the front
 *    wheel to the cab's rear, an accent line along its edge; the logo large on the colour.
 *  - Band: the van's own paint, a band of colour along the bottom that rises towards the rear, the
 *    logo over it on the cargo panel and the website and phone number on the band.
 *  - Full: the whole van in the brand colour with its pattern, the logo large.
 *
 * Both sides read forwards: on the right side the front is to the right, so every position is
 * mirrored. Contact details are the brand's website and phone number, large enough to read from
 * across the street.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { makePath } from '../model/factory';
import { vanGeometry } from '../products/vehicle';
import { mm } from '../model/units';
import { makeCanvas, logo, logoIn, text, texture, contrast, isDark, type Box, type PC } from './promo/kit';

type Scheme = 'sweep' | 'band' | 'full';
const SCHEMES: Scheme[] = ['sweep', 'band', 'full'];

const smooth = (t: number) => t * t * (3 - 2 * t);

/** A filled polygon in surface coordinates (the element spans the bleed box). */
function poly(pc: PC, name: string, pts: [number, number][], fill: string) {
  const b = pc.bleed;
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(x + b).toFixed(1)} ${(y + b).toFixed(1)}`).join('') + 'Z';
  pc.els.push(makePath({ name, x: -b, y: -b, w: pc.W + 2 * b, h: pc.H + 2 * b, vw: pc.W + 2 * b, vh: pc.H + 2 * b, d, fill, stroke: null, strokeWidth: 0, locked: true }));
}

/** The colour the livery is built on: the brand's primary, unless it vanishes against the paint. */
function liveryColour(pc: PC, paint: string): string {
  const { pal } = pc;
  for (const c of [pal.primary, pal.secondary, pal.accent, pal.neutral]) if (contrast(c, paint) > 1.6) return c;
  return isDark(paint) ? '#ffffff' : '#16151a';
}

function contactLine(pc: PC, stacked = false): string {
  const phone = pc.copy.contact?.phone;
  return [pc.copy.web, phone].filter(Boolean).join(stacked ? '\n' : '   ·   ');
}

export function designVan(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const o = optionsOf(product);
  const g = vanGeometry(o);
  const paint = g.paint.color;
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0, type: { small: mm(60), body: mm(90) } });
  const scheme = SCHEMES[input.variant % SCHEMES.length];
  const colour = liveryColour(pc, paint);
  const onColour = pc.pal.ink(colour), popOnColour = pc.pal.pop(colour);
  const onPaint = contrast(pc.pal.primary, paint) > 2.2 ? pc.pal.primary : pc.pal.ink(paint);
  const popOnPaint = pc.pal.pop(paint);
  const line = pc.pal.accent.toLowerCase() !== colour.toLowerCase() ? pc.pal.accent : pc.pal.secondary;
  const contactSize = mm(120);
  const contactText = (box: Box, color: string, align: 'left' | 'center' | 'right', stacked = false) =>
    text(pc, contactLine(pc, stacked), box, { name: 'Website and phone', font: pc.bodyFont, weight: 600, size: contactSize, lead: contactSize * 1.25, color, align, valign: 'middle', tracking: 20 });
  /** What the brand does (its tagline), on the cab door just under the window, clear of the front wheel and of `right` (left-side x). */
  const doorText = (color: string, right: number, mirror: boolean) => {
    const s = g.size;
    const x = mm(s.base[0] + 380), w = Math.min(mm(s.cab - 120), right) - x;
    const b: Box = { x: mirror ? W - x - w : x, y: mm(s.roof - s.belt + 160), w, h: mm(240) };
    // The brand's tagline ("Brewing company"), not a product's descriptor ("India pale ale · 6.4% abv").
    const what = pc.kit.tagline.trim() || pc.copy.descriptor;
    text(pc, what, b, { name: 'Tagline', font: pc.bodyFont, weight: 600, size: mm(68), lead: mm(84), color, align: 'center', caps: true, tracking: 120, valign: 'top' });
  };

  if (surface.id === 'left' || surface.id === 'right') {
    const mirror = surface.id === 'right';
    /** Left-side x (front at 0) → this side's x. */
    const X = (x: number) => (mirror ? W - x : x);
    const box = (b: Box): Box => (mirror ? { ...b, x: W - b.x - b.w } : b);
    const s = g.size;
    const cargo = g.cargo;
    const b = surface.bleed;
    if (scheme === 'full') {
      pc.background = colour;
      texture(pc, colour, onColour, 0.5);
      const lb = box({ x: cargo.x, y: cargo.y + cargo.h * 0.04, w: cargo.w, h: cargo.h * 0.6 });
      logoIn(pc, 'lockup', lb, Math.min(lb.h, mm(820)), 'center', onColour, popOnColour);
      contactText(box({ x: cargo.x, y: cargo.y + cargo.h * 0.7, w: cargo.w, h: cargo.h * 0.2 }), onColour, 'center');
      doorText(onColour, W, mirror);
      return { elements: pc.els, background: pc.background };
    }
    if (scheme === 'sweep') {
      // The curve rises from the foot of the cab door to well behind it, leaving the door clear.
      const x0 = mm(s.cab - 150), x1 = mm(s.cab + 480);
      const edge: [number, number][] = [];
      const N = 28;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const y = H + b - (H + 2 * b) * t;
        edge.push([x0 + (x1 - x0) * smooth(t), y]);
      }
      const field: [number, number][] = [...edge.map(([x, y]) => [X(x), y] as [number, number]), [X(W + b), -b], [X(W + b), H + b]];
      poly(pc, 'Colour field', field, colour);
      const gap = mm(70), th = mm(90);
      const stripe: [number, number][] = [...edge.map(([x, y]) => [X(x - gap), y] as [number, number]), ...[...edge].reverse().map(([x, y]) => [X(x - gap - th), y] as [number, number])];
      poly(pc, 'Accent line', stripe, line);
      const lx = Math.max(cargo.x, x1 + mm(250));
      const lb = box({ x: lx, y: cargo.y + cargo.h * 0.06, w: cargo.x + cargo.w - lx, h: cargo.h * 0.56 });
      logoIn(pc, 'lockup', lb, Math.min(lb.h, mm(760)), 'center', onColour, popOnColour);
      contactText(box({ x: lx, y: cargo.y + cargo.h * 0.68, w: cargo.x + cargo.w - lx, h: cargo.h * 0.2 }), onColour, 'center');
      // The door text keeps clear of the curve where it crosses the text's height.
      const ty = mm(s.roof - s.belt + 400);
      const t = Math.min(1, Math.max(0, (H + b - ty) / (H + 2 * b)));
      doorText(onPaint, x0 + (x1 - x0) * smooth(t) - gap - th - mm(80), mirror);
      return { elements: pc.els, background: null };
    }
    // Band: rises from 30% of the side's height at the front to 44% at the rear.
    const top = (x: number) => H * (0.7 - 0.14 * smooth(Math.min(1, Math.max(0, x / W))));
    const N = 32;
    const xs = Array.from({ length: N + 1 }, (_, i) => -b + ((W + 2 * b) * i) / N);
    poly(pc, 'Colour band', [...xs.map((x) => [X(x), top(x)] as [number, number]), [X(W + b), H + b], [X(-b), H + b]], colour);
    const gap = mm(60), th = mm(70);
    poly(pc, 'Accent line', [...xs.map((x) => [X(x), top(x) - gap] as [number, number]), ...[...xs].reverse().map((x) => [X(x), top(x) - gap - th] as [number, number])], line);
    const bandTop = top(cargo.x + cargo.w * 0.5) - gap - th;
    const lb = box({ x: cargo.x, y: cargo.y + mm(40), w: cargo.w, h: bandTop - cargo.y - mm(160) });
    logoIn(pc, 'lockup', lb, Math.min(lb.h, mm(700)), 'center', onPaint, popOnPaint);
    // Website and phone on the band, between its edge and the top of the wheel arches.
    const archTop = mm(s.roof - (2 * s.tyre + 55));
    const cy = top(W * 0.72) + mm(60);
    contactText(box({ x: cargo.x, y: cy, w: cargo.w, h: Math.max(mm(160), archTop - cy - mm(60)) }), onColour, 'center');
    doorText(onPaint, W, mirror);
    return { elements: pc.els, background: null };
  }

  if (surface.id === 'rear') {
    const win = surface.zones.filter((z) => z.kind === 'window');
    const winBottom = Math.max(...win.flatMap((z) => z.poly.map((p) => p.y)), 0);
    const area: Box = { x: mm(100), y: winBottom + mm(110), w: W - mm(200), h: H - winBottom - mm(200) };
    if (scheme === 'band') {
      const bt = H * 0.7;
      poly(pc, 'Colour band', [[-pc.bleed, bt], [W + pc.bleed, bt], [W + pc.bleed, H + pc.bleed], [-pc.bleed, H + pc.bleed]], colour);
      poly(pc, 'Accent line', [[-pc.bleed, bt - mm(130)], [W + pc.bleed, bt - mm(130)], [W + pc.bleed, bt - mm(60)], [-pc.bleed, bt - mm(60)]], line);
      logoIn(pc, 'stacked', { x: area.x, y: area.y, w: area.w, h: bt - mm(200) - area.y }, Math.min(bt - mm(200) - area.y, mm(520)), 'center', onPaint, popOnPaint);
      contactText({ x: area.x, y: bt + mm(40), w: area.w, h: H - bt - mm(120) }, onColour, 'center', true);
      return { elements: pc.els, background: null };
    }
    pc.background = colour;
    if (scheme === 'full') texture(pc, colour, onColour, 0.5);
    const lh = area.h * 0.62;
    logoIn(pc, 'stacked', { x: area.x, y: area.y, w: area.w, h: lh }, Math.min(lh, mm(560)), 'center', onColour, popOnColour);
    contactText({ x: area.x, y: area.y + lh + mm(60), w: area.w, h: area.h - lh - mm(60) }, onColour, 'center', true);
    return { elements: pc.els, background: pc.background };
  }

  // The bonnet: the mark alone, centred.
  const on = scheme === 'full';
  if (on) pc.background = colour;
  const mh = H * 0.62;
  logo(pc, 'mark', { x: (W - mh) / 2, y: (H - mh) / 2, w: mh, h: mh }, on ? onColour : onPaint, on ? popOnColour : popOnPaint, { finish: 'none' });
  return { elements: pc.els, background: on ? colour : null };
}
