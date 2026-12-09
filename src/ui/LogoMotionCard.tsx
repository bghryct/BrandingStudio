/**
 * Identity › Logo animation: the logo sting playing live in the chosen style, ground and frame,
 * with a download as MP4, WebM or GIF.
 */
import { playSonicOnce } from './SonicLogoCard';
import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Download, Play } from 'lucide-react';
import { useStore } from '../store/store';
import { useFontStore } from '../engine/fonts';
import { Button, Segmented, Toggle } from './controls';
import { safeName } from './projectIO';
import type { VideoFormat, VideoSupport } from '../export/video';
import {
  MOTION_GROUNDS, MOTION_SECONDS, MOTION_SIZES, MOTION_STYLES, drawLogoMotion, logoMotionParts,
  type MotionGround, type MotionParts, type MotionSizeId, type MotionStyle,
} from '../export/logoMotion';

/** The pause after the hold before the preview plays again. */
const LOOP_GAP = 0.6;

export function LogoMotionCard() {
  const project = useStore((s) => s.project);
  const fontVersion = useFontStore((s) => s.version);
  const [style, setStyle] = useState<MotionStyle>('rise');
  const [ground, setGround] = useState<MotionGround>('primary');
  const [size, setSize] = useState<MotionSizeId>('16x9');
  const [tagline, setTagline] = useState(true);
  const [format, setFormat] = useState<VideoFormat>('mp4');
  const [support, setSupport] = useState<VideoSupport | null>(null);
  const sonic = project.brand.sonic;
  const [busy, setBusy] = useState<{ fraction: number; abort: AbortController } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const parts = useRef<MotionParts | null>(null);
  const start = useRef(performance.now());
  const visible = useRef(true);

  const brand = project.brand, assets = project.assets;
  // Rebuild the artwork when the logo, colours, fonts or ground change (a beat after typing stops).
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => {
      void logoMotionParts(useStore.getState().project, ground, { tagline }).then((p) => { if (live) parts.current = p; }).catch(() => undefined);
    }, 150);
    return () => { live = false; clearTimeout(id); };
  }, [brand, assets, ground, tagline, fontVersion]);

  useEffect(() => { start.current = performance.now(); }, [style, size]);
  useEffect(() => { void import('../export/video').then((m) => m.getVideoSupport()).then(setSupport); }, []);

  // Play the preview while it is on screen.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; });
    io.observe(el);
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = parts.current;
      if (!p || !visible.current) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const t = ((performance.now() - start.current) / 1000) % (MOTION_SECONDS + LOOP_GAP);
      drawLogoMotion(el.getContext('2d')!, p, style, Math.min(t, MOTION_SECONDS), w, h);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [style, size]);

  const sz = MOTION_SIZES.find((s) => s.id === size)!;
  const formats: { value: VideoFormat; label: string; ok: boolean }[] = [
    { value: 'mp4', label: 'MP4', ok: !support || support.mp4 },
    { value: 'webm', label: 'WebM', ok: !support || support.webm },
    { value: 'gif', label: 'GIF', ok: true },
  ];
  const fmt = formats.find((f) => f.value === format && f.ok) ? format : (formats.find((f) => f.ok)?.value ?? 'gif');

  const download = async () => {
    const abort = new AbortController();
    setBusy({ fraction: 0, abort });
    try {
      const { exportLogoMotion } = await import('../export/logoMotion');
      const { downloadBlob } = await import('../export/video');
      const blob = await exportLogoMotion(useStore.getState().project, { style, ground, size, format: fmt, tagline, signal: abort.signal, onProgress: (f) => setBusy((b) => (b ? { ...b, fraction: f } : b)) });
      downloadBlob(blob, `${safeName(project.brand.name || 'brand')}-logo-${style}-${size}.${fmt}`);
      useStore.getState().notify('Logo animation downloaded.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') useStore.getState().notify(`The animation could not be made: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Logo animation</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">A {MOTION_SECONDS}-second sting for video intros, reels and presentations, made from the logo above.</p>
        </div>
        <Button variant="ghost" title={sonic && !sonic.silent ? 'Play from the start, with the sonic logo' : 'Play from the start'} onClick={() => {
          start.current = performance.now();
          if (sonic && !sonic.silent) void playSonicOnce(project, sonic, MOTION_SECONDS).catch(() => undefined);
        }}><Play size={12} /> Replay</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div className="flex items-center justify-center rounded-xl border border-ink-700 bg-ink-950 p-3" style={{ minHeight: 260 }}>
          <canvas ref={canvas} className="block rounded-md shadow-lg" style={sz.w / sz.h >= 1.5 ? { aspectRatio: `${sz.w} / ${sz.h}`, width: '100%', height: 'auto' } : { aspectRatio: `${sz.w} / ${sz.h}`, height: 320, width: 'auto' }} />
        </div>
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Style</div>
            <div className="grid grid-cols-2 gap-1.5">
              {MOTION_STYLES.map((m) => (
                <button key={m.id} type="button" title={m.hint} onClick={() => setStyle(m.id)}
                  className={clsx('rounded-lg border px-2.5 py-2 text-left transition', style === m.id ? 'border-rubric bg-rubric/10' : 'border-ink-700 hover:border-ink-500')}>
                  <span className="block text-[12px] font-medium text-ink-100">{m.label}</span>
                  <span className="block text-[10px] leading-snug text-ink-400">{m.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Ground</div>
            <Segmented size="sm" value={ground} onChange={setGround} options={MOTION_GROUNDS.map((g) => ({ value: g.id, label: g.label }))} />
          </div>
          <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Frame</div>
            <Segmented size="sm" value={size} onChange={setSize} options={MOTION_SIZES.map((s) => ({ value: s.id, label: s.label, title: s.hint }))} />
          </div>
          <Toggle label="Tagline after the logo" checked={tagline} onChange={setTagline} hint={brand.tagline ? `“${brand.tagline}”` : 'Add a tagline at the top of this page'} />
          <div className="flex items-center gap-2 pt-1">
            <Segmented size="sm" value={fmt} onChange={setFormat} options={formats.map((f) => ({ value: f.value, label: f.label, title: f.ok ? undefined : 'Not supported by this browser' }))} />
            {busy
              ? <Button className="flex-1" onClick={() => busy.abort.abort()} title="Stop">{Math.round(busy.fraction * 100)}% · Cancel</Button>
              : <Button variant="primary" className="flex-1" onClick={() => void download()}><Download size={12} /> Download</Button>}
          </div>
          <p className="text-[10.5px] leading-snug text-ink-500">{sz.w} × {sz.h}, {fmt === 'gif' ? '25 fps, up to 800 px' : `30 fps${sonic && !sonic.silent ? ', with the sonic logo' : ''}`}. Made in this browser in a few seconds.</p>
        </div>
      </div>
    </section>
  );
}
