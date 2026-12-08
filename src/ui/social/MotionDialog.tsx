/**
 * Social › Animate: a post brought to life for stories, reels and video feeds, playing live in
 * the chosen style, length and ending, with a download as MP4, WebM or GIF at the format's size.
 */
import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { create } from 'zustand';
import { Download, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useStore } from '../../store/store';
import { useFontStore } from '../../engine/fonts';
import { Button, Segmented } from '../controls';
import type { VideoFormat, VideoScene, VideoSupport } from '../../export/video';
import { MOTION_STYLES, type MotionStyle } from '../../export/logoMotion';
import {
  POST_ENDINGS, POST_SECONDS, POST_STYLE_HINTS, postMotionParts, postMotionScene, postMotionSeconds,
  type PostEnding, type PostMotionOptions, type PostParts,
} from '../../export/postMotion';
import { fitInto } from './PostPreview';
import { formatOf } from './actions';

export interface MotionPrefs extends PostMotionOptions { format: VideoFormat }

const PREFS_KEY = 'brs.social.motion';
const DEFAULTS: MotionPrefs = { style: 'rise', seconds: 6, ending: 'hold', format: 'mp4' };

function loadPrefs(): MotionPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<MotionPrefs> | null;
    if (!v) return DEFAULTS;
    return {
      style: MOTION_STYLES.some((m) => m.id === v.style) ? v.style! : DEFAULTS.style,
      seconds: (POST_SECONDS as readonly number[]).includes(v.seconds as number) ? v.seconds! : DEFAULTS.seconds,
      ending: POST_ENDINGS.some((e) => e.id === v.ending) ? v.ending! : DEFAULTS.ending,
      format: v.format === 'webm' || v.format === 'gif' ? v.format : 'mp4',
    };
  } catch { return DEFAULTS; }
}

/** The motion settings last used (shared by Animate, Export all and remembered between visits). */
export const useMotionPrefs = create<MotionPrefs & { set: (p: Partial<MotionPrefs>) => void }>((set, get) => ({
  ...loadPrefs(),
  set: (p) => {
    set(p);
    const { style, seconds, ending, format } = get();
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ style, seconds, ending, format })); } catch { /* storage unavailable */ }
  },
}));

const STAGE_W = 540, STAGE_H = 540;
/** The pause after the end before the preview plays again. */
const LOOP_GAP = 0.5;

export function MotionDialog({ productId, onClose }: { productId: string; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const product = project.products.find((p) => p.id === productId);
  const fontVersion = useFontStore((s) => s.version);
  const prefs = useMotionPrefs();
  const [support, setSupport] = useState<VideoSupport | null>(null);
  const [busy, setBusy] = useState<{ fraction: number; abort: AbortController } | null>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const scene = useRef<VideoScene | null>(null);
  const start = useRef(performance.now());
  const pausedAt = useRef<number | null>(null);

  const f = product ? formatOf(product) : null;
  const fit = f ? fitInto(f.w, f.h, STAGE_W, STAGE_H) : { w: 1, h: 1 };
  const total = postMotionSeconds(prefs);
  const opts: PostMotionOptions = { style: prefs.style, seconds: prefs.seconds, ending: prefs.ending };

  useEffect(() => { void import('../../export/video').then((m) => m.getVideoSupport()).then(setSupport); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Draw the post's layers (again when it, the brand or the fonts change, a beat after edits stop).
  const [parts, setParts] = useState<PostParts | null>(null);
  useEffect(() => {
    if (!product) return;
    let live = true;
    const id = setTimeout(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const p = useStore.getState().project;
      const prod = p.products.find((x) => x.id === productId);
      if (!prod) return;
      void postMotionParts(p, prod, { long: Math.max(fit.w, fit.h) * dpr })
        .then((x) => { if (live) setParts(x); })
        .catch((e) => { if (live) useStore.getState().notify(`The preview could not be drawn: ${(e as Error).message}`, 'error'); });
    }, 120);
    return () => { live = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, project.brand, project.assets, fontVersion]);

  // The scene for the chosen motion (the logo ending needs its artwork first).
  useEffect(() => {
    if (!parts) return;
    let live = true;
    void postMotionScene(useStore.getState().project, parts, { style: prefs.style, seconds: prefs.seconds, ending: prefs.ending })
      .then((sc) => { if (live) { scene.current = sc; setReady(true); } });
    return () => { live = false; };
  }, [parts, prefs.style, prefs.seconds, prefs.ending]);

  // Start from the top when the motion changes.
  useEffect(() => { start.current = performance.now(); pausedAt.current = null; setPaused(false); }, [prefs.style, prefs.seconds, prefs.ending]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const sc = scene.current;
      if (!sc) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(fit.w * dpr), h = Math.round(fit.h * dpr);
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const now = pausedAt.current ?? performance.now();
      const t = Math.min(total, ((now - start.current) / 1000) % (total + LOOP_GAP));
      const frame = sc.renderFrame(t, w, h);
      const ctx = el.getContext('2d')!;
      ctx.drawImage(frame, 0, 0, w, h);
      if (bar.current) bar.current.style.width = `${(t / total) * 100}%`;
      if (clock.current) clock.current.textContent = `${t.toFixed(1)} / ${total.toFixed(1)} s`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fit.w, fit.h, total]);

  if (!product || !f) return null;

  const togglePause = () => {
    if (pausedAt.current == null) { pausedAt.current = performance.now(); setPaused(true); }
    else { start.current += performance.now() - pausedAt.current; pausedAt.current = null; setPaused(false); }
  };
  const replay = () => { start.current = performance.now(); pausedAt.current = null; setPaused(false); };

  const formats: { value: VideoFormat; label: string; ok: boolean }[] = [
    { value: 'mp4', label: 'MP4', ok: !support || support.mp4 },
    { value: 'webm', label: 'WebM', ok: !support || support.webm },
    { value: 'gif', label: 'GIF', ok: true },
  ];
  const fmt = formats.find((x) => x.value === prefs.format && x.ok) ? prefs.format : (formats.find((x) => x.ok)?.value ?? 'gif');

  const download = async () => {
    const abort = new AbortController();
    setBusy({ fraction: 0, abort });
    try {
      const { exportPostMotion } = await import('../../export/postMotion');
      const { downloadBlob } = await import('../../export/video');
      const p = useStore.getState().project;
      const prod = p.products.find((x) => x.id === productId);
      if (!prod) return;
      const out = await exportPostMotion(p, prod, { ...opts, format: fmt, signal: abort.signal, onProgress: (x) => setBusy((b) => (b ? { ...b, fraction: x } : b)) });
      downloadBlob(out.blob, out.name);
      useStore.getState().notify(`Downloaded ${out.name}.`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') useStore.getState().notify(`The video could not be made: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const gifSide = Math.min(800, Math.max(f.w, f.h));
  const gifDims = `${Math.round((f.w / Math.max(f.w, f.h)) * gifSide)} × ${Math.round((f.h / Math.max(f.w, f.h)) * gifSide)}`;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="flex max-h-[94vh] w-full max-w-[900px] flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-2xl">
        <header className="flex items-center gap-3 border-b border-ink-700 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold text-ink-100">Animate “{product.name}”</h2>
            <p className="text-[11px] text-ink-400">A motion version for stories, reels and video feeds: the post comes together item by item, in reading order.</p>
          </div>
          <button type="button" title="Close (Esc)" onClick={onClose} className="rounded p-1 text-ink-400 hover:bg-ink-700 hover:text-ink-100"><X size={16} /></button>
        </header>
        <div className="scroll-thin grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[1fr_272px]">
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-ink-700 bg-[#1d1c21] p-4">
            <div className="relative" style={{ width: fit.w, height: fit.h }}>
              <canvas ref={canvas} onClick={togglePause} title={paused ? 'Play' : 'Pause'}
                className="block cursor-pointer rounded-[3px] shadow-[0_10px_40px_rgba(0,0,0,0.5)]" style={{ width: fit.w, height: fit.h }} />
              {!ready && <div className="absolute inset-0 flex items-center justify-center text-[11.5px] text-ink-400">Drawing the layers…</div>}
            </div>
            <div className="flex w-full items-center gap-2" style={{ maxWidth: Math.max(fit.w, 260) }}>
              <button type="button" onClick={togglePause} title={paused ? 'Play' : 'Pause'} className="rounded p-1 text-ink-300 hover:bg-ink-700 hover:text-ink-100">{paused ? <Play size={13} /> : <Pause size={13} />}</button>
              <button type="button" onClick={replay} title="Play from the start" className="rounded p-1 text-ink-300 hover:bg-ink-700 hover:text-ink-100"><RotateCcw size={13} /></button>
              <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-ink-700">
                <div ref={bar} className="absolute inset-y-0 left-0 bg-rubric" />
                {prefs.ending === 'logo' && <div className="absolute inset-y-0 border-l border-ink-950" style={{ left: `${(prefs.seconds / total) * 100}%` }} title="The logo end card starts here" />}
              </div>
              <span ref={clock} className="w-[74px] text-right font-mono text-[10px] tabular-nums text-ink-400" />
            </div>
          </div>
          <div className="space-y-3.5">
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Style</div>
              <div className="grid grid-cols-2 gap-1.5">
                {MOTION_STYLES.map((m) => (
                  <button key={m.id} type="button" title={POST_STYLE_HINTS[m.id]} onClick={() => prefs.set({ style: m.id as MotionStyle })}
                    className={clsx('rounded-lg border px-2.5 py-2 text-left transition', prefs.style === m.id ? 'border-rubric bg-rubric/10' : 'border-ink-700 hover:border-ink-500')}>
                    <span className="block text-[12px] font-medium text-ink-100">{m.label}</span>
                    <span className="block text-[10px] leading-snug text-ink-400">{POST_STYLE_HINTS[m.id]}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] leading-snug text-ink-500">The same four styles as the logo animation, so the brand’s films move alike.</p>
            </div>
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Length</div>
              <Segmented size="sm" value={String(prefs.seconds)} onChange={(v) => prefs.set({ seconds: Number(v) })}
                options={POST_SECONDS.map((s) => ({ value: String(s), label: `${s} s`, title: s === 6 ? 'A feed post or an ad' : s === 10 ? 'A story' : 'The longest story frame, or a reel' }))} />
            </div>
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Ending</div>
              <Segmented size="sm" value={prefs.ending} onChange={(v) => prefs.set({ ending: v as PostEnding })} options={POST_ENDINGS.map((e) => ({ value: e.id, label: e.label, title: e.hint }))} />
              <p className="mt-1 text-[10px] leading-snug text-ink-500">{POST_ENDINGS.find((e) => e.id === prefs.ending)?.hint}.</p>
            </div>
            <div className="border-t border-ink-700 pt-3">
              <div className="flex items-center gap-2">
                <Segmented size="sm" value={fmt} onChange={(v) => prefs.set({ format: v })} options={formats.map((x) => ({ value: x.value, label: x.label, title: x.ok ? undefined : 'Not supported by this browser' }))} />
                {busy
                  ? <Button className="flex-1" onClick={() => busy.abort.abort()} title="Stop">{Math.round(busy.fraction * 100)}% · Cancel</Button>
                  : <Button variant="primary" className="flex-1" onClick={() => void download()}><Download size={12} /> Download</Button>}
              </div>
              <p className="mt-1.5 text-[10.5px] leading-snug text-ink-500">
                {fmt === 'gif' ? `${gifDims}, 20 fps` : `${f.w} × ${f.h}, 30 fps`}, {total.toFixed(total % 1 ? 1 : 0)} s. Made in this browser.
                {fmt === 'gif' ? ' GIFs suit email headers and display ads; use MP4 for social.' : ''}
              </p>
            </div>
            <p className="rounded-md bg-ink-900 px-2.5 py-2 text-[10.5px] leading-snug text-ink-400">
              Every post can be animated at once from <span className="text-ink-200">Export all</span>, and Deliver can add motion versions to the package. To change what is in the post, edit it in Design.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
