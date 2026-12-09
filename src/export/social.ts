/**
 * Social and digital formats at their exact pixel size: PNG or JPG, 1× or 2×. No bleed, no
 * dieline or safe-zone overlays: what the platform shows. Works without the UI (the Deliver view
 * packages these into its download).
 */
import type { Product, Project } from '../model/types';
import { compileSurface } from '../render/compile';
import { preloadImages, renderToCanvas } from '../render/canvasBackend';
import { ensureProjectFonts } from '../engine/fonts';
import { dielineOf, optionsOf } from '../products';
import { socialFormat } from '../products/social';

export interface SocialExportOptions {
  format?: 'png' | 'jpg';
  /** 1 = the platform's pixel size; 2 = retina. */
  scale?: 1 | 2;
}

const slug = (s: string) => (s || 'brand').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'brand';

/** The format id used in file names: the social format, or template and surface for other products. */
export function socialFormatId(product: Product): string {
  if (product.template === 'social') return socialFormat(optionsOf(product)).id;
  const s = dielineOf(product).surfaces[0];
  return `${product.template}${s ? `-${s.id}` : ''}`;
}

/** `<brand>-<format-id>[@2x].png|jpg` */
export function socialFileName(project: Project, product: Product, opts: SocialExportOptions = {}): string {
  const format = opts.format === 'jpg' ? 'jpg' : 'png';
  return `${slug(project.brand.name)}-${socialFormatId(product)}${opts.scale === 2 ? '@2x' : ''}.${format}`;
}

/** One social / digital product as an image file. */
export async function exportSocialImage(project: Project, product: Product, opts: SocialExportOptions = {}): Promise<{ blob: Blob; name: string }> {
  const format = opts.format === 'jpg' ? 'jpg' : 'png';
  const scale = opts.scale === 2 ? 2 : 1;
  const surface = dielineOf(product).surfaces[0];
  if (!surface) throw new Error(`“${product.name}” has nothing to export.`);
  await ensureProjectFonts(project);
  // The artwork clipped to the trim (social formats have no bleed); 1 px = 1 pt.
  const prims = compileSurface(project, product, surface.id, { substrate: true, clip: true });
  await preloadImages(prims);
  const canvas = renderToCanvas(prims, { x: 0, y: 0, w: surface.w, h: surface.h }, scale, { background: '#ffffff' });
  const type = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob(
    (b) => (b ? res(b) : rej(new Error('the image could not be encoded (too large for this browser?)'))),
    type, format === 'jpg' ? 0.92 : undefined,
  ));
  // Free the pixels now rather than at garbage collection (large exports run back to back).
  canvas.width = canvas.height = 0;
  return { blob, name: socialFileName(project, product, { format, scale }) };
}
