/**
 * The promo layout kit: the canvas of a post, poster or flyer (live area clear of platform UI,
 * margins, proportions, type scale), element helpers, and a "stack" that sets a column of copy
 * (eyebrow, headline, subhead, rule, logo, button) into a box: it measures every line, shrinks the
 * headline until the stack fits and drops optional items before anything could overflow.
 */
import type { BrandKit, Element, Finish, LogoVariant, PatternKind, ShapeElement, ShapeKind, TextAlign } from '../../model/types';
import type { BrandCopy, BrandLook } from '../../model/brands';
import type { DesignInput } from '../designer';
import { Palette, txt } from '../designer';
import { makeLogo, makePattern, makeQr, makeShape } from '../../model/factory';
import { qrBox, qrLook, qrWeb } from '../generators/qr';
import { luminance, mix } from '../../lib/color';
import { balancedWidth, blockHeight, capHeight, fitSize, logoWidth, textWidth, type TypeSpec } from './measure';

export interface Box { x: number; y: number; w: number; h: number }

/** Proportions of the live area, from a skyscraper ad to a leaderboard strip. */
export type Shape = 'sky' | 'tall' | 'portrait' | 'square' | 'landscape' | 'wide' | 'strip';

export interface PC {
  W: number;
  H: number;
  bleed: number;
  /** Largest area clear of the platform's own interface. */
  clear: Box;
  /** The clear area inside the margins: copy and logos go here. */
  live: Box;
  /** Where decoration is seen: the whole canvas, or the band every device shows (channel art). */
  decor: Box;
  /** Areas the platform covers (profile pictures, buttons, crops). */
  zones: Box[];
  shape: Shape;
  vertical: boolean;
  /** Small display ads: less copy, a button instead of footers. */
  tiny: boolean;
  print: boolean;
  m: number;
  /** Label / caption size, body copy size, smallest legible size. */
  small: number;
  body: number;
  min: number;
  kit: BrandKit;
  copy: BrandCopy;
  look: BrandLook;
  variant: number;
  pal: Palette;
  /** The featured product name (one of the copy variants). */
  name: string;
  head: string;
  bodyFont: string;
  headWeight: number;
  caps: boolean;
  /** Print media: a URL instead of "Shop now". */
  els: Element[];
  background: string | null;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const right = (b: Box) => b.x + b.w;
export const bottom = (b: Box) => b.y + b.h;
export const inset = (b: Box, l: number, t = l, r = l, btm = t): Box => ({ x: b.x + l, y: b.y + t, w: Math.max(1, b.w - l - r), h: Math.max(1, b.h - t - btm) });

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

/** The largest rectangle of the canvas that no zone covers. */
export function clearRect(W: number, H: number, zones: Box[]): Box {
  if (!zones.length) return { x: 0, y: 0, w: W, h: H };
  const xs = [...new Set([0, W, ...zones.flatMap((z) => [z.x, z.x + z.w])])].filter((v) => v >= 0 && v <= W).sort((a, b) => a - b);
  const ys = [...new Set([0, H, ...zones.flatMap((z) => [z.y, z.y + z.h])])].filter((v) => v >= 0 && v <= H).sort((a, b) => a - b);
  let best: Box = { x: 0, y: 0, w: W, h: H };
  let area = -1;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
    const r = { x: xs[i], y: ys[k], w: xs[j] - xs[i], h: ys[l] - ys[k] };
    const a = r.w * r.h;
    if (a <= area || zones.some((z) => overlaps(r, z))) continue;
    area = a; best = r;
  }
  return best;
}

export function shapeOf(r: number): Shape {
  if (r < 0.42) return 'sky';
  if (r < 0.66) return 'tall';
  if (r < 0.9) return 'portrait';
  if (r <= 1.32) return 'square';
  if (r < 2.4) return 'landscape';
  if (r < 5.5) return 'wide';
  return 'strip';
}

const SERIF = new Set(['fraunces', 'eb-garamond', 'cinzel']);
export const isSerif = (family: string) => SERIF.has(family);

export interface CanvasOpts {
  W: number;
  H: number;
  bleed: number;
  zones?: Box[];
  print: boolean;
  /** Minimum margin (the panel's safe area). */
  safe?: number;
  /** Override the live area (roll-ups keep key messages high). */
  live?: Box;
  /** Override the caption and body sizes (signage read from a distance). */
  type?: { small: number; body: number };
}

export function makeCanvas(input: DesignInput, o: CanvasOpts): PC {
  const { W, H } = o;
  const zones = o.zones ?? [];
  const clear = clearRect(W, H, zones);
  const short = Math.min(clear.w, clear.h);
  const tiny = !o.print && W * H < 260000;
  let m = Math.max(o.safe ?? 0, short * (o.print ? 0.07 : tiny ? 0.075 : 0.075));
  if (!o.print) m = Math.max(m, tiny ? 10 : 24);
  // Very wide strips: a narrower margin on the long sides keeps the type a sensible size.
  const mx = clear.w / clear.h > 5 ? Math.max(m, clear.h * 0.18) : m;
  const live = o.live ?? inset(clear, mx, m * (clear.w / clear.h > 5 ? 0.9 : 1));
  // A band that every device shows (zones above and below spanning the full width).
  const band = zones.some((z) => z.w >= W - 1 && z.y <= 0.5 && z.h < H) && zones.some((z) => z.w >= W - 1 && z.y + z.h >= H - 0.5 && z.y > 0);
  const decor = band && clear.h < H * 0.5 ? { x: 0, y: clear.y, w: W, h: clear.h } : { x: -o.bleed, y: -o.bleed, w: W + 2 * o.bleed, h: H + 2 * o.bleed };
  const shape = shapeOf(live.w / live.h);
  const u = Math.sqrt(live.w * live.h);
  const small = o.type?.small ?? (o.print ? Math.max(7, u * 0.017) : Math.max(tiny ? 10.5 : 13, u * 0.027));
  const body = o.type?.body ?? (o.print ? Math.max(8.5, u * 0.02) : Math.max(tiny ? 11 : 14, u * 0.031));
  const kit = input.kit;
  const pal = new Palette(kit);
  const name = input.copy.variants[input.variant % Math.max(1, input.copy.variants.length)] ?? kit.name;
  return {
    W, H, bleed: o.bleed, clear, live, decor, zones, shape, vertical: shape === 'sky' || shape === 'tall' || shape === 'portrait' || shape === 'square',
    tiny, print: o.print, m, small, body, min: o.print ? 6.5 : tiny ? 9.5 : 12,
    kit, copy: input.copy, look: input.look, variant: input.variant, pal, name,
    head: kit.fonts.headline, bodyFont: kit.fonts.body, headWeight: Math.max(600, kit.logo.weight), caps: input.look.caps,
    els: [], background: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

export const contrast = (a: string, b: string) => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** The colour of a list that reads best against every ground given. */
export function bestOn(grounds: string[], candidates: string[]): string {
  let best = candidates[0], score = -1;
  for (const c of candidates) {
    const s = Math.min(...grounds.map((g) => contrast(c, g)));
    if (s > score + 0.05) { score = s; best = c; }
  }
  return best;
}

export const isDark = (hex: string) => luminance(hex) < 0.18;

/* -------------------------------------------------------------------------- */
/* Elements                                                                    */
/* -------------------------------------------------------------------------- */

export function shape(pc: PC, kind: ShapeKind, b: Box, fill: string | null, extra: Partial<ShapeElement> = {}): ShapeElement {
  const el = makeShape({ name: 'Shape', shape: kind, x: b.x, y: b.y, w: b.w, h: b.h, fill, ...extra });
  pc.els.push(el);
  return el;
}

export function logo(pc: PC, variant: LogoVariant, b: Box, color: string, color2: string | null, extra: Partial<Element> & { finish?: Finish } = {}) {
  const el = makeLogo({ name: 'Logo', variant, x: b.x, y: b.y, w: b.w, h: b.h, color, color2, ...(extra as object) });
  pc.els.push(el);
  return el;
}

/**
 * A QR code to the brand's website filling the square at (x, y) of side s: rounded, with the
 * brand's mark in the middle, in the darkest ink straight onto a light ground (the quiet zone
 * reaches past the square) or on a plate of the paper colour (the plate fills it).
 */
export function qrCode(pc: PC, x: number, y: number, s: number, ground: string | null) {
  const data = qrWeb(pc.copy.web);
  const look = qrLook(pc.kit, ground);
  // On a plate the plate is the edge the eye sees, so it takes the square; else the code does.
  const box = look.background ? { x, y, w: s, h: s } : qrBox(data, 'H', x, y, s);
  const el = makeQr({ name: 'QR code', data, style: 'rounded', logo: true, ...look, ...box });
  pc.els.push(el);
  return el;
}

/** Logo of height h aligned in a box (the box's width caps the logo). */
export function logoIn(pc: PC, variant: LogoVariant, b: Box, h: number, align: 'left' | 'center' | 'right', color: string, color2: string | null, extra: Partial<Element> = {}) {
  const w = Math.min(b.w, logoWidth(pc.kit, variant, h));
  const hh = w < logoWidth(pc.kit, variant, h) ? h * (w / logoWidth(pc.kit, variant, h)) : h;
  const x = align === 'left' ? b.x : align === 'right' ? right(b) - w : b.x + (b.w - w) / 2;
  return logo(pc, variant, { x, y: b.y + (b.h - hh) / 2, w, h: hh }, color, color2, { finish: pc.look.foil ?? 'none', ...extra });
}

/** Repeat pattern over a box. */
export function pattern(pc: PC, b: Box, kind: PatternKind, color: string, color2: string, opacity: number, scale: number, extra: Partial<Element> = {}) {
  const el = makePattern({ name: 'Pattern', kind, x: b.x, y: b.y, w: b.w, h: b.h, color, color2, scale, density: kind === 'stripes' ? 0.5 : 0.42, opacity, seed: 21 + pc.variant, locked: true, text: pc.kit.name.toUpperCase(), fontFamily: pc.head, ...(extra as object) });
  pc.els.push(el);
  return el;
}

/** The brand's repeat pattern, scaled to the canvas, over the whole ground. */
export function texture(pc: PC, ground: string, ink: string, strength = 1, box?: Box) {
  const kind = pc.look.pattern;
  if (!kind) return;
  const b = box ?? { x: -pc.bleed, y: -pc.bleed, w: pc.W + 2 * pc.bleed, h: pc.H + 2 * pc.bleed };
  const k = clamp(Math.min(pc.decor.w, pc.decor.h) / 340, 0.5, 7);
  const col = kind === 'confetti' ? pc.pal.accent : mix(ink, ground, 0.1);
  const col2 = pc.pal.secondary.toLowerCase() === ground.toLowerCase() ? pc.pal.accent : pc.pal.secondary;
  // Confetti is loud: behind copy it is kept down.
  const op = pc.look.patternOpacity * strength * (kind === 'confetti' ? 0.45 : 1);
  pattern(pc, b, kind, col, col2, clamp(op, 0.04, 0.9), pc.look.patternScale * k, { name: 'Ground pattern' });
}

/* -------------------------------------------------------------------------- */
/* Text                                                                        */
/* -------------------------------------------------------------------------- */

export interface TextOpts {
  name: string;
  font: string;
  weight: number;
  size: number;
  lead: number;
  color: string;
  align?: TextAlign;
  caps?: boolean;
  tracking?: number;
  italic?: boolean;
  valign?: 'top' | 'middle' | 'bottom';
  autoFit?: boolean;
  opacity?: number;
  /** Hanging punctuation (off for a big quote mark, which would hang far into the margin). */
  optical?: boolean;
}

export function text(pc: PC, s: string, b: Box, o: TextOpts) {
  const el = txt(s, b.x, b.y, b.w, b.h, {
    fontFamily: o.font, fontSize: o.size, leading: o.lead, weight: o.weight, color: o.color, align: o.align ?? 'left',
    tracking: o.tracking ?? 0, textTransform: o.caps ? 'uppercase' : 'none', italic: !!o.italic, avoidRunts: false, hyphenate: false, opticalMargin: o.optical ?? true,
  }, { name: o.name, autoFit: o.autoFit ?? true, verticalAlign: o.valign ?? 'top', opacity: o.opacity ?? 1 });
  pc.els.push(el);
  return el;
}

/** A one-line label vertically centred in a box (frame sized so cap-height type sits optically centred). */
export function label(pc: PC, s: string, b: Box, o: Omit<TextOpts, 'lead' | 'valign'>) {
  const cap = capHeight({ family: o.font, weight: o.weight, italic: o.italic });
  const h = blockHeight(1, o.size, o.size, cap);
  return text(pc, s, { x: b.x, y: b.y + (b.h - cap * o.size) / 2, w: b.w, h: h + 1 }, { ...o, lead: o.size * 1.1, valign: 'top' });
}

/* -------------------------------------------------------------------------- */
/* Stack                                                                       */
/* -------------------------------------------------------------------------- */

interface Base { drop?: number }
export type StackItem = Base & (
  | { kind: 'text'; name: string; text: string; font: string; weight: number; size: number; min?: number; lead: number; maxLines: number; color: string; caps?: boolean; tracking?: number; italic?: boolean; flex?: boolean; balance?: boolean; w?: number; opacity?: number; optical?: boolean }
  | { kind: 'gap'; h: number }
  | { kind: 'rule'; w: number; t: number; color: string }
  | { kind: 'logo'; variant: LogoVariant; h: number; color: string; color2?: string | null }
  | { kind: 'button'; label: string; size: number; fill: string; ink: string; font: string; weight: number; after?: { text: string; color: string }; w?: number }
);

interface Measured { item: StackItem; h: number; size?: number; lines?: string[]; w?: number }

function measureItem(pc: PC, it: StackItem, width: number, k: number): Measured {
  switch (it.kind) {
    case 'gap': return { item: it, h: it.h * (0.55 + 0.45 * k) };
    case 'rule': return { item: it, h: it.t };
    case 'logo': return { item: it, h: it.h };
    case 'button': return { item: it, h: it.size * 2.7 };
    case 'text': {
      const w = Math.min(width, it.w ?? width);
      const size = it.flex ? Math.max(it.min ?? it.size * 0.3, it.size * k) : it.size;
      const t: TypeSpec = { family: it.font, weight: it.weight, size, tracking: it.tracking, caps: it.caps, italic: it.italic };
      const fit = fitSize(it.text, t, w, it.maxLines, it.min ?? Math.min(size, pc.min));
      const cap = capHeight(t);
      return { item: it, h: blockHeight(fit.lines.length, fit.size, fit.size * (it.lead / it.size), cap), size: fit.size, lines: fit.lines, w };
    }
  }
}

export interface StackResult { y: number; h: number; boxes: Record<string, Box> }

/**
 * Set a column of items into a box. The flexible items (headlines) shrink until the column fits;
 * if it still doesn't, optional items go (highest `drop` first).
 */
export function stack(pc: PC, box: Box, items: StackItem[], o: { align?: 'left' | 'center' | 'right'; anchor?: 'top' | 'middle' | 'bottom' } = {}): StackResult {
  const align = o.align ?? 'left';
  const anchor = o.anchor ?? 'top';
  let list = items.filter((it) => it.kind !== 'text' || it.text.trim());
  const total = (ms: Measured[]) => ms.reduce((s, m) => s + m.h, 0);
  let measured: Measured[] = [];
  for (;;) {
    const at = (k: number) => list.map((it) => measureItem(pc, it, box.w, k));
    measured = at(1);
    if (total(measured) > box.h) {
      let lo = 0.2, hi = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (total(at(mid)) <= box.h) lo = mid; else hi = mid;
      }
      measured = at(lo);
    }
    if (total(measured) <= box.h + 0.5) break;
    // Drop the most optional item (and a gap next to it).
    const drops = list.map((it, i) => ({ i, d: it.drop ?? 0 })).filter((x) => x.d > 0).sort((a, b) => b.d - a.d);
    if (!drops.length) break;
    const i = drops[0].i;
    const gap = list[i + 1]?.kind === 'gap' ? i + 1 : list[i - 1]?.kind === 'gap' ? i - 1 : -1;
    list = list.filter((_, j) => j !== i && j !== gap);
  }
  // Leading / trailing gaps are not needed.
  while (measured.length && measured[0].item.kind === 'gap') measured.shift();
  while (measured.length && measured[measured.length - 1].item.kind === 'gap') measured.pop();
  const H = total(measured);
  let y = anchor === 'top' ? box.y : anchor === 'bottom' ? bottom(box) - H : box.y + (box.h - H) / 2;
  const y0 = y;
  const boxes: Record<string, Box> = {};
  const xFor = (w: number) => (align === 'left' ? box.x : align === 'right' ? right(box) - w : box.x + (box.w - w) / 2);
  for (const m of measured) {
    const it = m.item;
    switch (it.kind) {
      case 'gap': break;
      case 'rule': {
        const w = Math.min(it.w, box.w);
        shape(pc, 'rect', { x: xFor(w), y, w, h: it.t }, it.color, { name: 'Rule' });
        break;
      }
      case 'logo': {
        const el = logoIn(pc, it.variant, { x: box.x, y, w: box.w, h: it.h }, it.h, align, it.color, it.color2 ?? null);
        boxes.logo = { x: el.x, y: el.y, w: el.w, h: el.h };
        break;
      }
      case 'button': {
        const b = button(pc, it.label, { x: box.x, y, w: box.w, h: m.h }, it, align);
        boxes.button = b;
        if (it.after) {
          const gap = it.size * 1.1;
          const room = Math.min(right(box), box.x + (it.w ?? box.w)) - (right(b) + gap);
          const t: TypeSpec = { family: pc.bodyFont, weight: 600, size: pc.small };
          if (align === 'left' && room > textWidth(it.after.text, t) + 4) {
            label(pc, it.after.text, { x: right(b) + gap, y: b.y, w: room, h: b.h }, { name: 'Web', font: pc.bodyFont, weight: 600, size: pc.small, color: it.after.color });
          }
        }
        break;
      }
      case 'text': {
        const size = m.size ?? it.size;
        const lead = size * (it.lead / it.size);
        const t: TypeSpec = { family: it.font, weight: it.weight, size, tracking: it.tracking, caps: it.caps, italic: it.italic };
        const width = m.w ?? box.w;
        const w = it.balance ? Math.min(width, balancedWidth(it.text, t, width)) : width;
        const valign = anchor === 'bottom' ? 'bottom' : 'top';
        const b = { x: xFor(w), y: valign === 'bottom' ? y - size * 0.12 - 1 : y, w, h: m.h + size * 0.12 + 1 };
        text(pc, it.text, b, { name: it.name, font: it.font, weight: it.weight, size, lead, color: it.color, align, caps: it.caps, tracking: it.tracking, italic: it.italic, valign, opacity: it.opacity, optical: it.optical });
        boxes[it.name] = { x: b.x, y, w, h: m.h };
        break;
      }
    }
    y += m.h;
  }
  return { y: y0, h: H, boxes };
}

/** A pill button with a centred label; returns its box. */
export function button(pc: PC, s: string, slot: Box, o: { size: number; fill: string; ink: string; font: string; weight: number }, align: 'left' | 'center' | 'right' = 'left'): Box {
  const t: TypeSpec = { family: o.font, weight: o.weight, size: o.size, tracking: 60, caps: true };
  const h = o.size * 2.7;
  const w = Math.min(slot.w, textWidth(s, t) + o.size * 3);
  const x = align === 'left' ? slot.x : align === 'right' ? right(slot) - w : slot.x + (slot.w - w) / 2;
  const b = { x, y: slot.y + (slot.h - h) / 2, w, h };
  shape(pc, 'pill', b, o.fill, { name: 'Button' });
  label(pc, s, { x: b.x + o.size * 0.6, y: b.y, w: b.w - o.size * 1.2, h: b.h }, { name: 'Button label', font: o.font, weight: o.weight, size: o.size, color: o.ink, align: 'center', caps: true, tracking: 60 });
  return b;
}

/** The first sentence of a text (without its full stop). */
export function firstSentence(s: string): string {
  const m = s.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : s).trim();
}
