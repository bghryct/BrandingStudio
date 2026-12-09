/**
 * Promo layout families. Each lays out a whole canvas from the brand kit and adapts to its
 * proportions: vertical (square, 4:5, stories, pins, half-page ads), horizontal (link previews,
 * thumbnails, covers, banners), very wide strips (leaderboards) and skyscrapers.
 *
 *   statement   a big headline with the logo and the brand mark cropped off a corner
 *   productHero a product name hero on a stage (disc, arch or block) with a "New" badge
 *   colourBlock a bold block of the brand pattern with the badge logo, copy on the brand colour
 *   editorial   a typographic pull quote between hairlines, a quiet stage beside it
 *   cta         an offer with a "Shop now" button (the web address on print)
 *
 * Elements named "Product stage" / "Stage mark" mark where a 3D product shot goes.
 */
import type { StackItem, PC, Box } from './kit';
import {
  bestOn, bottom, button, clamp, contrast, firstSentence, isDark, isSerif, label, logo, logoIn, pattern, right, shape, stack, texture,
} from './kit';
import { logoWidth } from './measure';

export type Family = (pc: PC) => void;

/* -------------------------------------------------------------------------- */
/* Copy items                                                                  */
/* -------------------------------------------------------------------------- */

const gap = (h: number): StackItem => ({ kind: 'gap', h });

function eyebrow(pc: PC, s: string, color: string, drop = 3): StackItem {
  return { kind: 'text', name: 'Eyebrow', text: s, font: pc.bodyFont, weight: 600, size: pc.small, lead: pc.small * 1.3, maxLines: 2, color, caps: true, tracking: 150, drop };
}

function headline(pc: PC, s: string, color: string, size: number, maxLines: number, o: Partial<Extract<StackItem, { kind: 'text' }>> = {}): StackItem {
  const caps = o.caps ?? pc.caps;
  return {
    kind: 'text', name: 'Headline', text: s, font: pc.head, weight: pc.headWeight, size, min: pc.min * 1.3, lead: size * (caps ? 0.98 : 1.04),
    maxLines, color, caps, tracking: caps ? 25 : isSerif(pc.head) ? -8 : -14, flex: true, balance: true, ...o,
  };
}

function sub(pc: PC, s: string, color: string, maxLines = 3, drop = 2, size = pc.body): StackItem {
  return { kind: 'text', name: 'Subhead', text: s, font: pc.bodyFont, weight: 400, size, lead: size * 1.36, maxLines, color, drop, balance: true };
}

function footer(pc: PC, s: string, color: string, drop = 1): StackItem {
  return { kind: 'text', name: 'Footer', text: s, font: pc.bodyFont, weight: 600, size: pc.small, lead: pc.small * 1.3, maxLines: 2, color, tracking: 30, drop };
}

const rule = (pc: PC, color: string, w = pc.small * 3): StackItem => ({ kind: 'rule', w, t: Math.max(2, pc.small * 0.14), color, drop: 1 });

const ctaLabel = (pc: PC) => (pc.print ? pc.copy.web : 'Shop now');

/* -------------------------------------------------------------------------- */
/* Decoration                                                                  */
/* -------------------------------------------------------------------------- */

const intersect = (a: Box, b: Box): Box => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(right(a), right(b)) - x), h: Math.max(0, Math.min(bottom(a), bottom(b)) - y) };
};

/** The brand mark cropped off the canvas, as a graphic. */
function bigMark(pc: PC, b: Box, color: string, opacity = 1) {
  return logo(pc, 'mark', b, color, color, { name: 'Brand mark', opacity, locked: false });
}

type StageKind = 'disc' | 'arch' | 'block';
const stageKind = (pc: PC): StageKind => (pc.look.layout === 'circle' ? 'disc' : pc.look.layout === 'frame' || pc.look.layout === 'stack' ? 'arch' : 'block');

/** A stage for the product (a 3D shot replaces its mark): disc, arch or rounded block. */
function stage(pc: PC, kind: StageKind, b: Box, fill: string, markColor: string, markScale = 0.46): Box {
  shape(pc, kind === 'disc' ? 'ellipse' : kind === 'arch' ? 'arch' : 'rect', b, fill, { name: 'Product stage', radius: kind === 'block' ? Math.min(b.w, b.h) * 0.06 : 0 });
  const vis = intersect(b, pc.clear);
  // The visible part of an arch or disc cropped by the canvas: the mark sits in its round top.
  const area = kind === 'arch' ? { ...vis, h: Math.min(vis.h, b.w * 1.1) } : vis;
  const s = Math.min(area.w, area.h) * markScale;
  if (s > pc.min * 2) logo(pc, 'mark', { x: area.x + (area.w - s) / 2, y: area.y + (area.h - s) / 2 + (kind === 'arch' ? s * 0.08 : 0), w: s, h: s }, markColor, markColor, { name: 'Stage mark' });
  return vis;
}

/** A starburst "New" badge. */
function newBadge(pc: PC, cx: number, cy: number, d: number, fill: string, ink: string) {
  shape(pc, 'burst', { x: cx - d / 2, y: cy - d / 2, w: d, h: d }, fill, { name: 'Badge', sides: 18, innerRatio: 0.88, rotation: -12 });
  const el = label(pc, 'New', { x: cx - d * 0.42, y: cy - d * 0.3, w: d * 0.84, h: d * 0.6 }, { name: 'Badge label', font: pc.head, weight: pc.headWeight, size: d * 0.25, color: ink, align: 'center', caps: true, tracking: 30 });
  el.rotation = -12;
}

/** A stage colour that stands apart from the ground. */
function apart(pc: PC, ground: string, ...candidates: string[]): string {
  for (const c of candidates) if (contrast(c, ground) >= 1.35) return c;
  return isDark(ground) ? '#ffffff' : pc.pal.neutral;
}

/* -------------------------------------------------------------------------- */
/* Strips and skyscrapers                                                      */
/* -------------------------------------------------------------------------- */

interface Compact {
  ground: string;
  ink: string;
  pop: string;
  headline: string;
  eyebrow?: string;
  sub?: string;
  /** A button label (else the web address). */
  cta?: string;
  /** A coloured, patterned block behind the button / mark. */
  block?: string;
  stage?: { kind: StageKind; fill: string; mark: string };
}

/** Very wide strips (leaderboards): logo | headline | button. */
function strip(pc: PC, o: Compact) {
  const L = pc.live;
  const logoH = L.h * 0.6;
  const lw = Math.min(logoWidth(pc.kit, 'lockup', logoH), L.w * 0.3);
  // The right end: a button on a patterned block, or the web address.
  let endW: number;
  let blockX = Infinity;
  if (o.block) {
    const bw = Math.min(pc.W * 0.3, L.h * 3.6 + pc.m * 2);
    blockX = pc.W - bw;
    shape(pc, 'rect', { x: pc.W - bw, y: -pc.bleed, w: bw + pc.bleed, h: pc.H + 2 * pc.bleed }, o.block, { name: 'Colour block' });
    if (pc.look.pattern) pattern(pc, { x: pc.W - bw, y: -pc.bleed, w: bw + pc.bleed, h: pc.H + 2 * pc.bleed }, pc.look.pattern, pc.pal.ink(o.block), pc.pal.accent, 0.22, Math.max(6, pc.H * 0.16), { name: 'Block pattern' });
  }
  const size = clamp(L.h * 0.22, pc.min, pc.small * 1.4);
  if (o.cta) {
    const slot = { x: L.x, y: L.y, w: L.w, h: L.h };
    const fill = o.block ? pc.pal.ink(o.block) : o.pop;
    const b = button(pc, o.cta, slot, { size, fill, ink: pc.pal.ink(fill), font: pc.bodyFont, weight: 700 }, 'right');
    endW = b.w;
  } else {
    const t = pc.copy.web;
    const w = Math.min(L.w * 0.26, t.length * size * 0.62);
    label(pc, t, { x: right(L) - w, y: L.y, w, h: L.h }, { name: 'Web', font: pc.bodyFont, weight: 600, size, color: o.block ? pc.pal.ink(o.block) : o.ink, align: 'right' });
    endW = w;
  }
  logoIn(pc, 'lockup', { x: L.x, y: L.y, w: lw, h: L.h }, logoH, 'left', o.ink, o.pop);
  const x0 = L.x + lw + L.h * 0.42;
  shape(pc, 'rect', { x: x0, y: L.y + L.h * 0.18, w: Math.max(1.5, L.h * 0.03), h: L.h * 0.64 }, o.pop, { name: 'Divider' });
  const x1 = x0 + L.h * 0.42;
  const box = { x: x1, y: L.y, w: Math.max(10, Math.min(right(L) - endW, blockX) - L.h * 0.45 - x1), h: L.h };
  stack(pc, box, [
    ...(o.eyebrow && L.h > 56 ? [eyebrow(pc, o.eyebrow, o.ink), gap(pc.small * 0.4)] : []),
    headline(pc, o.headline, o.ink, L.h * 0.42, L.h > 46 ? 2 : 1, { lead: L.h * 0.42 * 1.02 }),
  ], { anchor: 'middle' });
}

/** Skyscrapers (160 × 600): logo, headline, stage, button. */
function sky(pc: PC, o: Compact) {
  const L = pc.live;
  const logoH = L.w * 0.5;
  logoIn(pc, 'stacked', { x: L.x, y: L.y, w: L.w, h: logoH }, logoH, 'center', o.ink, o.pop);
  const btnSize = clamp(L.w * 0.085, pc.min, 14);
  const btnH = btnSize * 2.7;
  const btn = button(pc, o.cta ?? 'Shop now', { x: L.x, y: bottom(L) - btnH, w: L.w, h: btnH }, { size: btnSize, fill: o.pop, ink: pc.pal.ink(o.pop), font: pc.bodyFont, weight: 700 }, 'center');
  const top = L.y + logoH + pc.m * 1.2;
  const res = stack(pc, { x: L.x, y: top, w: L.w, h: (btn.y - top) * 0.62 }, [
    ...(o.eyebrow ? [eyebrow(pc, o.eyebrow, o.ink), gap(pc.small * 0.6)] : []),
    headline(pc, o.headline, o.ink, L.w * 0.2, 5),
    ...(o.sub ? [gap(pc.small * 0.8), sub(pc, o.sub, o.ink, 4, 2, pc.small)] : []),
  ], { align: 'center', anchor: 'top' });
  const free = { x: 0, y: res.y + res.h + pc.m, w: pc.W, h: btn.y - pc.m - (res.y + res.h + pc.m) };
  if (free.h > pc.W * 0.4) {
    const d = Math.min(pc.W * 0.86, free.h);
    if (o.stage) stage(pc, o.stage.kind === 'block' ? 'disc' : o.stage.kind, { x: (pc.W - d) / 2, y: free.y + (free.h - d) / 2, w: d, h: d }, o.stage.fill, o.stage.mark, 0.5);
    else bigMark(pc, { x: (pc.W - d) / 2, y: free.y + (free.h - d) / 2, w: d, h: d }, o.pop, 0.9);
  }
}

/* -------------------------------------------------------------------------- */
/* Families                                                                    */
/* -------------------------------------------------------------------------- */

/** A big headline with the logo; the brand mark cropped off a corner. */
export const statement: Family = (pc) => {
  const { pal, look, kit, copy } = pc;
  const G = pal.role(look.ground, pal.primary);
  const ink = pal.ink(G), pop = pal.pop(G);
  pc.background = G;
  texture(pc, G, ink, 0.9);
  if (pc.shape === 'strip') return strip(pc, { ground: G, ink, pop, headline: kit.tagline });
  if (pc.shape === 'sky') return sky(pc, { ground: G, ink, pop, headline: kit.tagline, cta: 'Shop now' });
  const L = pc.live, D = pc.decor;
  if (pc.vertical) {
    const k = pc.shape === 'square' ? 0.6 : pc.shape === 'portrait' ? 0.7 : 0.84;
    const ms = Math.min(D.w, pc.W) * k;
    const mx = Math.min(pc.W, right(D)) - ms * 0.62, my = Math.max(0, D.y) + (pc.zones.length ? pc.clear.y - Math.max(0, D.y) : 0) - ms * 0.24;
    bigMark(pc, { x: mx, y: my, w: ms, h: ms }, pop);
    const logoH = pc.tiny ? pc.small * 2.2 : pc.small * 2.3;
    logoIn(pc, 'lockup', { x: L.x, y: L.y, w: Math.max(10, Math.min(L.w * 0.6, mx - L.x - pc.m * 0.4)), h: logoH }, logoH, 'left', ink, pop);
    const top = Math.max(my + ms + pc.m * 0.4, L.y + logoH + pc.m);
    stack(pc, { x: L.x, y: top, w: L.w, h: bottom(L) - top }, pc.tiny ? [
      headline(pc, kit.tagline, ink, L.w * 0.15, 3),
      gap(pc.small * 1.2),
      { kind: 'button', label: 'Shop now', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 },
    ] : [
      eyebrow(pc, copy.descriptor, ink),
      gap(pc.small * 0.9),
      headline(pc, kit.tagline, ink, L.w * 0.15, pc.shape === 'square' ? 3 : 4),
      gap(pc.small * 1.5),
      rule(pc, pop),
      gap(pc.small * 1.1),
      footer(pc, `${copy.claim}  ·  ${copy.web}`, ink),
    ], { anchor: 'bottom' });
    return;
  }
  const wide = pc.shape === 'wide';
  const ms = D.h * (wide ? 1.3 : 0.96);
  const mx = Math.min(pc.W, right(D)) - ms * (wide ? 0.64 : 0.7);
  const my = D.y + (D.h - ms) / 2 + (wide ? 0 : ms * 0.16);
  bigMark(pc, { x: mx, y: my, w: ms, h: ms }, pop);
  const textR = Math.min(right(L), mx - pc.m * 0.6);
  const box = { x: L.x, y: L.y, w: Math.max(10, textR - L.x), h: L.h };
  if (wide) {
    stack(pc, box, [
      { kind: 'logo', variant: 'lockup', h: clamp(L.h * 0.17, pc.small * 1.3, pc.small * 2.4), color: ink, color2: pop },
      gap(L.h * 0.1),
      headline(pc, kit.tagline, ink, L.h * 0.3, 2),
      gap(pc.small * 1.1),
      footer(pc, `${copy.claim}  ·  ${copy.web}`, ink),
    ], { anchor: 'middle' });
    return;
  }
  const logoH = pc.small * 2.2;
  logoIn(pc, 'lockup', { x: L.x, y: L.y, w: box.w * 0.7, h: logoH }, logoH, 'left', ink, pop);
  const top = L.y + logoH + pc.m * 0.8;
  stack(pc, { ...box, y: top, h: bottom(L) - top }, pc.tiny ? [
    headline(pc, kit.tagline, ink, Math.min(box.w * 0.13, L.h * 0.22), 3),
    gap(pc.small),
    { kind: 'button', label: 'Shop now', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 },
  ] : [
    eyebrow(pc, copy.descriptor, ink),
    gap(pc.small * 0.8),
    headline(pc, kit.tagline, ink, Math.min(box.w * 0.12, L.h * 0.2), 3),
    gap(pc.small * 1.3),
    rule(pc, pop),
    gap(pc.small),
    footer(pc, `${copy.claim}  ·  ${copy.web}`, ink),
  ], { anchor: 'bottom' });
};

/** The product name as the hero, on a stage, with a "New" badge. */
export const productHero: Family = (pc) => {
  const { pal, look, copy } = pc;
  const luxe = !!look.foil && isDark(pal.primary);
  const G = luxe ? pal.primary : pal.background;
  const ink = pal.ink(G), pop = pal.pop(G);
  const SC = apart(pc, G, luxe ? pal.secondary : look.ground === 'background' ? pal.primary : pal.role(look.ground, pal.primary), pal.primary, pal.secondary);
  const markCol = pal.pop(SC);
  const badgeFill = bestOn([G, SC], [pal.accent, pal.secondary, pal.primary, pal.neutral]);
  pc.background = G;
  texture(pc, G, ink, 0.6);
  const kind = stageKind(pc);
  if (pc.shape === 'strip') return strip(pc, { ground: G, ink, pop, headline: pc.name, eyebrow: copy.descriptor, cta: 'Shop now', block: SC });
  if (pc.shape === 'sky') return sky(pc, { ground: G, ink, pop, headline: pc.name, eyebrow: 'New', cta: 'Shop now', stage: { kind, fill: SC, mark: markCol } });
  const L = pc.live, D = pc.decor;
  if (pc.vertical) {
    const logoH = pc.tiny ? pc.small * 2 : pc.small * 2.2;
    logoIn(pc, 'lockup', { x: L.x, y: L.y, w: L.w, h: logoH }, logoH, 'center', ink, pop);
    const top = L.y + logoH + pc.m * 0.9;
    const frac = pc.shape === 'square' ? 0.4 : pc.shape === 'portrait' ? 0.42 : 0.46;
    const res = stack(pc, { x: L.x, y: top, w: L.w, h: (bottom(L) - top) * frac }, [
      headline(pc, pc.name, ink, L.w * (pc.tiny ? 0.16 : 0.15), 2),
      gap(pc.small * 0.9),
      eyebrow(pc, copy.descriptor, ink, 2),
    ], { align: 'center', anchor: 'top' });
    const st = res.y + res.h + pc.m * 0.9;
    const floor = Math.max(bottom(pc.clear), bottom(L) + pc.m);
    const room = floor - st;
    let b: Box;
    if (kind === 'disc') {
      const d = Math.min(L.w * 0.88, room * 1.25);
      b = { x: pc.W / 2 - d / 2, y: st, w: d, h: d };
    } else if (kind === 'arch') {
      const w = Math.min(L.w * 0.7, room * 0.9);
      b = { x: pc.W / 2 - w / 2, y: st, w, h: pc.H + pc.bleed - st };
    } else {
      b = { x: L.x, y: st, w: L.w, h: pc.H + pc.bleed - st + L.w * 0.1 };
    }
    stage(pc, kind, b, SC, markCol);
    if (!pc.tiny) {
      const d = clamp(Math.min(b.w, room) * 0.26, pc.small * 3.6, pc.W * 0.2);
      newBadge(pc, Math.min(right(b) - d * 0.32, right(L) - d * 0.45), st + d * 0.3, d, badgeFill, pal.ink(badgeFill));
    }
    return;
  }
  // Horizontal: name on the left, stage on the right.
  const colW = L.w * (pc.shape === 'wide' ? 0.58 : 0.52);
  stack(pc, { x: L.x, y: L.y, w: colW, h: L.h }, [
    { kind: 'logo', variant: 'lockup', h: clamp(L.h * 0.12, pc.small * 1.4, pc.small * 2.2), color: ink, color2: pop, drop: pc.shape === 'wide' ? 4 : 0 },
    gap(L.h * 0.1),
    headline(pc, pc.name, ink, Math.min(colW * 0.16, L.h * 0.3), 2),
    gap(pc.small * 0.9),
    eyebrow(pc, copy.descriptor, ink, 2),
    ...(pc.tiny ? [gap(pc.small), { kind: 'button', label: 'Shop now', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 } as StackItem] : []),
  ], { anchor: 'middle' });
  const avail = right(L) - (L.x + colW + pc.m);
  let b: Box;
  if (kind === 'disc') {
    const d = Math.min(D.h * 0.86, avail);
    b = { x: right(L) - d, y: D.y + (D.h - d) / 2, w: d, h: d };
  } else if (kind === 'arch') {
    const w = Math.min(D.h * 0.66, avail * 0.9);
    const y = D.y + D.h * 0.12;
    b = { x: right(L) - w - (avail * 0.9 - w) / 2, y, w, h: Math.max(pc.H, bottom(D)) + pc.bleed - y };
  } else {
    const x = L.x + colW + pc.m;
    b = { x, y: D.y + pc.m * 0.6, w: Math.max(pc.W, right(D)) + pc.bleed - x + pc.m, h: D.h - pc.m * 1.2 };
  }
  stage(pc, kind, b, SC, markCol);
  if (!pc.tiny) {
    const d = clamp(Math.min(b.w, D.h) * 0.3, pc.small * 3.4, D.h * 0.34);
    newBadge(pc, Math.max(b.x + d * 0.2, L.x + colW + d * 0.5), Math.max(Math.max(D.y, pc.clear.y) + pc.m * 0.4 + d * 0.5, b.y + d * 0.28), d, badgeFill, pal.ink(badgeFill));
  }
};

/** A bold block of the brand pattern with the badge logo; copy on the brand colour. */
export const colourBlock: Family = (pc) => {
  const { pal, look, copy } = pc;
  const B = pal.primary;
  const A = apart(pc, B, pal.secondary, pal.background, pal.accent);
  const ink = pal.ink(B), pop = pal.pop(B);
  const kind = look.pattern ?? 'stripes';
  const pcol = bestOn([A], [B, pal.neutral, pal.accent]);
  const scale = pc.look.patternScale * clamp(Math.min(pc.decor.w, pc.decor.h) / 260, 0.5, 8);
  pc.background = B;
  const badgeCol = bestOn([A, B], [pal.neutral, pal.background, B, pal.accent]);
  const block = (b: Box) => {
    shape(pc, 'rect', b, A, { name: 'Product stage' });
    pattern(pc, b, kind, pcol, pal.accent, kind === 'confetti' ? 0.75 : 0.85, scale, { name: 'Block pattern' });
  };
  const badge = (cx: number, cy: number, d: number) => logo(pc, 'badge', { x: cx - d / 2, y: cy - d / 2, w: d, h: d }, badgeCol, pal.pop(badgeCol), { name: 'Stage mark', finish: look.foil ?? 'none' });
  if (pc.shape === 'strip') return strip(pc, { ground: B, ink, pop, headline: `${copy.claim}.`, cta: 'Shop now', block: A });
  const L = pc.live, D = pc.decor, b0 = pc.bleed;
  if (pc.shape === 'sky' || pc.vertical) {
    const f = pc.shape === 'square' ? 0.46 : pc.shape === 'portrait' ? 0.48 : pc.shape === 'sky' ? 0.4 : 0.5;
    const split = Math.round(D.y + D.h * f);
    block({ x: -b0, y: -b0, w: pc.W + 2 * b0, h: split + b0 });
    const vis = { x: L.x, y: Math.max(pc.clear.y, 0), w: L.w, h: split - Math.max(pc.clear.y, 0) };
    const d = Math.min(vis.w * 0.62, vis.h * 0.74);
    badge(pc.W / 2, vis.y + vis.h / 2, d);
    const box = { x: L.x, y: split + pc.m * (pc.tiny ? 0.8 : 1.1), w: L.w, h: bottom(L) - split - pc.m * (pc.tiny ? 0.8 : 1.1) };
    const sk = pc.shape === 'sky';
    stack(pc, box, pc.tiny ? [
      headline(pc, `${copy.claim}.`, ink, L.w * (sk ? 0.18 : 0.12), sk ? 5 : 2),
      gap(pc.small),
      { kind: 'button', label: 'Shop now', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 },
    ] : [
      eyebrow(pc, pc.kit.name, pop),
      gap(pc.small * 0.8),
      headline(pc, `${copy.claim}.`, ink, L.w * 0.13, 3),
      gap(pc.small * 1.1),
      sub(pc, firstSentence(copy.blurb), ink, 3),
      gap(pc.small * 1.4),
      footer(pc, copy.web, ink),
    ], { anchor: pc.shape === 'square' && !pc.tiny ? 'bottom' : pc.tiny || sk ? 'middle' : 'top', align: sk ? 'center' : 'left' });
    return;
  }
  const wide = pc.shape === 'wide';
  const split = Math.round(Math.max(L.x + L.w * (wide ? 0.6 : 0.56), D.x + D.w * (wide ? 0.62 : 0.58)));
  const visR = Math.min(right(pc.clear), pc.W);
  block({ x: split, y: -b0, w: pc.W - split + b0, h: pc.H + 2 * b0 });
  const vis = { x: split, y: D.y, w: Math.max(0, visR - split), h: D.h };
  const d = Math.min(vis.w * 0.7, vis.h * 0.72);
  if (d > pc.small * 3) badge(vis.x + vis.w / 2, vis.y + vis.h / 2, d);
  const box = { x: L.x, y: L.y, w: split - pc.m - L.x, h: L.h };
  stack(pc, box, pc.tiny ? [
    headline(pc, `${copy.claim}.`, ink, box.w * 0.14, 3),
    gap(pc.small),
    { kind: 'button', label: 'Shop now', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 },
  ] : [
    eyebrow(pc, pc.kit.name, pop),
    gap(pc.small * 0.8),
    headline(pc, `${copy.claim}.`, ink, Math.min(box.w * 0.11, L.h * (wide ? 0.3 : 0.2)), wide ? 2 : 3),
    gap(pc.small * 1.1),
    sub(pc, firstSentence(copy.blurb), ink, wide ? 2 : 3, 2),
    gap(pc.small * 1.2),
    footer(pc, copy.web, ink),
  ], { anchor: 'middle' });
};

/** A typographic pull quote between hairlines; a quiet stage beside it on wide formats. */
export const editorial: Family = (pc) => {
  const { pal, look, copy, kit } = pc;
  const luxe = isDark(pal.primary) && !!look.foil;
  const G = luxe ? pal.primary : pal.background;
  const ink = pal.ink(G), pop = pal.pop(G);
  pc.background = G;
  const qWeight = isSerif(pc.head) ? 400 : Math.max(500, pc.headWeight - 200);
  const quote = firstSentence(copy.blurb);
  const hair = Math.max(1, pc.small * 0.07);
  const SC = apart(pc, G, pal.secondary, pal.primary, pal.accent);
  if (pc.shape === 'strip') return strip(pc, { ground: G, ink, pop, headline: copy.claim, eyebrow: copy.descriptor });
  if (pc.shape === 'sky') return sky(pc, { ground: G, ink, pop, headline: copy.claim, eyebrow: kit.name, sub: pc.tiny ? undefined : quote, cta: 'Learn more' });
  const L = pc.live;
  const quoteItems = (size: number, lines: number): StackItem[] => [
    { kind: 'text', name: 'Quote mark', text: '“', font: pc.head, weight: qWeight, size: size * 2.6, lead: size * 2.6, maxLines: 1, color: pop, drop: 4, optical: false },
    gap(-size * 1.15),
    { kind: 'text', name: 'Quote', text: quote, font: pc.head, weight: qWeight, size, min: pc.min * 1.2, lead: size * 1.12, maxLines: lines, color: ink, flex: true, tracking: isSerif(pc.head) ? -6 : -10, caps: false },
    gap(pc.small * 1.4),
    { kind: 'text', name: 'Claim', text: copy.claim, font: pc.bodyFont, weight: 600, size: pc.small, lead: pc.small * 1.3, maxLines: 2, color: pop, caps: true, tracking: 150, drop: 2 },
  ];
  const head = (box: Box) => {
    const h = pc.small * 1.3;
    const dot = pc.small * 0.5;
    shape(pc, 'rect', { x: box.x, y: box.y + (h - dot) / 2 - pc.small * 0.08, w: dot, h: dot }, pop, { name: 'Bullet' });
    label(pc, kit.name, { x: box.x + dot * 2, y: box.y, w: box.w * 0.5, h }, { name: 'Masthead', font: pc.bodyFont, weight: 700, size: pc.small, color: ink, caps: true, tracking: 180 });
    label(pc, copy.descriptor, { x: box.x + box.w * 0.45, y: box.y, w: box.w * 0.55, h }, { name: 'Section', font: pc.bodyFont, weight: 500, size: pc.small, color: ink, caps: true, tracking: 120, align: 'right', opacity: 0.75 });
    shape(pc, 'rect', { x: box.x, y: box.y + h + pc.small * 0.9, w: box.w, h: hair }, ink, { name: 'Hairline', opacity: 0.55 });
    return box.y + h + pc.small * 0.9 + hair;
  };
  const foot = (box: Box) => {
    const lh = pc.small * 1.9;
    const y = bottom(box) - lh;
    shape(pc, 'rect', { x: box.x, y: y - pc.small * 1.1 - hair, w: box.w, h: hair }, ink, { name: 'Hairline', opacity: 0.55 });
    logoIn(pc, 'lockup', { x: box.x, y, w: box.w * 0.55, h: lh }, lh, 'left', ink, pop);
    label(pc, copy.web, { x: box.x + box.w * 0.5, y, w: box.w * 0.5, h: lh }, { name: 'Web', font: pc.bodyFont, weight: 600, size: pc.small, color: ink, align: 'right', tracking: 30 });
    return y - pc.small * 1.1 - hair;
  };
  if (pc.tiny && pc.vertical) {
    // Small ads: the claim, the logo, a button.
    stack(pc, L, [
      { kind: 'logo', variant: 'lockup', h: pc.small * 2, color: ink, color2: pop },
      gap(pc.small * 1.2),
      ...quoteItems(L.w * 0.11, pc.shape === 'square' ? 4 : 9).slice(2, 3),
      gap(pc.small),
      { kind: 'button', label: 'Learn more', size: pc.small, fill: pop, ink: pal.ink(pop), font: pc.bodyFont, weight: 700 },
    ], { anchor: 'middle' });
    return;
  }
  if (pc.vertical) {
    const t = head(L);
    const b = foot(L);
    const box = { x: L.x, y: t + pc.m * 0.9, w: L.w, h: b - t - pc.m * 1.8 };
    stack(pc, box, quoteItems(L.w * 0.1, pc.shape === 'square' ? 6 : 8), { anchor: 'middle' });
    return;
  }
  const wide = pc.shape === 'wide';
  if (wide) {
    // Covers and banners: the quote beside a stage, the logo above.
    const stW = Math.min(pc.decor.h * 0.9, L.w * 0.3);
    const stX = right(L) - stW;
    stage(pc, 'arch', { x: stX, y: pc.decor.y + pc.decor.h * 0.16, w: stW, h: Math.max(pc.H, bottom(pc.decor)) + pc.bleed - (pc.decor.y + pc.decor.h * 0.16) }, SC, pal.pop(SC), 0.5);
    stack(pc, { x: L.x, y: L.y, w: stX - pc.m - L.x, h: L.h }, [
      { kind: 'logo', variant: 'lockup', h: clamp(L.h * 0.15, pc.small * 1.3, pc.small * 2.1), color: ink, color2: pop, drop: 5 },
      gap(L.h * 0.09),
      ...quoteItems(Math.min(L.h * 0.16, (stX - L.x) * 0.06), 3).slice(2),
    ], { anchor: 'middle' });
    return;
  }
  const t = head(L);
  const b = foot(L);
  const mid = { x: L.x, y: t + pc.m * 0.7, w: L.w, h: b - t - pc.m * 1.4 };
  const stW = Math.min(mid.h * 0.78, mid.w * 0.34);
  stage(pc, 'block', { x: right(mid) - stW, y: mid.y, w: stW, h: mid.h }, SC, pal.pop(SC), 0.5);
  stack(pc, { ...mid, w: mid.w - stW - pc.m }, quoteItems(Math.min(mid.h * 0.17, (mid.w - stW) * 0.075), 4), { anchor: 'middle' });
};

/** An offer with a "Shop now" button and a stage for the product. */
export const cta: Family = (pc) => {
  const { pal, copy } = pc;
  const G = pal.primary;
  const ink = pal.ink(G), pop = pal.pop(G);
  const SC = apart(pc, G, pal.secondary, pal.background, pal.accent);
  const btnFill = bestOn([G], [pal.accent, pal.secondary, pal.background, '#ffffff']);
  const btnInk = pal.ink(btnFill);
  pc.background = G;
  texture(pc, G, ink, 0.55);
  const under = pc.els.length;
  const kind: StageKind = stageKind(pc) === 'disc' ? 'disc' : 'arch';
  const head = `Meet ${pc.name}`;
  const eb = `New · ${copy.descriptor}`;
  if (pc.shape === 'strip') return strip(pc, { ground: G, ink, pop, headline: head, cta: ctaLabel(pc), block: SC });
  if (pc.shape === 'sky') return sky(pc, { ground: G, ink, pop: btnFill, headline: head, eyebrow: 'New', cta: ctaLabel(pc), stage: { kind, fill: SC, mark: pal.pop(SC) } });
  const L = pc.live, D = pc.decor;
  const btn = (size = pc.small * 1.05): StackItem => ({ kind: 'button', label: ctaLabel(pc), size, fill: btnFill, ink: btnInk, font: pc.bodyFont, weight: 700, after: pc.print || pc.tiny ? undefined : { text: copy.web, color: ink } });
  const items = (hs: number, lines: number): StackItem[] => pc.tiny ? [
    headline(pc, head, ink, hs, lines),
    gap(pc.small * 1.1),
    btn(pc.small),
  ] : [
    eyebrow(pc, eb, pop),
    gap(pc.small * 0.8),
    headline(pc, head, ink, hs, lines),
    gap(pc.small * 1.1),
    sub(pc, `${copy.claim}. ${firstSentence(copy.blurb)}`, ink, 3),
    gap(pc.small * 1.8),
    btn(),
  ];
  const logoH = pc.small * 2.2;
  if (pc.vertical) {
    logoIn(pc, 'lockup', { x: L.x, y: L.y, w: L.w * 0.6, h: logoH }, logoH, 'left', ink, pop);
    const top = L.y + logoH + pc.m;
    if (pc.shape === 'square') {
      // The headline across the width; the subhead and button in a column beside a stage that
      // rises from the bottom-right corner.
      const colW = L.w * (pc.tiny ? 0.52 : 0.56);
      const list = items(L.w * 0.13, 3).map((it) => (it.kind === 'text' && it.name === 'Subhead' ? { ...it, w: colW } : it.kind === 'button' ? { ...it, w: colW } : it));
      const res = stack(pc, { x: L.x, y: top, w: L.w, h: bottom(L) - top }, list, { anchor: 'bottom' });
      const hb = res.boxes.Headline;
      const st = hb ? hb.y + hb.h + pc.m * 0.8 : pc.H * 0.5;
      const x = L.x + colW + pc.m * 0.7;
      const b = kind === 'disc'
        ? (() => { const d = Math.max(pc.W - x, pc.H - st) * 1.08; return { x, y: st, w: d, h: d }; })()
        : { x, y: st, w: Math.max(10, right(L) - x), h: pc.H + pc.bleed - st };
      // The stage goes under the copy in the stacking order.
      const at = pc.els.length;
      stage(pc, kind, b, SC, pal.pop(SC));
      pc.els.splice(under, 0, ...pc.els.splice(at));
      return;
    }
    // Taller: copy above, stage below.
    const res = stack(pc, { x: L.x, y: top, w: L.w, h: (bottom(L) - top) * 0.6 }, items(L.w * 0.16, 3), { anchor: 'top' });
    const st = res.y + res.h + pc.m;
    const room = Math.max(bottom(pc.clear), bottom(L)) - st;
    if (room > pc.W * 0.2) {
      const w = kind === 'disc' ? Math.min(L.w * 0.92, room * 1.15) : Math.min(L.w * 0.72, room * 0.95);
      const b = kind === 'disc' ? { x: (pc.W - w) / 2, y: st, w, h: w } : { x: (pc.W - w) / 2, y: st, w, h: pc.H + pc.bleed - st };
      stage(pc, kind, b, SC, pal.pop(SC));
    }
    return;
  }
  const wide = pc.shape === 'wide';
  const colW = L.w * (wide ? 0.6 : 0.56);
  const w = Math.min(D.h * (wide ? 0.62 : 0.58), L.w - colW - pc.m);
  const y = D.y + D.h * 0.2;
  const b = kind === 'disc' ? { x: right(L) - w, y: D.y + (D.h - w) / 2 + w * 0.18, w, h: w } : { x: right(L) - w, y, w, h: Math.max(pc.H, bottom(D)) + pc.bleed - y };
  stage(pc, kind, b, SC, pal.pop(SC));
  const cw = Math.min(colW, b.x - pc.m - L.x);
  if (wide) {
    const list = items(Math.min(cw * 0.11, L.h * 0.26), 2).filter((it) => it.kind !== 'text' || it.name !== 'Subhead');
    stack(pc, { x: L.x, y: L.y, w: cw, h: L.h }, [{ kind: 'logo', variant: 'lockup', h: clamp(L.h * 0.15, pc.small * 1.3, pc.small * 2.1), color: ink, color2: pop, drop: 5 }, gap(L.h * 0.08), ...list], { anchor: 'middle' });
    return;
  }
  logoIn(pc, 'lockup', { x: L.x, y: L.y, w: cw, h: logoH }, logoH, 'left', ink, pop);
  const top = L.y + logoH + pc.m * 0.6;
  stack(pc, { x: L.x, y: top, w: cw, h: bottom(L) - top }, items(Math.min(cw * 0.11, L.h * 0.17), 3), { anchor: 'middle' });
};

export const FAMILIES: { id: string; label: string; run: Family }[] = [
  { id: 'statement', label: 'Statement', run: statement },
  { id: 'hero', label: 'Product hero', run: productHero },
  { id: 'block', label: 'Colour block', run: colourBlock },
  { id: 'editorial', label: 'Editorial', run: editorial },
  { id: 'cta', label: 'Call to action', run: cta },
];
