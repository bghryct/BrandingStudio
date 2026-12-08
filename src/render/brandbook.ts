/**
 * The brand book: guideline pages generated from the project (cover, contents, brand story, logo
 * and its variations, clear space and minimum size, misuse, colour, typography, graphic elements,
 * imagery and applications), as display-list primitives, so the same pages show on screen and
 * export as PDF and PNG.
 */
import type { Project } from '../model/types';
import type { Prim } from './primitives';

export type BookFormat = 'a4' | 'letter' | 'slides';

export interface BookOptions {
  format?: BookFormat;
  /** Section ids to include (default: all). */
  sections?: string[];
  /** Product mockup images (data URLs or canvases) keyed by product id, for the applications pages. */
  mockups?: Record<string, HTMLCanvasElement | string>;
}

export interface BookPage {
  id: string;
  title: string;
  w: number;
  h: number;
  prims: Prim[];
}

/** The pages of the brand book. */
export function brandBookPages(project: Project, opts: BookOptions = {}): BookPage[] {
  void project; void opts;
  return [];
}

/** The brand book as a print-ready PDF (vector where possible). */
export async function exportBrandBookPdf(project: Project, opts: BookOptions = {}): Promise<Uint8Array> {
  void project; void opts;
  throw new Error('The brand book PDF is not available yet.');
}
