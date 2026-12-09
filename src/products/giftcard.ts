/**
 * Gift, loyalty and membership cards: the ISO/IEC 7810 ID-1 card (85.60 × 53.98 mm, 3.18 mm
 * corners) that slots into a wallet beside a bank card, printed both sides on PVC or board. A gift
 * card can carry a magnetic stripe in its ISO 7811 position, a loyalty card a grid of stamps.
 */
import type { Dieline, DielineSurface, Opts, ProductTemplate, Zone } from './types';
import { bool, str } from './types';
import { dim, fmtMm, mm, panel, rectPoly, roundedRectPoly, zone } from './geom';

export const GIFT_KINDS = [
  { value: 'gift', label: 'Gift card' },
  { value: 'loyalty', label: 'Loyalty stamp card' },
  { value: 'membership', label: 'Membership card' },
];

export const GIFT_MATERIALS = [
  { value: 'pvc', label: 'White PVC · 0.76 mm', color: '#f7f7f4', thick: 0.76, plastic: true },
  { value: 'black', label: 'Black-core PVC · 0.76 mm', color: '#19181a', thick: 0.76, plastic: true },
  { value: 'recycled', label: 'Recycled board · 0.6 mm', color: '#f2ede2', thick: 0.6, plastic: false },
  { value: 'kraft', label: 'Kraft board · 0.6 mm', color: '#b58c5c', thick: 0.6, plastic: false },
];

export const STAMP_COUNTS = [6, 8, 10, 12];

/** ISO 7811: the stripe runs the card's length, 5.54 mm from the top edge, 10.29 mm wide (12.7 mm printed band). */
const STRIPE_TOP = 4.0, STRIPE_H = 12.7;

export function giftCardGeometry(o: Opts) {
  const portrait = str(o, 'orientation', 'landscape') === 'portrait';
  const w = mm(portrait ? 53.98 : 85.6), h = mm(portrait ? 85.6 : 53.98);
  const material = GIFT_MATERIALS.find((m) => m.value === str(o, 'material')) ?? GIFT_MATERIALS[0];
  const kind = str(o, 'kind', 'gift');
  const stamps = STAMP_COUNTS.includes(Number(str(o, 'stamps', '10'))) ? Number(str(o, 'stamps', '10')) : 10;
  // A stripe only on a landscape plastic card that isn't a stamp card.
  const stripe = bool(o, 'stripe', false) && kind !== 'loyalty' && !portrait && material.plastic;
  return { w, h, r: mm(3.18), thickness: mm(material.thick), material, kind, stamps, stripe, portrait, stripeTop: mm(STRIPE_TOP), stripeH: mm(STRIPE_H) };
}

function giftCard(o: Opts): Dieline {
  const g = giftCardGeometry(o);
  const bleed = mm(2);
  const face = (id: string, label: string, zones: Zone[] = []): DielineSurface => ({
    id, label, w: g.w, h: g.h, bleed, cut: [roundedRectPoly(0, 0, g.w, g.h, g.r)], cutKind: 'die', folds: [],
    panels: [panel('card', label, 0, 0, g.w, g.h, 'face', mm(3.5))],
    zones, dims: [dim(0, g.h, g.w, g.h, mm(6), fmtMm(g.w)), dim(g.w, 0, g.w, g.h, mm(6), fmtMm(g.h))],
    substrate: g.material.color, defaultGround: null,
  });
  const backZones = g.stripe ? [zone('nonprint', 'Magnetic stripe (ISO 7811)', rectPoly(-bleed, g.stripeTop, g.w + 2 * bleed, g.stripeH))] : [];
  const kindLabel = GIFT_KINDS.find((k) => k.value === g.kind)?.label ?? 'Card';
  return {
    surfaces: [face('front', 'Front'), face('back', 'Back', backZones)],
    specs: [
      { label: 'Card', value: `${kindLabel} · ISO ID-1, 85.6 × 54 mm` },
      { label: 'Material', value: g.material.label },
      { label: 'Corners', value: 'Rounded 3.18 mm' },
      ...(g.stripe ? [{ label: 'Stripe', value: 'Magnetic, HiCo, ISO 7811' }] : []),
      ...(g.kind === 'loyalty' ? [{ label: 'Stamps', value: `${g.stamps}` }] : []),
      { label: 'Bleed', value: fmtMm(bleed) },
    ],
  };
}

export const GIFT_CARD_TEMPLATE: ProductTemplate = {
  id: 'gift-card',
  name: 'Gift & loyalty card',
  category: 'Stationery',
  description: 'Gift, loyalty stamp or membership card at bank-card size, on PVC or board, with a stripe or stamps.',
  options: [
    { key: 'kind', label: 'Card', group: 'Contents', kind: 'select', default: 'gift', choices: GIFT_KINDS },
    { key: 'stamps', label: 'Stamps', group: 'Contents', kind: 'select', default: '10', choices: STAMP_COUNTS.map((n) => ({ value: String(n), label: `${n} stamps` })), when: (o) => o.kind === 'loyalty', hint: 'The last one is the reward' },
    { key: 'orientation', label: 'Orientation', group: 'Size', kind: 'select', default: 'landscape', choices: [{ value: 'landscape', label: 'Landscape' }, { value: 'portrait', label: 'Portrait' }] },
    { key: 'material', label: 'Material', group: 'Material', kind: 'select', default: 'pvc', choices: GIFT_MATERIALS.map((m) => ({ value: m.value, label: m.label })) },
    { key: 'finish', label: 'Finish', group: 'Material', kind: 'select', default: 'gloss', choices: [{ value: 'gloss', label: 'Gloss' }, { value: 'matte', label: 'Matte' }, { value: 'soft-touch', label: 'Soft-touch' }] },
    { key: 'stripe', label: 'Magnetic stripe', group: 'Construction', kind: 'toggle', default: false, when: (o) => o.kind !== 'loyalty' && o.orientation !== 'portrait', hint: 'For tills that swipe; plastic cards only' },
  ],
  dieline: giftCard,
  animations: ['spin', 'hero', 'float', 'turntable'],
};
