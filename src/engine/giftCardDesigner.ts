/**
 * Starter designs for gift, loyalty and membership cards.
 *
 * Fronts (the variants cycle three schemes): the brand colour with its pattern and the logo, a
 * colour block beside the light ground, or the dark ground (the logo in the look's foil, if any). The
 * card's kind sits small in a corner ("Gift card", "Loyalty card", "Member").
 *
 * Backs follow the kind. A gift card carries its number, a scratch-off PIN panel, a barcode for
 * the till and the small print; a loyalty card a grid of stamps whose last circle is the reward; a
 * membership card the member's name, number and year, and a QR code to the website. Everything
 * on the back stays clear of the magnetic stripe when there is one.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { giftCardGeometry } from '../products/giftcard';
import { makeBarcode } from '../model/factory';
import { mm } from '../model/units';
import { makeCanvas, logoIn, qrCode, shape, text, texture, contrast, type Box, type PC } from './promo/kit';

const KRAFT = /^#b58c5c$/i;

export function designGiftCard(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = giftCardGeometry(optionsOf(product));
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: mm(3.5) });
  const kraft = KRAFT.test(g.material.color);
  if (surface.id === 'front') return front(pc, g, kraft);
  if (g.kind === 'loyalty') return loyaltyBack(pc, g, kraft);
  if (g.kind === 'membership') return memberBack(pc, g, kraft);
  return giftBack(pc, g, kraft);
}

type G = ReturnType<typeof giftCardGeometry>;

const KIND_LABEL: Record<string, string> = { gift: 'Gift card', loyalty: 'Loyalty card', membership: 'Member' };

/** The colour on a ground that reads, preferring the brand's primary. */
const brandInk = (pc: PC, ground: string) => (contrast(pc.pal.primary, ground) > 3 ? pc.pal.primary : pc.pal.ink(ground));

function front(pc: PC, g: G, kraft: boolean): SurfaceArt {
  const { pal, W, H, m } = pc;
  const scheme = pc.variant % 3;
  const label = KIND_LABEL[g.kind] ?? 'Gift card';
  const small = 6.2;
  const full: Box = { x: -pc.bleed, y: -pc.bleed, w: W + 2 * pc.bleed, h: H + 2 * pc.bleed };
  // The logo with room around it: about three-quarters of the card's width at most.
  const lw = (W - 2 * m) * (g.portrait ? 0.78 : 0.74);
  const logoBox: Box = { x: (W - lw) / 2, y: m, w: lw, h: H - 2 * m - small * 2.4 };
  const logoH = g.portrait ? H * 0.3 : H * 0.22;
  const tag = (ground: string, align: 'left' | 'right' = 'left') => text(pc, label, { x: m, y: H - m - small * 1.3, w: W - 2 * m, h: small * 1.4 }, {
    name: 'Kind', font: pc.bodyFont, weight: 600, size: small, lead: small * 1.2, color: pc.pal.ink(ground), align, caps: true, tracking: 160, autoFit: false,
  });

  // Kraft board: no printed ground, the logo in the brand's colour (or the ink) on the board.
  if (kraft) {
    const ink = brandInk(pc, g.material.color);
    logoIn(pc, g.portrait ? 'stacked' : 'lockup', logoBox, logoH, 'center', ink, pal.pop(g.material.color));
    tag(g.material.color);
    return { elements: pc.els, background: null };
  }

  if (scheme === 1) {
    // A colour block on the light ground: the logo on the block, the kind and claim beside it.
    const light = pal.background;
    pc.background = light;
    const block: Box = g.portrait ? { x: full.x, y: full.y, w: full.w, h: pc.bleed + H * 0.58 } : { x: full.x, y: full.y, w: pc.bleed + W * 0.46, h: full.h };
    shape(pc, 'rect', block, pal.primary, { name: 'Colour block', locked: true });
    texture(pc, pal.primary, pal.ink(pal.primary), 0.8, block);
    const lb: Box = g.portrait ? { x: W * 0.16, y: m, w: W * 0.68, h: H * 0.58 - 2 * m } : { x: m, y: m, w: W * 0.46 - 2 * m, h: H - 2 * m };
    logoIn(pc, 'stacked', lb, Math.min(lb.h * 0.6, lb.w * 0.7), 'center', pal.ink(pal.primary), pal.pop(pal.primary));
    const side: Box = g.portrait ? { x: m, y: H * 0.58 + m, w: W - 2 * m, h: H * 0.42 - 2 * m } : { x: W * 0.46 + m, y: m, w: W * 0.54 - 2 * m, h: H - 2 * m };
    const ink = brandInk(pc, light);
    text(pc, label, { x: side.x, y: side.y, w: side.w, h: 9 }, { name: 'Kind', font: pc.bodyFont, weight: 600, size: small, lead: small * 1.2, color: ink, caps: true, tracking: 160, autoFit: false });
    const cs = g.portrait ? 10.5 : 11.5;
    text(pc, pc.copy.claim, { x: side.x, y: side.y + side.h * 0.3, w: side.w, h: side.h * 0.7 }, {
      name: 'Claim', font: pc.head, weight: pc.headWeight, size: cs, lead: cs * 1.08, color: pal.ink(light), valign: 'bottom', caps: pc.caps, tracking: pc.caps ? 40 : -10,
    });
    return { elements: pc.els, background: light };
  }

  // The brand colour with its pattern (0), or the dark ground with the logo in foil (2).
  const ground = scheme === 0 ? pal.primary : pal.neutral;
  pc.background = ground;
  if (scheme === 0) texture(pc, ground, pal.ink(ground), 1);
  logoIn(pc, g.portrait ? 'stacked' : 'lockup', logoBox, logoH, 'center', pal.ink(ground), pal.pop(ground));
  tag(ground);
  text(pc, pc.copy.web, { x: m, y: H - m - small * 1.3, w: W - 2 * m, h: small * 1.4 }, {
    name: 'Website', font: pc.bodyFont, weight: 500, size: small * 0.95, lead: small * 1.2, color: pal.ink(ground), align: 'right', tracking: 40, autoFit: false, opacity: 0.85,
  });
  return { elements: pc.els, background: ground };
}

/** The back's ground: the brand's light colour, or the board itself. */
function backGround(pc: PC, g: G, kraft: boolean): string {
  const ground = kraft ? g.material.color : g.material.value === 'black' ? pc.pal.neutral : pc.pal.background;
  pc.background = kraft ? null : ground;
  return ground;
}

/** The area of the back that is clear of the stripe. */
function backArea(pc: PC, g: G): Box {
  const top = g.stripe ? g.stripeTop + g.stripeH + mm(2.5) : pc.m;
  return { x: pc.m, y: top, w: pc.W - 2 * pc.m, h: pc.H - pc.m - top };
}

function giftBack(pc: PC, g: G, kraft: boolean): SurfaceArt {
  const ground = backGround(pc, g, kraft);
  const ink = pc.pal.ink(ground);
  const a = backArea(pc, g);
  const fs = 5.2;
  const narrow = a.w < mm(60);
  // Top row: the logo (when the stripe leaves room) and the website.
  let y = a.y;
  if (!g.stripe) {
    logoIn(pc, 'lockup', { x: a.x, y, w: a.w * 0.5, h: mm(6) }, mm(5), 'left', brandInk(pc, ground), pc.pal.pop(ground));
    text(pc, pc.copy.web, { x: a.x + a.w * 0.5, y: y + mm(1.5), w: a.w * 0.5, h: 8 }, { name: 'Website', font: pc.bodyFont, weight: 600, size: 6, lead: 7.5, color: ink, align: 'right', tracking: 40, autoFit: false });
    y += mm(9);
  }
  // The card number, and a scratch panel for the PIN beside it.
  text(pc, 'Card number', { x: a.x, y, w: a.w * 0.6, h: 7 }, { name: 'Number label', font: pc.bodyFont, weight: 600, size: 4.8, lead: 6, color: ink, caps: true, tracking: 140, autoFit: false, opacity: 0.7 });
  text(pc, '6280 0142 5550 1234', { x: a.x, y: y + 6.5, w: narrow ? a.w : a.w * 0.64, h: 12 }, { name: 'Card number', font: pc.bodyFont, weight: 500, size: 9, lead: 11, color: ink, tracking: 90, autoFit: true });
  const pin: Box = narrow ? { x: a.x, y: y + 6.5 + 12 + mm(3), w: mm(22), h: mm(6.5) } : { x: a.x + a.w - mm(22), y: y + 1, w: mm(22), h: mm(6.5) };
  shape(pc, 'pill', pin, '#c9cbcf', { name: 'PIN scratch panel' });
  text(pc, 'Scratch for PIN', { x: pin.x, y: pin.y + pin.h / 2 - 3.6, w: pin.w, h: 8 }, { name: 'PIN label', font: pc.bodyFont, weight: 600, size: 5, lead: 6, color: '#4a4c52', align: 'center', caps: true, tracking: 100, autoFit: false });
  // The small print, with the barcode for the till beside it.
  const bcW = mm(26), bcH = mm(g.stripe ? 10.5 : 12.5);
  const bc: Box = { x: narrow ? a.x + (a.w - bcW) / 2 : a.x + a.w - bcW, y: a.y + a.h - bcH, w: bcW, h: bcH };
  pc.els.push(makeBarcode({ name: 'Barcode', x: bc.x, y: bc.y, w: bc.w, h: bc.h, background: '#ffffff', color: '#000000' }));
  const terms = `Spend in store or at ${pc.copy.web}. Check your balance online. Valid for three years from purchase; not exchangeable for cash.`;
  const tb: Box = narrow ? { x: a.x, y: bc.y - mm(3) - fs * 1.3 * 5, w: a.w, h: fs * 1.3 * 5 } : { x: a.x, y: bc.y, w: a.w - bcW - mm(4), h: bcH };
  text(pc, terms, tb, { name: 'Terms', font: pc.bodyFont, weight: 400, size: fs, lead: fs * 1.3, color: ink, valign: 'bottom', autoFit: true, align: narrow ? 'center' : 'left' });
  return { elements: pc.els, background: kraft ? null : ground };
}

/** Rows and columns of a stamp grid that best fill a box. */
function grid(n: number, w: number, h: number): { cols: number; rows: number; d: number } {
  let best = { cols: n, rows: 1, d: 0 };
  for (let rows = 1; rows <= n; rows++) {
    if (n % rows) continue;
    const cols = n / rows;
    const d = Math.min(w / (cols + (cols - 1) * 0.28), h / (rows + (rows - 1) * 0.28));
    if (d > best.d) best = { cols, rows, d };
  }
  return best;
}

function loyaltyBack(pc: PC, g: G, kraft: boolean): SurfaceArt {
  const ground = backGround(pc, g, kraft);
  const ink = pc.pal.ink(ground);
  const accent = brandInk(pc, ground);
  const a = backArea(pc, g);
  const n = g.stamps;
  // Header: the offer, the mark beside it.
  const hs = 8.6;
  text(pc, `Collect ${n - 1} stamps. The ${ordinal(n)} is on us.`, { x: a.x, y: a.y, w: a.w - mm(9), h: hs * 2.3 }, {
    name: 'Offer', font: pc.head, weight: pc.headWeight, size: hs, lead: hs * 1.1, color: ink, caps: pc.caps, tracking: pc.caps ? 30 : -5,
  });
  logoIn(pc, 'mark', { x: a.x + a.w - mm(7), y: a.y, w: mm(7), h: mm(7) }, mm(7), 'right', accent, pc.pal.pop(ground));
  // The stamps: dashed circles, the last one filled with the reward.
  const narrow = a.w < mm(60);
  const foot = narrow ? 17 : 8;
  const gb: Box = { x: a.x, y: a.y + hs * 2.5, w: a.w, h: a.h - hs * 2.5 - foot - mm(1.5) };
  const { cols, rows, d } = grid(n, gb.w, gb.h);
  const gap = d * 0.28;
  const gw = cols * d + (cols - 1) * gap, gh = rows * d + (rows - 1) * gap;
  const x0 = gb.x + (gb.w - gw) / 2, y0 = gb.y + (gb.h - gh) / 2;
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const b: Box = { x: x0 + c * (d + gap), y: y0 + r * (d + gap), w: d, h: d };
    const last = i === n - 1;
    shape(pc, 'ellipse', b, last ? accent : null, { name: last ? 'Reward' : `Stamp ${i + 1}`, stroke: last ? null : ink, strokeWidth: 0.6, dash: last ? [] : [1.6, 1.6], opacity: last ? 1 : 0.55 });
    if (last) {
      const rs = Math.min(7.5, d * 0.22);
      text(pc, 'Free', { x: b.x + d * 0.1, y: b.y + d / 2 - rs * 0.62, w: d * 0.8, h: rs * 1.3 }, { name: 'Reward label', font: pc.head, weight: pc.headWeight, size: rs, lead: rs * 1.1, color: pc.pal.ink(accent), align: 'center', caps: true, tracking: 40, autoFit: true });
    }
  }
  // Footer: a line for the name, and the website.
  const fy = a.y + a.h - foot;
  const row = 8;
  text(pc, 'Name', { x: a.x, y: fy, w: mm(10), h: row }, { name: 'Name label', font: pc.bodyFont, weight: 600, size: 5, lead: 6, color: ink, caps: true, tracking: 120, valign: 'bottom', autoFit: false });
  shape(pc, 'rect', { x: a.x + mm(9), y: fy + row - 1.2, w: narrow ? a.w - mm(9) : a.w * 0.46, h: 0.5 }, ink, { name: 'Name line', opacity: 0.6 });
  const web: Box = narrow ? { x: a.x, y: fy + row + 1, w: a.w, h: row } : { x: a.x + a.w * 0.5, y: fy, w: a.w * 0.5, h: row };
  text(pc, pc.copy.web, web, { name: 'Website', font: pc.bodyFont, weight: 600, size: 5.4, lead: 6.5, color: ink, align: narrow ? 'center' : 'right', tracking: 40, valign: 'bottom', autoFit: true });
  return { elements: pc.els, background: kraft ? null : ground };
}

function memberBack(pc: PC, g: G, kraft: boolean): SurfaceArt {
  const ground = backGround(pc, g, kraft);
  const ink = pc.pal.ink(ground);
  const a = backArea(pc, g);
  const narrow = a.w < mm(60);
  const q = Math.min(mm(19), a.h);
  // The QR code to the website at the bottom right (bottom left on a portrait card, under the details).
  qrCode(pc, narrow ? a.x : a.x + a.w - q, a.y + a.h - q, q, kraft ? null : ground);
  const lw = narrow ? a.w : a.w - q - mm(4);
  if (!g.stripe) logoIn(pc, 'lockup', { x: a.x, y: a.y, w: lw, h: mm(6) }, mm(5), 'left', brandInk(pc, ground), pc.pal.pop(ground));
  // The member's number and year side by side along the bottom, their name above.
  const fs = 5.4;
  const fieldsH = fs * 1.2 + fs * 1.5;
  const fy = (narrow ? a.y + a.h - q - mm(4) : a.y + a.h) - fieldsH;
  const field = (label: string, value: string, x: number, w: number) => {
    text(pc, label, { x, y: fy, w, h: fs * 1.3 }, { name: `${label} label`, font: pc.bodyFont, weight: 600, size: fs * 0.85, lead: fs, color: ink, caps: true, tracking: 140, autoFit: false, opacity: 0.7 });
    text(pc, value, { x, y: fy + fs * 1.2, w, h: fs * 1.5 }, { name: label, font: pc.bodyFont, weight: 500, size: fs * 1.15, lead: fs * 1.4, color: ink, tracking: 60, autoFit: true });
  };
  field('Member no.', '0042 1187', a.x, lw * 0.55);
  field('Member since', String(new Date().getFullYear()), a.x + lw * 0.55, lw * 0.45);
  const ns = narrow ? 9 : 10;
  text(pc, 'Member name', { x: a.x, y: fy - mm(2) - ns * 1.3, w: lw, h: ns * 1.3 }, { name: 'Member name', font: pc.head, weight: pc.headWeight, size: ns, lead: ns * 1.15, color: ink, autoFit: true, valign: 'bottom' });
  return { elements: pc.els, background: kraft ? null : ground };
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
