/**
 * A trifold brochure: one sheet with two parallel folds (a roll or letter fold). The outside carries
 * the flap that folds in first, the back and the cover; the inside opens to three pages. The flap
 * is a few millimetres narrower than the other two panels so it tucks in without buckling.
 */
import type { Dieline, DielinePanel, DielineSurface, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, fmtMm, fold, mm, panel, rectPoly } from './geom';

export const BROCHURE_SIZES = [
  { value: 'a4', label: 'A4 · 297 × 210 mm, folds to 100 × 210 mm', short: 'A4', w: 297, h: 210, tuck: 3 },
  { value: 'letter', label: 'US Letter · 11 × 8.5 in, folds to 3.69 × 8.5 in', short: 'US Letter', w: 279.4, h: 215.9, tuck: 1.6 },
  { value: 'a3', label: 'A3 · 420 × 297 mm, folds to 141 × 297 mm', short: 'A3', w: 420, h: 297, tuck: 3 },
];

export const BROCHURE_STOCKS = [
  { value: 'silk', label: 'Silk 170 gsm', color: '#fbfbf9', paper: 'silk' as const },
  { value: 'uncoated', label: 'Uncoated 150 gsm', color: '#f7f5ef', paper: 'uncoated' as const },
  { value: 'recycled', label: 'Recycled 170 gsm', color: '#eee8dc', paper: 'uncoated' as const },
];

export function brochureGeometry(o: Opts) {
  const size = BROCHURE_SIZES.find((x) => x.value === str(o, 'size')) ?? BROCHURE_SIZES[0];
  const stock = BROCHURE_STOCKS.find((x) => x.value === str(o, 'stock')) ?? BROCHURE_STOCKS[0];
  const W = mm(size.w), H = mm(size.h);
  // Two full panels and the flap, a tuck narrower.
  const P = (W + mm(size.tuck)) / 3;
  const F = W - 2 * P;
  return { size, stock, W, H, P, F, thickness: mm(stock.value === 'uncoated' ? 0.19 : 0.17) };
}

function brochure(o: Opts): Dieline {
  const g = brochureGeometry(o);
  const { W, H, P, F } = g;
  const safe = mm(6);
  const sheet = (id: string, label: string, panels: DielinePanel[], notes: string[]): DielineSurface => ({
    id, label, w: W, h: H, bleed: mm(3), cut: [rectPoly(0, 0, W, H)], cutKind: 'rect',
    folds: panels.slice(1).map((p) => fold(p.x, 0, p.x, H)),
    panels, zones: [],
    dims: [
      dim(0, H, W, H, mm(10), `Flat ${fmtMm(W)}`), dim(W, 0, W, H, mm(8), fmtMm(H)),
      ...panels.map((p) => dim(p.x, 0, p.x + p.w, 0, -mm(6), fmtMm(p.w))),
    ],
    substrate: g.stock.color, defaultGround: null, notes,
  });
  const tuck = `${fmtMm(P - F)} narrower`;
  return {
    surfaces: [
      sheet('outside', 'Outside', [
        panel('flap', 'Inside flap', 0, 0, F, H, 'face', safe),
        panel('back', 'Back', F, 0, P, H, 'face', safe),
        panel('cover', 'Cover', F + P, 0, P, H, 'face', safe),
      ], [`Roll fold: the flap on the left folds in first, under the cover; it is ${tuck} so it tucks in.`, 'The back panel is what shows when the brochure lies face down: contact details and a QR code sit well there.']),
      sheet('inside', 'Inside', [
        panel('inside-left', 'Inside left', 0, 0, P, H, 'face', safe),
        panel('inside-middle', 'Inside middle', P, 0, P, H, 'face', safe),
        panel('inside-right', 'Inside right', 2 * P, 0, F, H, 'face', safe),
      ], ['Opening the cover shows the inside left page beside the flap; opening the flap shows all three pages.']),
    ],
    specs: [
      { label: 'Brochure', value: `${g.size.short}, trifold to ${fmtMm(P)} × ${fmtMm(H)}` },
      { label: 'Fold', value: `Roll (letter) fold, two parallel folds, scored; the flap ${tuck}` },
      { label: 'Stock', value: g.stock.label },
    ],
  };
}

export const BROCHURE_TEMPLATE: ProductTemplate = {
  id: 'brochure',
  name: 'Trifold brochure',
  category: 'Stationery',
  description: 'A folded brochure for the brand: a cover, the story, what the brand stands for, the range and how to get in touch, on one sheet folded in three.',
  options: [
    { key: 'size', label: 'Sheet', group: 'Size', kind: 'select', default: 'a4', choices: BROCHURE_SIZES.map((s) => ({ value: s.value, label: s.label })) },
    { key: 'stock', label: 'Stock', group: 'Material', kind: 'select', default: 'silk', choices: BROCHURE_STOCKS.map((s) => ({ value: s.value, label: s.label })) },
  ],
  dieline: brochure,
  animations: ['open', 'hero', 'turntable', 'float'],
};
