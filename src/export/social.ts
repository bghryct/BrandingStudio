/**
 * Social and digital formats at their exact pixel size: PNG or JPG, 1× or 2×.
 */
import type { Product, Project } from '../model/types';

export interface SocialExportOptions {
  format?: 'png' | 'jpg';
  /** 1 = the platform's pixel size; 2 = retina. */
  scale?: 1 | 2;
}

/** One social / digital product as an image file. */
export async function exportSocialImage(project: Project, product: Product, opts: SocialExportOptions = {}): Promise<{ blob: Blob; name: string }> {
  void project; void product; void opts;
  throw new Error('Social export is not available yet.');
}
