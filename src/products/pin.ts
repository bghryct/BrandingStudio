/**
 * An enamel pin: a die-struck metal blank with each colour of the artwork filled with enamel and
 * a raised metal line round every colour, on a printed backing card. Shapes: a circle, a rounded
 * square, a shield, or cut to the artwork itself (the 3D view traces the art and grows it a little
 * for the metal rim). Hard enamel is polished flush with the metal; soft enamel sits a little
 * below the lines, so they stand proud.
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { str } from './types';
import { dim, ellipsePoly, fmtMm, mm, panel, roundedRectPoly, zone } from './geom';

export const PIN_SIZES = [
  { value: '20', label: '20 mm', d: 20 },
  { value: '25', label: '25 mm', d: 25 },
  { value: '32', label: '32 mm', d: 32 },
  { value: '38', label: '38 mm', d: 38 },
];

export const PIN_SHAPES = [
  { value: 'circle', label: 'Circle' },
  { value: 'rounded', label: 'Rounded square' },
  { value: 'shield', label: 'Shield' },
  { value: 'art', label: 'Cut to the artwork' },
];

export const PIN_METALS = [
  { value: 'gold', label: 'Gold', color: '#e2c06a', rough: 0.16 },
  { value: 'silver', label: 'Silver', color: '#d9dbde', rough: 0.14 },
  { value: 'black', label: 'Black nickel', color: '#46474b', rough: 0.2 },
  { value: 'rose', label: 'Rose gold', color: '#e6ad94', rough: 0.16 },
  { value: 'copper', label: 'Antique copper', color: '#b8774f', rough: 0.32 },
];

export const PIN_ENAMELS = [
  { value: 'hard', label: 'Hard enamel (polished flush)' },
  { value: 'soft', label: 'Soft enamel (metal lines raised)' },
];

/** The shield: flat top with rounded corners, sides running down to a point (w × h, y down). */
function shieldPoly(w: number, h: number): P2[] {
  const out: P2[] = [];
  const r = w * 0.1;
  out.push({ x: r, y: 0 }, { x: w - r, y: 0 });
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); out.push({ x: w - r + r * Math.cos(a), y: r + r * Math.sin(a) }); }
  // Down the right side and curving in to the point, then back up the left.
  const n = 24;
  const side: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = r + (h - r) * t;
    const x = w / 2 + (w / 2) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.38) / 0.62), 1.7)));
    side.push({ x, y });
  }
  out.push(...side);
  for (let i = side.length - 2; i >= 1; i--) out.push({ x: w - side[i].x, y: side[i].y });
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * (Math.PI / 2); out.push({ x: r + r * Math.cos(a), y: r + r * Math.sin(a) }); }
  return out;
}

export function pinGeometry(o: Opts) {
  const size = PIN_SIZES.find((x) => x.value === str(o, 'size')) ?? PIN_SIZES[1];
  const shape = PIN_SHAPES.find((x) => x.value === str(o, 'shape')) ?? PIN_SHAPES[0];
  const metal = PIN_METALS.find((x) => x.value === str(o, 'metal')) ?? PIN_METALS[0];
  const enamel = PIN_ENAMELS.find((x) => x.value === str(o, 'enamel')) ?? PIN_ENAMELS[0];
  const D = mm(size.d);
  const w = shape.value === 'shield' ? D * 0.84 : D, h = D;
  const outline: P2[] = shape.value === 'circle' ? ellipsePoly(w / 2, h / 2, w / 2, h / 2, 128)
    : shape.value === 'rounded' ? roundedRectPoly(0, 0, w, h, w * 0.2)
    : shape.value === 'shield' ? shieldPoly(w, h)
    : roundedRectPoly(0, 0, w, h, 0);
  const card = str(o, 'card', 'card') === 'card';
  /** The backing card (a business card turned upright) and where the pin sits on it. */
  const cardW = mm(55), cardH = mm(85);
  return { size, shape, metal, enamel, D, w, h, outline, card, cardW, cardH, pinAt: { x: cardW / 2, y: cardH * 0.5 }, rim: mm(0.55), thickness: mm(1.4) };
}

function pin(o: Opts): Dieline {
  const g = pinGeometry(o);
  const art = g.shape.value === 'art';
  const face: DielineSurface = {
    id: 'pin', label: 'Pin', w: g.w, h: g.h, bleed: 0, cut: art ? [] : [g.outline], cutKind: art ? 'none' : 'die', folds: [],
    panels: [panel('pin', 'Pin', 0, 0, g.w, g.h, 'face', mm(1.2))],
    zones: [],
    dims: [dim(0, g.h, g.w, g.h, mm(4), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(4), fmtMm(g.h))],
    substrate: art ? '#00000000' : g.metal.color, defaultGround: null,
    notes: [
      'Each flat colour becomes its own enamel fill, with a metal line round it: keep to a few solid colours, no gradients or photographs, and lines no finer than 0.3 mm.',
      art ? 'Cut to the artwork: the pin follows the outline of what is designed here, grown by a 0.6 mm metal rim. Anything not painted is open.' : `The ${g.shape.label.toLowerCase()} blank has a ${fmtMm(g.rim)} metal rim round the edge.`,
    ],
  };
  const surfaces = [face];
  if (g.card) {
    const slot = roundedRectPoly(g.cardW / 2 - mm(9), mm(4.5), mm(18), mm(4), mm(2));
    surfaces.push({
      id: 'card', label: 'Backing card', w: g.cardW, h: g.cardH, bleed: mm(2), cut: [roundedRectPoly(0, 0, g.cardW, g.cardH, mm(3))], holes: [slot], cutKind: 'die', folds: [],
      panels: [panel('card', 'Backing card', 0, 0, g.cardW, g.cardH, 'face', mm(4))],
      zones: [
        zone('nonprint', 'Hanging slot', roundedRectPoly(g.cardW / 2 - mm(11), mm(3.5), mm(22), mm(6), mm(3))),
        zone('info', 'Where the pin sits', ellipsePoly(g.pinAt.x, g.pinAt.y, g.w / 2 + mm(2), g.h / 2 + mm(2), 64)),
      ],
      dims: [dim(0, g.cardH, g.cardW, g.cardH, mm(5), fmtMm(g.cardW)), dim(g.cardW, 0, g.cardW, g.cardH, mm(5), fmtMm(g.cardH))],
      substrate: '#ffffff', defaultGround: '#ffffff',
      notes: ['400 gsm board; the pin’s post goes through the card at the marked spot and the clutch holds it behind.'],
    });
  }
  return {
    surfaces,
    specs: [
      { label: 'Pin', value: `${g.shape.label}, ${g.size.label}` },
      { label: 'Metal', value: g.metal.label },
      { label: 'Enamel', value: g.enamel.label },
      { label: 'Back', value: g.card ? 'One post, rubber clutch, on a 55 × 85 mm backing card' : 'One post, rubber clutch' },
    ],
  };
}

export const PIN_TEMPLATE: ProductTemplate = {
  id: 'pin',
  name: 'Enamel pin',
  category: 'Merchandise',
  description: 'A die-struck enamel pin: a circle, a rounded square, a shield or cut to the artwork, in gold, silver, black nickel, rose gold or copper, with hard or soft enamel, on a backing card.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '25', choices: PIN_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'shape', label: 'Shape', group: 'Size', kind: 'select', default: 'circle', choices: PIN_SHAPES },
    { key: 'metal', label: 'Metal', group: 'Material', kind: 'select', default: 'gold', choices: PIN_METALS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'enamel', label: 'Enamel', group: 'Material', kind: 'select', default: 'hard', choices: PIN_ENAMELS },
    { key: 'card', label: 'Backing card', group: 'Construction', kind: 'select', default: 'card', choices: [{ value: 'card', label: 'On a printed backing card' }, { value: 'none', label: 'The pin on its own' }] },
  ],
  dieline: pin,
  animations: ['hero', 'float', 'turntable'],
};
