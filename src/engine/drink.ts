/**
 * What a can or bottle pours, when the 3D drink is left on Automatic: read from what the product
 * says it is (its own artwork, else the brand's line), so a beer brand pours beer, not cola.
 */
import type { LiquidKind } from '../three/pour';
import type { Product, Project } from '../model/types';
import { optionsOf } from '../products';
import { brandCopy } from '../model/brands';

/** A drink setting: one of the kinds, or Automatic (resolved per product with `drinkFor`). */
export type DrinkSetting = LiquidKind | 'auto';

// Not "brew" (cold brew coffee) or "sour" and "mild" (sour cherry juice, a mild roast).
const DARK_BEER = /\b(porter|stout|dunkel|schwarz\w*|bock|brown ale|black ipa)\b/;
const BEER = /\b(ipa|ale|lager|pils\w*|beer|saison|weiss\w*|hefe\w*|helles|kölsch|gose|cider)\b/;
const HAZY = /\b(hazy|neipa|weiss\w*|hefe\w*|witbier)\b/;
const COLA = /\b(cola|root beer|dr\.? pepper)\b/;
const JUICE = /\b(juice|nectar|smoothie|lemonade|orangeade)\b/;
const WATER = /\b(water|seltzer|soda water|tonic|mineral)\b/;

/** `ice: false` where nobody would add it (beer). */
export function drinkFor(project: Project | null, product: Product | null | undefined): { liquid: LiquidKind; color: string | null; ice?: false } {
  if (!project || !product) return { liquid: 'cola', color: null };
  // A bottle already knows what is in it: pour that.
  const inside = optionsOf(product).liquidColor;
  const said = [
    ...Object.values(product.surfaces).flatMap((a) => a.elements.map((e) => (e.type === 'text' ? e.text : ''))),
    brandCopy(project.brand).descriptor, project.brand.tagline ?? '', product.name,
  ].join(' \n ').toLowerCase();
  if (COLA.test(said)) return { liquid: 'cola', color: null };
  if (DARK_BEER.test(said)) return { liquid: 'lager', color: '#3b1a0c', ice: false };
  if (BEER.test(said)) return { liquid: 'lager', color: HAZY.test(said) ? '#f2b347' : null, ice: false };
  if (JUICE.test(said)) return { liquid: 'juice', color: null };
  if (WATER.test(said)) return { liquid: /\b(sparkling|seltzer|soda|tonic|fizz\w*)\b/.test(said) ? 'sparkling' : 'water', color: null };
  if (typeof inside === 'string') return { liquid: 'cola', color: inside };
  return { liquid: 'cola', color: null };
}
