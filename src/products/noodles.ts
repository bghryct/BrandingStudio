/**
 * Instant noodle cup: a tapered paper or foam cup whose printed wrap is a conical frustum (it
 * develops into an annular sector, like the coffee cup's), and a peel-off lid — a disc with a
 * pull tab, heat-sealed on the rolled rim — on its own surface.
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { bool, str } from './types';
import { arcPts, dim, fmtMm, makeWrap, mm, panel, polyBounds, translatePoly, wrapBand, wrapOutline, wrapOverlap, wrapToFlat, zone } from './geom';

export const NOODLE_SIZES = [
  { value: 'regular', label: 'Regular · 64 g', top: 95, bottom: 66, h: 108, g: 64, oz: '2.25 oz' },
  { value: 'big', label: 'Big · 100 g', top: 112, bottom: 78, h: 124, g: 100, oz: '3.5 oz' },
  { value: 'mini', label: 'Mini · 37 g', top: 78, bottom: 56, h: 80, g: 37, oz: '1.3 oz' },
];

/** Direction of the pull tab in the flat lid (radians, y down): toward the bottom, a little left — on the cup, the front, turned 10° toward the 3D view's camera. */
export const TAB_ANGLE = (100 * Math.PI) / 180;

export function noodleGeometry(o: Opts) {
  const size = NOODLE_SIZES.find((x) => x.value === str(o, 'size')) ?? NOODLE_SIZES[0];
  const foam = str(o, 'material', 'paper') === 'foam';
  const H = mm(size.h), rTop = mm(size.top / 2), rBottom = mm(size.bottom / 2);
  /** Height of the rolled rim, the plain foot band under the print, the wall thickness. */
  const rim = foam ? mm(5) : mm(3.6);
  const foot = foam ? mm(7) : mm(6);
  const wall = foam ? mm(2.4) : mm(0.45);
  const rAt = (y: number) => rBottom + ((rTop - rBottom) * y) / H;
  // Printed band: from the foot to just under the rim.
  const y0 = foot, y1 = H - rim;
  const wrap = makeWrap(rAt(y0), rAt(y1), y1 - y0, mm(8));
  // The rim bead stands out past the wall; the lid overhangs it a little.
  const rimOut = rTop + rim * 0.6;
  const lidR = rimOut + mm(1.6);
  const tabW = mm(17), tabL = mm(13);
  return { size, foam, H, rTop, rBottom, rim, foot, wall, rAt, y0, y1, wrap, rimOut, lidR, tabW, tabL, tabAngle: TAB_ANGLE };
}

export type NoodleGeometry = ReturnType<typeof noodleGeometry>;

/**
 * The lid outline (a circle of radius R with a round-ended pull tab at angle θ) around (0, 0),
 * as one polygon so the die line has no inner edges.
 */
export function lidOutline(R: number, tabW: number, tabL: number, theta: number): P2[] {
  const hw = tabW / 2;
  const beta = Math.asin(Math.min(0.99, hw / R));
  const out: P2[] = arcPts(0, 0, R, theta + beta, theta + 2 * Math.PI - beta, 120);
  // The tab in its own frame: a along the tab, b across it (b = −hw meets the arc's end).
  const t = { x: Math.cos(theta), y: Math.sin(theta) }, n = { x: -Math.sin(theta), y: Math.cos(theta) };
  const at = (a: number, b: number): P2 => ({ x: t.x * a + n.x * b, y: t.y * a + n.y * b });
  const rr = Math.min(hw * 0.9, mm(5));
  const a1 = R + tabL;
  out.push(at(R * Math.cos(beta) + mm(0.8), -hw));
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); out.push(at(a1 - rr + rr * Math.cos(a), -hw + rr + rr * Math.sin(a))); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); out.push(at(a1 - rr + rr * Math.cos(a), hw - rr + rr * Math.sin(a))); }
  out.push(at(R * Math.cos(beta) + mm(0.8), hw));
  return out;
}

/** Ring polygon (with a hairline slit) between two radii. */
function ring(cx: number, cy: number, r0: number, r1: number): P2[] {
  return [...arcPts(cx, cy, r1, 0, 2 * Math.PI, 96), ...arcPts(cx, cy, r0, 2 * Math.PI, 0, 96)];
}

function noodles(o: Opts): Dieline {
  const g = noodleGeometry(o);
  const w = g.wrap;
  const substrate = g.foam ? '#fbfbf7' : '#f8f6f1';
  // Front panel: the widest rectangle that stays inside the band (the arc's top edge dips at the
  // panel's sides, its bottom edge rises at the middle), centred on the front.
  const mid = wrapToFlat(w, 0.5, 0.5);
  const pw = w.w * 0.42;
  let top = 0, bottom = w.h;
  if (w.kind === 'cone') {
    const ay = w.apex!.y, Rb = w.rFlatTop!, Rs = w.rFlatBottom!;
    top = ay - Math.sqrt(Rb * Rb - (pw / 2) ** 2) + mm(1.5);
    bottom = ay - Rs - mm(1);
  }
  const wrapSurface: DielineSurface = {
    id: 'wrap', label: 'Cup wrap', w: w.w, h: w.h, bleed: mm(2), cut: [wrapOutline(w)], cutKind: 'die', folds: [],
    panels: [panel('front', 'Front (seam at the back)', mid.x - pw / 2, top, pw, bottom - top, 'face', mm(4))],
    zones: [zone('seam', 'Side seam overlap', wrapOverlap(w)), zone('distortion', 'Rim curl', wrapBand(w, 0.95, 1))],
    dims: [dim(0, 0, w.w, 0, -mm(8), `${fmtMm(w.w)} flat`), dim(0, 0, 0, w.h, -mm(8), fmtMm(w.h))],
    substrate, defaultGround: null,
    notes: [
      `A cone frustum (Ø${fmtMm(2 * g.rAt(g.y0))} → Ø${fmtMm(2 * g.rAt(g.y1))}) unrolls into an arc; text set straight on the arc will curve on the cup.`,
      'The seam sits at the back; keep the hero inside the front panel.',
    ],
  };
  // Lid: outline around its centre, moved so the bounding box starts at 0, 0.
  const raw = lidOutline(g.lidR, g.tabW, g.tabL, g.tabAngle);
  const b = polyBounds([raw]);
  const outline = translatePoly(raw, -b.x, -b.y);
  const cx = -b.x, cy = -b.y, R = g.lidR;
  const tabC = { x: cx + Math.cos(g.tabAngle) * (R + g.tabL * 0.45), y: cy + Math.sin(g.tabAngle) * (R + g.tabL * 0.45) };
  const foil = str(o, 'lid', 'paper') === 'foil';
  const lidSurface: DielineSurface = {
    id: 'lid', label: 'Peel-off lid', w: b.w, h: b.h, bleed: mm(1.5), cut: [outline], cutKind: 'die', folds: [],
    panels: [
      panel('lid', 'Lid', cx - R, cy - R, 2 * R, 2 * R, 'lid', mm(5)),
      panel('tab', 'Pull tab', tabC.x - g.tabL * 0.55, tabC.y - g.tabL * 0.55, g.tabL * 1.1, g.tabL * 1.1, 'zone', 0),
    ],
    zones: [zone('seal', 'Heat seal on the rim', ring(cx, cy, g.rTop - mm(1.5), g.rimOut))],
    dims: [dim(cx - R, cy + R, cx + R, cy + R, mm(8), `Ø ${fmtMm(2 * R)}`), dim(0, 0, b.w, 0, -mm(7), fmtMm(b.w))],
    substrate: foil ? '#c9ccd1' : '#f6f4ef', defaultGround: null,
    notes: [foil ? 'Printed aluminium foil: inks are transparent over the foil; a white base makes them opaque.' : 'Printed paper lid with a foil liner.', 'Sealed on the rolled rim (dashed ring); the tab stays free for peeling.'],
  };
  return {
    surfaces: [wrapSurface, lidSurface],
    specs: [
      { label: 'Cup', value: `${g.size.label} · ${g.foam ? 'foam' : 'paper'}` },
      { label: 'Top / bottom Ø', value: `${fmtMm(2 * g.rTop)} / ${fmtMm(2 * g.rBottom)}` },
      { label: 'Height', value: fmtMm(g.H) },
      { label: 'Lid', value: `Ø ${fmtMm(2 * R)} ${foil ? 'foil' : 'paper'}${bool(o, 'film') ? ' · shrink film' : ''}` },
    ],
  };
}

export const NOODLES_TEMPLATE: ProductTemplate = {
  id: 'noodles',
  name: 'Cup noodles',
  category: 'Packaging',
  description: 'Instant noodle cup: tapered paper or foam cup with an arc-shaped wrap and a peel-off lid with a pull tab.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'regular', choices: NOODLE_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'material', label: 'Cup', group: 'Material', kind: 'select', default: 'paper', choices: [{ value: 'paper', label: 'Paper' }, { value: 'foam', label: 'Foam (EPS)' }] },
    { key: 'lid', label: 'Lid', group: 'Closure', kind: 'select', default: 'paper', choices: [{ value: 'paper', label: 'Printed paper' }, { value: 'foil', label: 'Printed foil' }] },
    { key: 'film', label: 'Shrink film', group: 'Closure', kind: 'toggle', default: false },
  ],
  dieline: noodles,
  animations: ['hero', 'turntable', 'float', 'open'],
};
