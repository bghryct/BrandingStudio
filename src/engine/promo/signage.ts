/**
 * Print promotion that needs layouts of its own: roll-up banners (key messages high, the logo at
 * the top, the base cassette's 100 mm left clear) and flyer backs (story, range, contact, web).
 * Posters and flyer fronts use the promo families at print sizes.
 */
import type { StackItem, PC, Box } from './kit';
import { bestOn, contrast, firstSentence, isDark, isSerif, logo, logoIn, pattern, qrCode, shape, stack, texture } from './kit';
import { mm } from '../../model/units';

const gap = (h: number): StackItem => ({ kind: 'gap', h });

function headlineItem(pc: PC, s: string, color: string, size: number, maxLines: number, extra: Partial<Extract<StackItem, { kind: 'text' }>> = {}): StackItem {
  return {
    kind: 'text', name: 'Headline', text: s, font: pc.head, weight: pc.headWeight, size, min: pc.min * 2, lead: size * (pc.caps ? 0.98 : 1.04), maxLines, color,
    caps: pc.caps, tracking: pc.caps ? 25 : isSerif(pc.head) ? -8 : -14, flex: true, balance: true, ...extra,
  };
}

const eyebrowItem = (pc: PC, s: string, color: string, drop = 3): StackItem =>
  ({ kind: 'text', name: 'Eyebrow', text: s, font: pc.bodyFont, weight: 600, size: pc.small, lead: pc.small * 1.3, maxLines: 2, color, caps: true, tracking: 150, drop });

const bodyItem = (pc: PC, name: string, s: string, color: string, maxLines: number, drop = 2, size = pc.body): StackItem =>
  ({ kind: 'text', name, text: s, font: pc.bodyFont, weight: 400, size, lead: size * 1.4, maxLines, color, drop });

/* -------------------------------------------------------------------------- */
/* Roll-up banner                                                              */
/* -------------------------------------------------------------------------- */

/**
 * @param visibleH height of the banner above the cassette
 * @param keyH height from the top that stays at eye level (above 800 mm from the floor)
 */
export function rollup(pc: PC, visibleH: number, keyH: number) {
  const { pal, look, kit, copy } = pc;
  const W = pc.W, b0 = pc.bleed;
  const L = pc.live;
  const kind = pc.variant % 3;
  const lowTop = keyH;
  const low: Box = { x: 0, y: lowTop, w: W, h: visibleH - lowTop };
  const ground = kind === 0 ? pal.role(look.ground, pal.primary) : kind === 1 ? (look.foil && isDark(pal.primary) ? pal.primary : pal.background) : pal.primary;
  const ink = pal.ink(ground), pop = pal.pop(ground);
  pc.background = ground;
  texture(pc, ground, ink, kind === 2 ? 0.5 : 0.8);
  // Logo high, centred.
  const logoH = L.w * (kit.logo.mark === 'none' ? 0.2 : 0.3);
  const lg = logoIn(pc, 'stacked', { x: L.x, y: L.y, w: L.w, h: logoH }, logoH, 'center', ink, pop);
  const top = lg.y + lg.h + mm(90);
  const key: Box = { x: L.x, y: top, w: L.w, h: keyH - mm(60) - top };
  if (kind === 0) {
    const res = stack(pc, key, [
      eyebrowItem(pc, copy.descriptor, ink),
      gap(pc.small * 1.2),
      headlineItem(pc, kit.tagline, ink, L.w * 0.15, 4),
      gap(pc.small * 1.6),
      { kind: 'rule', w: pc.small * 4, t: pc.small * 0.16, color: pop, drop: 1 },
      gap(pc.small * 1.6),
      bodyItem(pc, 'Claim', copy.claim, ink, 2, 1, pc.body * 1.2),
      gap(pc.small * 2),
      { kind: 'text', name: 'Web', text: copy.web, font: pc.bodyFont, weight: 700, size: pc.body * 1.1, lead: pc.body * 1.4, maxLines: 1, color: ink, tracking: 30, drop: 1 },
    ], { align: 'center', anchor: 'top' });
    // The mark, cropped by the sides, under the copy (not in the cassette).
    const free = res.y + res.h + mm(80);
    const ms = Math.min(W * 0.95, visibleH - mm(30) - free);
    if (ms > W * 0.3) logo(pc, 'mark', { x: W - ms * 0.78, y: visibleH - mm(30) - ms, w: ms, h: ms }, pop, pop, { name: 'Brand mark' });
    return;
  }
  if (kind === 1) {
    const SC = contrast(pal.primary, ground) >= 1.35 ? pal.primary : pal.secondary;
    stack(pc, key, [
      eyebrowItem(pc, 'New', pop),
      gap(pc.small),
      headlineItem(pc, pc.name, ink, L.w * 0.16, 3),
      gap(pc.small * 1.2),
      eyebrowItem(pc, copy.descriptor, ink, 2),
      gap(pc.small * 2.2),
      bodyItem(pc, 'Story', firstSentence(copy.blurb), ink, 4, 2, pc.body * 1.05),
      gap(pc.small * 2),
      { kind: 'text', name: 'Web', text: copy.web, font: pc.bodyFont, weight: 700, size: pc.body * 1.1, lead: pc.body * 1.4, maxLines: 1, color: ink, tracking: 30, drop: 1 },
    ], { align: 'center', anchor: 'top' });
    // A disc stage in the lower part, its foot kept above the cassette.
    const d = Math.min(W * 0.84, low.h * 0.86);
    const st: Box = { x: (W - d) / 2, y: visibleH - d - mm(60), w: d, h: d };
    shape(pc, 'ellipse', st, SC, { name: 'Product stage' });
    const s = d * 0.46;
    logo(pc, 'mark', { x: W / 2 - s / 2, y: st.y + (d - s) / 2, w: s, h: s }, pal.pop(SC), pal.pop(SC), { name: 'Stage mark' });
    return;
  }
  // Colour block: copy on the brand colour above, the pattern block below.
  const A = contrast(pal.secondary, ground) >= 1.35 ? pal.secondary : pal.background;
  stack(pc, key, [
    eyebrowItem(pc, kit.name, pop),
    gap(pc.small * 1.2),
    headlineItem(pc, `${copy.claim}.`, ink, L.w * 0.14, 4),
    gap(pc.small * 1.6),
    bodyItem(pc, 'Story', copy.blurb, ink, 5, 2, pc.body * 1.05),
    gap(pc.small * 2),
    { kind: 'text', name: 'Web', text: copy.web, font: pc.bodyFont, weight: 700, size: pc.body * 1.1, lead: pc.body * 1.4, maxLines: 1, color: pop, tracking: 30, drop: 1 },
  ], { align: 'left', anchor: 'top' });
  const blockTop = low.y + mm(40);
  const blk: Box = { x: -b0, y: blockTop, w: W + 2 * b0, h: pc.H + b0 - blockTop };
  shape(pc, 'rect', blk, A, { name: 'Product stage' });
  pattern(pc, blk, look.pattern ?? 'stripes', bestOn([A], [pal.primary, pal.neutral]), pal.accent, 0.85, look.patternScale * 7, { name: 'Block pattern' });
  const d = Math.min(W * 0.62, (visibleH - blockTop) * 0.7);
  const badgeCol = bestOn([A], [pal.neutral, pal.primary, pal.background]);
  logo(pc, 'badge', { x: (W - d) / 2, y: blockTop + (visibleH - blockTop - d) / 2, w: d, h: d }, badgeCol, pal.pop(badgeCol), { name: 'Stage mark' });
}

/* -------------------------------------------------------------------------- */
/* Flyer back                                                                  */
/* -------------------------------------------------------------------------- */

export function flyerBack(pc: PC) {
  const { pal, look, copy } = pc;
  const G = look.foil && isDark(pal.primary) ? pal.primary : pal.background;
  const ink = pal.ink(G), pop = pal.pop(G);
  pc.background = G;
  const L = pc.live, b0 = pc.bleed;
  const ct = copy.contact;
  // A band of the brand colour along the foot.
  const bandH = Math.max(mm(6), pc.H * 0.035);
  shape(pc, 'rect', { x: -b0, y: pc.H - bandH, w: pc.W + 2 * b0, h: bandH + b0 }, pal.primary === G ? pal.secondary : pal.primary, { name: 'Foot band' });
  const area: Box = { ...L, h: L.h - bandH };
  const bottom = (b: Box) => b.y + b.h;
  // Contact block at the bottom.
  const cs = pc.small * 1.05;
  const lines = [ct.phone, ct.email, ct.address];
  const blockH = cs * 1.45 * lines.length + pc.body * 2.2;
  const cTop = bottom(area) - blockH;
  const colW = area.w / 2;
  // A QR code to the website at the end of the contact block (at least 16 mm, so it scans from a
  // hand's length); when it stands taller than the block the hairline stops short of it.
  const qs = Math.min(colW * 0.42, Math.max(blockH, mm(16)));
  const qy = cTop + blockH - qs;
  const ruleY = cTop - pc.small * 1.4;
  shape(pc, 'rect', { x: area.x, y: ruleY, w: qy < ruleY + pc.small ? area.w - qs - pc.small * 1.2 : area.w, h: Math.max(0.5, pc.small * 0.08) }, ink, { name: 'Hairline', opacity: 0.5 });
  qrCode(pc, area.x + area.w - qs, qy, qs, G);
  stack(pc, { x: area.x, y: cTop, w: colW - pc.small, h: blockH }, [
    { kind: 'text', name: 'Contact name', text: ct.name, font: pc.head, weight: Math.max(500, pc.headWeight - 100), size: pc.body * 1.15, lead: pc.body * 1.35, maxLines: 2, color: ink, flex: true },
    gap(pc.small * 0.4),
    { kind: 'text', name: 'Contact title', text: ct.title, font: pc.bodyFont, weight: 600, size: pc.small * 0.9, lead: pc.small * 1.2, maxLines: 2, color: pop, caps: true, tracking: 120 },
    gap(pc.small * 0.9),
    { kind: 'text', name: 'Web', text: copy.web, font: pc.bodyFont, weight: 700, size: pc.body, lead: pc.body * 1.3, maxLines: 1, color: ink, flex: true },
  ], { anchor: 'top' });
  stack(pc, { x: area.x + colW, y: cTop, w: colW - qs - pc.small * 1.2, h: blockH }, [
    { kind: 'text', name: 'Contact', text: lines.join('\n'), font: pc.bodyFont, weight: 400, size: cs, lead: cs * 1.45, maxLines: 5, color: ink, flex: true },
  ], { anchor: 'top', align: 'right' });
  // Story above; the range beside a stage between the story and the contact block.
  const landscape = !pc.vertical;
  const topBox: Box = { x: area.x, y: area.y, w: area.w, h: cTop - pc.small * 2.8 - area.y };
  const SC = contrast(pal.secondary, G) >= 1.3 ? pal.secondary : pal.primary;
  const range = (b: Box) => {
    const size = Math.min(pc.body * 1.6, b.h / (copy.variants.length * 1.5 + 2));
    stack(pc, b, [
      eyebrowItem(pc, 'The range', pop, 0),
      gap(pc.small * 1.1),
      ...copy.variants.flatMap((v, i): StackItem[] => [
        ...(i ? [gap(size * 0.35)] : []),
        { kind: 'text', name: 'Range item', text: v, font: pc.head, weight: Math.max(500, pc.headWeight - 100), size, lead: size * 1.1, maxLines: 1, color: ink, flex: true, caps: pc.caps, tracking: pc.caps ? 20 : -6 },
      ]),
    ], { anchor: 'middle' });
  };
  const disc = (b: Box) => {
    const d = Math.min(b.w, b.h);
    if (d < pc.small * 6) return;
    const st = { x: b.x + (b.w - d) / 2, y: b.y + (b.h - d) / 2, w: d, h: d };
    shape(pc, 'ellipse', st, SC, { name: 'Product stage' });
    const s = d * 0.46;
    logo(pc, 'mark', { x: st.x + (d - s) / 2, y: st.y + (d - s) / 2, w: s, h: s }, pal.pop(SC), pal.pop(SC), { name: 'Stage mark' });
  };
  const logoH = pc.small * 3;
  const head: StackItem[] = [
    { kind: 'logo', variant: 'lockup', h: logoH, color: ink, color2: pop },
    gap(pc.small * 2.4),
    eyebrowItem(pc, copy.descriptor, pop, 4),
    gap(pc.small * 0.9),
    headlineItem(pc, `${copy.claim}.`, ink, area.w * (landscape ? 0.06 : 0.1), 2),
    gap(pc.small * 1.4),
    bodyItem(pc, 'Story', copy.blurb, ink, 8, 3, pc.body * 1.1),
  ];
  if (landscape) {
    const colW = topBox.w * 0.48;
    stack(pc, { ...topBox, w: colW }, head, { anchor: 'top' });
    const rx = topBox.x + topBox.w * 0.54, rw = topBox.w * 0.46;
    disc({ x: rx + rw * 0.5, y: topBox.y, w: rw * 0.5, h: topBox.h });
    range({ x: rx, y: topBox.y, w: rw * 0.5 - pc.small, h: topBox.h });
    return;
  }
  const res = stack(pc, { ...topBox, h: topBox.h * 0.62 }, head, { anchor: 'top' });
  const midTop = res.y + res.h + pc.small * 2.6;
  const mid: Box = { x: area.x, y: midTop, w: area.w, h: topBox.y + topBox.h - midTop };
  if (mid.h < pc.small * 6) return;
  if (mid.w < mid.h * 0.9) {
    // Narrow flyers (DL): the range above the stage.
    const rh = Math.min(mid.h * 0.5, pc.body * 1.6 * (copy.variants.length * 1.5 + 2));
    range({ ...mid, h: rh });
    disc({ ...mid, y: mid.y + rh + pc.small * 1.5, h: mid.h - rh - pc.small * 1.5 });
    return;
  }
  range({ ...mid, w: mid.w * 0.52 });
  disc({ x: mid.x + mid.w * 0.56, y: mid.y, w: mid.w * 0.44, h: mid.h });
}
