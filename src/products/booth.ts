/**
 * A trade show booth: the back wall (a tension-fabric graphic on an aluminium frame, straight or
 * curved, 3 or 6 m wide in the European sizes, 10 or 20 ft in the American) and a counter in front
 * of it, a stadium-shaped podium whose printed wrap runs across its front and round both ends.
 *
 * The back wall's graphic is the fabric's full face: on a curved wall it is the arc's length, a
 * little more than the wall's width. Where the counter stands in front of the wall is marked, so
 * the key messages go above it.
 */
import type { Dieline, DielineSurface, Opts, ProductTemplate, Zone } from './types';
import { bool, str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, zone } from './geom';

export const BOOTH_SIZES = [
  { value: '3x3', label: '3 × 3 m · wall 3000 × 2250 mm', w: 3000, h: 2250, depth: 3000 },
  { value: '10x10', label: '10 × 10 ft · wall 10 × 8 ft', w: 3048, h: 2438, depth: 3048 },
  { value: '6x3', label: '6 × 3 m · wall 6000 × 2250 mm', w: 6000, h: 2250, depth: 3000 },
  { value: '20x10', label: '20 × 10 ft · wall 20 × 8 ft', w: 6096, h: 2438, depth: 3048 },
];

export const BOOTH_FLOORS = [
  { value: 'charcoal', label: 'Charcoal carpet', color: '#2b2c2f' },
  { value: 'grey', label: 'Grey carpet', color: '#8a8b8e' },
  { value: 'blue', label: 'Navy carpet', color: '#1f2a44' },
  { value: 'wood', label: 'Wood floor', color: '#a77b52' },
  { value: 'white', label: 'White floor', color: '#e9e7e2' },
];

export const COUNTER_TOPS = [
  { value: 'black', label: 'Black', color: '#1b1b1d' },
  { value: 'white', label: 'White', color: '#f1f0ec' },
  { value: 'wood', label: 'Oak', color: '#b48a5f' },
];

/** The counter: 1000 mm wide, 450 mm deep, 1000 mm high (bar height for standing). */
const COUNTER = { w: 1000, d: 450, h: 1000 };

export function boothGeometry(o: Opts) {
  const size = BOOTH_SIZES.find((s) => s.value === str(o, 'size')) ?? BOOTH_SIZES[0];
  const curved = str(o, 'wall', 'straight') === 'curved';
  const W = mm(size.w), H = mm(size.h);
  // A curved wall bows back by a tenth of its width; its fabric is the arc.
  const sag = curved ? W * 0.1 : 0;
  const R = curved ? (W * W / 4 + sag * sag) / (2 * sag) : 0;
  const theta = curved ? 2 * Math.asin(W / 2 / R) : 0;
  const fabricW = curved ? R * theta : W;
  const counter = bool(o, 'counter', true);
  const cw = mm(COUNTER.w), cd = mm(COUNTER.d), ch = mm(COUNTER.h);
  /** The wrap: the straight front and a quarter of each rounded end on either side. */
  const wrapW = cw - cd + (Math.PI * cd) / 2;
  /** The wrap stops under the 30 mm top. */
  const wrapH = ch - mm(30);
  const floor = BOOTH_FLOORS.find((f) => f.value === str(o, 'floor')) ?? BOOTH_FLOORS[0];
  const top = COUNTER_TOPS.find((t) => t.value === str(o, 'top')) ?? COUNTER_TOPS[0];
  return { size, curved, W, H, sag, R, theta, fabricW, counter, cw, cd, ch, wrapW, wrapH, depth: mm(size.depth), floor, top, lights: bool(o, 'lights', true) };
}

function booth(o: Opts): Dieline {
  const g = boothGeometry(o);
  const wallBleed = mm(20);
  const wallZones: Zone[] = [];
  if (g.counter) {
    // Seen from the aisle, the counter hides about the lowest metre of the wall's middle.
    const cx = g.fabricW / 2, hw = g.cw * 0.62;
    wallZones.push(zone('info', 'Behind the counter: keep the messages above it', rectPoly(cx - hw, g.H - g.ch - mm(80), 2 * hw, g.ch + mm(80))));
  }
  const wall: DielineSurface = {
    id: 'wall', label: 'Back wall', w: g.fabricW, h: g.H, bleed: wallBleed, cut: [rectPoly(0, 0, g.fabricW, g.H)], cutKind: 'rect', folds: [],
    panels: [panel('wall', 'Back wall', 0, 0, g.fabricW, g.H, 'face', mm(100))],
    zones: wallZones,
    dims: [dim(0, g.H, g.fabricW, g.H, mm(120), fmtMm(g.fabricW, 0)), dim(g.fabricW, 0, g.fabricW, g.H, mm(120), fmtMm(g.H, 0))],
    substrate: '#ffffff', defaultGround: null,
    notes: [
      'Dye-sublimated stretch fabric with a silicone edge (SEG), pushed into the frame’s groove: 20 mm bleed all round.',
      ...(g.curved ? ['A curved wall: the graphic is the arc’s length, wider than the booth.'] : []),
      'People read it from the aisle, 3 to 10 m away: the logo and one line high up, nothing small.',
    ],
  };
  const surfaces: DielineSurface[] = [wall];
  if (g.counter) {
    const end = (g.wrapW - (g.cw - g.cd)) / 2;
    surfaces.push({
      id: 'counter', label: 'Counter wrap', w: g.wrapW, h: g.wrapH, bleed: mm(10), cut: [rectPoly(0, 0, g.wrapW, g.wrapH)], cutKind: 'rect', folds: [],
      panels: [panel('counter', 'Counter wrap', 0, 0, g.wrapW, g.wrapH, 'face', mm(40))],
      zones: [
        zone('distortion', 'Curves round the end', rectPoly(0, 0, end, g.wrapH)),
        zone('distortion', 'Curves round the end', rectPoly(g.wrapW - end, 0, end, g.wrapH)),
      ],
      dims: [dim(0, g.wrapH, g.wrapW, g.wrapH, mm(60), fmtMm(g.wrapW, 0)), dim(g.wrapW, 0, g.wrapW, g.wrapH, mm(60), fmtMm(g.wrapH, 0))],
      substrate: '#ffffff', defaultGround: null,
      notes: ['The front of the counter between the curves faces the aisle; the ends turn away.'],
    });
  }
  return {
    surfaces,
    specs: [
      { label: 'Booth', value: g.size.label.split(' · ')[0] },
      { label: 'Back wall', value: `${g.curved ? 'Curved' : 'Straight'} · ${fmtMm(g.W, 0)} × ${fmtMm(g.H, 0)}` },
      ...(g.curved ? [{ label: 'Fabric', value: `${fmtMm(g.fabricW, 0)} wide (the arc)` }] : []),
      ...(g.counter ? [{ label: 'Counter', value: '1000 × 450 × 1000 mm' }] : []),
      { label: 'Print', value: 'Dye-sublimated fabric, SEG edge' },
    ],
  };
}

export const BOOTH_TEMPLATE: ProductTemplate = {
  id: 'booth',
  name: 'Trade show booth',
  category: 'Signage',
  description: 'A trade show booth: a fabric back wall, straight or curved, and a counter with a printed wrap, lit from above.',
  options: [
    { key: 'size', label: 'Booth', group: 'Size', kind: 'select', default: '3x3', choices: BOOTH_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'wall', label: 'Back wall', group: 'Construction', kind: 'select', default: 'straight', choices: [{ value: 'straight', label: 'Straight' }, { value: 'curved', label: 'Curved' }] },
    { key: 'counter', label: 'Counter', group: 'Construction', kind: 'toggle', default: true, hint: 'A podium with a printed wrap in front of the wall' },
    { key: 'lights', label: 'Arm lights', group: 'Construction', kind: 'toggle', default: true },
    { key: 'top', label: 'Counter top', group: 'Material', kind: 'select', default: 'black', when: (o) => o.counter !== false, choices: COUNTER_TOPS.map((t) => ({ value: t.value, label: t.label })) },
    { key: 'floor', label: 'Floor', group: 'Material', kind: 'select', default: 'charcoal', choices: BOOTH_FLOORS.map((f) => ({ value: f.value, label: f.label })) },
  ],
  dieline: booth,
  animations: ['hero', 'turntable', 'float'],
};
