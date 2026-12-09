/**
 * Signage and print promotion: posters, roll-up banners, flyers, billboards, restaurant menus, shop
 * signs and pavement A-boards.
 */
import type { Dieline, DielineSurface, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, ellipsePoly, fmtMm, fold, mm, panel, rectPoly, zone } from './geom';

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

/* -------------------------------------------------------------------------- */
/* Billboard                                                                   */
/* -------------------------------------------------------------------------- */

export const BILLBOARD_SIZES = [
  { value: '48-sheet', label: '48-sheet · 6096 × 3048 mm', w: 6096, h: 3048 },
  { value: '96-sheet', label: '96-sheet · 12192 × 3048 mm', w: 12192, h: 3048 },
  { value: 'bulletin', label: 'US bulletin · 48 × 14 ft', w: 14630, h: 4267 },
  { value: '30-sheet', label: 'US poster (30-sheet) · 21.6 × 9.6 ft', w: 6579, h: 2921 },
  { value: '6-sheet', label: '6-sheet street panel · 1200 × 1800 mm', w: 1200, h: 1800 },
];

export function billboardGeometry(o: Opts) {
  const size = BILLBOARD_SIZES.find((x) => x.value === str(o, 'size')) ?? BILLBOARD_SIZES[0];
  const street = size.value === '6-sheet';
  return { size, street, w: mm(size.w), h: mm(size.h), bleed: street ? mm(5) : mm(30) };
}

function billboard(o: Opts): Dieline {
  const g = billboardGeometry(o);
  const safe = Math.min(g.w, g.h) * (g.street ? 0.06 : 0.05);
  return {
    surfaces: [{
      id: 'face', label: g.street ? 'Poster' : 'Billboard', w: g.w, h: g.h, bleed: g.bleed, cut: [rectPoly(0, 0, g.w, g.h)], cutKind: 'rect', folds: [],
      panels: [panel('face', 'Visible area', 0, 0, g.w, g.h, 'face', safe)],
      zones: [], dims: [dim(0, g.h, g.w, g.h, g.h * 0.05, fmtMm(g.w, 0)), dim(g.w, 0, g.w, g.h, g.h * 0.05, fmtMm(g.h, 0))],
      substrate: '#ffffff', defaultGround: '#ffffff',
      notes: g.street
        ? ['Read from a few metres, backlit: the type can be smaller than on a roadside board, but keep it to one message.']
        : ['Read at 50 m in a few seconds: seven words or fewer, the logo large, nothing small. Printers usually want the artwork at 1:10 scale with the bleed.'],
    }],
    specs: [{ label: g.street ? 'Panel' : 'Board', value: g.size.label }, { label: 'Print with bleed', value: `${fmtMm(g.w + 2 * g.bleed, 0)} × ${fmtMm(g.h + 2 * g.bleed, 0)}` }],
  };
}

export const BILLBOARD_TEMPLATE: ProductTemplate = {
  id: 'billboard',
  name: 'Billboard',
  category: 'Signage',
  description: 'Roadside billboards (48- and 96-sheet, US bulletin and 30-sheet) on their structure, or a 6-sheet street panel in its lit case.',
  options: [
    { key: 'size', label: 'Format', group: 'Size', kind: 'select', default: '48-sheet', choices: BILLBOARD_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'mount', label: 'Structure', group: 'Construction', kind: 'select', default: 'monopole', when: (o) => o.size !== '6-sheet', choices: [{ value: 'monopole', label: 'Monopole' }, { value: 'legs', label: 'Two legs, low' }] },
    { key: 'lit', label: 'Lights', group: 'Construction', kind: 'select', default: 'on', choices: [{ value: 'on', label: 'Lit' }, { value: 'off', label: 'Unlit' }] },
  ],
  dieline: billboard,
  animations: ['hero', 'turntable', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Menu                                                                        */
/* -------------------------------------------------------------------------- */

export const MENU_SIZES = [
  { value: 'a4', label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  { value: 'a5', label: 'A5 · 148 × 210 mm', w: 148, h: 210 },
  { value: 'dl', label: 'DL · 99 × 210 mm', w: 99, h: 210 },
  { value: 'letter', label: 'US Letter · 8.5 × 11 in', w: 215.9, h: 279.4 },
];

export const MENU_STOCKS = [
  { value: 'white', label: 'White 350 gsm', color: '#fbfbf8' },
  { value: 'cotton', label: 'Cotton 450 gsm', color: '#f4f0e6' },
  { value: 'kraft', label: 'Kraft 350 gsm', color: '#b58c5c' },
];

export function menuGeometry(o: Opts) {
  const size = MENU_SIZES.find((x) => x.value === str(o, 'size')) ?? MENU_SIZES[0];
  const stock = MENU_STOCKS.find((x) => x.value === str(o, 'stock')) ?? MENU_STOCKS[0];
  const folded = str(o, 'fold', 'bifold') === 'bifold';
  return { size, stock, folded, pw: mm(size.w), ph: mm(size.h), thickness: mm(0.42) };
}

function menu(o: Opts): Dieline {
  const g = menuGeometry(o);
  const pw = g.pw, h = g.ph;
  if (!g.folded) {
    const face = (id: string, label: string): DielineSurface => ({
      id, label, w: pw, h, bleed: mm(3), cut: [rectPoly(0, 0, pw, h)], cutKind: 'rect', folds: [],
      panels: [panel(id, label, 0, 0, pw, h, 'face', mm(8))],
      zones: [], dims: [dim(0, h, pw, h, mm(8), fmtMm(pw)), dim(pw, 0, pw, h, mm(8), fmtMm(h))],
      substrate: g.stock.color, defaultGround: null,
    });
    return { surfaces: [face('front', 'Front'), face('back', 'Back')], specs: [{ label: 'Menu', value: `${g.size.label}, single card` }, { label: 'Stock', value: g.stock.label }] };
  }
  const w = 2 * pw;
  const sheet = (id: string, label: string, left: [string, string], right: [string, string]): DielineSurface => ({
    id, label, w, h, bleed: mm(3), cut: [rectPoly(0, 0, w, h)], cutKind: 'rect', folds: [fold(pw, 0, pw, h)],
    panels: [panel(left[0], left[1], 0, 0, pw, h, 'face', mm(8)), panel(right[0], right[1], pw, 0, pw, h, 'face', mm(8))],
    zones: [], dims: [dim(0, h, w, h, mm(8), `Flat ${fmtMm(w)}`), dim(w, h, w, 0, mm(8), fmtMm(h))],
    substrate: g.stock.color, defaultGround: null,
  });
  return {
    surfaces: [
      { ...sheet('outside', 'Outside', ['back', 'Back'], ['front', 'Cover']), notes: ['Folded down the middle: the cover is the right half of the outside, the back the left.'] },
      sheet('inside', 'Inside', ['inside-left', 'Inside left'], ['inside-right', 'Inside right']),
    ],
    specs: [{ label: 'Menu', value: `${g.size.label}, folded` }, { label: 'Fold', value: 'Side fold, scored' }, { label: 'Stock', value: g.stock.label }],
  };
}

export const MENU_TEMPLATE: ProductTemplate = {
  id: 'menu',
  name: 'Menu',
  category: 'Signage',
  description: 'A restaurant, café or bar menu (or a treatment and price list), folded or as a single card, written for the brand.',
  options: [
    { key: 'fold', label: 'Format', group: 'Construction', kind: 'select', default: 'bifold', choices: [{ value: 'bifold', label: 'Folded (four pages)' }, { value: 'flat', label: 'Single card (two sides)' }] },
    { key: 'size', label: 'Page size', group: 'Size', kind: 'select', default: 'a4', choices: MENU_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'cotton', choices: MENU_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: menu,
  animations: ['open', 'hero', 'turntable', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Shop sign                                                                   */
/* -------------------------------------------------------------------------- */

export const FASCIA_WIDTHS = [
  { value: '2400', label: '2400 × 500 mm', w: 2400, h: 500 },
  { value: '3600', label: '3600 × 600 mm', w: 3600, h: 600 },
  { value: '4800', label: '4800 × 700 mm', w: 4800, h: 700 },
];

export function shopSignGeometry(o: Opts) {
  const kind = str(o, 'kind', 'blade-round');
  if (kind === 'fascia') {
    const f = FASCIA_WIDTHS.find((x) => x.value === str(o, 'fascia')) ?? FASCIA_WIDTHS[1];
    return { kind, label: `Fascia ${f.label}`, w: mm(f.w), h: mm(f.h), round: false };
  }
  const round = kind === 'blade-round';
  return { kind, label: round ? 'Hanging sign Ø 600 mm' : 'Hanging sign 600 × 750 mm', w: mm(600), h: mm(round ? 600 : 750), round };
}

function shopSign(o: Opts): Dieline {
  const g = shopSignGeometry(o);
  const outline = g.round ? ellipsePoly(g.w / 2, g.h / 2, g.w / 2, g.h / 2) : rectPoly(0, 0, g.w, g.h);
  const safe = Math.min(g.w, g.h) * (g.kind === 'fascia' ? 0.12 : 0.1);
  const face = (id: string, label: string): DielineSurface => ({
    id, label, w: g.w, h: g.h, bleed: mm(5), cut: [outline], cutKind: g.round ? 'die' : 'rect', folds: [],
    panels: [panel(id, label, 0, 0, g.w, g.h, 'face', safe)],
    zones: [], dims: [dim(0, g.h, g.w, g.h, mm(30), fmtMm(g.w, 0)), dim(g.w, 0, g.w, g.h, mm(30), fmtMm(g.h, 0))],
    substrate: '#ffffff', defaultGround: '#ffffff',
  });
  if (g.kind === 'fascia') return { surfaces: [{ ...face('fascia', 'Fascia'), notes: ['Above the shop window: the name, large, and little else.'] }], specs: [{ label: 'Sign', value: g.label }] };
  return {
    surfaces: [face('side-a', 'Side A'), { ...face('side-b', 'Side B'), notes: ['The far side, read by people walking the other way: usually the same as side A.'] }],
    specs: [{ label: 'Sign', value: g.label }, { label: 'Faces', value: 'Two, on a wall bracket' }],
  };
}

export const SHOP_SIGN_TEMPLATE: ProductTemplate = {
  id: 'shop-sign',
  name: 'Shop sign',
  category: 'Signage',
  description: 'A hanging sign on a wall bracket (round or upright), or the fascia over the shopfront, painted or lit.',
  options: [
    { key: 'kind', label: 'Sign', group: 'Construction', kind: 'select', default: 'blade-round', choices: [{ value: 'blade-round', label: 'Hanging sign, round' }, { value: 'blade-rect', label: 'Hanging sign, upright' }, { value: 'fascia', label: 'Fascia over the shopfront' }] },
    { key: 'fascia', label: 'Fascia size', group: 'Size', kind: 'select', default: '3600', when: (o) => o.kind === 'fascia', choices: FASCIA_WIDTHS.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'finish', label: 'Finish', group: 'Material', kind: 'select', default: 'painted', choices: [{ value: 'painted', label: 'Painted panel' }, { value: 'lit', label: 'Lit lightbox' }] },
    { key: 'wall', label: 'Wall', group: 'Material', kind: 'select', default: 'brick', choices: [{ value: 'brick', label: 'Brick' }, { value: 'render', label: 'Painted render' }] },
  ],
  dieline: shopSign,
  animations: ['hero', 'turntable', 'float'],
};

/* -------------------------------------------------------------------------- */
/* Pavement sign (A-board)                                                     */
/* -------------------------------------------------------------------------- */

export const ABOARD_SIZES = [
  { value: 'a1', label: 'A1 posters · 594 × 841 mm', w: 594, h: 841 },
  { value: '24x36', label: '24 × 36 in posters', w: 609.6, h: 914.4 },
  { value: 'a0', label: 'A0 posters · 841 × 1189 mm', w: 841, h: 1189 },
];

export const ABOARD_FRAMES = [
  { value: 'silver', label: 'Silver aluminium snap frame', color: '#c9ccd0', metal: true, snap: true },
  { value: 'black', label: 'Black aluminium snap frame', color: '#1d1d1f', metal: true, snap: true },
  { value: 'white', label: 'White powder-coated snap frame', color: '#eeeeeb', metal: false, snap: true },
  { value: 'oak', label: 'Oak frame, printed panels', color: '#b3854f', metal: false, snap: false },
];

export function aboardGeometry(o: Opts) {
  const size = ABOARD_SIZES.find((x) => x.value === str(o, 'size')) ?? ABOARD_SIZES[0];
  const frame = ABOARD_FRAMES.find((x) => x.value === str(o, 'frame')) ?? ABOARD_FRAMES[0];
  // What the frame's lip covers round the poster's edge.
  const overlap = mm(frame.snap ? 12 : 8);
  return { size, frame, W: mm(size.w), H: mm(size.h), overlap };
}

function aboard(o: Opts): Dieline {
  const g = aboardGeometry(o);
  const { W, H, overlap: c } = g;
  const face = (id: string, label: string, note: string): DielineSurface => ({
    id, label, w: W, h: H, bleed: g.frame.snap ? 0 : mm(3), cut: [rectPoly(0, 0, W, H)], cutKind: 'rect', folds: [],
    panels: [panel(id, label, 0, 0, W, H, 'face', c + mm(20))],
    zones: [
      zone('info', 'Under the frame', rectPoly(0, 0, W, c)),
      zone('info', '', rectPoly(0, H - c, W, c)),
      zone('info', '', rectPoly(0, c, c, H - 2 * c)),
      zone('info', '', rectPoly(W - c, c, c, H - 2 * c)),
    ],
    dims: [dim(0, H, W, H, mm(14), fmtMm(W)), dim(W, 0, W, H, mm(14), fmtMm(H))],
    substrate: '#ffffff', defaultGround: '#ffffff',
    notes: [note, g.frame.snap ? `The snap frame's lip covers ${fmtMm(c)} round the edge: keep the copy inside the safe area.` : `The oak frame covers ${fmtMm(c)} round the edge of each printed panel.`],
  });
  return {
    surfaces: [
      face('front', 'Front', 'The side people walking toward the shop see: the brand and one message, read from a few metres.'),
      face('back', 'Back', 'The other side: what is on today, the opening hours, which way to come in.'),
    ],
    specs: [
      { label: 'Sign', value: `Pavement A-board, ${g.size.label}` },
      { label: 'Frame', value: g.frame.label },
      { label: 'Print', value: g.frame.snap ? 'Two posters, 200 gsm blueback or satin, under an anti-glare PVC cover' : 'Two 3 mm aluminium composite panels, direct print, matte laminate' },
    ],
  };
}

export const ABOARD_TEMPLATE: ProductTemplate = {
  id: 'aboard',
  name: 'Pavement sign',
  category: 'Signage',
  description: 'An A-board for the pavement outside the shop, café or bar: the brand on one side, what is on today on the other.',
  options: [
    { key: 'size', label: 'Poster size', group: 'Size', kind: 'select', default: 'a1', choices: ABOARD_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'frame', label: 'Frame', group: 'Material', kind: 'select', default: 'black', choices: ABOARD_FRAMES.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: aboard,
  animations: ['hero', 'turntable'],
};
