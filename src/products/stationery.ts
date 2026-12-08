/**
 * Stationery: business cards (EU, US, Japanese, square; optional rounded corners and painted
 * edges), a letterhead (A4 / US Letter) with fold marks and the envelope address window, wallet
 * envelopes (DL, C5, C4, US #10) with their flaps, glue and window, compliments slips, die-cut
 * stickers, swing tags with a hole and eyelet, and folded greeting cards.
 */
import type { Dieline, DielinePanel, DielineSurface, FoldLine, Opts, P2, ProductTemplate, Zone } from './types';
import { bool, num, str } from './types';
import { dim, ellipsePoly, fmtMm, fold, mm, panel, rectPoly, roundedRectPoly, zone } from './geom';

const inch = (v: number) => mm(v * 25.4);
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const CARD_SIZES = [
  { value: 'eu', label: 'EU · 85 × 55 mm', w: 85, h: 55 },
  { value: 'us', label: 'US · 3.5 × 2 in', w: 88.9, h: 50.8 },
  { value: 'jp', label: 'Japan · 91 × 55 mm', w: 91, h: 55 },
  { value: 'square', label: 'Square · 65 × 65 mm', w: 65, h: 65 },
];

export const CARD_STOCKS = [
  { value: 'white', label: 'Bright white 400 gsm', color: '#fbfbf8' },
  { value: 'cotton', label: 'Cotton 600 gsm', color: '#f4f0e6' },
  { value: 'cream', label: 'Cream laid', color: '#efe6d0' },
  { value: 'kraft', label: 'Kraft', color: '#b58c5c' },
  { value: 'black', label: 'Black duplex', color: '#19181a' },
];

export function cardGeometry(o: Opts) {
  const s = CARD_SIZES.find((x) => x.value === str(o, 'size')) ?? CARD_SIZES[0];
  const portrait = str(o, 'orientation', 'landscape') === 'portrait';
  const w = mm(portrait ? s.h : s.w), h = mm(portrait ? s.w : s.h);
  const r = str(o, 'corners', 'square') === 'round' ? mm(3.5) : 0;
  const thick = ({ standard: 0.45, thick: 0.8, duplex: 1.2 } as Record<string, number>)[str(o, 'thickness', 'thick')] ?? 0.8;
  return { size: s, w, h, r, thickness: mm(thick), us: s.value === 'us' };
}

function card(o: Opts): Dieline {
  const g = cardGeometry(o);
  const stock = CARD_STOCKS.find((x) => x.value === str(o, 'stock')) ?? CARD_STOCKS[0];
  const bleed = g.us ? mm(3.175) : mm(3);
  const face = (id: string, label: string): DielineSurface => ({
    id, label, w: g.w, h: g.h, bleed, cut: [g.r ? roundedRectPoly(0, 0, g.w, g.h, g.r) : rectPoly(0, 0, g.w, g.h)], cutKind: g.r ? 'die' : 'rect', folds: [],
    panels: [panel('card', label, 0, 0, g.w, g.h, 'face', g.us ? mm(3.175) : mm(3.5))],
    zones: [], dims: [dim(0, g.h, g.w, g.h, mm(6), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(6), fmtMm(g.h))],
    substrate: stock.color, defaultGround: null,
  });
  return {
    surfaces: [face('front', 'Front'), face('back', 'Back')],
    specs: [{ label: 'Card', value: g.size.label }, { label: 'Stock', value: stock.label }, { label: 'Bleed', value: fmtMm(bleed) }],
  };
}

export const CARD_TEMPLATE: ProductTemplate = {
  id: 'card',
  name: 'Business card',
  category: 'Stationery',
  description: 'Two-sided business card on premium stock, square or rounded corners, painted edges.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'eu', choices: CARD_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'orientation', label: 'Orientation', group: 'Size', kind: 'select', default: 'landscape', choices: [{ value: 'landscape', label: 'Landscape' }, { value: 'portrait', label: 'Portrait' }] },
    { key: 'corners', label: 'Corners', group: 'Construction', kind: 'select', default: 'square', choices: [{ value: 'square', label: 'Square' }, { value: 'round', label: 'Rounded 3.5 mm' }] },
    { key: 'thickness', label: 'Thickness', group: 'Construction', kind: 'select', default: 'thick', choices: [{ value: 'standard', label: 'Standard 0.45 mm' }, { value: 'thick', label: 'Thick 0.8 mm' }, { value: 'duplex', label: 'Duplex 1.2 mm' }] },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'cotton', choices: CARD_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'finish', label: 'Finish', group: 'Material', kind: 'select', default: 'uncoated', choices: [{ value: 'uncoated', label: 'Uncoated' }, { value: 'matte', label: 'Matte' }, { value: 'soft-touch', label: 'Soft-touch' }, { value: 'gloss', label: 'Gloss' }] },
    { key: 'edge', label: 'Painted edge', group: 'Material', kind: 'color', default: '#00000000', hint: 'Transparent = no edge paint' },
  ],
  dieline: card,
  animations: ['spin', 'hero', 'float', 'turntable'],
};

export const PAPER_SIZES = [
  { value: 'a4', label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  { value: 'letter', label: 'US Letter · 8.5 × 11 in', w: 215.9, h: 279.4 },
];

function letterhead(o: Opts): Dieline {
  const s = PAPER_SIZES.find((x) => x.value === str(o, 'size')) ?? PAPER_SIZES[0];
  const w = mm(s.w), h = mm(s.h);
  const stock = CARD_STOCKS.find((x) => x.value === str(o, 'stock')) ?? CARD_STOCKS[0];
  const a4 = s.value === 'a4';
  const marks = a4 ? [105, 210] : [93.1, 186.2];
  const zones = [
    zone('window', 'Envelope window', rectPoly(mm(20), mm(45), mm(85), mm(45))),
    ...marks.map((y) => zone('info', 'Fold mark', rectPoly(0, mm(y) - 0.5, mm(5), 1))),
    zone('info', 'Punch mark', rectPoly(0, h / 2 - 0.5, mm(8), 1)),
  ];
  return {
    surfaces: [{
      id: 'sheet', label: 'Letterhead', w, h, bleed: mm(3), cut: [rectPoly(0, 0, w, h)], cutKind: 'rect', folds: [],
      panels: [panel('sheet', 'Sheet', 0, 0, w, h, 'face', mm(15))],
      zones, dims: [dim(0, h, w, h, mm(8), fmtMm(w)), dim(w, 0, w, h, mm(8), fmtMm(h))],
      substrate: stock.color, defaultGround: null,
      notes: ['DIN 5008 address window and fold marks are shown for reference; they are not printed.'],
    }],
    specs: [{ label: 'Sheet', value: s.label }, { label: 'Stock', value: stock.label }],
  };
}

export const LETTERHEAD_TEMPLATE: ProductTemplate = {
  id: 'letterhead',
  name: 'Letterhead',
  category: 'Stationery',
  description: 'A4 or US Letter letterhead with envelope window and fold marks.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a4', choices: PAPER_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'white', choices: CARD_STOCKS.filter((s) => s.value !== 'black').map((s) => ({ value: s.value, label: s.label })) },
    { key: 'letter', label: 'Sample letter in 3D', group: 'Contents', kind: 'toggle', default: true, hint: 'A typed letter on the sheet in 3D mockups, in the brand’s body font. Never in the print file.' },
  ],
  dieline: letterhead,
  animations: ['hero', 'float', 'turntable'],
};

/* -------------------------------------------------------------------------- */
/* Shared helpers                                                              */
/* -------------------------------------------------------------------------- */

/** Round the corners of a polygon: corner i gets radius r[i] (0 = sharp), sampled as a quadratic. */
export function filletPoly(pts: P2[], r: number[], n = 8): P2[] {
  const out: P2[] = [];
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const v = pts[i], rad = r[i] ?? 0;
    if (rad <= 0.01) { out.push(v); continue; }
    const p = pts[(i - 1 + N) % N], q = pts[(i + 1) % N];
    const lp = Math.hypot(p.x - v.x, p.y - v.y) || 1, lq = Math.hypot(q.x - v.x, q.y - v.y) || 1;
    const k = Math.min(rad, lp / 2, lq / 2);
    const a = { x: v.x + ((p.x - v.x) * k) / lp, y: v.y + ((p.y - v.y) * k) / lp };
    const b = { x: v.x + ((q.x - v.x) * k) / lq, y: v.y + ((q.y - v.y) * k) / lq };
    for (let j = 0; j <= n; j++) {
      const t = j / n, u = 1 - t;
      out.push({ x: u * u * a.x + 2 * u * t * v.x + t * t * b.x, y: u * u * a.y + 2 * u * t * v.y + t * t * b.y });
    }
  }
  return out;
}

/** Points every `step` along a polyline (closed: back to the first point). */
function densify(poly: P2[], step: number, closed = false): P2[] {
  const out: P2[] = [];
  const n = closed ? poly.length : poly.length - 1;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let j = 0; j < k; j++) out.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  }
  if (!closed && poly.length) out.push(poly[poly.length - 1]);
  return out;
}

const mirrorPoly = (pts: P2[], w: number): P2[] => pts.map((p) => ({ x: w - p.x, y: p.y })).reverse();

/** The same surface seen from the other side of the sheet (x mirrored), for inside prints. */
function mirrorSurface(s: DielineSurface, id: string, label: string, panelNames: Record<string, string>, keepZone: (z: Zone) => Zone | null): DielineSurface {
  const W = s.w;
  return {
    ...s, id, label,
    cut: s.cut.map((p) => mirrorPoly(p, W)),
    holes: (s.holes ?? []).map((p) => mirrorPoly(p, W)),
    folds: s.folds.map((f) => ({ ...f, pts: f.pts.map((p) => ({ x: W - p.x, y: p.y })) })),
    panels: s.panels.map((p) => ({ ...p, id: `${p.id}-in`, label: panelNames[p.id] ?? `${p.label} · inside`, x: W - p.x - p.w, poly: p.poly ? mirrorPoly(p.poly, W) : undefined, read: undefined, safe: p.id === 'front' ? p.safe : 0 })),
    zones: s.zones.map(keepZone).filter((z): z is Zone => !!z).map((z) => ({ ...z, poly: mirrorPoly(z.poly, W) })),
    dims: [],
    notes: undefined,
  };
}

/* -------------------------------------------------------------------------- */
/* Envelope                                                                    */
/* -------------------------------------------------------------------------- */

export const ENVELOPE_SIZES = [
  { value: 'dl', label: 'DL · 110 × 220 mm', w: 220, h: 110, us: false },
  { value: 'c5', label: 'C5 · 162 × 229 mm', w: 229, h: 162, us: false },
  { value: 'c4', label: 'C4 · 229 × 324 mm', w: 324, h: 229, us: false },
  { value: 'us10', label: 'US #10 · 4⅛ × 9½ in', w: 241.3, h: 104.775, us: true },
];

export const ENVELOPE_STOCKS = [
  { value: 'white', label: 'White wove 120 gsm', color: '#fbfbf8', inside: '#efefea' },
  { value: 'cotton', label: 'Cotton 120 gsm', color: '#f4f0e6', inside: '#e9e4d8' },
  { value: 'cream', label: 'Cream laid 120 gsm', color: '#efe6d0', inside: '#e4dac2' },
  { value: 'kraft', label: 'Kraft 110 gsm', color: '#b58c5c', inside: '#a67f52' },
  { value: 'black', label: 'Black 120 gsm', color: '#19181a', inside: '#232224' },
];

export type FlapStyle = 'straight' | 'pointed' | 'curved';
const FLAP_LABELS: Record<FlapStyle, string> = { straight: 'Straight', pointed: 'Pointed (V)', curved: 'Curved' };

/**
 * Wallet envelope (opening on the long edge). Net coordinates: the front panel at (S, F); the seal
 * flap above it, the back flap below, a side flap left and right. The side flaps fold in first and
 * the back flap is glued over them; the seal flap closes onto the back flap.
 */
export function envelopeGeometry(o: Opts) {
  const size = ENVELOPE_SIZES.find((x) => x.value === str(o, 'size')) ?? ENVELOPE_SIZES[0];
  const W = mm(size.w), H = mm(size.h);
  const fs = str(o, 'flap', 'straight');
  const flap: FlapStyle = fs === 'pointed' || fs === 'curved' ? fs : 'straight';
  const S = clampN(H * 0.22, mm(18), mm(42));
  const Fs = Math.min(H * 0.36, mm(62));
  const F = flap === 'pointed' ? Math.min(H * 0.56, W * 0.3) : flap === 'curved' ? Math.min(H * 0.44, mm(74)) : Fs;
  // The flaps have to close the back without a gap. The seal flap's edge, at a depth y below the
  // top fold, stands `inset(y)` in from the side folds (corner rounds aside).
  const k = Math.min(F * 0.55, W * 0.12), p = 2.3, ov = mm(4);
  const inset = (y: number) => {
    const u = Math.min(1, Math.max(0, y / F));
    if (flap === 'pointed') return (W / 2) * u;
    if (flap === 'curved') return (W * (1 - Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p))) / 2;
    return k * u;
  };
  // The back flap rises to where the seal flap still reaches over the side flaps, and at least
  // 12 mm past the straight flap's edge, so the flap seals onto it.
  let lo = 0, hi = F;
  for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (inset(mid) <= S - ov) lo = mid; else hi = mid; }
  const yt = Math.min(Fs - Math.max(mm(12), H * 0.1), lo);
  const B = H - yt;
  // The side flaps taper at the top (a) no faster than the seal flap's edge runs in, and the back
  // flap's shoulders (c) stay on the side flaps, where they are glued.
  let slope = 0;
  for (let i = 1; i <= 24; i++) { const y = (yt * i) / 24; slope = Math.max(slope, inset(y) / y); }
  const a = Math.min(S * 0.9, S / Math.max(1e-6, slope * 1.15));
  const c = Math.max(mm(3), Math.min(S * 1.4, W * 0.2, S * Math.min(1, yt / a) - ov));
  const stock = ENVELOPE_STOCKS.find((x) => x.value === str(o, 'stock')) ?? ENVELOPE_STOCKS[0];
  const win = size.us ? { x: inch(0.875), w: inch(4.5), h: inch(1.125), bottom: inch(0.5) } : { x: mm(20), w: mm(90), h: mm(45), bottom: mm(15) };
  const fx = S, fy = F;
  const window = str(o, 'window', 'none') === 'left' ? { x: fx + win.x, y: fy + H - win.bottom - win.h, w: win.w, h: win.h, r: mm(3) } : null;
  return { size, W, H, S, F, B, yt, a, c, k, p, flap, stock, window, fx, fy, w: W + 2 * S, h: F + H + B, paper: mm(0.12) };
}
export type EnvelopeGeometry = ReturnType<typeof envelopeGeometry>;

/** The pieces of the envelope net (net coordinates, y down). */
export function envelopeNet(g: EnvelopeGeometry) {
  const { W, H, S, F, B, fx, fy, a, c, k, p } = g;
  const x0 = fx, x1 = fx + W, yT = fy, yB = fy + H;
  const front = rectPoly(x0, yT, W, H);
  let flap: P2[];
  if (g.flap === 'pointed') {
    flap = filletPoly([{ x: x0, y: yT }, { x: x0 + W / 2, y: yT - F }, { x: x1, y: yT }], [0, Math.min(W * 0.07, mm(14)), 0], 14);
  } else if (g.flap === 'curved') {
    flap = [];
    const n = 56;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const d = F * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), p)), 1 / p);
      flap.push({ x: x0 + W * t, y: yT - d });
    }
  } else {
    flap = filletPoly([{ x: x0, y: yT }, { x: x0 + k, y: yT - F }, { x: x1 - k, y: yT - F }, { x: x1, y: yT }], [0, mm(5), mm(5), 0]);
  }
  const bottom = filletPoly([{ x: x1, y: yB }, { x: x1 - c, y: yB + B }, { x: x0 + c, y: yB + B }, { x: x0, y: yB }], [0, mm(5), mm(5), 0]);
  const b = S * 0.35;
  const sideL = filletPoly([{ x: x0, y: yB }, { x: x0 - S, y: yB - b }, { x: x0 - S, y: yT + a }, { x: x0, y: yT }], [0, mm(3), mm(3), 0]);
  const sideR = filletPoly([{ x: x1, y: yT }, { x: x1 + S, y: yT + a }, { x: x1 + S, y: yB - b }, { x: x1, y: yB }], [0, mm(3), mm(3), 0]);
  return { front, flap, bottom, sideL, sideR, c, a, b };
}

/** Where the back flap overlaps a side flap once folded: the glue area (net coordinates). */
function sideGlue(g: EnvelopeGeometry, net: ReturnType<typeof envelopeNet>, side: 'l' | 'r'): P2[] {
  const { W, H, S, B, fx, fy } = g;
  const { c, a, b } = net;
  const wSide = (y: number) => (y < a ? (S * y) / a : y > H - b ? (S * (H - y)) / b : S);
  const inner: P2[] = [], outer: P2[] = [];
  const gap = mm(1.5);
  for (let i = 0; i <= 16; i++) {
    const y = H - B + mm(4) + ((B - mm(6)) * i) / 16;
    const xl = (c * (H - y)) / B + gap, xr = wSide(y) - gap;
    if (xr - xl < mm(1)) continue;
    inner.push({ x: xl, y });
    outer.push({ x: xr, y });
  }
  const poly = [...inner, ...outer.reverse()];
  return poly.map((p) => (side === 'l' ? { x: fx - p.x, y: fy + p.y } : { x: fx + W + p.x, y: fy + p.y }));
}

/** The seal gum: a band inside the flap's free edge, where the closed flap lies on the back flap (below `yt`). */
function gumBand(flap: P2[], yHinge: number, F: number, yt: number): P2[] {
  const edge = densify(flap, mm(1.5)).filter((p) => yHinge - p.y > Math.max(F * 0.45, Math.min(yt + mm(8), F - mm(1))));
  if (edge.length < 2) return [];
  const cx = flap.reduce((s, p) => s + p.x, 0) / flap.length, cy = yHinge - F * 0.3;
  const off = (d: number) => edge.map((p, i) => {
    const q0 = edge[Math.max(0, i - 1)], q1 = edge[Math.min(edge.length - 1, i + 1)];
    const tx = q1.x - q0.x, ty = q1.y - q0.y, l = Math.hypot(tx, ty) || 1;
    let nx = -ty / l, ny = tx / l;
    if (nx * (cx - p.x) + ny * (cy - p.y) < 0) { nx = -nx; ny = -ny; }
    return { x: p.x + nx * d, y: p.y + ny * d };
  });
  return [...off(mm(3)), ...off(mm(11)).reverse()];
}

/** The return address box on the front (top left) or on the seal flap (net coordinates). */
export function envelopeReturnBox(g: EnvelopeGeometry, where: string): { x: number; y: number; w: number; h: number } {
  if (where === 'front') return { x: g.fx + mm(10), y: g.fy + mm(8), w: Math.min(g.W * 0.44, mm(90)), h: Math.min(g.H * 0.3, mm(34)) };
  const pointed = g.flap === 'pointed';
  const w = g.W * (pointed ? 0.46 : 0.62), h = g.F * (pointed ? 0.38 : 0.52);
  return { x: g.fx + (g.W - w) / 2, y: g.fy - g.F * (pointed ? 0.34 : 0.5) - h / 2, w, h };
}

function envelope(o: Opts): Dieline {
  const g = envelopeGeometry(o);
  const net = envelopeNet(g);
  const { W, H, S, F, B, fx, fy } = g;
  const bleed = mm(3);
  const folds: FoldLine[] = [fold(fx, fy, fx + W, fy), fold(fx, fy + H, fx + W, fy + H), fold(fx, fy, fx, fy + H), fold(fx + W, fy, fx + W, fy + H)];
  const hole = g.window ? roundedRectPoly(g.window.x, g.window.y, g.window.w, g.window.h, g.window.r) : null;
  const panels: DielinePanel[] = [
    panel('front', 'Front · address side', fx, fy, W, H, 'face', mm(8)),
    panel('flap', 'Seal flap', fx, 0, W, F, 'lid', 0, { read: 180, poly: net.flap }),
    panel('bottom', 'Back flap', fx, fy + H, W, B, 'face', 0, { read: 180, poly: net.bottom }),
    panel('side-l', 'Side flap', 0, fy, S, H, 'side', 0, { poly: net.sideL }),
    panel('side-r', 'Side flap', fx + W, fy, S, H, 'side', 0, { poly: net.sideR }),
  ];
  const gum = gumBand(net.flap, fy, F, g.yt);
  const ret = envelopeReturnBox(g, str(o, 'returnAddress', 'flap'));
  const zones: Zone[] = [
    zone('glue', 'Glue', sideGlue(g, net, 'l')),
    zone('glue', 'Glue', sideGlue(g, net, 'r')),
    zone('seal', 'Seal gum (inside)', gum),
    zone('nonprint', 'Postage', rectPoly(fx + W - mm(45), fy + mm(5), mm(40), mm(28))),
    zone('print-area', 'Return address', rectPoly(ret.x, ret.y, ret.w, ret.h)),
    g.window
      ? zone('window', 'Window · film inside', rectPoly(g.window.x, g.window.y, g.window.w, g.window.h))
      : zone('print-area', 'Address', rectPoly(fx + W * 0.44, fy + H * 0.42, W * 0.56 - mm(15), H * 0.58 - mm(18))),
  ].filter((z) => z.poly.length > 2);
  const outside: DielineSurface = {
    id: 'outside', label: 'Outside', w: g.w, h: g.h, bleed,
    cut: [net.front, net.flap, net.bottom, net.sideL, net.sideR], holes: hole ? [hole] : [], cutKind: 'die',
    folds, panels, zones,
    dims: [
      dim(fx, g.h, fx + W, g.h, mm(8), `W ${fmtMm(W)}`),
      dim(g.w, fy + H, g.w, fy, mm(8), `H ${fmtMm(H)}`),
      dim(0, 0, g.w, 0, -mm(8), `Flat ${fmtMm(g.w)} × ${fmtMm(g.h)}`),
    ],
    substrate: g.stock.color, defaultGround: null,
    notes: [
      'The seal flap and the back flap fold over to the back of the envelope: their artwork reads upside down in the flat.',
      'Keep the postage area (top right) and a 15 mm strip along the bottom of the front clear for postal marks.',
      ...(g.window ? ['The window is cut out and closed with a clear film from the inside.'] : []),
    ],
  };
  const surfaces = [outside];
  if (bool(o, 'inside', true)) {
    surfaces.push(mirrorSurface(outside, 'inside', 'Inside', { front: 'Front · inside', flap: 'Seal flap · inside', bottom: 'Back flap · inside', 'side-l': 'Side flap', 'side-r': 'Side flap' },
      (z) => (z.kind === 'seal' ? { ...z, kind: 'glue', label: 'Seal gum' } : z.kind === 'window' ? { ...z, label: 'Window film' } : null)));
  }
  return {
    surfaces,
    specs: [
      { label: 'Envelope', value: g.size.label },
      { label: 'Style', value: `Wallet · ${FLAP_LABELS[g.flap].toLowerCase()} flap` },
      { label: 'Window', value: g.window ? `${fmtMm(g.window.w)} × ${fmtMm(g.window.h)}, left` : 'None' },
      { label: 'Stock', value: g.stock.label },
      { label: 'Flat sheet', value: `${fmtMm(g.w)} × ${fmtMm(g.h)}` },
      { label: 'Print', value: bool(o, 'inside', true) ? 'Outside + inside' : 'Outside' },
    ],
  };
}

export const ENVELOPE_TEMPLATE: ProductTemplate = {
  id: 'envelope',
  name: 'Envelope',
  category: 'Stationery',
  description: 'Wallet envelope (DL, C5, C4, US #10) with a straight, pointed or curved flap, an optional address window, side flaps, glue and seal gum, printed outside and inside.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'dl', choices: ENVELOPE_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'flap', label: 'Flap', group: 'Construction', kind: 'select', default: 'straight', choices: (['straight', 'pointed', 'curved'] as FlapStyle[]).map((v) => ({ value: v, label: FLAP_LABELS[v] })) },
    { key: 'window', label: 'Window', group: 'Construction', kind: 'select', default: 'none', choices: [{ value: 'none', label: 'No window' }, { value: 'left', label: 'Left window (90 × 45 mm, #10: 4½ × 1⅛ in)' }] },
    { key: 'returnAddress', label: 'Return address', group: 'Print', kind: 'select', default: 'flap', choices: [{ value: 'flap', label: 'On the seal flap' }, { value: 'front', label: 'Front, top left' }] },
    { key: 'inside', label: 'Print the inside', group: 'Print', kind: 'toggle', default: true, hint: 'A brand colour or pattern inside the flap' },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'white', choices: ENVELOPE_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: envelope,
  animations: ['open', 'hero', 'turntable', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Compliments slip                                                            */
/* -------------------------------------------------------------------------- */

export const SLIP_SIZES = [
  { value: 'dl', label: 'DL · 210 × 99 mm', w: 210, h: 99 },
  { value: 'a6', label: 'A6 · 148 × 105 mm', w: 148, h: 105 },
];

export const PAPER_STOCKS = [
  { value: 'white', label: 'Bright white 120 gsm', color: '#fbfbf8' },
  { value: 'cotton', label: 'Cotton 120 gsm', color: '#f4f0e6' },
  { value: 'cream', label: 'Cream laid 120 gsm', color: '#efe6d0' },
  { value: 'kraft', label: 'Kraft 120 gsm', color: '#b58c5c' },
];

export function slipGeometry(o: Opts) {
  const size = SLIP_SIZES.find((x) => x.value === str(o, 'size')) ?? SLIP_SIZES[0];
  const stock = PAPER_STOCKS.find((x) => x.value === str(o, 'stock')) ?? PAPER_STOCKS[0];
  return { size, stock, w: mm(size.w), h: mm(size.h), twoSided: str(o, 'sides', 'one') === 'two' };
}

function compliments(o: Opts): Dieline {
  const g = slipGeometry(o);
  const face = (id: string, label: string): DielineSurface => ({
    id, label, w: g.w, h: g.h, bleed: mm(3), cut: [rectPoly(0, 0, g.w, g.h)], cutKind: 'rect', folds: [],
    panels: [panel('slip', label, 0, 0, g.w, g.h, 'face', mm(8))],
    zones: [], dims: [dim(0, g.h, g.w, g.h, mm(6), fmtMm(g.w)), dim(g.w, g.h, g.w, 0, mm(6), fmtMm(g.h))],
    substrate: g.stock.color, defaultGround: null,
  });
  return {
    surfaces: g.twoSided ? [face('front', 'Front'), face('back', 'Back')] : [face('front', 'Front')],
    specs: [{ label: 'Slip', value: g.size.label }, { label: 'Print', value: g.twoSided ? 'Two-sided' : 'One-sided' }, { label: 'Stock', value: g.stock.label }],
  };
}

export const COMPLIMENTS_TEMPLATE: ProductTemplate = {
  id: 'compliments',
  name: 'Compliments slip',
  category: 'Stationery',
  description: 'A “with compliments” slip, DL (a third of A4) or A6, one or two sided.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'dl', choices: SLIP_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'sides', label: 'Print', group: 'Print', kind: 'select', default: 'one', choices: [{ value: 'one', label: 'One-sided' }, { value: 'two', label: 'Two-sided' }] },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'white', choices: PAPER_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: compliments,
  animations: ['hero', 'float', 'turntable'],
};

/* -------------------------------------------------------------------------- */
/* Sticker / label                                                             */
/* -------------------------------------------------------------------------- */

export type StickerShape = 'circle' | 'square' | 'rounded' | 'oval';
const STICKER_SHAPES: { value: StickerShape; label: string }[] = [
  { value: 'circle', label: 'Circle' }, { value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded rectangle (3:2)' }, { value: 'oval', label: 'Oval (3:2)' },
];

export const STICKER_FINISHES = [
  { value: 'matte', label: 'Paper · matte', color: '#fbfaf6' },
  { value: 'gloss', label: 'Paper · gloss', color: '#ffffff' },
  { value: 'clear', label: 'Clear vinyl', color: '#00000000' },
  { value: 'kraft', label: 'Kraft paper', color: '#b58c5c' },
];

export function stickerGeometry(o: Opts) {
  const sv = str(o, 'shape', 'circle');
  const shape: StickerShape = STICKER_SHAPES.some((x) => x.value === sv) ? (sv as StickerShape) : 'circle';
  const major = mm(str(o, 'size', '50') === '75' ? 75 : 50);
  const w = major, h = shape === 'circle' || shape === 'square' ? major : (major * 2) / 3;
  const outline = shape === 'circle' || shape === 'oval' ? ellipsePoly(w / 2, h / 2, w / 2, h / 2, 128) : roundedRectPoly(0, 0, w, h, shape === 'square' ? mm(1.5) : h * 0.22, 10);
  const finish = STICKER_FINISHES.find((x) => x.value === str(o, 'finish')) ?? STICKER_FINISHES[0];
  return { shape, w, h, outline, finish, thickness: finish.value === 'clear' ? mm(0.1) : mm(0.14) };
}

function sticker(o: Opts): Dieline {
  const g = stickerGeometry(o);
  const round = g.shape === 'circle' || g.shape === 'oval';
  return {
    surfaces: [{
      id: 'front', label: 'Sticker', w: g.w, h: g.h, bleed: mm(2), cut: [g.outline], cutKind: 'die', folds: [],
      panels: [panel('sticker', 'Sticker', 0, 0, g.w, g.h, 'face', mm(3), round ? { poly: g.outline } : {})],
      zones: [], dims: [dim(0, g.h, g.w, g.h, mm(5), fmtMm(g.w)), dim(g.w, g.h, g.w, 0, mm(5), fmtMm(g.h))],
      substrate: g.finish.color, defaultGround: null,
      notes: g.finish.value === 'clear' ? ['Clear vinyl: where nothing is printed the sticker stays transparent. Give items a white underprint (Finish › White base) where they must be opaque.'] : undefined,
    }],
    specs: [
      { label: 'Shape', value: STICKER_SHAPES.find((x) => x.value === g.shape)!.label },
      { label: 'Size', value: g.shape === 'circle' ? `Ø ${fmtMm(g.w)}` : `${fmtMm(g.w)} × ${fmtMm(g.h)}` },
      { label: 'Cut', value: 'Die-cut, 2 mm bleed' },
      { label: 'Finish', value: g.finish.label },
    ],
  };
}

export const STICKER_TEMPLATE: ProductTemplate = {
  id: 'sticker',
  name: 'Sticker / label',
  category: 'Stationery',
  description: 'Die-cut sticker: circle, square, rounded rectangle or oval, on matte or gloss paper, clear vinyl or kraft.',
  options: [
    { key: 'shape', label: 'Shape', group: 'Size', kind: 'select', default: 'circle', choices: STICKER_SHAPES },
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '50', choices: [{ value: '50', label: '50 mm (2 in)' }, { value: '75', label: '75 mm (3 in)' }], hint: 'Diameter, or the width of rectangles and ovals' },
    { key: 'finish', label: 'Finish', group: 'Material', kind: 'select', default: 'gloss', choices: STICKER_FINISHES.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: sticker,
  animations: ['hero', 'float', 'turntable'],
};

/* -------------------------------------------------------------------------- */
/* Swing tag                                                                   */
/* -------------------------------------------------------------------------- */

export const TAG_SIZES = [
  { value: '50x90', label: '50 × 90 mm', w: 50, h: 90 },
  { value: '40x70', label: '40 × 70 mm', w: 40, h: 70 },
  { value: '55x85', label: '55 × 85 mm', w: 55, h: 85 },
];

export const EYELETS = [
  { value: 'none', label: 'No eyelet', color: '' },
  { value: 'silver', label: 'Silver eyelet', color: '#d4d7db' },
  { value: 'gold', label: 'Gold eyelet', color: '#d6b15e' },
  { value: 'black', label: 'Black eyelet', color: '#232325' },
  { value: 'brass', label: 'Antique brass eyelet', color: '#a8844e' },
];

export function swingTagGeometry(o: Opts) {
  const size = TAG_SIZES.find((x) => x.value === str(o, 'size')) ?? TAG_SIZES[0];
  const w = mm(size.w), h = mm(size.h);
  const corners = str(o, 'corners', 'rounded');
  const c = Math.min(w * 0.16, mm(8));
  const outline: P2[] = corners === 'rounded' ? roundedRectPoly(0, 0, w, h, mm(4), 10)
    : corners === 'clipped' ? [{ x: c, y: 0 }, { x: w - c, y: 0 }, { x: w, y: c }, { x: w, y: h }, { x: 0, y: h }, { x: 0, y: c }]
      : rectPoly(0, 0, w, h);
  const r = mm(2.5);
  const eyelet = EYELETS.find((x) => x.value === str(o, 'eyelet')) ?? EYELETS[0];
  const stock = CARD_STOCKS.find((x) => x.value === str(o, 'stock')) ?? CARD_STOCKS[0];
  return { size, w, h, outline, corners, hole: { x: w / 2, y: clampN(h * 0.1, mm(6.5), mm(9)), r }, eyelet, ring: eyelet.value !== 'none' ? r + mm(1.7) : 0, stock, thickness: mm(0.6) };
}

function swingTag(o: Opts): Dieline {
  const g = swingTagGeometry(o);
  const hole = ellipsePoly(g.hole.x, g.hole.y, g.hole.r, g.hole.r, 40);
  const keep = (g.ring || g.hole.r) + mm(2);
  const face = (id: string, label: string): DielineSurface => ({
    id, label, w: g.w, h: g.h, bleed: mm(2), cut: [g.outline], holes: [hole], cutKind: 'die', folds: [],
    panels: [panel('tag', label, 0, 0, g.w, g.h, 'face', mm(3))],
    zones: [zone('nonprint', g.ring ? 'Eyelet' : 'Hole', ellipsePoly(g.hole.x, g.hole.y, keep, keep, 40))],
    dims: [dim(0, g.h, g.w, g.h, mm(5), fmtMm(g.w)), dim(g.w, g.h, g.w, 0, mm(5), fmtMm(g.h))],
    substrate: g.stock.color, defaultGround: null,
  });
  return {
    surfaces: [face('front', 'Front'), face('back', 'Back')],
    specs: [
      { label: 'Tag', value: g.size.label },
      { label: 'Corners', value: g.corners === 'clipped' ? 'Clipped' : g.corners === 'rounded' ? 'Rounded 4 mm' : 'Square' },
      { label: 'Hole', value: `Ø 5 mm${g.ring ? ` · ${g.eyelet.label.toLowerCase()}` : ''}` },
      { label: 'Stock', value: g.stock.label },
    ],
  };
}

export const SWING_TAG_TEMPLATE: ProductTemplate = {
  id: 'swing-tag',
  name: 'Swing tag',
  category: 'Stationery',
  description: 'Hang tag on heavy board with square, rounded or clipped corners, a 5 mm hole with an optional eyelet and a string loop, printed both sides.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '50x90', choices: TAG_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'corners', label: 'Corners', group: 'Construction', kind: 'select', default: 'rounded', choices: [{ value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded' }, { value: 'clipped', label: 'Clipped' }] },
    { key: 'eyelet', label: 'Hole', group: 'Construction', kind: 'select', default: 'silver', choices: EYELETS.map((e) => ({ value: e.value, label: e.value === 'none' ? 'Ø 5 mm, no eyelet' : e.label })) },
    { key: 'string', label: 'String', group: 'Material', kind: 'color', default: '#d9ccb2', hint: 'Colour of the cotton string loop' },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'kraft', choices: CARD_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: swingTag,
  animations: ['hero', 'turntable', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Greeting / note card                                                        */
/* -------------------------------------------------------------------------- */

export const GREETING_SIZES = [
  { value: 'a6', label: 'A6 folded · 105 × 148 mm (A5 flat)', w: 105, h: 148 },
  { value: 'square', label: 'Square · 148 × 148 mm (296 × 148 flat)', w: 148, h: 148 },
];

export const GREETING_STOCKS = [
  { value: 'white', label: 'Bright white 350 gsm', color: '#fbfbf8' },
  { value: 'cotton', label: 'Cotton 450 gsm', color: '#f4f0e6' },
  { value: 'cream', label: 'Cream 350 gsm', color: '#efe6d0' },
  { value: 'kraft', label: 'Kraft 350 gsm', color: '#b58c5c' },
];

export function greetingGeometry(o: Opts) {
  const size = GREETING_SIZES.find((x) => x.value === str(o, 'size')) ?? GREETING_SIZES[0];
  const stock = GREETING_STOCKS.find((x) => x.value === str(o, 'stock')) ?? GREETING_STOCKS[0];
  return { size, stock, pw: mm(size.w), ph: mm(size.h), thickness: mm(0.42) };
}

function greetingCard(o: Opts): Dieline {
  const g = greetingGeometry(o);
  const w = 2 * g.pw, h = g.ph;
  const sheet = (id: string, label: string, left: [string, string], right: [string, string]): DielineSurface => ({
    id, label, w, h, bleed: mm(3), cut: [rectPoly(0, 0, w, h)], cutKind: 'rect', folds: [fold(g.pw, 0, g.pw, h)],
    panels: [panel(left[0], left[1], 0, 0, g.pw, h, 'face', mm(6)), panel(right[0], right[1], g.pw, 0, g.pw, h, 'face', mm(6))],
    zones: [], dims: [dim(0, h, w, h, mm(7), `Flat ${fmtMm(w)}`), dim(w, h, w, 0, mm(7), fmtMm(h))],
    substrate: g.stock.color, defaultGround: null,
  });
  return {
    surfaces: [
      { ...sheet('outside', 'Outside', ['back', 'Back'], ['front', 'Front']), notes: ['Folded on the score down the middle: the front is the right half of the outside, the back the left.'] },
      sheet('inside', 'Inside', ['inside-left', 'Inside left'], ['inside-right', 'Inside right']),
    ],
    specs: [{ label: 'Card', value: g.size.label }, { label: 'Fold', value: 'Side fold, scored' }, { label: 'Stock', value: g.stock.label }],
  };
}

export const GREETING_TEMPLATE: ProductTemplate = {
  id: 'greeting-card',
  name: 'Greeting card',
  category: 'Stationery',
  description: 'Folded note or greeting card, A6 (from A5) or 148 mm square: front, inside left, inside right and back.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a6', choices: GREETING_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'white', choices: GREETING_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: greetingCard,
  animations: ['open', 'turntable', 'hero', 'float'],
};

export { num };
