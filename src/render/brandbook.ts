/**
 * The brand book: guideline pages generated from the project (cover, contents, brand story, strategy, logo
 * and its variations, clear space and minimum size, misuse, colour, typography, graphic elements,
 * icons, photography and illustration direction, applications, social, motion, stationery and a back cover), as display-list primitives, so the same
 * pages show on screen and export as PDF and PNG.
 *
 * Sections are built in book/*. Each section is memoised on what it reads (the brand kit, the
 * products, the book's copy, the font version), so editing the mission rebuilds one page and the
 * screen re-renders only that page.
 */
import type { BookFormat, BookSectionId, Project } from '../model/types';
import type { Prim } from './primitives';
import { scale } from './primitives';
import { preloadImages } from './canvasBackend';
import { ensureProjectFonts, useFontStore } from '../engine/fonts';
import { BOOK_SECTIONS, resolveBook, sectionTitle, type ResolvedBook } from './book/settings';
import { type Book, type Draft, footer, makeBook } from './book/kit';
import { clearSpacePages, contactPages, contentsPages, coverPages, logoPages, misusePages, storyPages, variationPages, type ContentsEntry } from './book/identity';
import { applicationPages, applicationProducts, colourPages, graphicsPages, iconPages, socialPages, socialProducts, stationeryPages, stationeryProducts, typographyPages } from './book/system';
import { cachedMockups, renderMockups, staleMockups } from './book/mockups';
import { photographyPages } from './book/photography';
import { illustrationPages } from './book/illustration';
import { strategyPages } from './book/strategy';
import { motionPages } from './book/motion';

export type { BookFormat, BookSectionId };
export { BOOK_SECTIONS, resolveBook };
export { FORMATS as BOOK_FORMATS } from './book/kit';
export { suggestedCopy } from './book/settings';

export interface BookOptions {
  format?: BookFormat;
  /** Section ids to include, in the book's order (default: the sections switched on). */
  sections?: string[];
  /** Product mockup images (data URLs or canvases) keyed by product id, for the applications pages. */
  mockups?: Record<string, HTMLCanvasElement | string>;
  /** Lay the applications out with 3D mockups (default: the book's own setting, or true when mockups are given). */
  includeMockups?: boolean;
  /** Export progress (mockups, then pages). */
  onProgress?: (fraction: number, label: string) => void;
  signal?: AbortSignal;
}

export interface BookPage {
  id: string;
  title: string;
  /** The section's name, as the running footer shows it. */
  section: string;
  sectionId: BookSectionId;
  /** Page size in pt. */
  w: number;
  h: number;
  /** The whole page, in pt. */
  prims: Prim[];
  /** Book units → pt (the page is designed at A4 landscape scale). */
  k: number;
  /** The page without its footer, in book units. The same array while the page is unchanged. */
  body: Prim[];
  /** Running footer and folio, in book units. */
  footer: Prim[];
}

/* -------------------------------------------------------------------------- */
/* Sections                                                                    */
/* -------------------------------------------------------------------------- */

interface SectionDef {
  numbered: boolean;
  /** Whether the section has anything to show for this project. */
  has?: (p: Project) => boolean;
  /** What the section reads besides the brand kit, assets, format and fonts (compared by identity). */
  deps?: (p: Project, mock: Record<string, string> | undefined, s: ResolvedBook) => unknown[];
  build: (b: Book, no: string, mock: Record<string, string> | undefined) => Draft[];
}

const story = (p: Project) => [p.book?.mission, p.book?.vision, p.book?.values, p.book?.tone, p.book?.voiceDo, p.book?.voiceDont];
const imprint = (p: Project) => [p.book?.contact, p.book?.website, p.book?.edition];

const SECTIONS: Record<BookSectionId, SectionDef> = {
  cover: { numbered: false, deps: imprint, build: (b) => coverPages(b) },
  contents: { numbered: false, build: () => [] }, // built last, once the page numbers are known
  story: { numbered: true, deps: story, build: (b, no) => storyPages(b, no) },
  strategy: { numbered: true, deps: (p) => [p.strategy, p.research, p.brand, p.products, p.book?.tone, p.naming?.what], build: (b, no) => strategyPages(b, no) },
  logo: { numbered: true, build: (b, no) => logoPages(b, no) },
  variations: { numbered: true, build: (b, no) => variationPages(b, no) },
  clearspace: { numbered: true, build: (b, no) => clearSpacePages(b, no) },
  misuse: { numbered: true, build: (b, no) => misusePages(b, no) },
  colour: { numbered: true, has: (p) => p.brand.palette.length > 0, build: (b, no) => colourPages(b, no) },
  typography: { numbered: true, build: (b, no) => typographyPages(b, no) },
  graphics: { numbered: true, deps: (p) => [p.products], build: (b, no) => graphicsPages(b, no) },
  icons: { numbered: true, deps: (p) => [p.products], build: (b, no) => iconPages(b, no) },
  photography: { numbered: true, deps: (p, mock) => [p.products, p.book?.tone, p.book?.mood, mock], build: (b, no, mock) => photographyPages(b, no, mock) },
  illustration: { numbered: true, deps: (p) => [p.products, p.book?.tone, p.book?.illustration], build: (b, no) => illustrationPages(b, no) },
  applications: {
    numbered: true, has: (p) => applicationProducts(p).length > 0,
    deps: (p, mock, s) => [p.products, s.mockups, mock],
    build: (b, no, mock) => applicationPages(b, no, mock),
  },
  // Before the brand has posts of its own, the section shows its social kit laid out.
  social: { numbered: true, deps: (p) => [p.products, p.brand], build: (b, no) => socialPages(b, no) },
  motion: { numbered: true, deps: (p) => [p.reel, p.products, p.book?.tone], build: (b, no) => motionPages(b, no) },
  stationery: { numbered: true, has: (p) => stationeryProducts(p).length > 0, deps: (p) => [p.products], build: (b, no) => stationeryPages(b, no) },
  contact: { numbered: false, deps: imprint, build: (b) => contactPages(b) },
};

const memo = new Map<string, { deps: unknown[]; drafts: Draft[] }>();

function cached(key: string, deps: unknown[], build: () => Draft[]): Draft[] {
  const hit = memo.get(key);
  if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => Object.is(d, deps[i]))) return hit.drafts;
  const drafts = build();
  memo.set(key, { deps, drafts });
  if (memo.size > 80) memo.delete(memo.keys().next().value!);
  return drafts;
}

/* Canvases become data URLs once (the pages hold image links). */
const canvasUrls = new WeakMap<HTMLCanvasElement, string>();
const mockCache = new WeakMap<object, Record<string, string>>();
function mockUrls(m: BookOptions['mockups']): Record<string, string> | undefined {
  if (!m) return undefined;
  let out = mockCache.get(m);
  if (out) return out;
  out = {};
  for (const [id, v] of Object.entries(m)) {
    if (typeof v === 'string') out[id] = v;
    else {
      let url = canvasUrls.get(v);
      if (!url) { url = v.toDataURL('image/jpeg', 0.9); canvasUrls.set(v, url); }
      out[id] = url;
    }
  }
  mockCache.set(m, out);
  return out;
}

/* -------------------------------------------------------------------------- */
/* Pages                                                                       */
/* -------------------------------------------------------------------------- */

/** The pages of the brand book. */
export function brandBookPages(project: Project, opts: BookOptions = {}): BookPage[] {
  const settings = resolveBook(project, { format: opts.format, sections: opts.sections });
  const mock = mockUrls(opts.mockups);
  settings.mockups = opts.includeMockups ?? (settings.mockups || !!(mock && Object.keys(mock).length));
  const b = makeBook(project, settings);
  const version = useFontStore.getState().version;
  const common = [settings.format, version, project.brand, project.assets];
  const ids = settings.sections.filter((id) => SECTIONS[id].has?.(project) ?? true);

  let n = 0;
  const built: { id: BookSectionId; no: string | null; drafts: Draft[] }[] = [];
  for (const id of ids) {
    const def = SECTIONS[id];
    const no = def.numbered ? String(++n).padStart(2, '0') : null;
    if (id === 'contents') { built.push({ id, no, drafts: [] }); continue; }
    const drafts = cached(`${project.id}|${id}`, [...common, no, ...(def.deps?.(project, mock, settings) ?? [])], () => {
      try { return def.build(b, no ?? '', mock); } catch (e) {
        // A section that can't be drawn is left out rather than taking the whole book down.
        console.error(`Brand book: the ${id} section could not be drawn`, e);
        return [];
      }
    });
    if (def.numbered && !drafts.length) n--;
    built.push({ id, no, drafts });
  }

  // Contents: one page, listing where each section starts.
  const ci = built.findIndex((s) => s.id === 'contents');
  if (ci >= 0) {
    const entries: ContentsEntry[] = [];
    let page = 1;
    for (const s of built) {
      if (s.id === 'contents') { page += 1; continue; }
      if (s.drafts.length && s.id !== 'cover') entries.push({ no: s.no, title: sectionTitle(s.id), page });
      page += s.drafts.length;
    }
    built[ci].drafts = cached(`${project.id}|contents`, [...common, JSON.stringify(entries)], () => contentsPages(b, entries));
  }

  const pages: BookPage[] = [];
  for (const s of built) {
    s.drafts.forEach((d, i) => {
      const section = sectionTitle(s.id);
      const foot = d.footer ? footer(b, d.scheme, section, pages.length + 1) : [];
      pages.push({
        id: `${s.id}-${i}`, title: d.title, section, sectionId: s.id, w: b.pw, h: b.ph, k: b.k, body: d.body, footer: foot,
        prims: [{ t: 'group', matrix: scale(b.k), children: [...d.body, ...foot] }],
      });
    });
  }
  return pages;
}

/** Products shown on the applications pages (the ones 3D mockups are made for). */
export const bookMockupProducts = (project: Project) => applicationProducts(project);

/** 3D mockups already rendered for the products as they are now. */
export const bookMockups = (project: Project) => cachedMockups(project, applicationProducts(project));

/** Products whose 3D mockup is missing or out of date. */
export const bookStaleMockups = (project: Project) => staleMockups(project, applicationProducts(project));

/** Render the book's missing 3D mockups (cached per product version). */
export const renderBookMockups = (project: Project, o: { force?: boolean; onProgress?: (fraction: number, label: string) => void; signal?: AbortSignal } = {}) =>
  renderMockups(project, applicationProducts(project), o);

/** The brand book as a PDF (vector type and artwork; photos and mockups as images). */
export async function exportBrandBookPdf(project: Project, opts: BookOptions = {}): Promise<Uint8Array> {
  const progress = opts.onProgress;
  progress?.(0, 'Loading fonts');
  await ensureProjectFonts(project);
  const settings = resolveBook(project, { format: opts.format, sections: opts.sections });
  const want = opts.includeMockups ?? (settings.mockups || !!opts.mockups);
  let mockups = opts.mockups;
  if (want && !mockups && settings.sections.includes('applications') && applicationProducts(project).length) {
    mockups = await renderBookMockups(project, { signal: opts.signal, onProgress: (f, l) => progress?.(f * 0.5, l) });
  }
  if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  progress?.(want ? 0.5 : 0.1, 'Setting the pages');
  const pages = brandBookPages(project, { ...opts, mockups, includeMockups: want });
  await preloadImages(pages.flatMap((p) => p.prims));
  const { exportPagesPdf } = await import('../export/pdf');
  const base = want ? 0.5 : 0.1;
  return exportPagesPdf(pages, {
    project, colorMode: 'rgb', title: `${project.brand.name} — Brand guidelines`, author: project.brand.name, subject: 'Brand guidelines',
    signal: opts.signal,
    onProgress: (f, l) => progress?.(base + f * (1 - base), l),
  });
}
