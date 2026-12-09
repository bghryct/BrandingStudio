import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Box as BoxIcon, ChevronDown, Eye, FileArchive, FileDown, FileSpreadsheet, FileText, Globe, Image as ImageIcon, LayoutTemplate, Minus, Plus, Presentation, RotateCcw, Trash2 } from 'lucide-react';
import type { BookFormat, BookSectionId, BrandBookSettings, BrandValue } from '../model/types';
import { useStore } from '../store/store';
import { useFontStore, ensureProjectFonts } from '../engine/fonts';
import type { Prim } from '../render/primitives';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas, preloadImages } from '../render/canvasBackend';
import {
  BOOK_FORMATS, BOOK_SECTIONS, brandBookPages, bookMockupProducts, bookMockups, bookStaleMockups, exportBrandBookPdf, renderBookMockups,
  resolveBook, suggestedCopy, type BookPage,
} from '../render/brandbook';
import { downloadBlob, safeName } from './projectIO';
import { Button, Hint, IconButton, Section, Segmented, Select, TextInput, Toggle } from './controls';
import { ILLUSTRATION_STYLES, illustrationStyleOf } from '../engine/illustration';
import type { IllustrationStyle } from '../model/types';
import { markMilestone } from './BrandChecklist';
import { GuidelinesPreview } from './GuidelinesPreview';
import { Popover, MenuItem, MenuLabel } from './social/Popover';

/* -------------------------------------------------------------------------- */
/* Page markup                                                                  */
/* -------------------------------------------------------------------------- */

/*
 * SVG markup per page body, kept while the body is the same array (the book memoises each section,
 * so an edit to the story re-renders the story pages only). Each body gets its own id prefix so
 * gradient and clip ids never collide between pages.
 */
const markup = new WeakMap<Prim[], string>();
const prefixes = new WeakMap<Prim[], string>();
let prefixCounter = 0;
function svgOf(prims: Prim[], pxPerPt: number): string {
  let html = markup.get(prims);
  if (html == null) {
    let id = prefixes.get(prims);
    if (!id) { id = `bk${(++prefixCounter).toString(36)}_`; prefixes.set(prims, id); }
    html = primsToSvg(prims, { pxPerPt, idPrefix: id });
    markup.set(prims, html);
  }
  return html;
}

const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3];
/** CSS px per pt at 100% (a pt is 1/72 in, a CSS px 1/96 in). */
const PX_PER_PT = 96 / 72;

interface Busy { label: string; p: number }

/** The brand book: guideline pages from the brand, a story editor, PDF and PNG export. */
export default function BrandBook() {
  const project = useStore((s) => s.project);
  const version = useFontStore((s) => s.version);
  const settings = useMemo(() => resolveBook(project), [project]);

  // 3D mockups: the cached ones for the products as they are now (same object while unchanged).
  const [mockups, setMockups] = useState<Record<string, string>>(() => bookMockups(project));
  useEffect(() => {
    const next = bookMockups(project);
    setMockups((prev) => (sameMap(prev, next) ? prev : next));
  }, [project]);
  const [mockBusy, setMockBusy] = useState<Busy | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);

  useEffect(() => { void ensureProjectFonts(project); }, [project.brand.fonts]); // eslint-disable-line react-hooks/exhaustive-deps

  const pages = useMemo(
    () => brandBookPages(project, { mockups: settings.mockups ? mockups : undefined, includeMockups: settings.mockups }),
    [project, version, mockups, settings.mockups], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const stale = useMemo(() => (settings.mockups ? bookStaleMockups(project) : []), [project, settings.mockups, mockups]); // eslint-disable-line react-hooks/exhaustive-deps
  const runMockups = useCallback(async (force = false) => {
    if (mockBusy) return;
    setMockBusy({ label: 'Starting the 3D studio', p: 0 });
    try {
      const m = await renderBookMockups(useStore.getState().project, { force, onProgress: (p, label) => setMockBusy({ p, label }) });
      setMockups((prev) => (sameMap(prev, m) ? prev : m));
    } catch (e) {
      useStore.getState().notify(`3D mockups failed: ${(e as Error)?.message ?? e}`, 'error');
    } finally {
      setMockBusy(null);
    }
  }, [mockBusy]);

  /* ---- scrolling, zoom, current page */
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [avail, setAvail] = useState(900);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    setAvail(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const pw = pages[0]?.w ?? 842;
  const fitZoom = Math.max(0.1, Math.min(1400, avail - 72) / (pw * PX_PER_PT));
  const z = zoom === 'fit' ? fitZoom : zoom;
  const width = Math.round(pw * PX_PER_PT * z);
  const [current, setCurrent] = useState(0);
  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const line = el.getBoundingClientRect().top + el.clientHeight * 0.35;
    let best = 0, bestD = Infinity;
    el.querySelectorAll<HTMLElement>('[data-book-page]').forEach((p) => {
      const r = p.getBoundingClientRect();
      const d = r.top <= line && r.bottom >= line ? 0 : Math.min(Math.abs(r.top - line), Math.abs(r.bottom - line));
      if (d < bestD) { bestD = d; best = +p.dataset.bookPage!; }
    });
    setCurrent(best);
  }, []);
  // Scrolls the page column only (scrollIntoView would also move the app's overflow-hidden frame).
  const goTo = (i: number) => {
    const el = scroller.current, target = el?.querySelector<HTMLElement>(`[data-book-page="${i}"]`);
    if (!el || !target) return;
    el.scrollTo({ top: el.scrollTop + target.getBoundingClientRect().top - el.getBoundingClientRect().top - 40, behavior: 'smooth' });
  };
  const zoomStep = (dir: 1 | -1) => {
    const next = dir > 0 ? ZOOMS.find((v) => v > z + 1e-3) : [...ZOOMS].reverse().find((v) => v < z - 1e-3);
    if (next) setZoom(next);
  };

  /* ---- export */
  const failed = (e: unknown) => {
    if ((e as Error)?.name === 'AbortError') return;
    useStore.getState().notify(`Export failed: ${(e as Error)?.message ?? e}`, 'error');
  };
  const exportPdf = async () => {
    if (busy) return;
    setBusy({ label: 'Preparing', p: 0 });
    try {
      const p = useStore.getState().project;
      const bytes = await exportBrandBookPdf(p, { onProgress: (f, label) => setBusy({ p: f, label }) });
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${safeName(p.brand.name)}-brand-book.pdf`);
      markMilestone('book', p.id);
      if (settings.mockups) { const m = bookMockups(p); setMockups((prev) => (sameMap(prev, m) ? prev : m)); }
      useStore.getState().notify('Brand book exported.');
    } catch (e) { failed(e); } finally { setBusy(null); }
  };
  const exportPng = async () => {
    if (busy) return;
    setBusy({ label: 'Rendering page', p: 0.3 });
    try {
      const p = useStore.getState().project;
      await ensureProjectFonts(p);
      // Drawn afresh once the fonts are in (the screen may still show stand-ins).
      const fresh = brandBookPages(p, { mockups: settings.mockups ? mockups : undefined, includeMockups: settings.mockups });
      const page = fresh[Math.min(current, fresh.length - 1)];
      if (!page) return;
      await preloadImages(page.prims);
      const canvas = renderToCanvas(page.prims, { x: 0, y: 0, w: page.w, h: page.h }, Math.min(4, 3000 / page.w), { background: '#ffffff' });
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('the image could not be encoded'))), 'image/png'));
      downloadBlob(blob, `${safeName(p.brand.name)}-brand-book-${String(current + 1).padStart(2, '0')}.png`);
    } catch (e) { failed(e); } finally { setBusy(null); }
  };

  // The brand's office templates: slides (theme, master, layouts, sample slides) and a letter.
  const exportSlides = async () => {
    if (busy) return;
    setBusy({ label: 'Building slides', p: 0.4 });
    try {
      const p = useStore.getState().project;
      const { brandSlideTemplate } = await import('../export/slideTemplate');
      downloadBlob(await brandSlideTemplate(p), `${safeName(p.brand.name)}-slides.pptx`);
      useStore.getState().notify('Slide template downloaded: open it in PowerPoint, Keynote or Google Slides, with the brand fonts installed.');
    } catch (e) { failed(e); } finally { setBusy(null); }
  };
  const exportLetter = async () => {
    if (busy) return;
    setBusy({ label: 'Building letter', p: 0.4 });
    try {
      const p = useStore.getState().project;
      const { brandLetterTemplate } = await import('../export/letterTemplate');
      downloadBlob(await brandLetterTemplate(p), `${safeName(p.brand.name)}-letter.docx`);
      useStore.getState().notify('Letter template downloaded: open it in Word, Pages or Google Docs, with the brand fonts installed.');
    } catch (e) { failed(e); } finally { setBusy(null); }
  };
  const exportInvoice = async () => {
    if (busy) return;
    setBusy({ label: 'Building invoice', p: 0.4 });
    try {
      const p = useStore.getState().project;
      const { brandInvoiceTemplate } = await import('../export/invoiceTemplate');
      downloadBlob(await brandInvoiceTemplate(p), `${safeName(p.brand.name)}-invoice.xlsx`);
      useStore.getState().notify('Invoice template downloaded: open it in Excel, Numbers or Google Sheets. The totals calculate themselves.');
    } catch (e) { failed(e); } finally { setBusy(null); }
  };

  // The guidelines as a website: a preview here, or the site to download.
  const [sitePreview, setSitePreview] = useState(false);
  const exportSite = async () => {
    if (busy) return;
    setBusy({ label: 'Building the site', p: 0 });
    try {
      const p = useStore.getState().project;
      const { guidelinesZip } = await import('../export/guidelinesSite');
      const { blob, notes } = await guidelinesZip(p, { mockups: settings.mockups ? mockups : {}, onProgress: (f, label) => setBusy({ p: f, label }) });
      downloadBlob(blob, `${safeName(p.brand.name)}-brand-guidelines.zip`);
      useStore.getState().notify(['Guidelines website downloaded: unzip it and open index.html, or upload the folder to any static host to share it.', ...notes].join(' '));
    } catch (e) { failed(e); } finally { setBusy(null); }
  };

  const fmt = BOOK_FORMATS[settings.format];
  return (
    <div className="flex h-full min-h-0">
      {sitePreview && <GuidelinesPreview project={project} mockups={settings.mockups ? mockups : {}} onClose={() => setSitePreview(false)} onDownload={() => void exportSite()} />}
      <Sidebar
        settings={settings}
        pages={pages}
        onGo={goTo}
        mockups={{ on: settings.mockups, busy: mockBusy, stale: stale.length, total: bookMockupProducts(project).length, run: runMockups }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-ink-700 bg-ink-900 px-4">
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-semibold text-ink-100">Brand book</h2>
            <p className="truncate text-[10.5px] text-ink-400">{pages.length} pages · {fmt.label}</p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <IconButton title="Zoom out" onClick={() => zoomStep(-1)}><Minus size={13} /></IconButton>
            <button type="button" title="Fit the page width" onClick={() => setZoom('fit')} className={clsx('h-7 w-14 rounded-[5px] text-[11px] tabular-nums hover:bg-ink-700', zoom === 'fit' ? 'text-ink-100' : 'text-ink-300')}>
              {Math.round(z * 100)}%
            </button>
            <IconButton title="Zoom in" onClick={() => zoomStep(1)}><Plus size={13} /></IconButton>
            <span className="mx-2 h-5 w-px bg-ink-700" />
            <span className="w-[86px] truncate text-right text-[11px] tabular-nums text-ink-400" title={busy?.label}>{busy ? busy.label : `Page ${Math.min(current + 1, pages.length)} of ${pages.length}`}</span>
            <span className="mx-2 h-5 w-px bg-ink-700" />
            <Button onClick={exportPng} disabled={!!busy} title="Download the current page as a PNG"><ImageIcon size={13} /> Export page PNG</Button>
            <Popover width={272} align="right" button={({ toggle, ref, open }) => (
              <button ref={ref} type="button" onClick={toggle} disabled={!!busy} title="Office templates in the brand's colours, type and logo"
                className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11.5px] font-medium text-ink-100 disabled:opacity-60', open ? 'border-ink-400 bg-ink-700' : 'border-ink-600 bg-ink-750 hover:border-ink-500 hover:bg-ink-700')}>
                <LayoutTemplate size={13} /> Templates <ChevronDown size={12} className="text-ink-400" />
              </button>
            )}>
              {(close) => (
                <div>
                  <MenuLabel>Office templates in the brand</MenuLabel>
                  <MenuItem onClick={() => { close(); void exportSlides(); }} hint=".pptx">
                    <Presentation size={13} className="shrink-0 text-ink-400" />
                    <span className="min-w-0"><span className="block">Presentation</span><span className="block text-[10.5px] text-ink-500">PowerPoint, Keynote, Google Slides</span></span>
                  </MenuItem>
                  <MenuItem onClick={() => { close(); void exportLetter(); }} hint=".docx">
                    <FileText size={13} className="shrink-0 text-ink-400" />
                    <span className="min-w-0"><span className="block">Letter</span><span className="block text-[10.5px] text-ink-500">Word, Pages, Google Docs</span></span>
                  </MenuItem>
                  <MenuItem onClick={() => { close(); void exportInvoice(); }} hint=".xlsx">
                    <FileSpreadsheet size={13} className="shrink-0 text-ink-400" />
                    <span className="min-w-0"><span className="block">Invoice</span><span className="block text-[10.5px] text-ink-500">Excel, Numbers, Google Sheets</span></span>
                  </MenuItem>
                </div>
              )}
            </Popover>
            <Popover width={292} align="right" button={({ toggle, ref, open }) => (
              <button ref={ref} type="button" onClick={toggle} disabled={!!busy} title="The guidelines as a website to host for the team"
                className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11.5px] font-medium text-ink-100 disabled:opacity-60', open ? 'border-ink-400 bg-ink-700' : 'border-ink-600 bg-ink-750 hover:border-ink-500 hover:bg-ink-700')}>
                <Globe size={13} /> Website <ChevronDown size={12} className="text-ink-400" />
              </button>
            )}>
              {(close) => (
                <div>
                  <MenuLabel>The guidelines as a website</MenuLabel>
                  <p className="px-2.5 pb-2 text-[10.5px] leading-snug text-ink-400">One page with every chapter, colour values to copy and the logo, fonts, icons, pattern, motion and PDF to download. Host it anywhere.</p>
                  <MenuItem onClick={() => { close(); setSitePreview(true); }}>
                    <Eye size={13} className="shrink-0 text-ink-400" />
                    <span className="min-w-0"><span className="block">Preview</span><span className="block text-[10.5px] text-ink-500">On desktop, tablet and phone</span></span>
                  </MenuItem>
                  <MenuItem onClick={() => { close(); void exportSite(); }} hint=".zip">
                    <FileArchive size={13} className="shrink-0 text-ink-400" />
                    <span className="min-w-0"><span className="block">Download the website</span><span className="block text-[10.5px] text-ink-500">HTML, CSS and every file, ready to upload</span></span>
                  </MenuItem>
                </div>
              )}
            </Popover>
            <Button variant="primary" onClick={exportPdf} disabled={!!busy} className="min-w-[112px]" title={`${safeName(project.brand.name)}-brand-book.pdf`}>
              <FileDown size={13} /> {busy ? `Exporting ${Math.round(busy.p * 100)}%` : 'Export PDF'}
            </Button>
          </div>
        </header>
        {busy && <div className="h-[2px] shrink-0 bg-ink-800"><div className="h-full bg-rubric transition-[width]" style={{ width: `${Math.round(busy.p * 100)}%` }} /></div>}
        <div ref={scroller} onScroll={onScroll} className="pasteboard scroll-thin min-h-0 flex-1 overflow-auto">
          <div className="flex flex-col items-center gap-9 px-9 py-8" style={{ minWidth: width + 72 }}>
            {pages.map((p, i) => (
              <div key={p.id} style={{ width }}>
                <div className="mb-1.5 flex items-baseline justify-between text-[10.5px] text-ink-400">
                  <span className="truncate"><span className="text-ink-300">{p.section}</span>{p.title !== p.section ? ` · ${p.title}` : ''}</span>
                  <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <PageView page={p} index={i} width={width} root={scroller} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const sameMap = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};

/**
 * One page, drawn first when it comes near the viewport; the rest follow one by one in the
 * background, so opening the view never waits for the whole book.
 */
const PageView = React.memo(function PageView({ page, index, width, root }: { page: BookPage; index: number; width: number; root: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(index < 3);
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setSeen(true); }, { root: root.current, rootMargin: '1500px 0px' });
    io.observe(ref.current);
    const t = setTimeout(() => setSeen(true), 250 + index * 80);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [seen, root, index]);
  const W = page.w / page.k, H = page.h / page.k;
  const ppp = 2 * page.k;
  const html = useMemo(() => (seen ? svgOf(page.body, ppp) + svgOf(page.footer, ppp) : ''), [seen, page.body, page.footer, ppp]);
  return (
    <div ref={ref} data-book-page={index} className="relative bg-white shadow-[0_10px_40px_rgba(0,0,0,0.45)]" style={{ width, height: Math.round((width * page.h) / page.w) }}>
      {seen && <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 block h-full w-full"><g dangerouslySetInnerHTML={{ __html: html }} /></svg>}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Sidebar                                                                      */
/* -------------------------------------------------------------------------- */

function setBook(recipe: (b: BrandBookSettings) => void) {
  useStore.getState().update((d) => {
    if (!d.book) d.book = {};
    recipe(d.book as BrandBookSettings);
  });
}

interface MockState { on: boolean; busy: Busy | null; stale: number; total: number; run: (force?: boolean) => void }

function Sidebar({ settings, pages, onGo, mockups }: { settings: ReturnType<typeof resolveBook>; pages: BookPage[]; onGo: (i: number) => void; mockups: MockState }) {
  const project = useStore((s) => s.project);
  const book = project.book ?? {};
  const suggested = useMemo(() => suggestedCopy(project.brand), [project.brand]);
  const firstPage = (id: BookSectionId) => pages.findIndex((p) => p.sectionId === id);
  const countOf = (id: BookSectionId) => pages.filter((p) => p.sectionId === id).length;
  const move = (id: BookSectionId, dir: -1 | 1) => setBook((b) => {
    const order = [...settings.order];
    const i = order.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    b.order = order;
  });
  const toggle = (id: BookSectionId, on: boolean) => setBook((b) => {
    const off = new Set(b.off ?? []);
    if (on) off.delete(id); else off.add(id);
    b.off = [...off];
  });
  const reset = (k: keyof BrandBookSettings) => setBook((b) => { delete b[k]; });
  // The illustration style the tone of voice suggests, for the "automatic" choice.
  const autoStyle = useMemo(() => illustrationStyleOf({ ...project, book: { ...book, illustration: undefined } }).style, [project.brand, book.tone, project.products]); // eslint-disable-line react-hooks/exhaustive-deps
  const styleInfo = (id: IllustrationStyle) => ILLUSTRATION_STYLES.find((x) => x.id === id)!;

  return (
    <aside className="scroll-thin flex w-[292px] shrink-0 flex-col overflow-y-auto border-r border-ink-700 bg-ink-900">
      <Section title="Format" id="book.format">
        <Segmented<BookFormat>
          value={settings.format}
          onChange={(v) => setBook((b) => { b.format = v; })}
          options={(Object.keys(BOOK_FORMATS) as BookFormat[]).map((k) => ({ value: k, label: BOOK_FORMATS[k].short, title: BOOK_FORMATS[k].label }))}
        />
        <Hint>{BOOK_FORMATS[settings.format].label}. Pages keep the same grid and type in every format.</Hint>
      </Section>

      <Section title="Sections" id="book.sections">
        <ul className="-mx-1 space-y-px">
          {settings.order.map((id, i) => {
            const info = BOOK_SECTIONS.find((s) => s.id === id)!;
            const on = settings.sections.includes(id);
            const n = countOf(id);
            const empty = on && n === 0;
            return (
              <li key={id} className="group flex items-center gap-1.5 rounded-[5px] px-1 py-0.5 hover:bg-ink-800">
                <input type="checkbox" checked={on} onChange={(e) => toggle(id, e.target.checked)} className="h-3.5 w-3.5 shrink-0 accent-[var(--color-rubric)]" aria-label={`Include ${info.title}`} />
                <button type="button" disabled={!on || empty} onClick={() => onGo(firstPage(id))} className="min-w-0 flex-1 text-left disabled:cursor-default" title={info.note}>
                  <span className={clsx('block truncate text-[11.5px]', on ? 'text-ink-100' : 'text-ink-500')}>{info.title}</span>
                  <span className="block truncate text-[10px] text-ink-500">{empty ? 'Nothing to show yet' : on ? `${n} page${n === 1 ? '' : 's'} · ${info.note}` : info.note}</span>
                </button>
                <span className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
                  <button type="button" title="Move up" disabled={i === 0} onClick={() => move(id, -1)} className="rounded p-0.5 text-ink-400 hover:text-ink-100 disabled:opacity-30"><ArrowUp size={11} /></button>
                  <button type="button" title="Move down" disabled={i === settings.order.length - 1} onClick={() => move(id, 1)} className="rounded p-0.5 text-ink-400 hover:text-ink-100 disabled:opacity-30"><ArrowDown size={11} /></button>
                </span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Applications" id="book.mockups">
        <Toggle
          label="Include 3D mockups"
          checked={settings.mockups}
          hint="Each product photographed in the 3D studio, beside its flat artwork"
          onChange={(v) => { setBook((b) => { b.mockups = v; }); if (v) setTimeout(() => mockups.run(), 0); }}
        />
        {settings.mockups && (
          <div className="space-y-1.5">
            {mockups.busy ? (
              <>
                <div className="flex justify-between text-[10.5px] text-ink-300"><span className="truncate">{mockups.busy.label}</span><span className="tabular-nums">{Math.round(mockups.busy.p * 100)}%</span></div>
                <div className="h-1 overflow-hidden rounded bg-ink-700"><div className="h-full bg-rubric transition-[width]" style={{ width: `${Math.max(4, mockups.busy.p * 100)}%` }} /></div>
              </>
            ) : (
              <>
                <Hint>{mockups.stale ? `${mockups.total - mockups.stale} of ${mockups.total} mockups are up to date. The rest render on request or with the PDF.` : `All ${mockups.total} mockups are up to date. They keep until a product changes.`}</Hint>
                <div className="flex gap-1.5">
                  {mockups.stale > 0 && <Button variant="primary" onClick={() => mockups.run()}><BoxIcon size={12} /> Render {mockups.stale}</Button>}
                  <Button onClick={() => mockups.run(true)} title="Render every mockup again (after changing the 3D lighting or backdrop)"><RotateCcw size={12} /> Re-render all</Button>
                </div>
              </>
            )}
          </div>
        )}
      </Section>

      <Section title="Illustration" id="book.illustration" defaultOpen={false}>
        <Select<IllustrationStyle | 'auto'>
          label="Style"
          value={book.illustration ?? 'auto'}
          options={[
            { value: 'auto', label: `From the tone: ${styleInfo(autoStyle).label.toLowerCase()}` },
            ...ILLUSTRATION_STYLES.map((x) => ({ value: x.id, label: x.label })),
          ]}
          onChange={(v) => setBook((b) => { if (v === 'auto') delete b.illustration; else b.illustration = v; })}
        />
        <Hint>{styleInfo(book.illustration ?? autoStyle).hint}. The illustration pages draw the brand’s motifs in it.</Hint>
      </Section>

      <Section title="Brand story" id="book.story">
        <Copy label="Mission" value={book.mission} fallback={suggested.mission} rows={4} onChange={(v) => setBook((b) => { b.mission = v; })} onReset={() => reset('mission')} />
        <Copy label="Vision" value={book.vision} fallback={suggested.vision} rows={3} onChange={(v) => setBook((b) => { b.vision = v; })} onReset={() => reset('vision')} />
        <Values values={book.values} fallback={suggested.values} onReset={() => reset('values')} />
        <Copy label="Tone of voice (comma separated)" value={book.tone?.join(', ')} fallback={suggested.tone.join(', ')} onChange={(v) => setBook((b) => { b.tone = v.split(',').map((s) => s.trimStart()); })} onReset={() => reset('tone')} />
        <Copy label="Do (one per line)" value={book.voiceDo?.join('\n')} fallback={suggested.voiceDo.join('\n')} rows={4} onChange={(v) => setBook((b) => { b.voiceDo = v.split('\n'); })} onReset={() => reset('voiceDo')} />
        <Copy label="Don’t (one per line)" value={book.voiceDont?.join('\n')} fallback={suggested.voiceDont.join('\n')} rows={4} onChange={(v) => setBook((b) => { b.voiceDont = v.split('\n'); })} onReset={() => reset('voiceDont')} />
      </Section>

      <Section title="Cover & contact" id="book.imprint" defaultOpen={false}>
        <Copy label="Edition" value={book.edition} fallback={suggested.edition} onChange={(v) => setBook((b) => { b.edition = v; })} onReset={() => reset('edition')} />
        <Copy label="Website" value={book.website} fallback={suggested.website} onChange={(v) => setBook((b) => { b.website = v; })} onReset={() => reset('website')} />
        <Copy label="Contact" value={book.contact} fallback={suggested.contact} rows={4} onChange={(v) => setBook((b) => { b.contact = v; })} onReset={() => reset('contact')} />
      </Section>
    </aside>
  );
}

/** A copy field: shows the suggestion until edited, with a way back to it. */
function Copy({ label, value, fallback, rows, onChange, onReset }: { label: string; value: string | undefined; fallback: string; rows?: number; onChange: (v: string) => void; onReset: () => void }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] text-ink-400">{label}</span>
        {value == null
          ? <span className="text-[9.5px] uppercase tracking-[0.08em] text-ink-500">Suggested</span>
          : <button type="button" onClick={onReset} className="flex items-center gap-1 text-[10px] text-ink-400 hover:text-ink-100" title="Go back to the suggestion"><RotateCcw size={10} /> Reset</button>}
      </div>
      <TextInput value={value ?? fallback} onChange={onChange} multiline={!!rows} rows={rows} />
    </div>
  );
}

function Values({ values, fallback, onReset }: { values: BrandValue[] | undefined; fallback: BrandValue[]; onReset: () => void }) {
  const list = values ?? fallback;
  const edit = (fn: (l: BrandValue[]) => void) => setBook((b) => { const l = (b.values ?? fallback).map((v) => ({ ...v })); fn(l); b.values = l; });
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] text-ink-400">Values</span>
        {values == null
          ? <span className="text-[9.5px] uppercase tracking-[0.08em] text-ink-500">Suggested</span>
          : <button type="button" onClick={onReset} className="flex items-center gap-1 text-[10px] text-ink-400 hover:text-ink-100"><RotateCcw size={10} /> Reset</button>}
      </div>
      <div className="mt-1 space-y-2">
        {list.map((v, i) => (
          <div key={i} className="rounded-[6px] border border-ink-700 bg-ink-850 p-1.5">
            <div className="flex items-center gap-1">
              <span className="w-5 shrink-0 text-center text-[10px] tabular-nums text-ink-500">{String(i + 1).padStart(2, '0')}</span>
              <input
                className="h-6 min-w-0 flex-1 rounded-[4px] border border-transparent bg-transparent px-1 text-[11.5px] font-medium text-ink-100 outline-none hover:border-ink-700 focus:border-ink-500"
                value={v.title}
                placeholder="Value"
                onChange={(e) => edit((l) => { l[i].title = e.target.value; })}
              />
              <button type="button" title="Remove this value" onClick={() => edit((l) => { l.splice(i, 1); })} className="rounded p-1 text-ink-500 hover:text-ink-100"><Trash2 size={11} /></button>
            </div>
            <textarea
              className="scroll-thin mt-1 w-full resize-none rounded-[4px] border border-ink-700 bg-ink-900 px-1.5 py-1 text-[11px] leading-snug text-ink-200 outline-none focus:border-ink-400"
              rows={2}
              value={v.text}
              placeholder="What it means in practice"
              onChange={(e) => edit((l) => { l[i].text = e.target.value; })}
            />
          </div>
        ))}
        {list.length < 6 && <Button variant="ghost" onClick={() => edit((l) => { l.push({ title: '', text: '' }); })}><Plus size={12} /> Add a value</Button>}
      </div>
    </div>
  );
}
