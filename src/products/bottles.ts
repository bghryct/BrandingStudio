/**
 * Glass bottles: wine (Bordeaux, Burgundy), champagne, longneck beer, retro soda, flat-shoulder
 * spirits, a heavy round decanter for cognac or whisky, a broad-shouldered gin bottle, a slender
 * oil / vinegar bottle and an apothecary bottle. Each has a revolved glass profile (shared with
 * the 3D builder), front and back body labels on the cylindrical part and an optional neck label,
 * which on a tapering neck develops into an annular sector (a conical band).
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { bool, num, str } from './types';
import { luminance } from '../lib/color';
import { dim, ellipsePoly, fmtMm, makeWrap, mm, panel, rectPoly, roundedRectPoly, wrapOutline, wrapOverlap, zone } from './geom';

export type BottleShape = 'bordeaux' | 'burgundy' | 'champagne' | 'longneck' | 'soda' | 'spirits' | 'decanter' | 'gin' | 'oil' | 'apothecary' | 'boston' | 'lotion';

export type BottleClosure = 'capsule' | 'crown' | 'cork' | 'screw' | 'bartop' | 'mushroom' | 'swing' | 'dropper' | 'pump';

export interface BottleDef {
  id: BottleShape;
  label: string;
  ml: number;
  /** Outer profile [height, radius] in mm, from the base up to the lip. */
  profile: [number, number][];
  /** Cylindrical body zone usable for body labels, mm. */
  body: [number, number];
  /** Default neck-label band (heights, mm). */
  neck: [number, number];
  closure: BottleClosure;
  /** Length of the capsule / stopper over the top, mm. */
  closureLen: number;
  front: { w: number; h: number; y: number };
  back: { w: number; h: number; y: number };
  /** Glass: wall thickness, solid glass under the drink and the depth of the punt, mm. */
  glass: { wall: number; base: number; punt: number };
  /** Champagne: where the foil hood ends on the neck, mm from the base. */
  foil?: number;
}

const heel = (R: number): [number, number][] => [[0, R - 5], [0.6, R - 2.2], [2.5, R - 0.6], [6, R]];

export const BOTTLES: BottleDef[] = [
  {
    id: 'bordeaux', label: 'Wine · Bordeaux 750 ml', ml: 750,
    profile: [...heel(38), [200, 38], [208, 37.4], [216, 35], [223, 30.5], [230, 24.5], [237, 19.2], [244, 16.4], [252, 15.4], [286, 14.8], [288.5, 15.6], [297, 15.6], [299, 15], [300, 13.5]],
    body: [10, 196], neck: [236, 251], closure: 'capsule', closureLen: 52,
    front: { w: 92, h: 106, y: 46 }, back: { w: 78, h: 86, y: 52 },
    glass: { wall: 3.6, base: 6, punt: 28 },
  },
  {
    id: 'burgundy', label: 'Wine · Burgundy 750 ml', ml: 750,
    profile: [...heel(40), [118, 40], [135, 39.6], [152, 37.5], [170, 33.5], [188, 28], [204, 22.6], [218, 18.6], [232, 16.2], [244, 15.4], [282, 15], [284.5, 15.8], [293, 15.8], [295, 15.1], [296, 13.6]],
    body: [10, 116], neck: [222, 240], closure: 'capsule', closureLen: 55,
    front: { w: 98, h: 90, y: 20 }, back: { w: 80, h: 76, y: 26 },
    glass: { wall: 3.6, base: 6, punt: 26 },
  },
  {
    // Long, gently sloping shoulder; a heavy wall for the pressure; the bague (thick lip ring)
    // that holds the wire cage.
    id: 'champagne', label: 'Champagne 750 ml', ml: 750,
    profile: [...heel(44), [150, 44], [165, 43.4], [180, 41], [195, 36.5], [210, 30.5], [225, 24.6], [240, 19.9], [252, 17.2], [262, 15.9], [280, 15.1], [287.5, 15], [289, 16.3], [295, 16.4], [296.4, 15.6], [297.5, 13.8]],
    body: [10, 148], neck: [178, 196], closure: 'mushroom', closureLen: 90,
    front: { w: 92, h: 78, y: 44 }, back: { w: 76, h: 68, y: 50 },
    glass: { wall: 5, base: 8, punt: 32 }, foil: 214,
  },
  {
    id: 'longneck', label: 'Beer · Longneck 330 ml', ml: 330,
    profile: [...heel(30.5), [112, 30.5], [124, 29.6], [136, 26.4], [148, 21.6], [160, 16.8], [172, 14], [184, 13.2], [224, 12.7], [226, 13.6], [230, 14], [233.5, 13.6], [236, 12]],
    body: [8, 110], neck: [163, 182], closure: 'crown', closureLen: 8,
    front: { w: 84, h: 80, y: 20 }, back: { w: 70, h: 64, y: 26 },
    glass: { wall: 3, base: 5, punt: 4 },
  },
  {
    id: 'soda', label: 'Soda · Retro 355 ml', ml: 355,
    profile: [...heel(30), [108, 30], [120, 29.2], [132, 26], [143, 21.2], [153, 16.6], [162, 14.1], [172, 13.4], [195, 13], [197, 13.8], [201, 14.1], [203.5, 13.7], [205, 12.2]],
    body: [8, 104], neck: [150, 166], closure: 'crown', closureLen: 8,
    front: { w: 80, h: 72, y: 22 }, back: { w: 66, h: 56, y: 30 },
    glass: { wall: 3.2, base: 6, punt: 4 },
  },
  {
    id: 'spirits', label: 'Spirits · Flat shoulder 700 ml', ml: 700,
    profile: [[0, 37], [0.8, 41], [3, 42.6], [8, 43], [204, 43], [208.5, 42.4], [212, 40.4], [214.5, 36], [216.5, 28], [218.5, 21], [221, 17.4], [226, 16.4], [254, 16], [255.5, 17], [261, 17], [262, 16]],
    body: [12, 202], neck: [224, 244], closure: 'bartop', closureLen: 30,
    front: { w: 104, h: 120, y: 54 }, back: { w: 88, h: 96, y: 60 },
    glass: { wall: 4.5, base: 16, punt: 6 },
  },
  {
    // A heavy round decanter (cognac, single malt): a thick sunk base, round shoulders, a short neck.
    id: 'decanter', label: 'Spirits · Round decanter 700 ml', ml: 700,
    profile: [[0, 41], [0.8, 45], [3, 47.3], [8, 48], [116, 48], [126, 47.3], [136, 44.8], [145, 40.4], [152, 34.6], [157, 28.4], [160.5, 23.2], [163, 20], [166.5, 18.6], [184, 18.1], [185.5, 19.6], [192, 19.6], [193.2, 18.6], [194, 17.2]],
    body: [30, 114], neck: [168, 183], closure: 'bartop', closureLen: 30,
    front: { w: 86, h: 58, y: 46 }, back: { w: 74, h: 50, y: 50 },
    glass: { wall: 6.5, base: 26, punt: 5 },
  },
  {
    // Gin: a broad, nearly flat shoulder over a straight body and a heavy base.
    id: 'gin', label: 'Gin · Broad shoulder 700 ml', ml: 700,
    profile: [[0, 39.5], [0.8, 42.5], [3, 43.7], [7, 44], [168, 44], [174, 43.6], [179.5, 42.2], [184, 39.4], [187.5, 35.2], [190, 30], [192.2, 24.6], [194.6, 20.6], [198, 18.3], [203, 17.5], [222, 17.2], [223.4, 18.7], [229, 18.7], [230.2, 17.7], [231, 16.2]],
    body: [24, 166], neck: [204, 220], closure: 'bartop', closureLen: 30,
    front: { w: 100, h: 92, y: 58 }, back: { w: 86, h: 78, y: 64 },
    glass: { wall: 5, base: 22, punt: 5 },
  },
  {
    // A slender oil or vinegar bottle: tall body, long shoulder, narrow neck.
    id: 'oil', label: 'Oil / vinegar · Slender 500 ml', ml: 500,
    profile: [...heel(30), [188, 30], [203, 29.4], [216, 27.4], [228, 23.9], [239, 19.6], [248, 15.8], [256, 13.2], [263, 12.1], [291, 11.6], [292.5, 12.9], [298, 12.9], [299, 12.1], [300, 10.8]],
    body: [8, 186], neck: [266, 288], closure: 'cork', closureLen: 20,
    front: { w: 70, h: 96, y: 52 }, back: { w: 60, h: 82, y: 58 },
    glass: { wall: 3.4, base: 7, punt: 3 },
  },
  {
    id: 'apothecary', label: 'Apothecary 250 ml', ml: 250,
    profile: [[0, 28], [0.6, 31], [2.5, 32.6], [6, 33], [98, 33], [104, 32.4], [109, 30.4], [113, 26.6], [116.5, 21], [119.5, 16], [122, 14], [137, 13.4], [138.5, 14.4], [143, 14.4], [144, 13.6]],
    body: [6, 96], neck: [123, 136], closure: 'cork', closureLen: 22,
    front: { w: 84, h: 62, y: 18 }, back: { w: 70, h: 50, y: 24 },
    glass: { wall: 3.4, base: 7, punt: 3 },
  },
  {
    // The serum bottle: a small Boston round with a rounded shoulder and an 18 mm neck for a dropper.
    id: 'boston', label: 'Serum · Boston round 30 ml', ml: 30,
    profile: [[0, 13.8], [0.5, 15.2], [2, 16.1], [4.5, 16.5], [50, 16.5], [53, 16.2], [56, 15], [59, 12.8], [61.5, 10.6], [63, 9.6], [64, 9.2], [64.6, 9.3], [72.5, 9.3], [73.2, 9], [73.6, 8.4]],
    body: [5, 49], neck: [56.5, 61.5], closure: 'dropper', closureLen: 14,
    front: { w: 40, h: 34, y: 9 }, back: { w: 34, h: 30, y: 11 },
    glass: { wall: 2.4, base: 4.5, punt: 0.8 },
  },
  {
    // A straight-sided lotion bottle with a short square shoulder and a 24 mm neck for a pump.
    id: 'lotion', label: 'Lotion · Cylinder 200 ml', ml: 200,
    profile: [[0, 21.8], [0.6, 23.3], [2.5, 24.2], [5, 24.6], [110, 24.6], [113.5, 24.1], [116.5, 22.4], [119, 19], [120.5, 15.5], [121.3, 13.4], [121.8, 12.6], [122.3, 12.4], [131, 12.4], [131.8, 12.1], [132.2, 11.4]],
    body: [6, 108], neck: [113, 119], closure: 'pump', closureLen: 12,
    front: { w: 62, h: 74, y: 18 }, back: { w: 54, h: 66, y: 22 },
    glass: { wall: 3.2, base: 7, punt: 1.5 },
  },
];

export const bottleDef = (o: Opts) => BOTTLES.find((b) => b.id === str(o, 'shape')) ?? BOTTLES[0];

/**
 * Smooth the profile, returning [y, r] in pt: a monotone cubic (Fritsch–Carlson) of the radius
 * over the height. Heights only ever increase, so the glass never folds back on itself (a
 * Catmull-Rom through the points as 2D control points overshot in height at the heel and the
 * shoulder: rings of doubled glass, and a heel 3–9 mm below the floor), and the radius never
 * overshoots the control points; straight runs stay straight.
 */
export function sampleProfile(pts: [number, number][], per = 6): [number, number][] {
  const n = pts.length;
  if (n < 2) return pts.map(([y, r]) => [mm(y), mm(r)]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / Math.max(1e-6, pts[i + 1][0] - pts[i][0]));
  const m: number[] = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) if (Math.abs(d[i]) < 1e-9) { m[i] = 0; m[i + 1] = 0; }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) continue;
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  const out: [number, number][] = [];
  for (let i = 0; i < n - 1; i++) {
    const [y0, r0] = pts[i], [y1, r1] = pts[i + 1];
    const h = y1 - y0;
    const seg = Math.max(1, Math.round(per * Math.min(4, Math.hypot(h, r1 - r0) / 8)));
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      const r = (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * h * m[i + 1];
      out.push([mm(y0 + h * t), mm(Math.max(0, r))]);
    }
  }
  out.push([mm(pts[n - 1][0]), mm(pts[n - 1][1])]);
  return out;
}

/** Radius of the smoothed profile at height y (pt). */
export function radiusAt(profile: [number, number][], y: number): number {
  for (let i = 0; i < profile.length - 1; i++) {
    const [y0, r0] = profile[i], [y1, r1] = profile[i + 1];
    if (y >= y0 && y <= y1) return y1 - y0 < 1e-6 ? Math.max(r0, r1) : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return profile[profile.length - 1][1];
}

export interface BottleLabelGeom {
  /** Label size (flat) and the height of its bottom edge above the base, pt. */
  w: number; h: number; y: number;
  /** Radius of the body where the label sits. */
  r: number;
  /** Angular centre (radians, 0 = front). */
  angle: number;
}

export function bottleLabels(o: Opts) {
  const def = bottleDef(o);
  const prof = sampleProfile(def.profile);
  const R = mm(def.profile.find((p) => p[0] >= def.body[0])?.[1] ?? 30);
  const maxW = Math.PI * R * 2 * 0.46;
  // A label stays on the straight body: its bottom edge is kept low enough for at least 10 mm of
  // label below the shoulder (set higher, it floated above short bottles or wrapped the neck).
  const clampH = (y: number, h: number) => {
    const lo = mm(def.body[0]), hi = mm(def.body[1]);
    const minH = Math.max(1, Math.min(mm(10), hi - lo));
    const y0 = Math.min(Math.max(lo, y), hi - minH);
    const y1 = Math.min(hi, y0 + Math.max(minH, h));
    return { y: y0, h: Math.max(minH, y1 - y0) };
  };
  const fw = Math.min(maxW, num(o, 'frontW', mm(def.front.w)));
  const fv = clampH(num(o, 'frontY', mm(def.front.y)), num(o, 'frontH', mm(def.front.h)));
  const bw = Math.min(maxW, num(o, 'backW', mm(def.back.w)));
  const bv = clampH(num(o, 'backY', mm(def.back.y)), num(o, 'backH', mm(def.back.h)));
  const front: BottleLabelGeom = { w: fw, h: fv.h, y: fv.y, r: R, angle: 0 };
  const back: BottleLabelGeom = { w: bw, h: bv.h, y: bv.y, r: R, angle: Math.PI };
  const ny0 = mm(def.neck[0]), ny1 = mm(def.neck[1]);
  const neck = { y0: ny0, y1: ny1, rBottom: radiusAt(prof, ny0), rTop: radiusAt(prof, ny1) };
  return { def, prof, R, front, back, neck, maxW };
}

type LabelShape = 'rect' | 'rounded' | 'oval' | 'arch' | 'shield';

export function labelOutline(shape: LabelShape, w: number, h: number): P2[] {
  switch (shape) {
    case 'rounded': return roundedRectPoly(0, 0, w, h, Math.min(w, h) * 0.08);
    case 'oval': return ellipsePoly(w / 2, h / 2, w / 2, h / 2);
    case 'arch': {
      const top = Math.min(w / 2, h * 0.5);
      const pts: P2[] = [{ x: 0, y: h }];
      for (let i = 0; i <= 40; i++) {
        const a = Math.PI + (Math.PI * i) / 40;
        pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: top + top * Math.sin(a) });
      }
      pts.push({ x: w, y: h });
      return pts;
    }
    case 'shield': {
      const c = h * 0.24;
      const pts: P2[] = [{ x: 0, y: 0 }, { x: w, y: 0 }];
      for (let i = 0; i <= 32; i++) {
        const a = (Math.PI * i) / 32;
        pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: h - c + c * Math.sin(a) });
      }
      return pts;
    }
    default: return rectPoly(0, 0, w, h);
  }
}

/**
 * The arc of a wrap label where type reads: ±50° of the front, so a name stays legible in the 3D
 * view's three-quarter framing (about 30° round) as well as head on.
 */
const FACING = (5 * Math.PI) / 9;

function labelSurface(id: string, label: string, w: number, h: number, shape: LabelShape, substrate: string, ground: string | null, note: string, R: number): DielineSurface {
  const cut = labelOutline(shape, w, h);
  // A label wrapping further than that keeps its panel (where type goes) to the facing arc;
  // the ground and pattern still run edge to edge.
  const face = Math.min(w, FACING * R);
  const inset = (w - face) / 2;
  const notes = [note];
  if (inset > mm(1)) notes.push(`Keep type in the middle ${fmtMm(face)}: beyond it the label turns away from the eye.`);
  return {
    id, label, w, h, bleed: mm(2), cut: [cut], cutKind: shape === 'rect' ? 'rect' : 'die', folds: [],
    panels: [panel('label', label, inset > mm(1) ? inset : 0, 0, inset > mm(1) ? face : w, h, 'face', mm(3))],
    zones: [], dims: [dim(0, 0, w, 0, -mm(7), fmtMm(w)), dim(0, 0, 0, h, -mm(7), fmtMm(h))],
    substrate, ...(/^#0{6}00$/i.test(substrate) ? { clearOn: '#e3e8ea' } : {}), defaultGround: ground, notes,
  };
}

export const LABEL_STOCKS: { value: string; label: string; color: string; ground: string | null }[] = [
  { value: 'white', label: 'White paper', color: '#f6f4ef', ground: null },
  { value: 'cream', label: 'Cream textured', color: '#eee4cc', ground: null },
  { value: 'kraft', label: 'Kraft', color: '#b48a5a', ground: null },
  { value: 'black', label: 'Black paper', color: '#1d1c1c', ground: null },
  { value: 'metallic', label: 'Metallised silver', color: '#c9cdd2', ground: null },
  { value: 'clear', label: 'Clear film (no-label look)', color: '#00000000', ground: null },
];

export const labelStock = (o: Opts) => LABEL_STOCKS.find((s) => s.value === str(o, 'stock')) ?? LABEL_STOCKS[0];

function dieline(o: Opts): Dieline {
  const L = bottleLabels(o);
  const stock = labelStock(o);
  const shape = str(o, 'labelShape', 'rect') as LabelShape;
  const surfaces: DielineSurface[] = [
    labelSurface('front', 'Front label', L.front.w, L.front.h, shape, stock.color, stock.ground, `Wraps ${Math.round((L.front.w / (2 * Math.PI * L.R)) * 360)}° of the ${fmtMm(2 * L.R)} body.`, L.R),
  ];
  if (bool(o, 'backLabel', true)) surfaces.push(labelSurface('back', 'Back label', L.back.w, L.back.h, 'rect', stock.color, stock.ground, 'Back label: ingredients, legal copy and the barcode.', L.R));
  if (bool(o, 'neckLabel', true)) {
    const n = L.neck;
    const wrap = makeWrap(n.rBottom, n.rTop, n.y1 - n.y0, mm(5));
    const outline = wrapOutline(wrap);
    surfaces.push({
      id: 'neck', label: 'Neck label', w: wrap.w, h: wrap.h, bleed: mm(1.5), cut: [outline], cutKind: wrap.kind === 'cylinder' ? 'rect' : 'die', folds: [],
      panels: [panel('band', 'Neck band', 0, 0, wrap.w - wrap.overlap, wrap.h, 'band', mm(1.5))],
      zones: wrap.overlap > 0 ? [zone('seam', 'Overlap (glued under)', wrapOverlap(wrap))] : [],
      dims: [dim(0, wrap.h, wrap.w, wrap.h, mm(7), `${fmtMm(wrap.w)} flat`), dim(0, 0, 0, wrap.h, -mm(6), fmtMm(n.y1 - n.y0))],
      substrate: stock.color, defaultGround: stock.ground,
      notes: [wrap.kind === 'cone' ? `The neck tapers from Ø${fmtMm(2 * n.rBottom)} to Ø${fmtMm(2 * n.rTop)}, so the band develops into an arc.` : 'Cylindrical neck band.'],
    });
  }
  return {
    surfaces,
    specs: [
      { label: 'Bottle', value: L.def.label },
      { label: 'Body Ø', value: fmtMm(2 * L.R) },
      { label: 'Height', value: fmtMm(mm(L.def.profile[L.def.profile.length - 1][0])) },
      { label: 'Label zone', value: `${fmtMm(mm(L.def.body[0]))} – ${fmtMm(mm(L.def.body[1]))} from base` },
    ],
  };
}

export const BOTTLE_TEMPLATE: ProductTemplate = {
  id: 'bottle',
  name: 'Glass bottle',
  category: 'Bottles',
  description: 'Wine, champagne, beer, soda, spirits, decanter, gin, oil and apothecary bottles with front, back and neck labels; capsule, cork, bar-top, champagne cage or swing-top closures; tinted glass and liquid.',
  options: [
    { key: 'shape', label: 'Bottle', group: 'Size', kind: 'select', default: 'bordeaux', choices: BOTTLES.map((b) => ({ value: b.id, label: b.label })) },
    { key: 'frontW', label: 'Front label width', group: 'Size', kind: 'length', default: mm(92), min: mm(20), max: mm(140) },
    { key: 'frontH', label: 'Front label height', group: 'Size', kind: 'length', default: mm(106), min: mm(15), max: mm(200) },
    { key: 'frontY', label: 'Front label from base', group: 'Size', kind: 'length', default: mm(46), min: 0, max: mm(200) },
    { key: 'labelShape', label: 'Front label shape', group: 'Size', kind: 'select', default: 'rect', choices: [{ value: 'rect', label: 'Rectangle' }, { value: 'rounded', label: 'Rounded' }, { value: 'oval', label: 'Oval' }, { value: 'arch', label: 'Arch' }, { value: 'shield', label: 'Shield' }] },
    { key: 'backLabel', label: 'Back label', group: 'Size', kind: 'toggle', default: true },
    { key: 'backW', label: 'Back label width', group: 'Size', kind: 'length', default: mm(78), min: mm(20), max: mm(140), when: (o) => o.backLabel !== false },
    { key: 'backH', label: 'Back label height', group: 'Size', kind: 'length', default: mm(86), min: mm(15), max: mm(200), when: (o) => o.backLabel !== false },
    { key: 'neckLabel', label: 'Neck label', group: 'Size', kind: 'toggle', default: true },
    { key: 'stock', label: 'Label stock', group: 'Material', kind: 'select', default: 'white', choices: LABEL_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'glass', label: 'Glass', group: 'Material', kind: 'select', default: 'green', choices: [{ value: 'flint', label: 'Flint (clear)' }, { value: 'amber', label: 'Amber' }, { value: 'green', label: 'Antique green' }, { value: 'blue', label: 'Cobalt blue' }, { value: 'frosted', label: 'Frosted' }, { value: 'black', label: 'Black glass' }] },
    { key: 'liquid', label: 'Liquid inside', group: 'Contents', kind: 'toggle', default: true },
    { key: 'liquidColor', label: 'Liquid colour', group: 'Contents', kind: 'color', default: '#5b0f1c', when: (o) => o.liquid !== false },
    { key: 'fill', label: 'Fill level', group: 'Contents', kind: 'slider', default: 0.82, min: 0.05, max: 0.97, step: 0.01, when: (o) => o.liquid !== false, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'closure', label: 'Closure', group: 'Closure', kind: 'select', default: 'auto', choices: [{ value: 'auto', label: 'Typical for the bottle' }, { value: 'capsule', label: 'Foil capsule' }, { value: 'crown', label: 'Crown cap' }, { value: 'screw', label: 'Screw cap' }, { value: 'cork', label: 'Natural cork' }, { value: 'bartop', label: 'Bar-top stopper' }, { value: 'mushroom', label: 'Champagne cork & cage' }, { value: 'swing', label: 'Swing top' }, { value: 'dropper', label: 'Dropper (serum)' }, { value: 'pump', label: 'Lotion pump' }] },
    { key: 'closureColor', label: 'Cap / collar colour', group: 'Closure', kind: 'color', default: '#2b2b2e', when: (o) => ['capsule', 'crown', 'screw', 'mushroom', 'swing', 'dropper', 'pump'].includes(bottleClosure(o)) },
    { key: 'closureFinish', label: 'Cap finish', group: 'Closure', kind: 'select', default: 'metallic', choices: [{ value: 'metallic', label: 'Metallic' }, { value: 'matte', label: 'Matte' }, { value: 'gloss', label: 'Gloss' }], when: (o) => ['capsule', 'crown', 'screw', 'mushroom', 'dropper', 'pump'].includes(bottleClosure(o)) },
    { key: 'bulbColor', label: 'Dropper bulb', group: 'Closure', kind: 'color', default: '#1d1d1f', when: (o) => bottleClosure(o) === 'dropper' },
    { key: 'stopper', label: 'Stopper head', group: 'Closure', kind: 'select', default: 'walnut', choices: [{ value: 'oak', label: 'Oak' }, { value: 'walnut', label: 'Walnut' }, { value: 'ebony', label: 'Ebony' }, { value: 'gold', label: 'Polished gold' }, { value: 'silver', label: 'Polished silver' }, { value: 'black', label: 'Gunmetal' }, { value: 'crystal', label: 'Cut crystal' }, { value: 'marble', label: 'Marble' }], when: (o) => bottleClosure(o) === 'bartop' },
    { key: 'wax', label: 'Wax seal', group: 'Closure', kind: 'toggle', default: false, when: (o) => bottleClosure(o) === 'cork' },
    { key: 'waxColor', label: 'Wax colour', group: 'Closure', kind: 'color', default: '#7d1a22', when: (o) => bottleClosure(o) === 'cork' && o.wax === true },
    { key: 'hardware', label: 'Wire & plaque', group: 'Closure', kind: 'select', default: 'gold', choices: [{ value: 'gold', label: 'Gold' }, { value: 'silver', label: 'Silver' }, { value: 'black', label: 'Black' }], when: (o) => bottleClosure(o) === 'mushroom' || bottleClosure(o) === 'swing' },
  ],
  dieline,
  adjust: (key, o): Record<string, string | number | boolean> => {
    if (key !== 'shape') return {};
    const d = bottleDef(o);
    const liquid: Record<string, string> = { bordeaux: '#4a0d18', burgundy: '#5e1420', champagne: '#ead58c', longneck: '#c9851c', soda: '#3b1d0e', spirits: '#d8a24a', decanter: '#b4621f', gin: '#eef4f0', oil: '#b3a226', apothecary: '#7a4a1e', boston: '#e2b45c', lotion: '#f1ece2' };
    const glass: Record<string, string> = { bordeaux: 'green', burgundy: 'green', champagne: 'green', longneck: 'amber', soda: 'flint', spirits: 'flint', decanter: 'flint', gin: 'flint', oil: 'flint', apothecary: 'amber', boston: 'amber', lotion: 'frosted' };
    // Skincare bottles: no neck label (the collar covers the neck).
    const small = d.id === 'boston' || d.id === 'lotion';
    return { frontW: mm(d.front.w), frontH: mm(d.front.h), frontY: mm(d.front.y), backW: mm(d.back.w), backH: mm(d.back.h), backY: mm(d.back.y), liquidColor: liquid[d.id], glass: glass[d.id], closure: 'auto', ...(small ? { neckLabel: false } : {}) };
  },
  animations: ['turntable', 'hero', 'float', 'reveal'],
  // The capsule, crown or cap in the brand's colour, as wineries match the capsule to the label;
  // a pale primary would read as bare foil, so the brand's dark neutral takes over there.
  branded: (c) => ({ closureColor: luminance(c.primary) > 0.6 ? c.neutral : c.primary }),
};

const CLOSURES: BottleClosure[] = ['capsule', 'crown', 'cork', 'screw', 'bartop', 'mushroom', 'swing', 'dropper', 'pump'];

/** Effective closure for a bottle. */
export function bottleClosure(o: Opts): BottleClosure {
  const c = str(o, 'closure', 'auto');
  return c !== 'auto' && (CLOSURES as string[]).includes(c) ? (c as BottleClosure) : bottleDef(o).closure;
}
