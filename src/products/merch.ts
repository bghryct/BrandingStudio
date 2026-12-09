/**
 * Merchandise: an insulated steel water bottle, printed all the way round its straight wall, and
 * a hardcover notebook whose printed case wrap (back, spine, front, with turn-ins) folds round
 * the boards.
 */
import type { Dieline, Opts, ProductTemplate } from './types';
import { num, str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, zone } from './geom';

/* -------------------------------------------------------------------------- */
/* Water bottle                                                                */
/* -------------------------------------------------------------------------- */

export const WATER_BOTTLE_SIZES = [
  { value: '350', label: '350 ml', d: 66, h: 210, ph: 104 },
  { value: '500', label: '500 ml', d: 72, h: 255, ph: 140 },
  { value: '750', label: '750 ml', d: 76, h: 290, ph: 168 },
];

export const BOTTLE_COATS = [
  { value: 'powder', label: 'Powder coat (matte)' },
  { value: 'gloss', label: 'Gloss enamel' },
  { value: 'steel', label: 'Brushed steel' },
];

export function waterBottleGeometry(o: Opts) {
  const s = WATER_BOTTLE_SIZES.find((x) => x.value === str(o, 'size')) ?? WATER_BOTTLE_SIZES[1];
  const D = mm(s.d), H = mm(s.h), R = D / 2;
  const capH = mm(31), shoulderH = mm(26);
  // The straight wall runs from the rounded foot to the shoulder; the print sits low on it.
  const foot = mm(5);
  const wallTop = H - capH - shoulderH;
  const neckR = R * 0.7;
  const y0 = mm(20), ph = mm(s.ph);
  return { size: s, D, H, R, capH, shoulderH, foot, wallTop, neckR, y0, ph, C: Math.PI * D };
}

function waterBottle(o: Opts): Dieline {
  const g = waterBottleGeometry(o);
  const coat = str(o, 'coat', 'powder');
  const substrate = coat === 'steel' ? '#c4c7ca' : str(o, 'color', '#f2f0eb');
  const W = g.C, Hh = g.ph;
  return {
    surfaces: [{
      id: 'wrap', label: 'Bottle wrap', w: W, h: Hh, bleed: mm(1.5), cut: [rectPoly(0, 0, W, Hh)], cutKind: 'none', folds: [],
      panels: [
        panel('front', 'Front (seam at the back)', W * 0.25, 0, W * 0.5, Hh, 'face', mm(4)),
        panel('side', 'Side · turned to the right', W * 0.77, 0, W * 0.2, Hh, 'side', mm(3)),
      ],
      zones: [zone('seam', 'Back: the print meets itself here', rectPoly(W - mm(2), 0, mm(4), Hh))],
      dims: [dim(0, 0, W, 0, -mm(7), `${fmtMm(W)} (all the way round)`), dim(0, 0, 0, Hh, -mm(7), fmtMm(Hh))],
      substrate, defaultGround: null,
      notes: [
        coat === 'steel' ? 'Printed straight onto brushed steel: unprinted areas stay metal; white ink under light colours.' : 'UV-printed onto the coating: the bottle colour shows wherever nothing is printed.',
        `The print wraps the full ${fmtMm(g.C)} circumference; keep type off the back seam.`,
      ],
    }],
    specs: [{ label: 'Bottle', value: g.size.label }, { label: 'Ø × H', value: `${fmtMm(g.D)} × ${fmtMm(g.H)}` }, { label: 'Print area', value: `${fmtMm(W)} × ${fmtMm(Hh)}` }],
  };
}

export const WATER_BOTTLE_TEMPLATE: ProductTemplate = {
  id: 'water-bottle',
  name: 'Water bottle',
  category: 'Drinkware',
  description: 'Insulated steel bottle, powder-coated or bare, printed all the way round; loop, bamboo or steel cap.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: '500', choices: WATER_BOTTLE_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'coat', label: 'Finish', group: 'Material', kind: 'select', default: 'powder', choices: BOTTLE_COATS },
    { key: 'color', label: 'Bottle colour', group: 'Material', kind: 'color', default: '#f2f0eb', when: (o) => o.coat !== 'steel' },
    { key: 'cap', label: 'Cap', group: 'Closure', kind: 'select', default: 'loop', choices: [{ value: 'loop', label: 'Carry loop' }, { value: 'bamboo', label: 'Bamboo' }, { value: 'steel', label: 'Steel' }] },
    { key: 'capColor', label: 'Cap colour', group: 'Closure', kind: 'color', default: '#1c1c1f', when: (o) => o.cap === 'loop' },
  ],
  dieline: waterBottle,
  animations: ['turntable', 'hero', 'float', 'reveal'],
  // Powder-coated in the brand's colour.
  branded: (c) => ({ color: c.primary }),
};

/* -------------------------------------------------------------------------- */
/* Notebook                                                                    */
/* -------------------------------------------------------------------------- */

export const NOTEBOOK_SIZES = [
  { value: 'a5', label: 'A5 (148 × 210 mm)', w: 148, h: 210 },
  { value: 'a6', label: 'A6 (105 × 148 mm)', w: 105, h: 148 },
  { value: 'b5', label: 'B5 (176 × 250 mm)', w: 176, h: 250 },
  { value: 'pocket', label: 'Pocket (90 × 140 mm)', w: 90, h: 140 },
];

export const NOTEBOOK_COVERS = [
  { value: 'printed', label: 'Printed, laminated' },
  { value: 'cloth', label: 'Bookcloth (foil or deboss)' },
  { value: 'kraft', label: 'Kraft board' },
];

export function notebookGeometry(o: Opts) {
  const s = NOTEBOOK_SIZES.find((x) => x.value === str(o, 'size')) ?? NOTEBOOK_SIZES[0];
  const pages = parseInt(str(o, 'pages'), 10) || num(o, 'pages', 192);
  const board = mm(2.5);
  // Text block: 80 gsm paper is about 0.1 mm a leaf (two pages).
  const blockT = mm((pages / 2) * 0.1);
  const W = mm(s.w), H = mm(s.h);
  // The boards overhang the block by 3 mm at the head, tail and fore-edge ("squares").
  const sq = mm(3);
  const Wc = W + sq, Hc = H + 2 * sq;
  const spine = blockT + 2 * board + mm(1);
  const joint = mm(7);
  const turn = mm(15);
  const flatW = 2 * turn + 2 * Wc + 2 * joint + spine, flatH = Hc + 2 * turn;
  const back = { x: turn, y: turn, w: Wc, h: Hc };
  const spineBox = { x: turn + Wc + joint, y: turn, w: spine, h: Hc };
  const front = { x: turn + Wc + joint + spine + joint, y: turn, w: Wc, h: Hc };
  return { size: s, pages, board, blockT, W, H, sq, Wc, Hc, spine, joint, turn, flatW, flatH, back, spineBox, front };
}

function notebook(o: Opts): Dieline {
  const g = notebookGeometry(o);
  const cover = str(o, 'cover', 'printed');
  const substrate = cover === 'kraft' ? '#b48a5c' : cover === 'cloth' ? str(o, 'cloth', '#27384a') : '#ffffff';
  const { flatW: w, flatH: h, turn: t } = g;
  // Mitred corners, so the turn-ins fold in without bulk.
  const k = 2 * t - mm(6);
  const cut = [
    { x: k, y: 0 }, { x: w - k, y: 0 }, { x: w, y: k }, { x: w, y: h - k }, { x: w - k, y: h }, { x: k, y: h }, { x: 0, y: h - k }, { x: 0, y: k },
  ];
  const fx = g.front.x, sx = g.spineBox.x;
  return {
    surfaces: [{
      id: 'cover', label: 'Case wrap', w, h, bleed: mm(3), cut: [cut], cutKind: 'die',
      folds: [
        { pts: [{ x: t, y: 0 }, { x: t, y: h }], kind: 'fold' }, { pts: [{ x: w - t, y: 0 }, { x: w - t, y: h }], kind: 'fold' },
        { pts: [{ x: 0, y: t }, { x: w, y: t }], kind: 'fold' }, { pts: [{ x: 0, y: h - t }, { x: w, y: h - t }], kind: 'fold' },
        { pts: [{ x: g.back.x + g.back.w, y: t }, { x: g.back.x + g.back.w, y: h - t }], kind: 'crease' },
        { pts: [{ x: sx, y: t }, { x: sx, y: h - t }], kind: 'crease' },
        { pts: [{ x: sx + g.spine, y: t }, { x: sx + g.spine, y: h - t }], kind: 'crease' },
        { pts: [{ x: fx, y: t }, { x: fx, y: h - t }], kind: 'crease' },
      ],
      panels: [
        panel('back', 'Back cover', g.back.x, g.back.y, g.back.w, g.back.h, 'face', mm(6)),
        panel('spine', 'Spine', sx, g.spineBox.y, g.spine, g.spineBox.h, 'side', mm(1.5)),
        panel('front', 'Front cover', fx, g.front.y, g.front.w, g.front.h, 'face', mm(6)),
      ],
      zones: [
        zone('distortion', 'Turn-in: wraps inside the boards', [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: t }, { x: 0, y: t }]),
        zone('distortion', 'Turn-in', [{ x: 0, y: h - t }, { x: w, y: h - t }, { x: w, y: h }, { x: 0, y: h }]),
        zone('distortion', 'Joint', rectPoly(g.back.x + g.back.w, t, g.joint, g.Hc)),
        zone('distortion', 'Joint', rectPoly(sx + g.spine, t, g.joint, g.Hc)),
      ],
      dims: [dim(0, 0, w, 0, -mm(9), `${fmtMm(w)} flat`), dim(0, 0, 0, h, -mm(9), fmtMm(h)), dim(sx, h, sx + g.spine, h, mm(9), `Spine ${fmtMm(g.spine)}`)],
      substrate, defaultGround: cover === 'printed' ? '#ffffff' : null,
      notes: [
        `${g.pages} pages make a ${fmtMm(g.spine)} spine; the boards stand ${fmtMm(g.sq)} proud of the pages.`,
        cover === 'cloth' ? 'Bookcloth takes foil and deboss rather than colour print: set the artwork in one colour with a foil or deboss finish.' : 'The 15 mm turn-ins wrap inside the boards and the joints crease beside the spine; keep type inside the panels.',
      ],
    }],
    specs: [
      { label: 'Notebook', value: g.size.label }, { label: 'Pages', value: `${g.pages} · ${str(o, 'ruling', 'lined')}` },
      { label: 'Spine', value: fmtMm(g.spine) }, { label: 'Flat wrap', value: `${fmtMm(w)} × ${fmtMm(h)}` },
    ],
  };
}

export const NOTEBOOK_TEMPLATE: ProductTemplate = {
  id: 'notebook',
  name: 'Notebook',
  category: 'Stationery',
  description: 'Hardcover notebook: printed, bookcloth or kraft case, elastic closure, ribbon marker, ruled pages.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a5', choices: NOTEBOOK_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'pages', label: 'Pages', group: 'Size', kind: 'select', default: '192', choices: ['96', '160', '192', '240'].map((v) => ({ value: v, label: `${v} pages` })) },
    { key: 'cover', label: 'Cover', group: 'Material', kind: 'select', default: 'printed', choices: NOTEBOOK_COVERS },
    { key: 'cloth', label: 'Cloth colour', group: 'Material', kind: 'color', default: '#27384a', when: (o) => o.cover === 'cloth' },
    { key: 'lamination', label: 'Lamination', group: 'Material', kind: 'select', default: 'matte', when: (o) => (o.cover ?? 'printed') === 'printed', choices: [{ value: 'matte', label: 'Matte' }, { value: 'soft-touch', label: 'Soft touch' }, { value: 'gloss', label: 'Gloss' }] },
    { key: 'ruling', label: 'Ruling', group: 'Contents', kind: 'select', default: 'lined', choices: [{ value: 'lined', label: 'Lined' }, { value: 'dotted', label: 'Dotted' }, { value: 'grid', label: 'Squared' }, { value: 'blank', label: 'Blank' }] },
    { key: 'paper', label: 'Paper colour', group: 'Contents', kind: 'color', default: '#f6f1e6' },
    { key: 'endpaper', label: 'Endpapers', group: 'Contents', kind: 'color', default: '#e8e1d2' },
    { key: 'elastic', label: 'Elastic closure', group: 'Closure', kind: 'toggle', default: true },
    { key: 'elasticColor', label: 'Elastic colour', group: 'Closure', kind: 'color', default: '#1d1d20', when: (o) => o.elastic !== false },
    { key: 'ribbon', label: 'Ribbon marker', group: 'Closure', kind: 'toggle', default: true },
    { key: 'ribbonColor', label: 'Ribbon colour', group: 'Closure', kind: 'color', default: '#c0392b', when: (o) => o.ribbon !== false },
  ],
  dieline: notebook,
  animations: ['hero', 'open', 'turntable', 'float', 'reveal'],
  // The ribbon marker in the brand's colour.
  branded: (c) => ({ ribbonColor: c.primary }),
};
