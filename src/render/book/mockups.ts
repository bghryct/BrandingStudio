/**
 * 3D mockups for the brand book's applications pages, rendered off-screen (the 3D view needn't be
 * open) and kept per product version: a product that hasn't changed since its last still keeps
 * it, so the book never re-renders on its own. The 3D code loads only when a mockup is asked for.
 */
import type { Product, Project } from '../../model/types';

interface Entry { key: string; url: string }

const cache = new WeakMap<Product, Entry>();
const ids = new WeakMap<object, number>();
let counter = 0;
const idOf = (o: object) => { let v = ids.get(o); if (v == null) { v = ++counter; ids.set(o, v); } return v; };

/* The product object changes with any edit to it (immer); the brand kit and assets are what else
   its artwork draws on (logo, palette, fonts, placed images). */
const keyOf = (project: Project) => `${idOf(project.brand)}|${idOf(project.assets)}`;

export const MOCKUP_SIZE = { w: 1200, h: 900 };

/** Mockups already rendered for the products as they are now, by product id. */
export function cachedMockups(project: Project, products: Product[]): Record<string, string> {
  const key = keyOf(project);
  const out: Record<string, string> = {};
  for (const p of products) { const e = cache.get(p); if (e && e.key === key) out[p.id] = e.url; }
  return out;
}

/** Products whose mockup is missing or out of date. */
export function staleMockups(project: Project, products: Product[]): Product[] {
  const key = keyOf(project);
  return products.filter((p) => cache.get(p)?.key !== key);
}

// One render at a time: the screen and an export asking together would open two WebGL contexts.
let queue: Promise<unknown> = Promise.resolve();

/** Render the missing mockups (or all, with `force`) and return every current one. */
export function renderMockups(project: Project, products: Product[], o: { force?: boolean; onProgress?: (fraction: number, label: string) => void; signal?: AbortSignal } = {}): Promise<Record<string, string>> {
  const run = async () => {
    const todo = o.force ? products : staleMockups(project, products);
    if (todo.length) {
      const key = keyOf(project);
      const { OffscreenStudio } = await import('../../three/offscreen');
      const studio = await OffscreenStudio.create();
      try {
        for (const [i, p] of todo.entries()) {
          if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
          o.onProgress?.(i / todo.length, `Rendering ${p.name}`);
          await studio.show(project, [p], { signal: o.signal, maxPx: 2048 });
          const still = studio.still(MOCKUP_SIZE.w, MOCKUP_SIZE.h);
          cache.set(p, { key, url: still.toDataURL('image/jpeg', 0.9) });
          // Let the page paint the progress between stills.
          await new Promise((r) => setTimeout(r, 0));
        }
      } finally {
        studio.dispose();
      }
    }
    o.onProgress?.(1, 'Mockups ready');
    return cachedMockups(project, products);
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}
