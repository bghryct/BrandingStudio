/**
 * Cosmetic squeeze tube: a plastic (or aluminium-laminate, or paper-based) tube printed in the
 * round, filled through its open end and crimped flat. The artwork is the tube's circumference
 * by its length: the front and back faces side by side, meeting at the sides where the tube folds
 * flat at the seal, the crimp seal along the top (the tube stands on its cap, so the seal is up).
 */
import type { Dieline, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, zone } from './geom';

export const SQUEEZE_SIZES = [
  { value: '15', label: '15 ml · Ø19 mm', ml: 15, oz: '0.5 fl oz', D: 19, L: 86 },
  { value: '30', label: '30 ml · Ø25 mm', ml: 30, oz: '1 fl oz', D: 25, L: 104 },
  { value: '50', label: '50 ml · Ø30 mm', ml: 50, oz: '1.7 fl oz', D: 30, L: 118 },
  { value: '75', label: '75 ml · Ø35 mm', ml: 75, oz: '2.5 fl oz', D: 35, L: 128 },
  { value: '100', label: '100 ml · Ø35 mm', ml: 100, oz: '3.4 fl oz', D: 35, L: 150 },
  { value: '150', label: '150 ml · Ø40 mm', ml: 150, oz: '5 fl oz', D: 40, L: 166 },
  { value: '200', label: '200 ml · Ø45 mm', ml: 200, oz: '6.8 fl oz', D: 45, L: 178 },
];

export const SQUEEZE_MATERIALS: Record<string, { label: string; substrate: string }> = {
  white: { label: 'White plastic', substrate: '#f7f6f2' },
  natural: { label: 'Natural (milky)', substrate: '#e7e9e4' },
  kraft: { label: 'Paper-based (kraft)', substrate: '#c4a079' },
  silver: { label: 'Aluminium laminate', substrate: '#c9ccd1' },
};

export function squeezeGeometry(o: Opts) {
  const size = SQUEEZE_SIZES.find((s) => s.value === str(o, 'size')) ?? SQUEEZE_SIZES[2];
  const D = mm(size.D), L = mm(size.L), R = D / 2;
  const C = Math.PI * D;
  /** The crimp seal across the end, and the band above it where the tube flattens. */
  const seal = mm(size.D >= 30 ? 5 : 4);
  const flatten = L * 0.24;
  /** Width of the flat seal: half the circumference, plus the crimp's own spread. */
  const sealW = C / 2 + mm(1.2);
  const cap = str(o, 'cap', 'flip');
  // Caps: a flip-top as wide as the tube (it stands on it), a ribbed screw cap or a tall nozzle cap.
  const capR = cap === 'flip' ? R + mm(0.6) : cap === 'screw' ? Math.max(mm(7), R * 0.62) : Math.max(mm(5.5), R * 0.42);
  const capH = cap === 'flip' ? Math.max(mm(12), D * 0.62) : cap === 'screw' ? Math.max(mm(9), D * 0.42) : Math.max(mm(16), D * 0.95);
  const shoulder = cap === 'flip' ? mm(2.5) : Math.max(mm(4), D * 0.2);
  const neckR = Math.min(capR - mm(0.6), R * 0.55);
  return { size, D, R, L, C, seal, flatten, sealW, cap, capR, capH, shoulder, neckR };
}

function squeeze(o: Opts): Dieline {
  const g = squeezeGeometry(o);
  const material = SQUEEZE_MATERIALS[str(o, 'material', 'white')] ?? SQUEEZE_MATERIALS.white;
  const W = g.C, H = g.L;
  // Lying down (cap to the left), the artwork reads along the tube: turned a quarter anticlockwise.
  const read = str(o, 'pose', 'stand') === 'lie' ? 270 : 0;
  return {
    surfaces: [{
      id: 'body', label: 'Tube', w: W, h: H, bleed: mm(2), cut: [rectPoly(0, 0, W, H)], cutKind: 'rect', folds: [],
      panels: [
        { ...panel('front', 'Front', 0, g.seal, W / 2, H - g.seal, 'face', mm(3)), read },
        { ...panel('back', 'Back', W / 2, g.seal, W / 2, H - g.seal, 'face', mm(3)), read },
      ],
      zones: [
        zone('seal', 'Crimp seal', rectPoly(0, 0, W, g.seal)),
        zone('distortion', 'Flattens toward the seal', rectPoly(0, g.seal, W, g.flatten - g.seal)),
        zone('info', 'Eye mark (sealer registration)', rectPoly(W - mm(9), g.seal + mm(1.5), mm(5), mm(8))),
      ],
      dims: [dim(0, H, W, H, mm(8), `${fmtMm(W)} (circumference)`), dim(W, 0, W, H, mm(8), fmtMm(H))],
      substrate: material.substrate, defaultGround: null,
      notes: [
        'Printed in the round before filling; the top end is flattened and crimped, so the art there widens and flattens on the tube. Keep type out of the band under the seal.',
        'Front and back meet at the tube’s sides, where it folds flat at the seal.',
      ],
    }],
    specs: [
      { label: 'Tube', value: `${g.size.ml} ml · Ø${fmtMm(g.D)} × ${fmtMm(g.L)}` },
      { label: 'Seal', value: `${fmtMm(g.sealW)} wide` },
      { label: 'Cap', value: g.cap === 'flip' ? 'Flip-top' : g.cap === 'screw' ? 'Ribbed screw cap' : 'Nozzle with tall cap' },
    ],
  };
}

export const SQUEEZE_TEMPLATE: ProductTemplate = {
  id: 'squeeze-tube',
  name: 'Squeeze tube',
  category: 'Beauty',
  description: 'Cosmetic tube for creams, cleansers and sunscreen: printed in the round, flattened and crimped at the end, on a flip-top, screw or nozzle cap.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '50', choices: SQUEEZE_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'material', label: 'Tube', group: 'Material', kind: 'select', default: 'white', choices: Object.entries(SQUEEZE_MATERIALS).map(([value, m]) => ({ value, label: m.label })) },
    { key: 'finish', label: 'Finish', group: 'Material', kind: 'select', default: 'satin', choices: [{ value: 'gloss', label: 'Gloss' }, { value: 'satin', label: 'Satin' }, { value: 'matte', label: 'Matte' }, { value: 'soft', label: 'Soft-touch' }] },
    { key: 'cap', label: 'Cap', group: 'Closure', kind: 'select', default: 'flip', choices: [{ value: 'flip', label: 'Flip-top (stands on it)' }, { value: 'screw', label: 'Ribbed screw cap' }, { value: 'nozzle', label: 'Nozzle and tall cap' }] },
    { key: 'capColor', label: 'Cap colour', group: 'Closure', kind: 'select', default: 'white', choices: [{ value: 'white', label: 'White' }, { value: 'black', label: 'Black' }, { value: 'silver', label: 'Silver' }, { value: 'gold', label: 'Gold' }, { value: 'custom', label: 'Custom colour' }] },
    { key: 'capCustom', label: 'Custom cap colour', group: 'Closure', kind: 'color', default: '#e9b8a8', when: (o) => o.capColor === 'custom' },
    { key: 'pose', label: 'Display', group: 'Size', kind: 'select', default: 'stand', choices: [{ value: 'stand', label: 'Standing on its cap' }, { value: 'lie', label: 'Lying down' }], hint: 'Lying down, new designs read along the tube; Starter design › Redesign this product turns what is there' },
  ],
  dieline: squeeze,
  animations: ['turntable', 'hero', 'float', 'reveal'],
};
