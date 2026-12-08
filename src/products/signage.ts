/**
 * Signage and print promotion: posters, roll-up banners and flyers.
 */
import type { Dieline, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, zone } from './geom';

export const POSTER_SIZES = [
  { value: 'a3', label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  { value: 'a2', label: 'A2 · 420 × 594 mm', w: 420, h: 594 },
  { value: 'a1', label: 'A1 · 594 × 841 mm', w: 594, h: 841 },
  { value: '50x70', label: '50 × 70 cm', w: 500, h: 700 },
  { value: '18x24', label: '18 × 24 in', w: 457.2, h: 609.6 },
  { value: '24x36', label: '24 × 36 in', w: 609.6, h: 914.4 },
];

export function posterGeometry(o: Opts) {
  const s = POSTER_SIZES.find((x) => x.value === str(o, 'size')) ?? POSTER_SIZES[1];
  const landscape = str(o, 'orientation', 'portrait') === 'landscape';
  return { size: s, w: mm(landscape ? s.h : s.w), h: mm(landscape ? s.w : s.h) };
}

function poster(o: Opts): Dieline {
  const g = posterGeometry(o);
  return {
    surfaces: [{
      id: 'poster', label: 'Poster', w: g.w, h: g.h, bleed: mm(3), cut: [rectPoly(0, 0, g.w, g.h)], cutKind: 'rect', folds: [],
      panels: [panel('poster', 'Poster', 0, 0, g.w, g.h, 'face', mm(15))],
      zones: [], dims: [dim(0, g.h, g.w, g.h, mm(12), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(12), fmtMm(g.h))],
      substrate: '#ffffff', defaultGround: '#ffffff',
    }],
    specs: [{ label: 'Poster', value: g.size.label }],
  };
}

export const POSTER_TEMPLATE: ProductTemplate = {
  id: 'poster',
  name: 'Poster',
  category: 'Signage',
  description: 'Posters from A3 to A1 and US sizes, portrait or landscape, framed on a wall in 3D.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a2', choices: POSTER_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'orientation', label: 'Orientation', group: 'Size', kind: 'select', default: 'portrait', choices: [{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }] },
    { key: 'frame', label: 'Frame', group: 'Material', kind: 'select', default: 'black', choices: [{ value: 'black', label: 'Black frame' }, { value: 'oak', label: 'Oak frame' }, { value: 'white', label: 'White frame' }, { value: 'none', label: 'Unframed (clips)' }] },
    { key: 'paper', label: 'Paper', group: 'Material', kind: 'select', default: 'matte', choices: [{ value: 'matte', label: 'Matte 200 gsm' }, { value: 'satin', label: 'Satin' }, { value: 'gloss', label: 'Gloss' }] },
  ],
  dieline: poster,
  animations: ['hero', 'float', 'turntable'],
};

export const ROLLUP_SIZES = [
  { value: '850', label: '850 × 2000 mm', w: 850, h: 2000 },
  { value: '1000', label: '1000 × 2000 mm', w: 1000, h: 2000 },
  { value: '1200', label: '1200 × 2000 mm', w: 1200, h: 2000 },
];

export function rollupGeometry(o: Opts) {
  const s = ROLLUP_SIZES.find((x) => x.value === str(o, 'size')) ?? ROLLUP_SIZES[0];
  // The bottom of the print stays rolled inside the cassette.
  return { size: s, w: mm(s.w), h: mm(s.h + 100), hidden: mm(100) };
}

function rollup(o: Opts): Dieline {
  const g = rollupGeometry(o);
  return {
    surfaces: [{
      id: 'banner', label: 'Banner', w: g.w, h: g.h, bleed: mm(5), cut: [rectPoly(0, 0, g.w, g.h)], cutKind: 'rect', folds: [],
      panels: [panel('banner', 'Visible banner', 0, 0, g.w, g.h - g.hidden, 'face', mm(40))],
      zones: [zone('nonprint', 'Hidden in the base cassette', rectPoly(0, g.h - g.hidden, g.w, g.hidden)), zone('info', 'Below eye level: keep key messages above 800 mm', rectPoly(0, g.h - g.hidden - mm(800), g.w, mm(800)))],
      dims: [dim(0, g.h, g.w, g.h, mm(30), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(30), fmtMm(g.h))],
      substrate: '#ffffff', defaultGround: '#ffffff',
      notes: ['The bottom 100 mm stays in the cassette; the top is held by the clamp rail.'],
    }],
    specs: [{ label: 'Visible', value: g.size.label }, { label: 'Print', value: `${fmtMm(g.w)} × ${fmtMm(g.h)}` }],
  };
}

export const ROLLUP_TEMPLATE: ProductTemplate = {
  id: 'rollup',
  name: 'Roll-up banner',
  category: 'Signage',
  description: 'Pull-up banner for events and shops, standing on its cassette base in 3D.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '850', choices: ROLLUP_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'material', label: 'Material', group: 'Material', kind: 'select', default: 'pvc', choices: [{ value: 'pvc', label: 'Matte PVC' }, { value: 'fabric', label: 'Polyester fabric' }] },
  ],
  dieline: rollup,
  animations: ['hero', 'turntable', 'float'],
};

export const FLYER_SIZES = [
  { value: 'a5', label: 'A5 · 148 × 210 mm', w: 148, h: 210 },
  { value: 'a4', label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  { value: 'a6', label: 'A6 · 105 × 148 mm', w: 105, h: 148 },
  { value: 'dl', label: 'DL · 99 × 210 mm', w: 99, h: 210 },
  { value: 'letter', label: 'US Letter · 8.5 × 11 in', w: 215.9, h: 279.4 },
  { value: 'half', label: 'US Half Letter · 5.5 × 8.5 in', w: 139.7, h: 215.9 },
];

export function flyerGeometry(o: Opts) {
  const s = FLYER_SIZES.find((x) => x.value === str(o, 'size')) ?? FLYER_SIZES[0];
  const landscape = str(o, 'orientation', 'portrait') === 'landscape';
  return { size: s, w: mm(landscape ? s.h : s.w), h: mm(landscape ? s.w : s.h) };
}

function flyer(o: Opts): Dieline {
  const g = flyerGeometry(o);
  const face = (id: string, label: string) => ({
    id, label, w: g.w, h: g.h, bleed: mm(3), cut: [rectPoly(0, 0, g.w, g.h)], cutKind: 'rect' as const, folds: [],
    panels: [panel(id, label, 0, 0, g.w, g.h, 'face' as const, mm(5))],
    zones: [], dims: [dim(0, g.h, g.w, g.h, mm(8), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(8), fmtMm(g.h))],
    substrate: '#ffffff', defaultGround: '#ffffff',
  });
  return { surfaces: [face('front', 'Front'), face('back', 'Back')], specs: [{ label: 'Flyer', value: g.size.label }] };
}

export const FLYER_TEMPLATE: ProductTemplate = {
  id: 'flyer',
  name: 'Flyer',
  category: 'Signage',
  description: 'Double-sided flyers and leaflets: A6 to A4, DL and US sizes.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a5', choices: FLYER_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'orientation', label: 'Orientation', group: 'Size', kind: 'select', default: 'portrait', choices: [{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }] },
    { key: 'paper', label: 'Paper', group: 'Material', kind: 'select', default: 'silk', choices: [{ value: 'silk', label: 'Silk 170 gsm' }, { value: 'uncoated', label: 'Uncoated 150 gsm' }, { value: 'gloss', label: 'Gloss 170 gsm' }] },
  ],
  dieline: flyer,
  animations: ['hero', 'float', 'turntable'],
};
