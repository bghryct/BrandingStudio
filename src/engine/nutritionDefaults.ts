/**
 * A nutrition panel starts from the pack it is on: one can, bottle or cup as the serving with its
 * size from the pack's options, typical values for a drink, a dry food or instant noodles to edit,
 * and the US label for packs sized in ounces (the 12 and 16 oz cans), the EU / UK table otherwise.
 */
import type { NutritionElement, Product, Project } from '../model/types';
import { optionsOf } from '../products';
import { canGeometry } from '../products/cans';
import { bottleDef } from '../products/bottles';
import { noodleGeometry } from '../products/noodles';
import { defaultFacts, type FoodKind } from './generators/nutrition';
import { brandCopy } from '../model/brands';

type Defaults = Pick<NutritionElement, 'format' | 'servingLabel' | 'servingSize' | 'unit' | 'servings' | 'facts'>;

function pack(servingLabel: string, servingSize: number, unit: 'g' | 'ml', servings: number, format: 'us' | 'eu', kind: FoodKind, kcal?: number): Defaults {
  return { format, servingLabel, servingSize, unit, servings, facts: defaultFacts(kind, servingSize, kcal) };
}

/** Defaults for a panel on this product; `kcal` (per serving) when a drink's copy states its energy. */
export function nutritionFor(product: Product | undefined, kcal?: number): Defaults {
  const o = product ? optionsOf(product) : {};
  switch (product?.template) {
    case 'can': { const s = canGeometry(o).size; return pack('1 can', s.ml, 'ml', 1, /oz\)/.test(s.label) ? 'us' : 'eu', 'drink', kcal); }
    case 'bottle': return pack('1 bottle', bottleDef(o).ml, 'ml', 1, 'eu', 'drink', kcal);
    case 'noodles': { const s = noodleGeometry(o).size; return pack('1 cup', s.g, 'g', 1, 'eu', 'noodles'); }
    case 'pouch': return pack('1 portion', 30, 'g', 8, 'eu', 'food');
    default: return pack('1 portion', 30, 'g', 1, 'us', 'food');
  }
}

/** The energy a pack's own copy states ("42 kcal per can"), if any. */
export function statedKcal(copy: string): number | undefined {
  const m = copy.match(/(\d+(?:[.,]\d+)?)\s*kcal/i);
  return m ? parseFloat(m[1].replace(',', '.')) : undefined;
}

export function nutritionDefaults(project: Project, productId: string | null): Partial<NutritionElement> {
  return nutritionFor(project.products.find((x) => x.id === productId), statedKcal(brandCopy(project.brand).ingredients));
}
