/**
 * The products a new brand launches with, read from what it is ("Small-batch hot sauce" → a sauce
 * bottle, a jar, a gift box…) when the words name something the studio makes. Otherwise the
 * category's starter range stands (a coffee brand's pouch, cup and mug).
 */
import type { BrandPreset } from '../model/brands';
import { mm } from '../model/units';

type Entry = BrandPreset['products'][number];

const tote: Entry = { template: 'tote', name: 'Tote bag' };
const card: Entry = { template: 'card', name: 'Business card' };
const giftBox: Entry = { template: 'tuck-straight', name: 'Gift box' };
const mailer: Entry = { template: 'mailer', name: 'Mailer box' };

const RANGES: { re: RegExp; products: (said: string) => Entry[] }[] = [
  {
    re: /\b(hot sauces?|sauces?|ketchup|condiments?|salsas?|dressings?|marinades?|chil[ie] oil|sriracha|harissa|mustard)\b/,
    products: () => [
      { template: 'bottle', name: 'Sauce bottle', options: { shape: 'apothecary', glass: 'flint', liquidColor: '#a3201a', fill: 0.86 } },
      { template: 'jar', name: 'Sauce jar', options: { fillKind: 'jam', contents: '#9c2414' } },
      giftBox, mailer, tote, card,
    ],
  },
  {
    re: /\b(olive oil|oils?|vinegars?)\b/,
    products: () => [
      { template: 'bottle', name: 'Oil bottle', options: { shape: 'oil', glass: 'green', liquidColor: '#a39222', fill: 0.9 } },
      giftBox, mailer, tote, card,
    ],
  },
  {
    re: /\b(jams?|honey|preserves?|marmalades?|spreads?|nut butters?|peanut butter|chutneys?|curds?)\b/,
    products: (said) => [
      /\bhoney\b/.test(said)
        ? { template: 'jar', name: 'Honey jar', options: { fillKind: 'honey' } }
        : { template: 'jar', name: 'Jar', options: { fillKind: 'jam', contents: '#8e1f2c' } },
      { template: 'tube', name: 'Gift tube', options: { material: 'kraft' } },
      giftBox, tote, card,
    ],
  },
  {
    re: /\b(teas?|matcha|chai|infusions?|tisanes?)\b/,
    products: () => [
      { template: 'pouch', name: 'Tea pouch', options: { film: 'kraft', width: mm(120), height: mm(190), gusset: mm(40) } },
      { template: 'tube', name: 'Tea caddy', options: { material: 'white' } },
      { template: 'tuck-straight', name: 'Tea box' },
      { template: 'mug', name: 'Mug' },
      tote, card,
    ],
  },
  {
    re: /\b(chocolates?|cacao|cocoa|confection\w*|sweets|cand(y|ies)|fudge|toffees?|caramels?|biscuits?|cookies?|brownies?|pralines?|truffles?)\b/,
    products: () => [
      { template: 'sleeve', name: 'Bar sleeve' },
      { template: 'pillow', name: 'Gift pillow box' },
      giftBox, mailer, tote, card,
    ],
  },
  {
    re: /\b(noodles?|ramen|udon|pho|instant soup|cup soups?)\b/,
    products: () => [
      { template: 'noodles', name: 'Noodle cup' },
      { template: 'pouch', name: 'Noodle pack' },
      { template: 'tuck-straight', name: 'Multipack box' },
      tote, card,
    ],
  },
  {
    re: /\b(snacks?|chips|crisps|granola|cereals?|nuts|trail mix|jerky|popcorn|crackers?|pretzels?|muesli|oats)\b/,
    products: () => [
      { template: 'pouch', name: 'Snack pouch' },
      { template: 'tuck-straight', name: 'Carton' },
      mailer, tote, card,
    ],
  },
  {
    re: /\b(bakery|bakes?|bread|breads|pastr(y|ies)|patisserie|cakes?|croissants?|bagels?|donuts?|doughnuts?|sourdough)\b/,
    products: () => [
      { template: 'paper-bag', name: 'Bakery bag' },
      { template: 'tuck-straight', name: 'Cake box' },
      { template: 'cup', name: 'Take-away cup' },
      tote, card,
    ],
  },
];

/** The launch range for what the brand is, or null when the category's own range fits better. */
export function launchRange(what: string): Entry[] | null {
  const said = what.toLowerCase();
  if (!said.trim()) return null;
  // The first range whose words come earliest: "hot sauce gift boxes" is sauce, not a box.
  const hits = RANGES.map((r) => ({ r, at: said.search(r.re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  return hits.length ? hits[0].r.products(said) : null;
}
