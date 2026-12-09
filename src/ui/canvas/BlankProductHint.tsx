import React, { useState } from 'react';
import { Wand2, X } from 'lucide-react';
import type { Product } from '../../model/types';
import { useStore } from '../../store/store';
import { BRAND_PRESETS, brandCopy } from '../../model/brands';
import { resolveBook } from '../../render/book/settings';
import { designProduct } from '../../engine/designer';
import { useDesignStyle } from '../panels/ProductPanel';

/** Whether nothing has been placed on any of the product's surfaces yet. */
export const isBlank = (p: Product) => Object.values(p.surfaces).every((s) => !s.elements.length);

/**
 * A blank product (a blank brand's can, or one added with the brand design switched off) showed an
 * empty dieline and nothing else: laying it out from the brand kit lived in a closed section of
 * the Product panel. The canvas now offers it where the eye already is.
 */
export function BlankProductHint({ product }: { product: Product }) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  if (dismissed.has(product.id)) return null;
  const design = () => {
    const s = useStore.getState();
    const p = s.project.products.find((x) => x.id === product.id);
    if (!p) return;
    const style = useDesignStyle.getState();
    const preset = BRAND_PRESETS.find((b) => b.id === style.style) ?? BRAND_PRESETS[0];
    const art = designProduct(p, { kit: s.project.brand, copy: brandCopy(s.project.brand), look: preset.look, variant: style.variant, story: resolveBook(s.project) });
    s.update((d) => { const q = d.products.find((x) => x.id === product.id); if (q) q.surfaces = art; });
    s.select([]);
    s.notify(`${product.name}: designed from the brand kit. ⌘Z to undo.`);
  };
  return (
    <div data-ui className="absolute bottom-14 left-1/2 z-10 w-[min(440px,calc(100%-48px))] -translate-x-1/2 rounded-xl border border-ink-600 bg-ink-900/95 p-4 shadow-2xl backdrop-blur" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" title="Hide" onClick={() => setDismissed((d) => new Set(d).add(product.id))} className="absolute right-2 top-2 rounded p-1 text-ink-500 hover:bg-ink-800 hover:text-ink-200"><X size={13} /></button>
      <div className="pr-6 text-[13px] font-semibold text-ink-100">{product.name} is blank</div>
      <p className="mt-1 text-[11.5px] leading-snug text-ink-300">Lay it out from the brand kit: the logo, the name, the copy and the colours, on every surface. Or start from nothing: press T for type, draw, or drop an image onto the dieline.</p>
      <button type="button" onClick={design} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md bg-rubric px-3 text-[12px] font-medium text-white hover:brightness-110"><Wand2 size={13} /> Design it from the brand kit</button>
    </div>
  );
}
