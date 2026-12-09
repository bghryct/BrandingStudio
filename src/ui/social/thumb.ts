/**
 * Small raster thumbnails of posts, for lists that show many at once (the launch calendar): one
 * render per post and brand kit, cached, queued so a long list never blocks the page.
 */
import { useEffect, useState } from 'react';
import type { BrandKit, Product, Project } from '../../model/types';
import { dielineOf } from '../../products';

const cache = new WeakMap<Product, { brand: BrandKit; size: number; url: string }>();
let queue: Promise<unknown> = Promise.resolve();

async function render(project: Project, product: Product, size: number): Promise<string> {
  const [{ compileSurface }, { preloadImages, renderToCanvas }, { ensureProjectFonts }] = await Promise.all([
    import('../../render/compile'), import('../../render/canvasBackend'), import('../../engine/fonts'),
  ]);
  const surface = dielineOf(product).surfaces[0];
  if (!surface) return '';
  await ensureProjectFonts(project);
  const prims = compileSurface(project, product, surface.id, { substrate: true, clip: true });
  await preloadImages(prims);
  const k = Math.min(1, (size * (window.devicePixelRatio || 1)) / Math.max(surface.w, surface.h));
  const canvas = renderToCanvas(prims, { x: 0, y: 0, w: surface.w, h: surface.h }, k, { background: '#ffffff' });
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** A data URL of the post at about `size` CSS pixels on its long side (empty while it renders). */
export function usePostThumb(project: Project, product: Product | null | undefined, size: number): string {
  const hit = product ? cache.get(product) : undefined;
  const fresh = hit && hit.brand === project.brand && hit.size >= size ? hit.url : '';
  const [url, setUrl] = useState(fresh);
  useEffect(() => {
    if (!product) { setUrl(''); return; }
    const c = cache.get(product);
    if (c && c.brand === project.brand && c.size >= size) { setUrl(c.url); return; }
    let live = true;
    const job = queue.then(() => (live ? render(project, product, size) : '')).then((u) => {
      if (u) cache.set(product, { brand: project.brand, size, url: u });
      if (live && u) setUrl(u);
    }).catch(() => undefined);
    queue = job;
    return () => { live = false; };
  }, [project, product, size]);
  return product ? url || fresh : '';
}
