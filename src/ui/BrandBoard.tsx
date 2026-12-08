import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Download, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandBookSettings, Project } from '../model/types';
import { boardPrims, boardProducts, BOARD } from '../render/board';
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

/** The brand on one board: logo, palette, type and the whole range — on screen, as PNG or SVG. */
export default function BrandBoard() {
  const project = useStore((s) => s.project);
  const version = useFontStore((s) => s.version);
  const in3d = !!project.book?.boardMockups;
  const [mockups, setMockups] = useState<Record<string, string>>(() => cachedMockups(project, boardProducts(project)));
  useEffect(() => {
    const next = cachedMockups(project, boardProducts(project));
    setMockups((prev) => (sameMap(prev, next) ? prev : next));
  }, [project]);
  const [busy, setBusy] = useState<{ p: number; label: string } | null>(null);
  const stale = useMemo(() => (in3d ? staleMockups(project, boardProducts(project)) : []), [project, in3d, mockups]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const prims = useMemo(() => boardPrims(project, { mockups: in3d ? mockups : undefined }), [project, version, in3d, mockups]); // eslint-disable-line react-hooks/exhaustive-deps
  const html = useMemo(() => primsToSvg(prims, { pxPerPt: 1.5, idPrefix: 'board' }), [prims]);
  // Exports wait for every font (and, in 3D, every mockup) the board uses, then draw it afresh.
  const ready = async () => {
    const p = useStore.getState().project;
    await ensureProjectFonts(p);
    let shots: Record<string, string> | undefined;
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
      const canvas = renderToCanvas(p, { x: 0, y: 0, ...BOARD }, 2);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('the image could not be encoded'))), 'image/png'));
      downloadBlob(blob, `${safeName(project.brand.name)}-brand-board.png`);
    } catch (e) { failed(e); }
  };
  const exportSvg = async () => {
    try {
      const p = await ready();
      const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${BOARD.w}pt" height="${BOARD.h}pt" viewBox="0 0 ${BOARD.w} ${BOARD.h}">${primsToSvg(p, { pxPerPt: 2, idPrefix: 'bb', outlineText: true })}</svg>`;
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${safeName(project.brand.name)}-brand-board.svg`);
    } catch (e) { failed(e); }
  };
  return (
    <div className="pasteboard flex h-full flex-col overflow-auto p-6">
      <div className="mx-auto mb-3 flex w-full max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-ink-100">Brand board</h2>
          <p className="text-[11px] text-ink-400">Logo, palette with CMYK and spot references, typefaces and the range, as flat artwork or 3D mockups. Edit anything in Design or the Brand tab and the board follows.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          <span className="text-[10.5px] uppercase tracking-[0.12em] text-ink-500">Range</span>
          <Segmented value={in3d ? '3d' : 'artwork'} onChange={setMode} options={[{ value: 'artwork', label: 'Artwork' }, { value: '3d', label: '3D mockups' }]} />
          {in3d && !busy && stale.length > 0 && (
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
      <div className="mx-auto w-full max-w-[1400px] overflow-hidden rounded-lg shadow-2xl">
        <svg viewBox={`0 0 ${BOARD.w} ${BOARD.h}`} className="block h-auto w-full"><g dangerouslySetInnerHTML={{ __html: html }} /></svg>
      </div>
    </div>
  );
}
