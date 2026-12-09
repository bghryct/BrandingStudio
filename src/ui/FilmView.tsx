/**
 * Film: cut a brand film from the logo sting, title cards, 3D product films, animated posts,
 * photos and the client's own footage, with transitions, captions and music, and export it for
 * reels, stories, feeds, YouTube or a presentation (MP4, WebM, GIF).
 *
 * The player previews the film live (the same ReelScene the export renders, at screen size);
 * the timeline below holds the clips in order (drag to reorder, click to edit), the inspector on
 * the right edits the selected clip or the film's music.
 */
import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import clsx from 'clsx';
import {
  AlertTriangle, Box, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, Image as ImageIcon, Megaphone, Music, Pause, Play, Plus,
  Sparkles, Trash2, Type, Upload, Video, X,
} from 'lucide-react';
import type { MediaMeta, Product, Project, Reel, ReelClip, ReelClipKind, ReelFrame } from '../model/types';
import { useStore } from '../store/store';
import { Button, Segmented, Select, Slider, TextInput } from './controls';
import { Popover, MenuItem, MenuLabel } from './social/Popover';
import { SurfaceThumb } from './thumbs';
import { cachedMockups, renderMockups, staleMockups } from '../render/book/mockups';
import { importFiles } from './importFiles';
import { importMedia, isAudioFile, isVideoFile, mediaUrl } from '../engine/media';
import { cssFamily, ensureFamily, useFontStore } from '../engine/fonts';
import { logoPreviewSvg, logoVariantsOf, type LogoColourway } from '../export/logoPack';
import { brandColors, onColor } from '../engine/generators/logo';
import { MOTION_GROUNDS, MOTION_STYLES } from '../export/logoMotion';
import {
  CLIP_KINDS, FILLS, MOVES, REEL_FRAMES, ReelScene, Stage, TRANSITIONS, autoReel, clipAnimations, clipAt, clipLabel, clipProblem, clipStarts, newClip,
  reelSoundtrack, reelFileName, reelFrame, reelSeconds,
} from '../export/reel';
import type { VideoFormat } from '../export/video';

const s = useStore.getState;
const EMPTY: Reel = { frame: 'story', clips: [], music: null, volume: 0.8 };

/** Edit the film (created on first edit). */
function editReel(fn: (r: Reel) => void) {
  s().update((d) => {
    if (!d.reel) d.reel = { ...EMPTY, clips: [] };
    fn(d.reel as Reel);
  });
}

const fmt = (t: number) => {
  const m = Math.floor(t / 60), sec = t - m * 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(1)}`;
};

const KIND_ICON: Record<ReelClipKind, React.ReactNode> = {
  logo: <Sparkles size={12} />, title: <Type size={12} />, product: <Box size={12} />, post: <Megaphone size={12} />, image: <ImageIcon size={12} />, video: <Video size={12} />,
};

const isPost = (p: Product) => p.template === 'social';

function useMediaUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (id) void mediaUrl(id).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [id]);
  return url;
}

/**
 * 3D stills of the products a film shows (the mockups the Board and the brand book share, kept per
 * product version), so their clips look like what they play: missing ones render in the background
 * after a pause, one product at a time.
 */
function useProductStills(project: Project, clips: ReelClip[]): Record<string, string> {
  const key = clips.filter((c) => c.kind === 'product' && c.productId).map((c) => c.productId).join('|');
  const products = useMemo(() => {
    const ids = new Set(key.split('|'));
    return project.products.filter((p) => ids.has(p.id));
  }, [project.products, key]);
  const [stills, setStills] = useState<Record<string, string>>(() => cachedMockups(project, products));
  useEffect(() => {
    setStills(cachedMockups(project, products));
    if (!staleMockups(project, products).length) return;
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      void renderMockups(project, products, { signal: ctl.signal }).then((m) => { if (!ctl.signal.aborted) setStills(m); }).catch(() => undefined);
    }, 800);
    return () => { window.clearTimeout(t); ctl.abort(); };
  }, [project, products]);
  return stills;
}

/** Footage of another shape than the film (landscape in a vertical film) starts out fitted, not cropped. */
function shapeOf(m: MediaMeta): 'fill' | 'fit' {
  const f = reelFrame(useStore.getState().project.reel ?? EMPTY);
  if (!m.width || !m.height) return 'fill';
  const a = m.width / m.height, b = f.w / f.h;
  return Math.max(a / b, b / a) > 1.6 ? 'fit' : 'fill';
}

/** Pick files with the browser's dialog. */
function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

/**
 * Files into the film: photos and videos become clips (after `after`, or at the end), music
 * becomes the soundtrack. Returns the ids of the clips added.
 */
async function addFiles(files: File[], after: number | null): Promise<string[]> {
  const errors: string[] = [];
  const clips: ReelClip[] = [];
  const metas: MediaMeta[] = [];
  let music: MediaMeta | null = null;
  // One at a time, so the clips land in the order the files were picked or dropped.
  for (const f of files) {
    if (f.type.startsWith('image/')) {
      const r = await importFiles([f], { assetOnly: true });
      errors.push(...r.errors);
      for (const id of r.assetIds) clips.push(newClip('image', { assetId: id }));
    } else if (isVideoFile(f) || isAudioFile(f)) {
      const r = await importMedia([f]);
      errors.push(...r.errors);
      for (const m of r.metas) {
        metas.push(m);
        if (m.kind === 'video') clips.push(newClip('video', { mediaId: m.id, seconds: Math.max(1, Math.min(8, Math.round((m.duration || 5) * 10) / 10)), fit: shapeOf(m) }));
        else music = m;
      }
    } else {
      errors.push(`“${f.name}” isn’t a photo, video or sound file.`);
    }
  }
  if (metas.length) s().update((d) => { d.media = [...(d.media ?? []), ...metas]; });
  if (clips.length || music) {
    editReel((r) => {
      const at = after == null ? r.clips.length : Math.min(r.clips.length, after + 1);
      r.clips.splice(at, 0, ...clips);
      if (music) r.music = music.id;
    });
  }
  const said = [clips.length ? `${clips.length} clip${clips.length === 1 ? '' : 's'} added` : '', music ? `“${music.name}” is the soundtrack` : ''].filter(Boolean).join(', ');
  if (said) s().notify(`${said[0].toUpperCase()}${said.slice(1)}. ⌘Z to undo.`);
  if (errors.length) s().notify(errors[0], 'error');
  return clips.map((c) => c.id);
}

/* -------------------------------------------------------------------------- */
/* View                                                                        */
/* -------------------------------------------------------------------------- */

export default function FilmView() {
  const project = useStore((st) => st.project);
  const reel = project.reel ?? EMPTY;
  const [sel, setSel] = useState<string | null>(reel.clips[0]?.id ?? null);
  const [exporting, setExporting] = useState<{ fraction: number; ctl: AbortController } | null>(null);
  const [dropping, setDropping] = useState(false);
  const player = useRef<PlayerApi | null>(null);
  const selIndex = reel.clips.findIndex((c) => c.id === sel);
  const total = reelSeconds(reel);

  const seekTo = useCallback((id: string) => {
    const r = s().project.reel;
    if (!r) return;
    const i = r.clips.findIndex((c) => c.id === id);
    if (i < 0) return;
    player.current?.seek(posterAt(r, i));
  }, []);
  const select = (id: string | null) => { setSel(id); if (id) seekTo(id); };

  const make = () => {
    const r = autoReel(s().project, reel.frame);
    editReel((d) => { d.frame = r.frame; d.clips = r.clips; d.volume = d.volume ?? 0.8; });
    setSel(r.clips[0]?.id ?? null);
    // On the first clip's still, not its first frame (a logo sting starts from an empty ground).
    requestAnimationFrame(() => { if (r.clips[0]) seekTo(r.clips[0].id); });
    s().notify(`A ${Math.round(reelSeconds(r))}-second brand film from your logo, products and posts. Edit any clip below. ⌘Z to undo.`);
  };

  const add = async (kind: ReelClipKind) => {
    const p = s().project;
    const at = selIndex >= 0 ? selIndex : reel.clips.length - 1;
    let clip: ReelClip | null = null;
    if (kind === 'product') {
      const used = new Set(reel.clips.map((c) => c.productId));
      const list = p.products.filter((x) => !isPost(x));
      const pick = list.find((x) => !used.has(x.id)) ?? list[0];
      if (!pick) { s().notify('Add a product first (+ in the products panel).', 'error'); return; }
      clip = newClip('product', { productId: pick.id, caption: pick.name });
    } else if (kind === 'post') {
      const pick = p.products.find(isPost);
      if (!pick) { s().notify('Add social posts first: Social › Add social media kit.', 'error'); return; }
      clip = newClip('post', { productId: pick.id });
    } else if (kind === 'image') {
      const ids = Object.values(p.assets).filter((a) => a.kind === 'image').map((a) => a.id);
      const mood = (p.book?.mood?.images ?? []).find((id) => p.assets[id]);
      if (!ids.length) { const added = await addFiles(await pickFiles('image/*'), at); if (added[0]) select(added[0]); return; }
      clip = newClip('image', { assetId: mood ?? ids[0] });
    } else if (kind === 'video') {
      const vids = (p.media ?? []).filter((m) => m.kind === 'video');
      if (!vids.length) { const added = await addFiles(await pickFiles('video/*'), at); if (added[0]) select(added[0]); return; }
      const m = vids[vids.length - 1];
      clip = newClip('video', { mediaId: m.id, seconds: Math.max(1, Math.min(8, Math.round((m.duration || 5) * 10) / 10)), fit: shapeOf(m) });
    } else if (kind === 'title') {
      clip = newClip('title', { title: p.brand.tagline || p.brand.name });
    } else clip = newClip(kind);
    const c = clip;
    editReel((r) => { r.clips.splice(Math.min(r.clips.length, at + 1), 0, c); });
    setSel(c.id);
    requestAnimationFrame(() => seekTo(c.id));
  };

  const exportFilm = async (format: VideoFormat) => {
    const proj = s().project;
    const r = proj.reel;
    if (!r?.clips.length) return;
    const missing = r.clips.map((c) => clipProblem(proj, c)).filter(Boolean);
    if (missing.length && !confirm(`${missing.length} clip${missing.length === 1 ? ' is' : 's are'} missing a product, photo or video and will show a placeholder. Export anyway?`)) return;
    player.current?.pause();
    const ctl = new AbortController();
    setExporting({ fraction: 0, ctl });
    const seconds = reelSeconds(r);
    let scene: ReelScene | null = null;
    const warnings: string[] = [];
    try {
      const { exportVideo, downloadBlob, getVideoSupport } = await import('../export/video');
      const support = await getVideoSupport();
      const fmtOk: VideoFormat = format === 'mp4' && !support.mp4 ? (support.webm ? 'webm' : 'gif') : format === 'webm' && !support.webm ? (support.mp4 ? 'mp4' : 'gif') : format;
      scene = await ReelScene.create(proj, r);
      const audio = fmtOk !== 'gif' ? await reelSoundtrack(useStore.getState().project, r, seconds).catch((e) => { warnings.push(`The ${r.music ? 'music' : 'sonic logo'} couldn’t be made (${(e as Error).message}), so the film is silent.`); return null; }) : null;
      const f = reelFrame(r);
      const blob = await exportVideo(scene, {
        format: fmtOk, width: f.w, height: f.h, fps: fmtOk === 'gif' ? 20 : 30, duration: seconds, audio, signal: ctl.signal,
        onProgress: (x) => setExporting((e) => (e ? { ...e, fraction: x } : e)), onWarning: (m) => warnings.push(m),
      });
      const name = reelFileName(proj, r, fmtOk);
      downloadBlob(blob, name);
      s().notify(`Exported ${name} (${(blob.size / 1048576).toFixed(1)} MB).${fmtOk !== format ? ` This browser can’t write ${format.toUpperCase()}, so it’s ${fmtOk.toUpperCase()}.` : ''}`);
      if (warnings.length) s().notify(warnings[0], 'error');
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') s().notify('Film export cancelled.');
      else s().notify(`The film could not be exported: ${(e as Error)?.message ?? e}`, 'error');
    } finally {
      scene?.dispose();
      setExporting(null);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    setDropping(false);
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    void addFiles(Array.from(e.dataTransfer.files), selIndex >= 0 ? selIndex : null).then((ids) => { if (ids[0]) select(ids[0]); });
  };

  const selected = selIndex >= 0 ? reel.clips[selIndex] : null;

  return (
    <div
      className="pasteboard relative flex h-full flex-col"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }}
      onDrop={onDrop}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-700 bg-ink-900/85 px-5 py-3 backdrop-blur">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink-100">Film</h2>
          <p className="text-[11px] text-ink-400">
            {reel.clips.length ? `${reel.clips.length} clip${reel.clips.length === 1 ? '' : 's'} · ${fmt(total)} · ${reelFrame(reel).w} × ${reelFrame(reel).h}` : 'Cut your logo, 3D products, posts, photos and footage into one film.'}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="w-[236px]">
            <Segmented<ReelFrame> value={reel.frame} onChange={(v) => editReel((r) => { r.frame = v; })}
              options={REEL_FRAMES.map((f) => ({ value: f.id, label: f.ratio, title: `${f.label} ${f.w} × ${f.h}: ${f.hint}` }))} />
          </div>
          {reel.clips.length > 0 && (
            <Button onClick={() => { if (confirm('Replace the film with a new cut from your logo, products and posts?')) make(); }} title="Start again from a new cut of the brand (⌘Z to undo)">
              <Sparkles size={13} /> New cut
            </Button>
          )}
          {exporting ? (
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-rubric transition-[width]" style={{ width: `${Math.round(exporting.fraction * 100)}%` }} /></div>
              <span className="w-9 text-right text-[11px] tabular-nums text-ink-300">{Math.round(exporting.fraction * 100)}%</span>
              <Button variant="ghost" onClick={() => exporting.ctl.abort()} title="Stop the export"><X size={13} /> Cancel</Button>
            </div>
          ) : (
            <Popover width={250} align="right" button={({ toggle, ref, open }) => (
              <button ref={ref} type="button" onClick={toggle} disabled={!reel.clips.length}
                className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-rubric px-2.5 text-[11.5px] font-medium text-white hover:bg-[#e2623f] disabled:opacity-40', open && 'bg-[#e2623f]')}>
                <Download size={13} /> Export film <ChevronDown size={12} />
              </button>
            )}>
              {(close) => (
                <div>
                  <MenuLabel>{reelFrame(reel).label} {reelFrame(reel).w} × {reelFrame(reel).h} · {fmt(total)}</MenuLabel>
                  <MenuItem onClick={() => { close(); void exportFilm('mp4'); }} hint="every platform">MP4 video</MenuItem>
                  <MenuItem onClick={() => { close(); void exportFilm('webm'); }} hint="web, smaller">WebM video</MenuItem>
                  <MenuItem onClick={() => { close(); void exportFilm('gif'); }} hint="silent, 800 px">Animated GIF</MenuItem>
                  <p className="border-t border-ink-700 px-2 pb-1 pt-2 text-[10.5px] leading-snug text-ink-500">Rendered frame by frame at 30 fps, with the music when there is some. Deliver adds the film to the brand kit.</p>
                </div>
              )}
            </Popover>
          )}
        </div>
      </header>

      {!reel.clips.length ? (
        <EmptyFilm project={project} onMake={make} onFiles={(f) => void addFiles(f, null).then((ids) => ids[0] && setSel(ids[0]))} />
      ) : (
        <>
          <div className="flex min-h-0 flex-1">
            <Player ref={player} project={project} reel={reel} paused={!!exporting} />
            <aside className="scroll-thin w-[300px] shrink-0 overflow-y-auto border-l border-ink-700 bg-ink-900/70">
              {selected
                ? <ClipInspector project={project} reel={reel} clip={selected} index={selIndex} onSelect={select} />
                : <p className="p-4 text-[11.5px] text-ink-400">Pick a clip below to edit it.</p>}
              <MusicPanel project={project} reel={reel} />
            </aside>
          </div>
          <Timeline project={project} reel={reel} sel={sel} onSelect={select} onAdd={(k) => void add(k)} player={player} />
        </>
      )}
      {dropping && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-rubric/80 bg-ink-950/70 text-[13px] text-ink-100">
          Drop videos and photos to add them as clips, or music for the soundtrack
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty                                                                       */
/* -------------------------------------------------------------------------- */

function EmptyFilm({ project, onMake, onFiles }: { project: Project; onMake: () => void; onFiles: (f: File[]) => void }) {
  // The cut "Make a brand film" would make, shown as a filmstrip before anything is created.
  const cut = useMemo(() => autoReel(project), [project]);
  const stills = useProductStills(project, cut.clips);
  const products = cut.clips.filter((c) => c.kind === 'product').length;
  const posts = cut.clips.filter((c) => c.kind === 'post').length;
  const photos = cut.clips.filter((c) => c.kind === 'image').length;
  const parts = [
    'a logo sting',
    project.brand.tagline ? 'the tagline' : '',
    products ? `${products} product${products === 1 ? '' : 's'} in 3D` : '',
    photos ? `${photos} mood photo${photos === 1 ? '' : 's'}` : '',
    posts ? `${posts} animated post${posts === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const said = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const perfs = (
    <div className="flex gap-[7px] overflow-hidden px-2" aria-hidden>
      {Array.from({ length: 64 }, (_, i) => <span key={i} className="h-[5px] w-[9px] shrink-0 rounded-[1.5px] bg-ink-700" />)}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-8">
      <div className="w-full max-w-[760px] rounded-2xl border border-ink-700 bg-ink-900/80 p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rubric/15 text-rubric"><Clapperboard size={20} /></span>
          <div>
            <h3 className="text-[17px] font-semibold text-ink-100">Cut a brand film</h3>
            <p className="text-[12px] text-ink-400">For reels, stories, ads, YouTube and the pitch: one video, in the brand’s colours and type.</p>
          </div>
        </div>
        <div className="mt-5 space-y-1.5 overflow-hidden rounded-xl bg-black/50 py-2">
          {perfs}
          <div className="scroll-thin flex gap-1.5 overflow-x-auto px-2 pb-0.5">
            {cut.clips.map((c, i) => (
              <div key={c.id} className="w-[104px] shrink-0 overflow-hidden rounded-[5px] bg-ink-850 ring-1 ring-white/5">
                <ClipThumb project={project} clip={c} still={c.productId ? stills[c.productId] : undefined} />
                <div className="flex items-baseline gap-1 px-1.5 py-1 text-[10px]">
                  <span className="text-ink-500 tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-200">{clipLabel(project, c)}</span>
                  <span className="text-ink-500 tabular-nums">{c.seconds}s</span>
                </div>
              </div>
            ))}
          </div>
          {perfs}
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-300">
          A {Math.round(reelSeconds(cut))}-second first cut from what the brand already has: {said}, closing on the logo. Then reorder, retime and recaption anything, and add your own footage, photos and music.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={onMake} className="h-8 px-3.5 text-[12.5px]"><Sparkles size={14} /> Make this film</Button>
          <Button onClick={() => void pickFiles('video/*,image/*,audio/*').then((f) => f.length && onFiles(f))}><Upload size={13} /> Start from my own videos and photos</Button>
          <span className="ml-auto flex items-center gap-1.5 text-[11px] text-ink-500"><Video size={12} /><Music size={12} /> Or drop videos, photos and music anywhere here.</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Player                                                                      */
/* -------------------------------------------------------------------------- */

interface PlayerApi { seek(t: number): void; pause(): void; time(): number }

/** Where a clip shows what it is: a little way in, once a sting or a title has come in. */
function posterAt(reel: Reel, i: number): number {
  return clipStarts(reel)[i] + Math.min(reel.clips[i].seconds * 0.5, 1.2);
}

const Player = React.forwardRef<PlayerApi, { project: Project; reel: Reel; paused: boolean }>(function Player({ project, reel, paused }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  // One 3D stage while the view is open (made in the effect, so a remount gets a fresh one).
  const [stage, setStage] = useState<Stage | null>(null);
  const [scene, setScene] = useState<ReelScene | null>(null);
  const [size, setSize] = useState({ w: 270, h: 480 });
  const [playing, setPlaying] = useState(false);
  // Opened on the first clip's still: the film's first frame is often an empty ground.
  const [shown, setShown] = useState(() => (reel.clips.length ? posterAt(reel, 0) : 0));
  const [loading, setLoading] = useState(true);
  const t = useRef(shown);
  const dirty = useRef(true);
  const playingRef = useRef(false);
  const total = reelSeconds(reel);
  const totalRef = useRef(total);
  totalRef.current = total;
  const musicUrl = useMediaUrl(reel.music ?? undefined);
  const f = reelFrame(reel);

  useEffect(() => { const st = new Stage(); setStage(st); return () => st.dispose(); }, []);
  useEffect(() => { playingRef.current = playing && !paused; dirty.current = true; }, [playing, paused]);

  React.useImperativeHandle(ref, () => ({
    seek: (x: number) => { t.current = Math.max(0, Math.min(totalRef.current, x)); dirty.current = true; setShown(t.current); },
    pause: () => setPlaying(false),
    time: () => t.current,
  }), []);

  // Fit the frame in the space available.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fitBox = () => {
      const r = el.getBoundingClientRect();
      const maxW = Math.max(120, r.width - 48), maxH = Math.max(160, r.height - 84);
      const k = Math.min(maxW / f.w, maxH / f.h);
      setSize({ w: Math.round(f.w * k), h: Math.round(f.h * k) });
    };
    fitBox();
    const ro = new ResizeObserver(fitBox);
    ro.observe(el);
    return () => ro.disconnect();
  }, [f.w, f.h]);

  // A preview film for the current cut (clips that didn't change keep what they loaded).
  const sceneRef = useRef<ReelScene | null>(null);
  useEffect(() => {
    if (!stage) return;
    let live = true;
    const timer = setTimeout(() => {
      void ReelScene.create(project, reel, { live: true, stage }, sceneRef.current).then((next) => {
        if (!live) { next.dispose(); return; }
        const old = sceneRef.current;
        sceneRef.current = next;
        setScene(next);
        setLoading(false);
        dirty.current = true;
        old?.dispose();
      });
    }, sceneRef.current ? 180 : 0);
    return () => { live = false; clearTimeout(timer); };
  }, [project, reel, stage]);
  useEffect(() => () => { sceneRef.current?.dispose(); sceneRef.current = null; }, [stage]);

  // The render loop: advance while playing, draw when something changed.
  const px = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const W = Math.max(2, Math.round((size.w * px) / 2) * 2), H = Math.max(2, Math.round((size.h * px) / 2) * 2);
  useEffect(() => {
    if (!scene || !cv.current) return;
    let alive = true;
    const ctx = cv.current.getContext('2d')!;
    let last = performance.now();
    let label = 0;
    dirty.current = true;
    (async () => {
      while (alive) {
        const now = performance.now();
        const T = totalRef.current;
        if (playingRef.current) {
          t.current += (now - last) / 1000;
          if (t.current >= T) { t.current = 0; }
        }
        last = now;
        if (playingRef.current || dirty.current) {
          dirty.current = false;
          const at = Math.min(t.current, Math.max(0, T - 1e-3));
          const start = performance.now();
          try { await scene.prepare(at, W, H); } catch { /* drawn as a placeholder */ }
          if (!alive) break;
          ctx.drawImage(scene.renderFrame(at, W, H), 0, 0, W, H);
          // A clip that took a while to load doesn't make the film jump ahead.
          if (performance.now() - start > 120) last = performance.now();
          if (now - label > 90 || !playingRef.current) { setShown(t.current); label = now; }
        }
        syncMusic(audio.current, playingRef.current, t.current, T, reel.volume ?? 0.8);
        await new Promise((r) => requestAnimationFrame(r));
      }
    })();
    return () => { alive = false; audio.current?.pause(); };
  }, [scene, W, H, reel.volume]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== 'Space' || (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable))) return;
      e.preventDefault();
      setPlaying((p) => !p);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const { i } = clipAt(reel, shown);
  const starts = clipStarts(reel);

  return (
    <div ref={box} className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6">
      <div className="relative overflow-hidden rounded-[10px] bg-black shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/5" style={{ width: size.w, height: size.h }}>
        <canvas ref={cv} width={W} height={H} style={{ width: size.w, height: size.h }} className="block" onClick={() => setPlaying((p) => !p)} />
        {loading && <div className="absolute inset-0 flex items-center justify-center text-[11.5px] text-ink-300">Loading the film…</div>}
      </div>
      <div className="flex items-center gap-3" style={{ width: Math.max(size.w, 300) }}>
        <button type="button" onClick={() => setPlaying((p) => !p)} title="Play or pause (Space)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-950 hover:bg-white">
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="translate-x-[1px]" />}
        </button>
        <div className="relative h-8 min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-ink-700">
            <div className="h-full bg-rubric" style={{ width: `${total ? (shown / total) * 100 : 0}%` }} />
          </div>
          {starts.slice(1).map((st, n) => <span key={n} className="pointer-events-none absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-ink-400/60" style={{ left: `${(st / total) * 100}%` }} />)}
          <input type="range" min={0} max={total} step={0.01} value={shown} aria-label="Position in the film"
            onChange={(e) => { t.current = parseFloat(e.target.value); dirty.current = true; setShown(t.current); }}
            className="absolute inset-0 w-full cursor-pointer opacity-0" />
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-ink-300">{fmt(shown)} / {fmt(total)}</span>
      </div>
      <p className="text-[10.5px] text-ink-500">{i >= 0 ? `Clip ${i + 1} of ${reel.clips.length}: ${clipLabel(project, reel.clips[i])}` : ''}</p>
      {musicUrl && <audio ref={audio} src={musicUrl} preload="auto" loop />}
    </div>
  );
});

/** Keep the soundtrack in step with the preview, fading out over the film's last seconds. */
function syncMusic(a: HTMLAudioElement | null, playing: boolean, t: number, total: number, volume: number) {
  if (!a) return;
  if (!playing) { if (!a.paused) a.pause(); return; }
  const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
  const want = d ? t % d : t;
  if (a.paused) { a.currentTime = want; void a.play().catch(() => undefined); }
  else if (Math.abs(a.currentTime - want) > 0.25) a.currentTime = want;
  const fade = Math.min(2, total * 0.25);
  a.volume = Math.max(0, Math.min(1, volume * Math.min(1, (total - t) / fade)));
}

/* -------------------------------------------------------------------------- */
/* Timeline                                                                    */
/* -------------------------------------------------------------------------- */

const PX_PER_S = 30;

function Timeline({ project, reel, sel, onSelect, onAdd, player }: {
  project: Project; reel: Reel; sel: string | null; onSelect: (id: string) => void; onAdd: (k: ReelClipKind) => void; player: React.RefObject<PlayerApi | null>;
}) {
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const stills = useProductStills(project, reel.clips);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const head = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  // The playhead follows the player over the cards.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const t = player.current?.time() ?? 0;
      const { i, lt } = clipAt(reel, t);
      const el = cards.current[i];
      if (el && head.current) {
        head.current.style.transform = `translateX(${el.offsetLeft + (lt / reel.clips[i].seconds) * el.offsetWidth}px)`;
        head.current.style.opacity = '1';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reel, player]);

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= reel.clips.length) return;
    editReel((r) => { const [c] = r.clips.splice(from, 1); r.clips.splice(to, 0, c); });
  };

  return (
    <footer className="shrink-0 border-t border-ink-700 bg-ink-900/90 px-4 pb-3 pt-2">
      <div className="mb-1.5 flex items-center gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-300">Clips</h3>
        <span className="text-[10.5px] text-ink-500">Drag to reorder · click a transition to change it · drop files to add</span>
        <div className="ml-auto">
          <Popover width={250} align="right" button={({ toggle, ref, open }) => (
            <button ref={ref} type="button" onClick={toggle}
              className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11.5px] font-medium text-ink-100', open ? 'border-ink-400 bg-ink-700' : 'border-ink-600 bg-ink-750 hover:border-ink-500 hover:bg-ink-700')}>
              <Plus size={13} /> Add clip <ChevronDown size={12} className="text-ink-400" />
            </button>
          )}>
            {(close) => (
              <div>
                <MenuLabel>After the selected clip</MenuLabel>
                {CLIP_KINDS.map((k) => (
                  <MenuItem key={k.id} onClick={() => { close(); onAdd(k.id); }} hint={k.hint}>
                    <span className="inline-flex items-center gap-2">{KIND_ICON[k.id]} {k.label}</span>
                  </MenuItem>
                ))}
              </div>
            )}
          </Popover>
        </div>
      </div>
      <div ref={strip} className="scroll-thin relative overflow-x-auto pb-1">
        <div className="relative flex w-max items-stretch gap-0 py-1">
          {reel.clips.map((c, i) => (
            <React.Fragment key={c.id}>
              {i > 0 && <TransitionChip clip={c} />}
              <div
                ref={(el) => { cards.current[i] = el; }}
                draggable
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-clip', String(i)); setDrag({ from: i, to: i }); }}
                onDragOver={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); if (drag.to !== i) setDrag({ ...drag, to: i }); } }}
                onDrop={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); move(drag.from, i); setDrag(null); } }}
                onDragEnd={() => setDrag(null)}
                onClick={() => onSelect(c.id)}
                className={clsx('group relative shrink-0 cursor-pointer overflow-hidden rounded-[7px] border bg-ink-850 transition-[box-shadow,opacity]',
                  sel === c.id ? 'border-rubric shadow-[0_0_0_1px_var(--color-rubric,#ef6b4a)]' : 'border-ink-600 hover:border-ink-400',
                  drag && drag.from === i && 'opacity-40',
                  drag && drag.to === i && drag.from !== i && 'ring-2 ring-rubric/70')}
                style={{ width: Math.max(64, c.seconds * PX_PER_S) }}
                title={`${clipLabel(project, c)} · ${c.seconds.toFixed(1)} s`}
              >
                <ClipThumb project={project} clip={c} still={c.productId ? stills[c.productId] : undefined} />
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/85 to-transparent px-1.5 pb-1 pt-4 text-[10.5px] text-white">
                  <span className="shrink-0 opacity-80">{KIND_ICON[c.kind]}</span>
                  <span className="min-w-0 flex-1 truncate">{clipLabel(project, c)}</span>
                  <span className="shrink-0 tabular-nums opacity-75">{c.seconds.toFixed(1)}s</span>
                </div>
                {clipProblem(project, c) && <span className="absolute right-1 top-1 rounded bg-[#b4322a] px-1 text-[9.5px] text-white"><AlertTriangle size={9} className="mr-0.5 inline" />{clipProblem(project, c)}</span>}
              </div>
            </React.Fragment>
          ))}
          <div ref={head} className="pointer-events-none absolute bottom-0 top-0 w-0.5 rounded bg-white/90 opacity-0 shadow-[0_0_6px_rgba(0,0,0,0.6)]" style={{ left: 0 }} />
        </div>
      </div>
    </footer>
  );
}

/** The transition into a clip, between two cards: click for the next one. */
function TransitionChip({ clip }: { clip: ReelClip }) {
  const i = TRANSITIONS.findIndex((x) => x.id === clip.transition);
  const t = TRANSITIONS[Math.max(0, i)];
  const next = TRANSITIONS[(Math.max(0, i) + 1) % TRANSITIONS.length];
  return (
    <div className="relative z-10 flex w-3 shrink-0 items-center justify-center">
      <button type="button" title={`${t.label}: ${t.hint}. Click for ${next.label.toLowerCase()}.`}
        onClick={(e) => { e.stopPropagation(); editReel((r) => { const c = r.clips.find((x) => x.id === clip.id); if (c) c.transition = next.id; }); }}
        className={clsx('absolute flex h-5 min-w-[30px] items-center justify-center rounded-full border px-1.5 text-[9.5px] font-medium shadow',
          clip.transition === 'cut' ? 'border-ink-600 bg-ink-800 text-ink-400' : 'border-ink-500 bg-ink-700 text-ink-100 hover:bg-ink-600')}>
        {t.label}
      </button>
    </div>
  );
}

function ClipThumb({ project, clip, still }: { project: Project; clip: ReelClip; still?: string }) {
  const colors = brandColors(project.brand);
  const url = useMediaUrl(clip.kind === 'video' ? clip.mediaId : undefined);
  // Titles are set in the brand's headline face: load it (the store's version re-renders when it lands).
  const headline = project.brand.fonts.headline;
  useFontStore((s) => s.version);
  useEffect(() => { void ensureFamily(headline); }, [headline]);
  const cls = 'h-[84px] w-full';
  // A product clip shows the product in 3D once its still is in (the flat artwork until then).
  if (clip.kind === 'product' && still) return <img src={still} alt="" className={clsx(cls, 'object-cover')} draggable={false} />;
  if (clip.kind === 'product' || clip.kind === 'post') {
    const p = project.products.find((x) => x.id === clip.productId);
    return <div className={clsx(cls, 'flex items-center justify-center bg-ink-800 p-1.5')}>{p && <SurfaceThumb project={project} product={p} width={110} height={70} className="max-h-full max-w-full" />}</div>;
  }
  if (clip.kind === 'image') {
    const a = project.assets[clip.assetId ?? ''];
    return a ? <img src={a.src} alt="" className={clsx(cls, 'object-cover')} draggable={false} /> : <div className={clsx(cls, 'bg-ink-800')} />;
  }
  if (clip.kind === 'video') return url ? <video src={`${url}#t=${(clip.start ?? 0) + 0.1}`} muted preload="metadata" className={clsx(cls, 'object-cover')} /> : <div className={clsx(cls, 'bg-ink-800')} />;
  const ground = clip.kind === 'title' ? colors[clip.fill ?? 'neutral'] ?? colors.neutral : clip.ground === 'dark' ? '#16151a' : clip.ground === 'light' ? colors.background : colors.primary;
  if (clip.kind === 'logo') return <LogoThumb project={project} ground={ground} colourway={clip.ground === 'dark' ? 'white' : clip.ground === 'light' ? 'full-colour' : 'on-primary'} className={cls} />;
  const text = clip.kind === 'title' ? (clip.title || project.brand.tagline || project.brand.name) : project.brand.name;
  return (
    // Wide side padding: the transition chips sit over both ends of a clip in the strip.
    <div className={clsx(cls, 'flex items-center justify-center px-5 text-center leading-tight')} style={{ background: ground, color: onColor(ground), fontFamily: cssFamily(project.brand.fonts.headline) }}>
      <span className="line-clamp-3 text-[10.5px] font-semibold">{text}</span>
    </div>
  );
}

/** A logo clip as the sting opens: the stacked logo (mark over name) on its ground, not the name in plain type. */
function LogoThumb({ project, ground, colourway, className }: { project: Project; ground: string; colourway: LogoColourway; className: string }) {
  const version = useFontStore((s) => s.version);
  const pv = useMemo(() => {
    const variants = logoVariantsOf(project);
    const variant = (variants.find((v) => v.id === 'stacked') ?? variants[0]).id;
    try { return logoPreviewSvg(project, variant, colourway); } catch { return null; }
  }, [project.brand, project.assets, colourway, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={clsx(className, 'flex items-center justify-center')} style={{ background: ground }}>
      {pv
        ? <svg viewBox={`${pv.box.x} ${pv.box.y} ${pv.box.w} ${pv.box.h}`} className="h-[70%] w-[80%]" preserveAspectRatio="xMidYMid meet" aria-hidden><g dangerouslySetInnerHTML={{ __html: pv.markup }} /></svg>
        : <span className="text-[13px] font-bold" style={{ color: onColor(ground), fontFamily: cssFamily(project.brand.fonts.headline) }}>{project.brand.name}</span>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Inspector                                                                   */
/* -------------------------------------------------------------------------- */

function ClipInspector({ project, reel, clip, index, onSelect }: { project: Project; reel: Reel; clip: ReelClip; index: number; onSelect: (id: string | null) => void }) {
  const set = (patch: Partial<ReelClip>) => editReel((r) => { const c = r.clips.find((x) => x.id === clip.id); if (c) Object.assign(c, patch); });
  const products = project.products.filter((p) => !isPost(p));
  const posts = project.products.filter(isPost);
  const product = project.products.find((p) => p.id === clip.productId);
  const videos = (project.media ?? []).filter((m) => m.kind === 'video');
  const video = videos.find((m) => m.id === clip.mediaId);
  const images = Object.values(project.assets).filter((a) => a.kind === 'image');
  const maxSeconds = clip.kind === 'video' && video?.duration ? Math.max(0.5, video.duration - (clip.start ?? 0)) : 20;
  const kind = CLIP_KINDS.find((k) => k.id === clip.kind)!;

  const remove = () => {
    const next = reel.clips[index + 1]?.id ?? reel.clips[index - 1]?.id ?? null;
    editReel((r) => { r.clips = r.clips.filter((c) => c.id !== clip.id); });
    onSelect(next);
  };
  const duplicate = () => {
    const copy = { ...clip, id: newClip(clip.kind).id };
    editReel((r) => { r.clips.splice(index + 1, 0, copy); });
    onSelect(copy.id);
  };
  const shift = (d: -1 | 1) => {
    const to = index + d;
    if (to < 0 || to >= reel.clips.length) return;
    editReel((r) => { const [c] = r.clips.splice(index, 1); r.clips.splice(to, 0, c); });
  };

  return (
    <div className="space-y-3 border-b border-ink-700 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink-750 text-ink-200">{KIND_ICON[clip.kind]}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-semibold text-ink-100">{kind.label}</div>
          <div className="text-[10.5px] text-ink-400">Clip {index + 1} of {reel.clips.length}</div>
        </div>
        <div className="flex items-center">
          <IconBtn title="Earlier" onClick={() => shift(-1)} disabled={index === 0}><ChevronLeft size={14} /></IconBtn>
          <IconBtn title="Later" onClick={() => shift(1)} disabled={index === reel.clips.length - 1}><ChevronRight size={14} /></IconBtn>
          <IconBtn title="Duplicate" onClick={duplicate}><Copy size={13} /></IconBtn>
          <IconBtn title="Delete the clip" onClick={remove}><Trash2 size={13} /></IconBtn>
        </div>
      </div>

      {clip.kind === 'product' && (
        <>
          <Select label="Product" value={clip.productId ?? ''} onChange={(v) => { const p = products.find((x) => x.id === v); set({ productId: v, ...(p && (!clip.caption || clip.caption === product?.name) ? { caption: p.name } : {}) }); }}
            options={[...(product ? [] : [{ value: '', label: 'Pick a product' }]), ...products.map((p) => ({ value: p.id, label: p.name }))]} />
          <Select label="Camera" value={clip.mode ?? 'hero'} onChange={(v) => set({ mode: v })} options={clipAnimations(product).map((a) => ({ value: a.id as string, label: a.label }))}
            hint="The 3D animation, timed to the clip; lighting and backdrop come from the 3D Mockup view" />
        </>
      )}
      {clip.kind === 'post' && (
        <>
          <Select label="Post" value={clip.productId ?? ''} onChange={(v) => set({ productId: v })}
            options={[...(product ? [] : [{ value: '', label: posts.length ? 'Pick a post' : 'No posts yet (Social)' }]), ...posts.map((p) => ({ value: p.id, label: p.name }))]} />
          <Select label="Motion" value={clip.style ?? 'rise'} onChange={(v) => set({ style: v })} options={MOTION_STYLES.map((m) => ({ value: m.id as string, label: m.label }))} />
          <p className="text-[10.5px] text-ink-500">A post of another shape floats over a soft blur of itself.</p>
        </>
      )}
      {clip.kind === 'logo' && (
        <>
          <Select label="Motion" value={clip.style ?? 'rise'} onChange={(v) => set({ style: v })} options={MOTION_STYLES.map((m) => ({ value: m.id as string, label: m.label }))} hint={MOTION_STYLES.find((m) => m.id === clip.style)?.hint} />
          <div><div className="mb-0.5 text-[10.5px] text-ink-400">Ground</div>
            <Segmented value={clip.ground ?? 'primary'} onChange={(v) => set({ ground: v })} options={MOTION_GROUNDS.map((g) => ({ value: g.id as string, label: g.label }))} /></div>
        </>
      )}
      {clip.kind === 'title' && (
        <>
          <TextInput label="Title" multiline rows={2} value={clip.title ?? ''} placeholder={project.brand.tagline || project.brand.name} onChange={(v) => set({ title: v })} />
          <TextInput label="Small line" value={clip.subtitle ?? ''} placeholder="Optional" onChange={(v) => set({ subtitle: v })} />
          <Swatches project={project} value={clip.fill ?? 'neutral'} onChange={(fill) => set({ fill })} />
        </>
      )}
      {clip.kind === 'image' && (
        <>
          <div>
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-ink-400"><span>Photo</span>
              <button type="button" className="text-ink-300 hover:text-ink-100" onClick={() => void pickFiles('image/*', false).then(async (f) => { if (!f.length) return; const r = await importFiles(f, { assetOnly: true }); if (r.assetIds[0]) set({ assetId: r.assetIds[0] }); if (r.errors[0]) useStore.getState().notify(r.errors[0], 'error'); })}>
                <Upload size={11} className="mr-1 inline" />Upload
              </button>
            </div>
            <div className="scroll-thin grid max-h-[148px] grid-cols-4 gap-1 overflow-y-auto">
              {images.map((a) => (
                <button key={a.id} type="button" onClick={() => set({ assetId: a.id })} title={a.name}
                  className={clsx('aspect-square overflow-hidden rounded border', clip.assetId === a.id ? 'border-rubric ring-1 ring-rubric' : 'border-ink-700 hover:border-ink-400')}>
                  <img src={a.src} alt="" className="h-full w-full object-cover" draggable={false} />
                </button>
              ))}
            </div>
          </div>
          <Select label="Camera" value={clip.move ?? 'in'} onChange={(v) => set({ move: v })} options={MOVES.map((m) => ({ value: m.id, label: m.label }))} />
          <Framing value={clip.fit ?? 'fill'} onChange={(fit) => set({ fit })} />
        </>
      )}
      {clip.kind === 'video' && (
        <>
          <div className="flex items-end gap-2">
            <Select className="flex-1" label="Video" value={clip.mediaId ?? ''} onChange={(v) => set({ mediaId: v, start: 0 })}
              options={[...(video ? [] : [{ value: '', label: 'Upload a video' }]), ...videos.map((m) => ({ value: m.id, label: `${m.name} · ${fmt(m.duration)}` }))]} />
            <Button onClick={() => void pickFiles('video/*', false).then(async (f) => { if (!f.length) return; const r = await importMedia(f); if (r.metas[0]) { s().update((d) => { d.media = [...(d.media ?? []), ...r.metas]; }); set({ mediaId: r.metas[0].id, start: 0 }); } if (r.errors[0]) s().notify(r.errors[0], 'error'); })} title="Upload another video"><Upload size={12} /></Button>
          </div>
          {video && video.duration > clip.seconds && (
            <Slider label="Starts at" value={Math.min(clip.start ?? 0, Math.max(0, video.duration - clip.seconds))} min={0} max={Math.max(0.1, video.duration - clip.seconds)} step={0.1}
              format={(v) => `${v.toFixed(1)} s`} onChange={(v) => set({ start: v })} />
          )}
          <Select label="Camera" value={clip.move ?? 'none'} onChange={(v) => set({ move: v })} options={MOVES.map((m) => ({ value: m.id, label: m.label }))} />
          <Framing value={clip.fit ?? 'fill'} onChange={(fit) => set({ fit })} />
          <p className="text-[10.5px] text-ink-500">The video’s own sound is left out; the film’s music plays over it.</p>
        </>
      )}

      <Slider label="Length" value={Math.min(clip.seconds, maxSeconds)} min={0.5} max={maxSeconds} step={0.1} format={(v) => `${v.toFixed(1)} s`} onChange={(v) => set({ seconds: Math.round(v * 10) / 10 })} />
      {index > 0 && (
        <div><div className="mb-0.5 text-[10.5px] text-ink-400">In from the clip before</div>
          <Segmented value={clip.transition} onChange={(v) => set({ transition: v })} options={TRANSITIONS.map((x) => ({ value: x.id, label: x.label, title: x.hint }))} size="sm" /></div>
      )}
      {clip.kind !== 'title' && clip.kind !== 'logo' && (
        <TextInput label="Caption" value={clip.caption ?? ''} placeholder="A line over the clip (optional)" onChange={(v) => set({ caption: v })} />
      )}
    </div>
  );
}

function Framing({ value, onChange }: { value: 'fill' | 'fit'; onChange: (v: 'fill' | 'fit') => void }) {
  return (
    <div><div className="mb-0.5 text-[10.5px] text-ink-400">Framing</div>
      <Segmented value={value} onChange={onChange} size="sm" options={[
        { value: 'fill', label: 'Fill', title: 'Fill the frame, cropping the sides' },
        { value: 'fit', label: 'Fit', title: 'Show it whole over a soft blur of itself' },
      ]} /></div>
  );
}

function IconBtn({ children, title, onClick, disabled }: { children: React.ReactNode; title: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" title={title} onClick={onClick} disabled={disabled}
      className="flex h-6 w-6 items-center justify-center rounded text-ink-300 hover:bg-ink-700 hover:text-ink-100 disabled:pointer-events-none disabled:opacity-30">
      {children}
    </button>
  );
}

function Swatches({ project, value, onChange }: { project: Project; value: string; onChange: (v: ReelClip['fill'] & string) => void }) {
  const colors = brandColors(project.brand);
  return (
    <div>
      <div className="mb-1 text-[10.5px] text-ink-400">Colour</div>
      <div className="flex gap-1.5">
        {FILLS.map((f) => (
          <button key={f.id} type="button" title={f.label} onClick={() => onChange(f.id)}
            className={clsx('h-7 w-7 rounded-full border-2', value === f.id ? 'border-ink-100' : 'border-transparent hover:border-ink-500')}
            style={{ background: colors[f.id], boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)' }} />
        ))}
      </div>
    </div>
  );
}

function MusicPanel({ project, reel }: { project: Project; reel: Reel }) {
  const tracks = (project.media ?? []).filter((m) => m.kind === 'audio');
  const current = tracks.find((m) => m.id === reel.music);
  const upload = () => void pickFiles('audio/*', false).then(async (f) => {
    if (!f.length) return;
    const r = await importMedia(f);
    if (r.metas[0]) { s().update((d) => { d.media = [...(d.media ?? []), ...r.metas]; }); editReel((x) => { x.music = r.metas[0].id; }); }
    if (r.errors[0]) s().notify(r.errors[0], 'error');
  });
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink-750 text-ink-200"><Music size={12} /></span>
        <div className="flex-1 text-[12.5px] font-semibold text-ink-100">Music</div>
        <Button onClick={upload} title="Add a track (MP3, M4A, WAV)"><Upload size={12} /> Add</Button>
      </div>
      {tracks.length ? (
        <>
          <Select value={reel.music ?? ''} onChange={(v) => editReel((r) => { r.music = v || null; })}
            options={[{ value: '', label: 'No music' }, ...tracks.map((m) => ({ value: m.id, label: `${m.name} · ${fmt(m.duration)}` }))]} />
          {current && <Slider label="Volume" value={reel.volume ?? 0.8} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => editReel((r) => { r.volume = v; })} />}
        </>
      ) : <p className="text-[11px] leading-snug text-ink-400">A track to play under the film, looped if it’s shorter and faded out at the end. Use music you have the rights to.</p>}
    </div>
  );
}
