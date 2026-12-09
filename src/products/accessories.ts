/**
 * Merchandise accessories: an umbrella (eight printed canopy panels, the same design on every
 * panel, two designs alternating, or one printed panel among plain ones) and a lanyard (a
 * dye-sublimated strap with a trigger clip and the ID badge it carries).
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, mm, panel, roundedRectPoly, zone } from './geom';

/* -------------------------------------------------------------------------- */
/* Umbrella                                                                    */
/* -------------------------------------------------------------------------- */

export const UMBRELLA_SIZES = [
  { value: 'compact', label: 'Compact · Ø 95 cm', arc: 950, shaft: 560 },
  { value: 'standard', label: 'Standard · Ø 105 cm', arc: 1050, shaft: 690 },
  { value: 'golf', label: 'Golf · Ø 130 cm', arc: 1300, shaft: 820 },
];

export const UMBRELLA_FABRICS = [
  { value: 'black', label: 'Black', color: '#1b1b1e' },
  { value: 'navy', label: 'Navy', color: '#1d2740' },
  { value: 'white', label: 'White', color: '#f3f2ee' },
  { value: 'red', label: 'Red', color: '#b3261e' },
  { value: 'custom', label: 'Custom…', color: '#5f7a6a' },
];

export const UMBRELLA_PANELS = 8;

/** How far the dome curves: the angle a rib turns through from the top to its tip, radians. */
const DOME = 0.95;
/** How far the edge rises between two rib tips, as a fraction of the rib's length. */
const SCALLOP = 0.035;

export function umbrellaGeometry(o: Opts) {
  const size = UMBRELLA_SIZES.find((x) => x.value === str(o, 'size')) ?? UMBRELLA_SIZES[1];
  const f = UMBRELLA_FABRICS.find((x) => x.value === str(o, 'fabric')) ?? UMBRELLA_FABRICS[0];
  const fabric = f.value === 'custom' ? str(o, 'fabricColor', f.color) : f.color;
  const N = UMBRELLA_PANELS;
  /** Rib length along the canopy, and the radius of the sphere the ribs follow, pt. */
  const Lr = mm(size.arc / 2), Rs = Lr / DOME;
  const half = (v: number) => Rs * Math.sin((v * Lr) / Rs) * Math.sin(Math.PI / N);
  const W = 2 * half(1), H = Lr;
  /** Where a panel's (u across, v down from the top) lands on its flat pattern. */
  const flat = (u: number, v: number): P2 => ({ x: W / 2 + (u - 0.5) * 2 * half(v), y: v * H });
  /** The edge's depth at u: it rises between the ribs. */
  const edge = (u: number) => 1 - SCALLOP * Math.sin(Math.PI * u);
  const layout = str(o, 'layout', 'alternate');
  return { size, fabric, N, Lr, Rs, W, H, half, flat, edge, layout, dome: DOME };
}

function umbrella(o: Opts): Dieline {
  const g = umbrellaGeometry(o);
  const outline: P2[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) outline.push(g.flat(1, (i / n) * g.edge(1)));
  for (let i = 1; i < n; i++) { const u = 1 - i / n; outline.push(g.flat(u, g.edge(u))); }
  for (let i = n; i >= 1; i--) outline.push(g.flat(0, (i / n) * g.edge(0)));
  const where = g.layout === 'alternate' ? ['Panels 1, 3, 5 and 7', 'Panels 2, 4, 6 and 8'] : g.layout === 'single' ? ['One panel; the other seven are plain fabric'] : ['All eight panels'];
  const gore = (id: string, label: string, note: string): DielineSurface => ({
    id, label, w: g.W, h: g.H, bleed: mm(10), cut: [outline], cutKind: 'die', folds: [],
    panels: [panel(id, label, 0, 0, g.W, g.H, 'face', mm(25))],
    zones: [zone('nonprint', 'Top cap: covered by the ferrule', roundedRectPoly(g.W / 2 - mm(25), 0, mm(50), mm(45), mm(10)))],
    dims: [dim(0, g.H, g.W, g.H, mm(25), fmtMm(g.W, 0)), dim(g.W, 0, g.W, g.H, mm(25), fmtMm(g.H, 0))],
    substrate: g.fabric, defaultGround: null,
    notes: [`${note}. The top of the sheet is the centre of the canopy.`, 'Screen- or digitally printed on polyester pongee; keep the logo in the lower half, where the panel is widest.'],
  });
  const surfaces = g.layout === 'alternate'
    ? [gore('panel-a', 'Panel A', where[0]), gore('panel-b', 'Panel B', where[1])]
    : [gore('panel-a', 'Panel', where[0])];
  return {
    surfaces,
    specs: [{ label: 'Umbrella', value: g.size.label }, { label: 'Canopy', value: `${g.N} panels, ${UMBRELLA_FABRICS.find((f) => f.value === str(o, 'fabric'))?.label ?? 'Black'} pongee` }, { label: 'Print', value: where.join(' · ') }],
  };
}

export const UMBRELLA_TEMPLATE: ProductTemplate = {
  id: 'umbrella',
  name: 'Umbrella',
  category: 'Merchandise',
  description: 'An eight-panel umbrella, compact, standard or golf size: the same design on every panel, two alternating, or one printed panel.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'standard', choices: UMBRELLA_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'layout', label: 'Panels', group: 'Print', kind: 'select', default: 'alternate', choices: [{ value: 'alternate', label: 'Two designs, alternating' }, { value: 'same', label: 'One design on every panel' }, { value: 'single', label: 'One printed panel' }] },
    { key: 'fabric', label: 'Canopy', group: 'Material', kind: 'select', default: 'black', choices: UMBRELLA_FABRICS.map((f) => ({ value: f.value, label: f.label })) },
    { key: 'fabricColor', label: 'Custom colour', group: 'Material', kind: 'color', default: '#5f7a6a', when: (o) => o.fabric === 'custom' },
    { key: 'handle', label: 'Handle', group: 'Construction', kind: 'select', default: 'wood', choices: [{ value: 'wood', label: 'Wooden crook' }, { value: 'black', label: 'Black crook' }, { value: 'straight', label: 'Straight, soft-touch' }] },
  ],
  dieline: umbrella,
  animations: ['turntable', 'hero', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Lanyard                                                                     */
/* -------------------------------------------------------------------------- */

export const LANYARD_WIDTHS = [
  { value: '15', label: '15 mm', w: 15 },
  { value: '20', label: '20 mm', w: 20 },
  { value: '25', label: '25 mm', w: 25 },
];

/** The strap's full length (a 450 mm drop) and the ID-1 badge, mm. */
export const LANYARD_LENGTH = 900;
export const BADGE = { w: 54, h: 86, slotW: 13, slotH: 3.2, slotY: 4.5, r: 3.2 };

export function lanyardGeometry(o: Opts) {
  const width = LANYARD_WIDTHS.find((x) => x.value === str(o, 'width')) ?? LANYARD_WIDTHS[1];
  return { width, L: mm(LANYARD_LENGTH), W: mm(width.w), badge: str(o, 'badge', 'card') !== 'none' };
}

function lanyard(o: Opts): Dieline {
  const g = lanyardGeometry(o);
  const strap: DielineSurface = {
    id: 'strap', label: 'Strap', w: g.L, h: g.W, bleed: mm(2), cut: [[{ x: 0, y: 0 }, { x: g.L, y: 0 }, { x: g.L, y: g.W }, { x: 0, y: g.W }]], cutKind: 'rect', folds: [],
    panels: [panel('strap', 'Strap', 0, 0, g.L, g.W, 'band', mm(2))],
    zones: [
      zone('nonprint', 'Sewn into the crimp', [{ x: 0, y: 0 }, { x: mm(25), y: 0 }, { x: mm(25), y: g.W }, { x: 0, y: g.W }]),
      zone('nonprint', 'Sewn into the crimp', [{ x: g.L - mm(25), y: 0 }, { x: g.L, y: 0 }, { x: g.L, y: g.W }, { x: g.L - mm(25), y: g.W }]),
    ],
    dims: [dim(0, g.W, g.L, g.W, mm(8), fmtMm(g.L, 0)), dim(g.L, 0, g.L, g.W, mm(8), fmtMm(g.W, 0))],
    substrate: '#ffffff', defaultGround: '#ffffff',
    notes: ['Dye-sublimated on polyester, both faces the same. The strap runs from the crimp, round the neck and back: type reads along it.'],
  };
  const B = { w: mm(BADGE.w), h: mm(BADGE.h) };
  const slot = roundedRectPoly((B.w - mm(BADGE.slotW)) / 2, mm(BADGE.slotY), mm(BADGE.slotW), mm(BADGE.slotH), mm(BADGE.slotH / 2));
  const badge: DielineSurface = {
    id: 'badge', label: 'Badge', w: B.w, h: B.h, bleed: mm(2), cut: [roundedRectPoly(0, 0, B.w, B.h, mm(BADGE.r))], holes: [slot], cutKind: 'die', folds: [],
    panels: [panel('badge', 'Badge', 0, 0, B.w, B.h, 'face', mm(3.5))],
    zones: [zone('nonprint', 'Slot for the clip', slot)],
    dims: [dim(0, B.h, B.w, B.h, mm(6), fmtMm(B.w)), dim(B.w, 0, B.w, B.h, mm(6), fmtMm(B.h))],
    substrate: '#ffffff', defaultGround: '#ffffff',
    notes: ['A PVC card the size of a bank card (ID-1), printed on the front; the name and role are text to change for each person.'],
  };
  return {
    surfaces: g.badge ? [strap, badge] : [strap],
    specs: [{ label: 'Strap', value: `${g.width.label} × ${LANYARD_LENGTH} mm` }, { label: 'Clip', value: 'Trigger hook with swivel' }, ...(g.badge ? [{ label: 'Badge', value: `${BADGE.w} × ${BADGE.h} mm PVC card` }] : [])],
  };
}

export const LANYARD_TEMPLATE: ProductTemplate = {
  id: 'lanyard',
  name: 'Lanyard',
  category: 'Merchandise',
  description: 'A printed lanyard for staff and events, 15, 20 or 25 mm wide, with a trigger clip and an ID badge for a name and role.',
  options: [
    { key: 'width', label: 'Width', group: 'Size', kind: 'select', default: '20', choices: LANYARD_WIDTHS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'badge', label: 'Badge', group: 'Construction', kind: 'select', default: 'card', choices: [{ value: 'card', label: 'ID badge' }, { value: 'none', label: 'No badge' }] },
  ],
  dieline: lanyard,
  animations: ['hero', 'turntable'],
};
