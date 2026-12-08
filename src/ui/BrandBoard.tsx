import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Download, Image as ImageIcon, ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandBookSettings, Project } from '../model/types';
import { boardPrims, boardProducts, BOARD } from '../render/board';
import { moodImages, moodPrims, MOOD } from '../render/moodboard';
import { importFiles } from './importFiles';
import { cachedMockups, renderMockups, staleMockups } from '../render/book/mockups';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas, preloadImages } from '../render/canvasBackend';
import { useFontStore, ensureProjectFonts } from '../engine/fonts';
import { downloadBlob, safeName } from './projectIO';
import { Button, Segmented } from './controls';

const sameMap = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};

/** The board's 3D mockups, rendering the missing ones first (cached per product version, shared with the brand book). */
export async function boardMockups(project: Project, onProgress?: (fraction: number, label: string) => void): Promise<Record<string, string>> {
  return renderMockups(project, boardProducts(project), { onProgress });
}

type Kind = 'brand' | 'mood';
let lastKind: Kind = 'brand';

/** Add reference images to the mood board (one undo step for the images, one for the board). */
async function addMoodImages(files: File[]) {
  const images = files.filter((f) => f.type.startsWith('image/') && !/svg/.test(f.type));
  if (!images.length) { useStore.getState().notify('Drop photos or pictures (JPEG, PNG, WebP).', 'error'); return; }
  const { assetIds, errors } = await importFiles(images, { assetOnly: true });
  if (assetIds.length) {
    useStore.getState().update((d) => {
      if (!d.book) d.book = {};
      const b = d.book as BrandBookSettings;
      b.mood = { ...b.mood, images: [...(b.mood?.images ?? []), ...assetIds] };
    });
    useStore.getState().notify(`${assetIds.length} image${assetIds.length === 1 ? '' : 's'} added to the mood board — ⌘Z to undo.`);
  }
  if (errors.length) useStore.getState().notify(errors[0], 'error');
}

/** The brand on one board: logo, palette, type and the whole range — on screen, as PNG or SVG. Or its mood. */
export default function BrandBoard() {
  const project = useStore((s) => s.project);
  const [kind, setKindState] = useState<Kind>(lastKind);
  const setKind = (k: Kind) => { lastKind = k; setKindState(k); };
  const mood = kind === 'mood';
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const refs = moodImages(project);
  const version = useFontStore((s) => s.version);
  const in3d = !!project.book?.boardMockups;
  const [mockups, setMockups] = useState<Record<string, string>>(() => cachedMockups(project, boardProducts(project)));
  useEffect(() => {
    const next = cachedMockups(project, boardProducts(project));
    setMockups((prev) => (sameMap(prev, next) ? prev : next));
  }, [project]);
  const [busy, setBusy] = useState<{ p: number; label: string } | null>(null);
  const stale = useMemo(() => (in3d || mood ? staleMockups(project, boardProducts(project)) : []), [project, in3d, mood, mockups]); // eslint-disable-line react-hooks/exhaustive-deps

  const render3d = useCallback(async () => {
    if (busy) return;
    setBusy({ p: 0, label: 'Starting the 3D studio' });
    try {
      const m = await boardMockups(useStore.getState().project, (p, label) => setBusy({ p, label }));
      setMockups((prev) => (sameMap(prev, m) ? prev : m));
    } catch (e) {
      useStore.getState().notify(`3D mockups failed: ${(e as Error)?.message ?? e}`, 'error');
    } finally {
      setBusy(null);
    }
  }, [busy]);

  // Opening the board in 3D renders what's missing (after a reload, or products edited since).
  useEffect(() => {
    const p = useStore.getState().project;
    if (p.book?.boardMockups && staleMockups(p, boardProducts(p)).length) void render3d();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = (mode: 'artwork' | '3d') => {
    useStore.getState().update((d) => {
      if (!d.book) d.book = {};
      (d.book as BrandBookSettings).boardMockups = mode === '3d';
    });
    if (mode === '3d' && staleMockups(project, boardProducts(project)).length) void render3d();
  };

  // The mood board uses whatever 3D shots exist for its picture tiles the client's images don't fill.
  const prims = useMemo(() => (mood ? moodPrims(project, { mockups }) : boardPrims(project, { mockups: in3d ? mockups : undefined })), [project, version, in3d, mood, mockups]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = mood ? MOOD : BOARD;
  const fileStem = `${safeName(project.brand.name)}-${mood ? 'mood' : 'brand'}-board`;
  const html = useMemo(() => primsToSvg(prims, { pxPerPt: 1.5, idPrefix: 'board' }), [prims]);
  // Exports wait for every font (and, in 3D, every mockup) the board uses, then draw it afresh.
  const ready = async () => {
    const p = useStore.getState().project;
    await ensureProjectFonts(p);
    let shots: Record<string, string> | undefined;
    if (mood) {
      const mp = moodPrims(p, { mockups });
      await preloadImages(mp);
      return mp;
    }
    if (p.book?.boardMockups) {
      setBusy({ p: 0, label: 'Rendering 3D mockups' });
      try { shots = await boardMockups(p, (f, label) => setBusy({ p: f, label })); } finally { setBusy(null); }
      setMockups((prev) => (sameMap(prev, shots!) ? prev : shots!));
    }
    const prims = boardPrims(p, { mockups: shots });
    await preloadImages(prims);
    return prims;
  };
  const failed = (e: unknown) => useStore.getState().notify(`Export failed: ${(e as Error)?.message ?? e}`, 'error');
  const exportPng = async () => {
    try {
      const p = await ready();
      const canvas = renderToCanvas(p, { x: 0, y: 0, ...size }, 2);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('the image could not be encoded'))), 'image/png'));
      downloadBlob(blob, `${fileStem}.png`);
    } catch (e) { failed(e); }
  };
  const exportSvg = async () => {
    try {
      const p = await ready();
      const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.w}pt" height="${size.h}pt" viewBox="0 0 ${size.w} ${size.h}">${primsToSvg(p, { pxPerPt: 2, idPrefix: 'bb', outlineText: true })}</svg>`;
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${fileStem}.svg`);
    } catch (e) { failed(e); }
  };
  return (
    <div className="pasteboard flex h-full flex-col overflow-auto p-6">
      <div className="mx-auto mb-3 flex w-full max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2">
        <div className="w-[220px] shrink-0">
          <Segmented<Kind> value={kind} onChange={setKind} options={[{ value: 'brand', label: 'Brand board' }, { value: 'mood', label: 'Mood board' }]} />
        </div>
        <div className="flex-1" />
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {mood ? (
            <>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple className="hidden"
                onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addMoodImages(f); }} />
              <Button onClick={() => fileRef.current?.click()} title="Add reference photos and pictures (JPEG, PNG, WebP)"><ImagePlus size={13} /> Add images</Button>
              {refs.length > 0 && (
                <Button onClick={() => { useStore.getState().update((d) => { if (d.book?.mood) (d.book as BrandBookSettings).mood = { ...d.book.mood, images: [] }; }); useStore.getState().notify('Mood board images taken off — ⌘Z to undo.'); }}
                  title="Take the reference images off the mood board (they stay in the project's assets)"><Trash2 size={12} /> {refs.length} image{refs.length === 1 ? '' : 's'}</Button>
              )}
              {refs.length < 3 && !busy && stale.length > 0 && (
                <Button onClick={() => void render3d()} title="Render 3D shots of the range for the picture tiles"><Box size={12} /> 3D shots</Button>
              )}
            </>
          ) : (
            <>
              <span className="text-[10.5px] uppercase tracking-[0.12em] text-ink-500">Range</span>
              <Segmented value={in3d ? '3d' : 'artwork'} onChange={setMode} options={[{ value: 'artwork', label: 'Artwork' }, { value: '3d', label: '3D mockups' }]} />
            </>
          )}
          {!mood && in3d && !busy && stale.length > 0 && (
            <Button onClick={() => void render3d()} title="Render the mockups of products changed since their last still"><RefreshCw size={12} /> Update {stale.length} mockup{stale.length === 1 ? '' : 's'}</Button>
          )}
          {busy && (
            <span className="flex items-center gap-2 text-[11px] text-ink-300">
              <Box size={12} className="animate-pulse text-rubric" />
              <span className="max-w-[180px] truncate">{busy.label}</span>
              <span className="h-1 w-20 overflow-hidden rounded bg-ink-700"><span className="block h-full bg-rubric transition-[width]" style={{ width: `${Math.round(busy.p * 100)}%` }} /></span>
            </span>
          )}
          <span className="mx-1 h-5 w-px bg-ink-700" />
          <Button onClick={exportSvg} disabled={!!busy}><Download size={13} /> SVG</Button>
          <Button variant="primary" onClick={exportPng} disabled={!!busy}><ImageIcon size={13} /> PNG</Button>
        </div>
      </div>
      <p className="mx-auto mb-3 w-full max-w-[1400px] text-[11px] text-ink-400">
        {mood
          ? "The brand's atmosphere: your reference images (add them or drop photos onto the board), the colour story, textures, type, the tone words from Brand book › Brand story, the claim and the icons. Without images, 3D shots and close-ups of the range fill the picture tiles."
          : 'Logo, palette with CMYK and spot references, typefaces and the range, as flat artwork or 3D mockups. Edit anything in Design or the Brand tab and the board follows.'}
      </p>
      <div className={`relative mx-auto w-full max-w-[1400px] overflow-hidden rounded-lg shadow-2xl ${dragging ? 'ring-2 ring-rubric' : ''}`}
        onDragOver={mood ? (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDragging(true); } } : undefined}
        onDragLeave={mood ? () => setDragging(false) : undefined}
        onDrop={mood ? (e) => { e.preventDefault(); setDragging(false); void addMoodImages([...e.dataTransfer.files]); } : undefined}>
        <svg viewBox={`0 0 ${size.w} ${size.h}`} className="block h-auto w-full"><g dangerouslySetInnerHTML={{ __html: html }} /></svg>
        {dragging && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink-950/40 text-[14px] font-medium text-white">Drop to add to the mood board</div>}
      </div>
    </div>
  );
}
