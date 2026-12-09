/**
 * Vehicle livery: a panel van's wrap. Each side is a die-cut sheet in the van's own silhouette
 * (front, bonnet, windscreen, roof, rear and both wheel arches), the cab window cut out of it and
 * the door seams marked; the rear doors and the bonnet are smaller sheets. The left side is drawn
 * with the front to the left, the right side with the front to the right, so both read forwards.
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, roundedRectPoly, zone } from './geom';

export interface VanSize {
  value: string;
  label: string;
  /** Length, roof height, sill height above the ground and body width, mm. */
  L: number; roof: number; sill: number; W: number;
  /** Axles from the front, tyre radius, mm. */
  fx: number; rx: number; tyre: number;
  /** Front: bumper top, bonnet front and windscreen base and top (x, z), mm. */
  bumper: number; nose: [number, number]; base: [number, number]; screen: [number, number];
  /** Where the roof starts (a step for the high roof), the cab's rear edge, the window band, mm. */
  roofStart: number; cab: number; belt: number; winTop: number;
}

export const VAN_SIZES: VanSize[] = [
  { value: 'small', label: 'Small · city van, 4.4 m', L: 4400, roof: 1850, sill: 330, W: 1800, fx: 780, rx: 3500, tyre: 305, bumper: 760, nose: [70, 880], base: [720, 1060], screen: [1380, 1740], roofStart: 1520, cab: 2050, belt: 1120, winTop: 1640 },
  { value: 'medium', label: 'Medium · panel van, 5.4 m', L: 5400, roof: 2450, sill: 400, W: 2000, fx: 950, rx: 4250, tyre: 350, bumper: 860, nose: [60, 1010], base: [830, 1190], screen: [1560, 2260], roofStart: 1720, cab: 2420, belt: 1420, winTop: 2120 },
  { value: 'large', label: 'Large · high roof, 6 m', L: 6000, roof: 2750, sill: 420, W: 2050, fx: 960, rx: 4750, tyre: 365, bumper: 880, nose: [60, 1030], base: [840, 1210], screen: [1580, 2280], roofStart: 1820, cab: 2440, belt: 1440, winTop: 2140 },
];

export const VAN_PAINTS = [
  { value: 'white', label: 'White', color: '#f2f3f4' },
  { value: 'silver', label: 'Silver', color: '#c4c8cc' },
  { value: 'grey', label: 'Graphite', color: '#55595f' },
  { value: 'black', label: 'Black', color: '#1c1d20' },
];

type Z = [number, number];

/** The van's side silhouette, ground-up (x from the front, z up), mm. */
export function vanProfile(s: VanSize): Z[] {
  const out: Z[] = [];
  const arcZ = (cx: number, cz: number, r: number, a0: number, a1: number, n: number) => {
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  };
  // Front: bumper, the nose and the bonnet up to the windscreen.
  out.push([20, s.sill + 40], [0, s.sill + 140], [0, s.bumper]);
  arcZ(s.nose[0] + 40, s.nose[1] - 70, 90, Math.PI, Math.PI / 2 + 0.25, 5);
  out.push(s.base);
  // The windscreen, rounding into the roof.
  const [sx, sz] = s.screen;
  out.push([sx - 40, sz - 60]);
  arcZ(s.roofStart, s.roof - 180, 180, Math.PI * 0.82, Math.PI / 2, 6);
  // Roof and rear.
  arcZ(s.L - 70, s.roof - 70, 70, Math.PI / 2, 0, 5);
  out.push([s.L, s.sill + 120], [s.L - 25, s.sill]);
  // Underside with the wheel arches, rear then front.
  for (const ax of [s.rx, s.fx]) {
    const r = s.tyre + 55, cz = s.tyre;
    const a = Math.asin(Math.min(1, (s.sill - cz) / r));
    out.push([ax + Math.cos(a) * r, s.sill]);
    arcZ(ax, cz, r, a, Math.PI - a, 22);
  }
  out.push([40, s.sill]);
  return out;
}

/** Where the nose's rounding meets the bonnet's straight slope, ground-up, mm. */
export function vanNose(s: VanSize): Z {
  const a = Math.PI / 2 + 0.25;
  return [s.nose[0] + 40 + Math.cos(a) * 90, s.nose[1] - 70 + Math.sin(a) * 90];
}

/** The cab door window, ground-up, mm. */
export function vanWindow(s: VanSize): Z[] {
  const [bx, bz] = s.base, [sx, sz] = s.screen;
  const slope = (sx - bx) / (sz - bz);
  const front = (z: number) => bx + (z - bz) * slope + 190;
  return [[front(s.belt), s.belt], [s.cab - 90, s.belt], [s.cab - 90, s.winTop - 40], [s.cab - 130, s.winTop], [front(s.winTop) + 30, s.winTop]];
}

export function vanGeometry(o: Opts) {
  const size = VAN_SIZES.find((x) => x.value === str(o, 'size')) ?? VAN_SIZES[1];
  const paint = VAN_PAINTS.find((x) => x.value === str(o, 'paint')) ?? VAN_PAINTS[0];
  const L = mm(size.L), H = mm(size.roof - size.sill);
  /** Ground-up mm → surface pt (y down from the roof); `mirror` flips the front to the right. */
  const toS = (mirror: boolean) => ([x, z]: Z): P2 => ({ x: mirror ? L - mm(x) : mm(x), y: mm(size.roof - z) });
  // The rear doors (above the bumper, below the roof's edge) and the bonnet (its flat slope).
  const rear = { w: mm(size.W - 60), h: mm(size.roof - size.sill - 340), bottom: mm(size.sill + 250) };
  const nose = vanNose(size);
  const bonnetLen = Math.hypot(size.base[0] - nose[0], size.base[1] - nose[1]) - 80;
  const bonnet = { w: mm(size.W - 260), h: mm(bonnetLen) };
  return {
    size, paint, L, H, rear, bonnet, toS,
    /** The clear cargo panel behind the cab and above the wheel arches, for the main artwork (surface pt, left side). */
    cargo: { x: mm(size.cab + 120), y: mm(170), w: mm(size.L - size.cab - 300), h: mm(size.roof - 170 - (2 * size.tyre + 55 + 80)) },
    /** The cab door below its window, clear of the front arch (surface pt, left side). */
    door: { x: mm(size.fx + size.tyre + 140), y: mm(size.roof - size.belt + 80), w: mm(size.cab - 100 - (size.fx + size.tyre + 140)), h: mm(size.belt - size.sill - 240) },
  };
}

function side(o: Opts, id: 'left' | 'right'): DielineSurface {
  const g = vanGeometry(o);
  const mirror = id === 'right';
  const s = g.size;
  const to = g.toS(mirror);
  const cut = vanProfile(s).map(to);
  const win = vanWindow(s).map(to);
  const mx = (x: number, w = 0) => (mirror ? g.L - x - w : x);
  const seam = (xmm: number, z0: number, z1: number) => rectPoly(mx(mm(xmm)) - mm(6), mm(s.roof - z1), mm(12), mm(z1 - z0));
  const seams = [zone('seam', 'Cab door gap', seam(s.cab, s.sill + 60, s.winTop + 40))];
  if (id === 'right') seams.push(zone('seam', 'Sliding door gap', seam(s.cab + 1350, s.sill + 60, s.roof - 140)));
  // The sliding door's rail runs in a channel along the rear quarter: the wrap is cut along it.
  if (id === 'right') seams.push(zone('seam', 'Sliding door rail', rectPoly(mx(mm(s.cab + 1350), mm(s.L - 180 - s.cab - 1350)), mm(s.roof - (s.belt - 60)) - mm(7), mm(s.L - 180 - s.cab - 1350), mm(14))));
  // The wheels, drawn around the sheet for context.
  const wheels = [s.fx, s.rx].map((ax) => {
    const c = to([ax, s.tyre]);
    return `M${c.x + mm(s.tyre)} ${c.y}A${mm(s.tyre)} ${mm(s.tyre)} 0 1 0 ${c.x - mm(s.tyre)} ${c.y}A${mm(s.tyre)} ${mm(s.tyre)} 0 1 0 ${c.x + mm(s.tyre)} ${c.y}Z`;
  }).join('');
  const label = id === 'left' ? 'Left side' : 'Right side';
  return {
    id, label, w: g.L, h: g.H, bleed: mm(25), cut: [cut], holes: [win], cutKind: 'die', folds: [],
    panels: [panel(id, label, 0, 0, g.L, g.H, 'face', mm(60))],
    zones: [...seams, zone('window', 'Cab window: left clear', win)],
    dims: [dim(0, g.H, g.L, g.H, mm(220), fmtMm(g.L, 0)), dim(mirror ? 0 : g.L, 0, mirror ? 0 : g.L, g.H, mirror ? -mm(160) : mm(160), fmtMm(g.H, 0))],
    substrate: g.paint.color, defaultGround: null,
    context: { d: wheels, fill: '#2b2b30', stroke: 'rgba(255,255,255,0.25)', label: 'Wheels' },
    notes: [
      `${id === 'left' ? 'The front is on the left.' : 'The front is on the right: the artwork reads forwards on both sides.'} Keep the logo and the phone number on the flat cargo panel, clear of the door gaps and the wheel arches.`,
      'Cast vinyl with laminate; the windows are cut out (or covered with perforated film).',
    ],
  };
}

function van(o: Opts): Dieline {
  const g = vanGeometry(o);
  const s = g.size;
  const R = g.rear;
  // Two windows at the top of the rear doors, either side of the centre gap.
  const ww = R.w / 2 - mm(170), wh = mm(440), wy = mm(150);
  const rearWin = [roundedRectPoly(mm(110), wy, ww, wh, mm(40)), roundedRectPoly(R.w / 2 + mm(60), wy, ww, wh, mm(40))];
  const rear: DielineSurface = {
    id: 'rear', label: 'Rear doors', w: R.w, h: R.h, bleed: mm(20),
    cut: [roundedRectPoly(0, 0, R.w, R.h, [mm(110), mm(110), mm(30), mm(30)])], holes: rearWin, cutKind: 'die', folds: [],
    panels: [panel('rear', 'Rear doors', 0, 0, R.w, R.h, 'face', mm(60))],
    zones: [zone('seam', 'Door gap', rectPoly(R.w / 2 - mm(6), 0, mm(12), R.h)), ...rearWin.map((p) => zone('window', 'Rear window: left clear', p))],
    dims: [dim(0, R.h, R.w, R.h, mm(80), fmtMm(R.w, 0)), dim(R.w, 0, R.w, R.h, mm(80), fmtMm(R.h, 0))],
    substrate: g.paint.color, defaultGround: null,
    notes: ['Read from behind in traffic: the name, the website and the phone number, large, below the windows.'],
  };
  const B = g.bonnet;
  const bonnet: DielineSurface = {
    id: 'bonnet', label: 'Bonnet', w: B.w, h: B.h, bleed: mm(20),
    cut: [roundedRectPoly(0, 0, B.w, B.h, mm(90))], cutKind: 'die', folds: [],
    panels: [panel('bonnet', 'Bonnet', 0, 0, B.w, B.h, 'face', mm(50))],
    zones: [], dims: [dim(0, B.h, B.w, B.h, mm(60), fmtMm(B.w, 0)), dim(B.w, 0, B.w, B.h, mm(60), fmtMm(B.h, 0))],
    substrate: g.paint.color, defaultGround: null,
    notes: ['The top of the sheet is the windscreen end.'],
  };
  return {
    surfaces: [side(o, 'left'), side(o, 'right'), rear, bonnet],
    specs: [{ label: 'Van', value: s.label }, { label: 'Paint', value: g.paint.label }, { label: 'Wrap', value: 'Both sides, rear doors and bonnet' }],
  };
}

export const VAN_TEMPLATE: ProductTemplate = {
  id: 'van',
  name: 'Van wrap',
  category: 'Signage',
  description: 'The livery for a panel van: both sides in the van’s own silhouette, the rear doors and the bonnet, on white, silver, graphite or black paint.',
  options: [
    { key: 'size', label: 'Van', group: 'Size', kind: 'select', default: 'medium', choices: VAN_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'paint', label: 'Paint', group: 'Material', kind: 'select', default: 'white', choices: VAN_PAINTS.map((p) => ({ value: p.value, label: p.label })) },
  ],
  dieline: van,
  animations: ['hero', 'turntable'],
};

