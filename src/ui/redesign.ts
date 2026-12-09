/**
 * Lay every product out again from the brand kit, its copy and a look (one undo step). Social
 * posts keep their layout family; other products step through the variants in order.
 */
import { useStore } from '../store/store';
import { designProduct } from '../engine/designer';
import { preparePromoFonts } from '../engine/promoDesigner';
import { BRAND_PRESETS, brandCopy } from '../model/brands';
import { useDesignStyle } from './panels/ProductPanel';

export async function redesignAllProducts(lookId = useDesignStyle.getState().style): Promise<number> {
  const s = useStore.getState;
  await preparePromoFonts(s().project.brand);
  const p = s().project;
  const look = (BRAND_PRESETS.find((b) => b.id === lookId) ?? BRAND_PRESETS[0]).look;
  const copy = brandCopy(p.brand);
  const arts = p.products.map((prod, i) => {
    const v = prod.options?.promoVariant;
    return designProduct(prod, { kit: p.brand, copy, look, variant: typeof v === 'number' && Number.isFinite(v) ? v : i });
  });
  s().update((d) => { d.products.forEach((prod, i) => { if (arts[i] && p.products[i]?.id === prod.id) prod.surfaces = arts[i] as typeof prod.surfaces; }); });
  s().select([]);
  return arts.length;
}
