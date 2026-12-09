/**
 * Perfume flacons: rectangular, round (pillow-edged), faceted octagon, Art Deco stepped, pebble
 * (a flattened oval stone), sphere, tall column and a square with polished bevels; an atomizer
 * collar and a cap. Decoration is a paper label, a screen print directly on the glass, or an
 * acid-etched (frosted) mark, on the front (and optionally the back) face.
 */
import type { Dieline, DielineSurface, Opts, ProductTemplate } from './types';
import { bool, num, str } from './types';
import { dim, ellipsePoly, fmtMm, mm, panel, polyToPath, rectPoly, roundedRectPoly } from './geom';

export type FlaconShape = 'rect' | 'round' | 'faceted' | 'deco' | 'pebble' | 'sphere' | 'column' | 'square';

export interface FlaconGeom {
  shape: FlaconShape;
  /** Body width (x), depth (z) and height (y) — pt. */
  W: number; D: number; H: number;
  /** Edge rounding (or chamfer) of the body. */
  round: number;
  /** Visible face width for decoration (flat faces) or circumference share (round). */
  faceW: number;
  collarD: number; collarH: number;
  decoW: number; decoH: number; decoY: number;
  /** How the decoration sits: on a flat face, wrapped round a revolved body, or on a curved front. */
  face: 'flat' | 'wrap' | 'curved';
  /** Distance of the flat front face from the axis. */
  faceZ: number;
  /** Heights the decoration may use. */
  band: [number, number];
  /** Glass: side wall, the solid base under the fragrance, and the glass over the cavity. */
  wall: number; base: number; top: number;
}

const BASE: Record<FlaconShape, { W: number; D: number; H: number; round: number; wall: number; base: number }> = {
  rect: { W: 60, D: 34, H: 82, round: 5, wall: 5, base: 12 },
  round: { W: 66, D: 66, H: 74, round: 9, wall: 5, base: 11 },
  faceted: { W: 64, D: 64, H: 84, round: 2, wall: 5.5, base: 13 },
  deco: { W: 58, D: 36, H: 96, round: 1.5, wall: 5, base: 14 },
  pebble: { W: 78, D: 44, H: 62, round: 0, wall: 5, base: 11 },
  sphere: { W: 72, D: 72, H: 70, round: 0, wall: 4.5, base: 10 },
  column: { W: 40, D: 40, H: 128, round: 3, wall: 4.5, base: 18 },
  square: { W: 56, D: 56, H: 68, round: 6, wall: 6, base: 14 },
};

const SHAPES: FlaconShape[] = ['rect', 'round', 'faceted', 'deco', 'pebble', 'sphere', 'column', 'square'];

export function flaconGeometry(o: Opts): FlaconGeom {
  const s = str(o, 'shape', 'rect') as FlaconShape;
  const shape: FlaconShape = SHAPES.includes(s) ? s : 'rect';
  const b = BASE[shape];
  const W = num(o, 'width', mm(b.W)), H = num(o, 'height', mm(b.H));
  const D = shape === 'rect' || shape === 'deco' || shape === 'pebble' ? Math.min(W, num(o, 'depth', mm(b.D))) : W;
  const round = mm(b.round);
  let face: FlaconGeom['face'] = 'flat', faceW = W - 2 * round, faceZ = D / 2, band: [number, number] = [round + mm(2), H - round - mm(2)];
  switch (shape) {
    case 'faceted': faceW = W * Math.tan(Math.PI / 8); faceZ = W / 2; break;
    case 'deco': faceW = W - 2 * round; band = [mm(3), H * 0.7 - mm(2)]; break;
    case 'square': faceW = W - 2 * round; faceZ = W / 2; band = [mm(4), H - mm(4)]; break;
    case 'round': face = 'wrap'; faceW = Math.PI * W * 0.5; break;
    case 'column': face = 'wrap'; faceW = Math.PI * W * 0.5; band = [mm(5), H - mm(8)]; break;
    case 'sphere': face = 'wrap'; faceW = Math.PI * W * 0.36; band = [H * 0.2, H * 0.8]; break;
    case 'pebble': face = 'curved'; faceW = W * 0.72; band = [H * 0.2, H * 0.8]; break;
    default: break;
  }
  // Flat front face width: rectangle minus the rounded edges; octagon side = W·tan(22.5°). Round a
  // slim column a label wider than a quarter turn has its ends turned away from the lens.
  const decoW = Math.min(num(o, 'decoW', mm(38)), shape === 'column' ? Math.PI * W * 0.25 : faceW * (shape === 'faceted' ? 0.98 : 0.94));
  const decoH = Math.min(num(o, 'decoH', mm(30)), band[1] - band[0]);
  const decoY = Math.max(band[0], Math.min(num(o, 'decoY', mm(22)), band[1] - decoH));
  return { shape, W, D, H, round, faceW, collarD: mm(17), collarH: mm(7), decoW, decoH, decoY, face, faceZ, band, wall: mm(b.wall), base: mm(b.base), top: mm(7) };
}

function decoSurface(id: string, label: string, g: FlaconGeom, kind: string, ground: string | null, substrate: string): DielineSurface {
  const { decoW: w, decoH: h } = g;
  const isLabel = kind === 'label';
  // The bottle face around the decoration, drawn as context in the editor.
  const left = -(g.faceW - w) / 2, top = -(g.H - g.decoY - h);
  const face = g.shape === 'faceted' || g.shape === 'square' || g.shape === 'deco'
    ? polyToPath(rectPoly(left, top, g.faceW, g.H))
    : g.shape === 'sphere' || g.shape === 'pebble'
      ? polyToPath(ellipsePoly(left + g.faceW / 2, top + g.H / 2, g.faceW / 2, g.H / 2))
      : polyToPath(roundedRectPoly(left, top, g.faceW, g.H, g.shape === 'rect' ? 0 : g.round));
  return {
    id, label, w, h, bleed: isLabel ? mm(1.5) : 0,
    cut: [isLabel ? roundedRectPoly(0, 0, w, h, num({}, 'r', 0)) : rectPoly(0, 0, w, h)],
    cutKind: isLabel ? 'rect' : 'none', folds: [],
    panels: [panel('deco', label, 0, 0, w, h, 'face', isLabel ? mm(2) : 0)],
    zones: [],
    dims: [dim(0, 0, w, 0, -mm(6), fmtMm(w)), dim(0, 0, 0, h, -mm(6), fmtMm(h))],
    substrate, ...(/^#0{6}00$/i.test(substrate) ? { clearOn: '#e3e8ea' } : {}), defaultGround: ground,
    context: { d: face, fill: 'rgba(200,215,225,0.16)', stroke: 'rgba(160,190,210,0.7)', label: 'Bottle face' },
    notes: [isLabel ? (g.face === 'flat' ? 'Paper label on the flat front face.' : 'Paper label wrapped on the curved front.') : kind === 'screen' ? 'Screen print straight onto the glass: the ground is clear glass; use White base for opaque colours.' : 'Acid-etched decoration: artwork becomes a frosted mark in the glass (colour is ignored, tone sets the frost).'],
  };
}

/**
 * What a flacon holds: brimful (inside its heavy glass), and the retail size it's sold as, the
 * nearest standard fill to about 85% of brimful.
 */
export function perfumeCapacity(o: Opts): { brim: number; ml: number; oz: string } {
  const g = flaconGeometry(o);
  const brim = Math.round(((g.W * g.D * g.H * FILL[g.shape]) / (mm(10) ** 3)) * 0.55);
  const sizes = [5, 10, 15, 30, 50, 75, 100, 125, 150, 200];
  const ml = sizes.reduce((a, b) => (Math.abs(b - brim * 0.85) < Math.abs(a - brim * 0.85) ? b : a));
  return { brim, ml, oz: `${(ml / 29.57).toFixed(1)} fl oz` };
}

/** Fraction of the bounding box a shape fills (for the capacity estimate). */
const FILL: Record<FlaconShape, number> = { rect: 1, round: 0.785, faceted: 0.83, deco: 0.92, pebble: 0.6, sphere: 0.5, column: 0.785, square: 0.95 };

function dieline(o: Opts): Dieline {
  const g = flaconGeometry(o);
  const kind = str(o, 'deco', 'label');
  const substrate = kind === 'label' ? '#f5f1e8' : '#00000000';
  const ground = kind === 'label' ? null : null;
  const surfaces = [decoSurface('front', kind === 'label' ? 'Front label' : 'Front decoration', g, kind, ground, substrate)];
  if (bool(o, 'backDeco', false)) surfaces.push(decoSurface('back', kind === 'label' ? 'Back label' : 'Back decoration', g, kind, ground, substrate));
  return {
    surfaces,
    specs: [
      { label: 'Flacon', value: `${fmtMm(g.W)} × ${fmtMm(g.D)} × ${fmtMm(g.H)}` },
      { label: 'Capacity (approx.)', value: `${perfumeCapacity(o).brim} ml, sold as ${perfumeCapacity(o).ml} ml` },
      { label: 'Decoration', value: `${fmtMm(g.decoW)} × ${fmtMm(g.decoH)}` },
    ],
  };
}

export const PERFUME_TEMPLATE: ProductTemplate = {
  id: 'perfume',
  name: 'Perfume bottle',
  category: 'Beauty',
  description: 'Heavy glass flacons (rectangular, round, faceted, Art Deco, pebble, sphere, column, bevelled square) with atomizer and cap in metal, crystal, stone or wood; label, screen print or etched decoration.',
  options: [
    { key: 'shape', label: 'Flacon', group: 'Size', kind: 'select', default: 'rect', choices: [{ value: 'rect', label: 'Rectangular' }, { value: 'round', label: 'Round' }, { value: 'faceted', label: 'Faceted octagon' }, { value: 'deco', label: 'Art Deco stepped' }, { value: 'pebble', label: 'Pebble (oval)' }, { value: 'sphere', label: 'Sphere' }, { value: 'column', label: 'Tall column' }, { value: 'square', label: 'Square, bevelled' }] },
    { key: 'width', label: 'Width', group: 'Size', kind: 'length', default: mm(60), min: mm(30), max: mm(110) },
    { key: 'depth', label: 'Depth', group: 'Size', kind: 'length', default: mm(34), min: mm(15), max: mm(80), when: (o) => o.shape === 'rect' || o.shape === 'deco' || o.shape === 'pebble' || o.shape == null },
    { key: 'height', label: 'Height', group: 'Size', kind: 'length', default: mm(82), min: mm(40), max: mm(160) },
    { key: 'deco', label: 'Decoration', group: 'Print', kind: 'select', default: 'label', choices: [{ value: 'label', label: 'Paper label' }, { value: 'screen', label: 'Screen print on glass' }, { value: 'etched', label: 'Acid-etched (frosted)' }] },
    { key: 'decoW', label: 'Decoration width', group: 'Print', kind: 'length', default: mm(38), min: mm(10), max: mm(100) },
    { key: 'decoH', label: 'Decoration height', group: 'Print', kind: 'length', default: mm(30), min: mm(8), max: mm(140) },
    { key: 'decoY', label: 'Decoration from base', group: 'Print', kind: 'length', default: mm(22), min: 0, max: mm(140) },
    { key: 'backDeco', label: 'Back decoration', group: 'Print', kind: 'toggle', default: false },
    { key: 'glass', label: 'Glass', group: 'Material', kind: 'select', default: 'flint', choices: [{ value: 'flint', label: 'Clear' }, { value: 'blush', label: 'Blush pink' }, { value: 'smoke', label: 'Smoke grey' }, { value: 'amber', label: 'Amber' }, { value: 'frosted', label: 'Frosted' }] },
    { key: 'liquidColor', label: 'Fragrance colour', group: 'Contents', kind: 'color', default: '#f2c98a' },
    { key: 'fill', label: 'Fill level', group: 'Contents', kind: 'slider', default: 0.8, min: 0.05, max: 0.95, step: 0.01, format: (v) => `${Math.round(v * 100)}%` },
    { key: 'cap', label: 'Cap', group: 'Closure', kind: 'select', default: 'cube', choices: [{ value: 'cube', label: 'Cube' }, { value: 'cylinder', label: 'Cylinder' }, { value: 'sphere', label: 'Sphere' }, { value: 'tall', label: 'Tall column' }, { value: 'faceted', label: 'Faceted gem' }, { value: 'bevel', label: 'Bevelled block' }, { value: 'pebble', label: 'Carved pebble' }, { value: 'sculpted', label: 'Sculpted, fluted' }] },
    { key: 'capMaterial', label: 'Cap material', group: 'Closure', kind: 'select', default: 'gold', choices: [{ value: 'gold', label: 'Polished gold' }, { value: 'silver', label: 'Polished silver' }, { value: 'brushed-gold', label: 'Brushed gold' }, { value: 'brushed-silver', label: 'Brushed silver' }, { value: 'black', label: 'Black lacquer' }, { value: 'white', label: 'White ceramic' }, { value: 'wood', label: 'Oak' }, { value: 'walnut', label: 'Walnut' }, { value: 'glass', label: 'Glass' }, { value: 'crystal', label: 'Cut crystal' }, { value: 'marble', label: 'Carrara marble' }, { value: 'onyx', label: 'Black onyx' }, { value: 'color', label: 'Colour lacquer' }] },
    { key: 'capColor', label: 'Cap colour', group: 'Closure', kind: 'color', default: '#8e2c48', when: (o) => o.capMaterial === 'color' },
  ],
  dieline,
  adjust: (key, o): Record<string, string | number | boolean> => {
    if (key !== 'shape') return {};
    const s = str(o, 'shape', 'rect') as FlaconShape;
    const b = BASE[s] ?? BASE.rect;
    const out: Record<string, string | number | boolean> = { width: mm(b.W), height: mm(b.H), depth: mm(b.D) };
    // The bevelled square is classically crowned with a bevelled crystal stopper.
    if (s === 'square') { out.cap = 'bevel'; out.capMaterial = 'crystal'; }
    return out;
  },
  animations: ['turntable', 'hero', 'float', 'reveal'],
};
