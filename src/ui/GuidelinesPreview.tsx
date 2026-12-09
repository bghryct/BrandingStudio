/**
 * Brand book › Website › Preview: the guidelines website built in the browser and shown in a
 * desktop, tablet or phone frame, to look over before it is downloaded. Built here rather than in
 * a new tab, where the browser would slow the build down while the tab is in front.
 */
import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Download, ExternalLink, Monitor, Smartphone, Tablet, X } from 'lucide-react';
import type { Project } from '../model/types';
import { Button, useEscape } from './controls';

type State = { kind: 'building'; label: string; fraction: number } | { kind: 'ready'; url: string } | { kind: 'error'; message: string };

const DEVICES = [
  { id: 'desktop', label: 'Desktop', w: 1440, icon: <Monitor size={13} /> },
  { id: 'tablet', label: 'Tablet', w: 820, icon: <Tablet size={13} /> },
  { id: 'phone', label: 'Phone', w: 390, icon: <Smartphone size={13} /> },
] as const;

export function GuidelinesPreview({ project, mockups, onClose, onDownload }: {
  project: Project;
  mockups: Record<string, string>;
  onClose: () => void;
  onDownload: () => void;
}) {
  const [state, setState] = useState<State>({ kind: 'building', label: 'Starting', fraction: 0 });
  const [device, setDevice] = useState<(typeof DEVICES)[number]['id']>('desktop');
  const [box, setBox] = useState({ w: 1000, h: 700 });
  const stage = useRef<HTMLDivElement>(null);
  useEscape(onClose);

  useEffect(() => {
    const ac = new AbortController();
    let revoke: (() => void) | null = null;
    (async () => {
      try {
        const { previewGuidelinesSite } = await import('../export/guidelinesSite');
        const site = await previewGuidelinesSite(project, { pdf: false, mockups, signal: ac.signal, onProgress: (fraction, label) => { if (!ac.signal.aborted) setState({ kind: 'building', label, fraction }); } });
        if (ac.signal.aborted) { site.revoke(); return; }
        revoke = site.revoke;
        setState({ kind: 'ready', url: site.url });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setState({ kind: 'error', message: (e as Error).message });
      }
    })();
    return () => { ac.abort(); revoke?.(); };
    // Built once, from the project as it was when the preview opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.kind]);

  const dev = DEVICES.find((d) => d.id === device)!;
  const scale = Math.min(1, (box.w - 24) / dev.w);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex h-[94vh] w-[min(1500px,97vw)] flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-2xl">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-ink-700 px-4">
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-semibold text-ink-100">Guidelines website</h2>
            <p className="truncate text-[10.5px] text-ink-400">{project.brand.name || 'The brand'} · the downloaded site adds the brand book PDF</p>
          </div>
          {state.kind === 'ready' && (
            <div className="ml-2 flex shrink-0 items-center gap-1">
              {DEVICES.map((d) => (
                <button key={d.id} type="button" onClick={() => setDevice(d.id)}
                  className={clsx('flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px]', device === d.id ? 'bg-ink-700 text-ink-100' : 'text-ink-400 hover:text-ink-100')}>{d.icon}{d.label}</button>
              ))}
            </div>
          )}
          <span className="flex-1" />
          {state.kind === 'ready' && <Button variant="ghost" className="shrink-0 whitespace-nowrap" title="Open the page full size in a new tab" onClick={() => window.open(state.url, '_blank')}><ExternalLink size={12} /> New tab</Button>}
          <Button variant="primary" className="shrink-0 whitespace-nowrap" title="The site as a ZIP, with the brand book PDF" onClick={() => { onClose(); onDownload(); }}><Download size={12} /> Download</Button>
          <button type="button" title="Close (Esc)" onClick={onClose} className="ml-1 flex h-7 w-7 items-center justify-center rounded-md text-ink-400 hover:bg-ink-700 hover:text-ink-100"><X size={15} /></button>
        </header>
        <div ref={stage} className="relative min-h-0 flex-1 overflow-hidden bg-ink-950">
          {state.kind === 'building' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-[320px]">
                <div className="flex items-center justify-between text-[11.5px] text-ink-300"><span className="truncate">{state.label}…</span><span className="tabular-nums text-ink-500">{Math.round(state.fraction * 100)}%</span></div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-rubric transition-[width] duration-300" style={{ width: `${Math.round(state.fraction * 100)}%` }} /></div>
                <p className="mt-3 text-[11px] leading-snug text-ink-500">Drawing the logo in every colourway, the icons, illustrations, pattern and the logo animation.</p>
              </div>
            </div>
          )}
          {state.kind === 'error' && <p className="p-6 text-[12px] text-ink-300">The website could not be built: {state.message}</p>}
          {state.kind === 'ready' && (
            <div className="mx-auto mt-3 overflow-hidden rounded-md shadow-[0_10px_40px_rgba(0,0,0,0.5)]" style={{ width: dev.w * scale, height: box.h - 24 }}>
              <iframe title="Guidelines website preview" src={state.url} sandbox="allow-scripts allow-same-origin allow-popups allow-downloads"
                style={{ width: dev.w, height: (box.h - 24) / scale, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block', background: '#fff' }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
