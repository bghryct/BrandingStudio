/**
 * A presentation folder: the cover a proposal, a press kit or a welcome pack goes out in. One
 * sheet folds into a front and back cover (with a spine for thicker packs) and a pocket on the
 * inside right with slits for a business card. Printed outside and inside; the pocket's face is
 * a surface of its own (it folds up from the bottom of the inside back). The folder comes with
 * what goes in it: a letterhead sheet and a business card, designed with the rest.
 */
import type { Dieline, DielineSurface, Opts, P2, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, fold, mm, panel, rectPoly, roundedRectPoly, zone } from './geom';

export const FOLDER_SIZES = [
  { value: 'a4', label: 'A4 · 220 × 310 mm', w: 220, h: 310, sheet: { w: 210, h: 297 }, pocket: 100 },
  { value: 'letter', label: 'US Letter · 9 × 12 in', w: 228.6, h: 304.8, sheet: { w: 215.9, h: 279.4 }, pocket: 101.6 },
];

export const FOLDER_SPINES = [
  { value: '0', label: 'No spine (up to 20 sheets)', w: 0 },
  { value: '5', label: '5 mm spine (up to 50 sheets)', w: 5 },
];

export const FOLDER_STOCKS = [
  { value: 'white', label: 'Bright white 350 gsm, matte laminate', color: '#fbfbf8', rough: 0.6 },
  { value: 'soft', label: 'White 400 gsm, soft-touch laminate', color: '#f7f6f2', rough: 0.85 },
  { value: 'uncoated', label: 'Uncoated cotton 400 gsm', color: '#f4f0e6', rough: 0.95 },
  { value: 'kraft', label: 'Kraft 350 gsm', color: '#b58c5c', rough: 0.9 },
];

export function folderGeometry(o: Opts) {
  const size = FOLDER_SIZES.find((x) => x.value === str(o, 'size')) ?? FOLDER_SIZES[0];
  const spine = FOLDER_SPINES.find((x) => x.value === str(o, 'spine')) ?? FOLDER_SPINES[0];
  const stock = FOLDER_STOCKS.find((x) => x.value === str(o, 'stock')) ?? FOLDER_STOCKS[0];
  const W = mm(size.w), H = mm(size.h), S = mm(spine.w), P = mm(size.pocket);
  /** The card slits on the pocket's face: a business card's two lower corners tuck in. */
  const card = { w: mm(85), h: mm(55) };
  const slot = { x: W - mm(20) - card.w, y: mm(18), w: card.w, h: card.h };
  return { size, spine, stock, W, H, S, P, card, slot, sheet: { w: mm(size.sheet.w), h: mm(size.sheet.h) }, thickness: mm(stock.value === 'white' ? 0.42 : 0.5) };
}

/** The two slits a card's lower corners tuck into (thin cuts across the corners, 12 mm long). */
export function folderSlits(g: ReturnType<typeof folderGeometry>): P2[][] {
  const { x, y, w, h } = g.slot;
  const L = mm(12), t = mm(0.4);
  const slit = (cx: number, cy: number, dx: number, dy: number): P2[] => {
    const nx = -dy * t, ny = dx * t;
    return [{ x: cx - dx * L / 2 + nx, y: cy - dy * L / 2 + ny }, { x: cx + dx * L / 2 + nx, y: cy + dy * L / 2 + ny }, { x: cx + dx * L / 2 - nx, y: cy + dy * L / 2 - ny }, { x: cx - dx * L / 2 - nx, y: cy - dy * L / 2 - ny }];
  };
  const k = Math.SQRT1_2;
  return [slit(x + mm(5), y + h - mm(5), k, k), slit(x + w - mm(5), y + h - mm(5), -k, k)];
}

function folder(o: Opts): Dieline {
  const g = folderGeometry(o);
  const { W, H, S, P } = g;
  const SW = 2 * W + S;
  const spread = (id: string, label: string, left: [string, string], right: [string, string], note: string): DielineSurface => ({
    id, label, w: SW, h: H, bleed: mm(3), cut: [rectPoly(0, 0, SW, H)], cutKind: 'die',
    folds: S ? [fold(W, 0, W, H), fold(W + S, 0, W + S, H)] : [fold(W, 0, W, H)],
    panels: [
      panel(left[0], left[1], 0, 0, W, H, 'face', mm(10)),
      ...(S ? [panel(`${id}-spine`, 'Spine', W, 0, S, H, 'side', 0)] : []),
      panel(right[0], right[1], W + S, 0, W, H, 'face', mm(10)),
    ],
    zones: id === 'inside' ? [zone('info', 'Under the pocket', rectPoly(W + S, H - P, W, P))] : [],
    dims: [dim(0, H, SW, H, mm(12), fmtMm(SW)), dim(SW, 0, SW, H, mm(12), fmtMm(H))],
    substrate: g.stock.color, defaultGround: null,
    notes: [note],
  });
  const pocket: DielineSurface = {
    id: 'pocket', label: 'Pocket', w: W, h: P, bleed: mm(3), cut: [rectPoly(0, 0, W, P)], holes: folderSlits(g), cutKind: 'die', folds: [],
    panels: [panel('pocket', 'Pocket', 0, 0, W, P, 'face', mm(8))],
    zones: [zone('info', 'Business card', roundedRectPoly(g.slot.x, g.slot.y, g.slot.w, g.slot.h, mm(1)))],
    dims: [dim(0, P, W, P, mm(10), fmtMm(W)), dim(W, 0, W, P, mm(10), fmtMm(P))],
    substrate: g.stock.color, defaultGround: null,
    notes: ['The pocket folds up from the bottom of the inside back and is glued at its sides. The slits hold a business card by its lower corners.'],
  };
  const insert: DielineSurface = {
    id: 'insert', label: 'Letterhead insert', w: g.sheet.w, h: g.sheet.h, bleed: 0, cut: [rectPoly(0, 0, g.sheet.w, g.sheet.h)], cutKind: 'rect', folds: [],
    panels: [panel('insert', 'Sheet', 0, 0, g.sheet.w, g.sheet.h, 'face', mm(15))],
    zones: [], dims: [dim(0, g.sheet.h, g.sheet.w, g.sheet.h, mm(10), fmtMm(g.sheet.w))],
    substrate: '#ffffff', defaultGround: null,
    notes: ['The first sheet in the folder: the letterhead, or the cover page of the proposal.'],
  };
  const card: DielineSurface = {
    id: 'card', label: 'Business card', w: g.card.w, h: g.card.h, bleed: mm(2), cut: [roundedRectPoly(0, 0, g.card.w, g.card.h, mm(0.5))], cutKind: 'die', folds: [],
    panels: [panel('card', 'Card', 0, 0, g.card.w, g.card.h, 'face', mm(4))],
    zones: [], dims: [dim(0, g.card.h, g.card.w, g.card.h, mm(6), fmtMm(g.card.w))],
    substrate: '#ffffff', defaultGround: null,
    notes: ['The card in the pocket’s slits.'],
  };
  return {
    surfaces: [
      spread('outside', 'Outside', ['back', 'Back cover'], ['front', 'Front cover'], 'The outside: the back cover on the left, the front on the right.'),
      spread('inside', 'Inside', ['inside-front', 'Inside front'], ['inside-back', 'Inside back'], 'The inside: the front cover’s inside on the left, the back’s on the right, under the pocket.'),
      pocket, insert, card,
    ],
    specs: [
      { label: 'Folder', value: g.size.label },
      { label: 'Spine', value: g.spine.label },
      { label: 'Stock', value: g.stock.label },
      { label: 'Pocket', value: `${fmtMm(P)} deep, inside right, with business card slits` },
    ],
  };
}

export const FOLDER_TEMPLATE: ProductTemplate = {
  id: 'folder',
  name: 'Presentation folder',
  category: 'Stationery',
  description: 'A pocket folder for proposals, press kits and welcome packs: covers outside and in, a pocket with business card slits, and the letterhead and card that go in it.',
  options: [
    { key: 'size', label: 'Size', group: 'Size', kind: 'select', default: 'a4', choices: FOLDER_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'spine', label: 'Spine', group: 'Construction', kind: 'select', default: '0', choices: FOLDER_SPINES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'white', choices: FOLDER_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: folder,
  animations: ['open', 'hero', 'float'],
};
