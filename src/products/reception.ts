/**
 * A reception sign: the logo in dimensional letters on the wall behind the front desk. The one
 * surface is the letter set, and whatever is designed on it is cut out in the shapes of the
 * artwork (not as a rectangle), in the chosen material and depth, fixed flush to the wall, on
 * stand-offs, or halo-lit with LEDs behind that throw light onto the wall round each letter.
 */
import type { Dieline, DielineSurface, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, mm, panel } from './geom';

export const RECEPTION_WIDTHS = [
  { value: '900', label: '900 mm · small office', w: 900 },
  { value: '1200', label: '1200 mm · studio', w: 1200 },
  { value: '1600', label: '1600 mm · reception', w: 1600 },
  { value: '2400', label: '2400 mm · feature wall', w: 2400 },
];

export const RECEPTION_MATERIALS = [
  { value: 'brushed', label: 'Brushed stainless steel' },
  { value: 'brass', label: 'Brushed brass' },
  { value: 'black', label: 'Matte black' },
  { value: 'white', label: 'White acrylic' },
  { value: 'printed', label: 'Acrylic, faces in the artwork’s colours' },
  { value: 'oak', label: 'Oak' },
];

export const RECEPTION_DEPTHS = [
  { value: '10', label: '10 mm' },
  { value: '20', label: '20 mm' },
  { value: '30', label: '30 mm' },
  { value: '50', label: '50 mm' },
];

export const RECEPTION_MOUNTS = [
  { value: 'flush', label: 'Flush to the wall' },
  { value: 'standoff', label: 'On stand-offs, 25 mm out' },
  { value: 'halo', label: 'Halo-lit: light on the wall behind' },
];

export const RECEPTION_WALLS = [
  { value: 'paint', label: 'Painted plaster' },
  { value: 'concrete', label: 'Polished concrete' },
  { value: 'slats', label: 'Oak slats on felt' },
];

/** The letter set's height for its width: room for a lockup or a stacked logo. */
const ASPECT = 0.36;

export function receptionGeometry(o: Opts) {
  const width = RECEPTION_WIDTHS.find((x) => x.value === str(o, 'width')) ?? RECEPTION_WIDTHS[2];
  const material = RECEPTION_MATERIALS.find((x) => x.value === str(o, 'material')) ?? RECEPTION_MATERIALS[0];
  const depth = RECEPTION_DEPTHS.find((x) => x.value === str(o, 'depth')) ?? RECEPTION_DEPTHS[1];
  const mount = RECEPTION_MOUNTS.find((x) => x.value === str(o, 'mount')) ?? RECEPTION_MOUNTS[1];
  const wall = RECEPTION_WALLS.find((x) => x.value === str(o, 'wall')) ?? RECEPTION_WALLS[0];
  return {
    width, material, mount, wall,
    W: mm(width.w), H: mm(Math.round(width.w * ASPECT)),
    depth: mm(Number(depth.value)),
    /** How far the letters' backs stand off the wall. */
    standoff: mount.value === 'flush' ? 0 : mm(25),
    wallColour: str(o, 'wallColour', '#ebe8e1'),
  };
}

function reception(o: Opts): Dieline {
  const g = receptionGeometry(o);
  const { W, H } = g;
  const surface: DielineSurface = {
    id: 'letters', label: 'Letters', w: W, h: H, bleed: 0, cut: [], cutKind: 'none', folds: [],
    panels: [panel('letters', 'Letters', 0, 0, W, H, 'face', mm(10))],
    zones: [],
    dims: [dim(0, H, W, H, mm(30), fmtMm(W)), dim(W, 0, W, H, mm(30), fmtMm(H))],
    substrate: '#00000000', defaultGround: null,
    notes: [
      'Everything on this surface is cut out as letters, in the shapes of the artwork: the logo, a lockup or a short line. A ground colour makes it one panel.',
      'Strokes thinner than about 6 mm are too fragile to cut at this size: make them bolder.',
      g.material.value === 'printed' ? 'Each letter’s face is printed with the artwork’s colours; the returns (sides) are painted to match.' : `The letters are ${g.material.label.toLowerCase()}: the artwork gives their shapes, the material their colour.`,
    ],
  };
  return {
    surfaces: [surface],
    specs: [
      { label: 'Sign', value: `Dimensional letters, set ${fmtMm(W)} × ${fmtMm(H)}` },
      { label: 'Letters', value: `${g.material.label}, ${fmtMm(g.depth)} deep` },
      { label: 'Fixing', value: g.mount.value === 'flush' ? 'Flush, on studs and a paper template' : g.mount.value === 'halo' ? 'Stand-offs 25 mm, warm white LED halo, driver behind the wall' : 'Stand-off pins 25 mm, on a paper template' },
    ],
  };
}

export const RECEPTION_TEMPLATE: ProductTemplate = {
  id: 'reception',
  name: 'Reception sign',
  category: 'Signage',
  description: 'The logo in dimensional letters on the wall behind the front desk: steel, brass, black, white, printed acrylic or oak, flush, on stand-offs or halo-lit.',
  options: [
    { key: 'width', label: 'Letter set width', group: 'Size', kind: 'select', default: '1600', choices: RECEPTION_WIDTHS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'material', label: 'Letters', group: 'Material', kind: 'select', default: 'brushed', choices: RECEPTION_MATERIALS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'depth', label: 'Depth', group: 'Construction', kind: 'select', default: '20', choices: RECEPTION_DEPTHS },
    { key: 'mount', label: 'Fixing', group: 'Construction', kind: 'select', default: 'standoff', choices: RECEPTION_MOUNTS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'wall', label: 'Wall', group: 'Material', kind: 'select', default: 'paint', choices: RECEPTION_WALLS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'wallColour', label: 'Wall colour', group: 'Material', kind: 'color', default: '#ebe8e1', when: (o) => (o.wall ?? 'paint') === 'paint' },
  ],
  dieline: reception,
  animations: ['reveal', 'hero'],
};
