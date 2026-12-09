import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { create } from 'zustand';
import { Play, Pause, RotateCcw, Camera, Film, Image as ImageIcon, PanelLeft } from 'lucide-react';
import { useStore } from '../store/store';
import { ProductScene, SCENE_UNITS_PER_PT } from '../three/ProductScene';
import { buildModel, type ProductModel } from '../three/models';
import { animationsFor, ANIMATIONS } from '../three/animation';
import type { AnimationMode, LightingPreset, LightingOptions, BackdropPreset, SurfaceTextures } from '../three/types';
import { buildProductTextures, surfaceDensity } from '../render/productTextures';
import { autoEnv, ENV_PRESETS } from '../three/env';
import { preloadAssets } from '../three/assets';
import { LIQUIDS, type LiquidKind } from '../three/pour';
import { drinkFor, type DrinkSetting } from '../engine/drink';
import { cssFamily, useFontStore } from '../engine/fonts';
import { exportVideo, getVideoSupport, type VideoFormat, type VideoSupport } from '../export/video';
import { END_CARD_SECONDS, MOTION_GROUNDS, MOTION_STYLES, withEndCard, type MotionGround, type MotionStyle } from '../export/logoMotion';
import { downloadBlob, safeName } from './projectIO';
import { Button, Select, Slider, Toggle, Section, ColorField, Hint, Segmented } from './controls';
import { resolveLighting } from '../three/lighting';
import { useScene3D } from './scene3d';
import { dielineOf, getTemplate, optionsOf } from '../products';
import type { Product } from '../model/types';
import { markMilestone } from './BrandChecklist';

const LIGHTS: { id: LightingPreset; label: string }[] = [
  { id: 'studio', label: 'Studio' }, { id: 'soft-box', label: 'Soft box' }, { id: 'window', label: 'Window' },
  { id: 'golden-hour', label: 'Golden hour' }, { id: 'dramatic', label: 'Dramatic' }, { id: 'top-down', label: 'Top-down' },
  { id: 'overcast', label: 'Overcast' }, { id: 'gallery', label: 'Gallery' }, { id: 'night', label: 'Night' },
  { id: 'spotlight', label: 'Spotlight' }, { id: 'rim', label: 'Rim light' }, { id: 'neon', label: 'Neon' },
  { id: 'sunset', label: 'Sunset' }, { id: 'noir', label: 'Noir' }, { id: 'beauty', label: 'Beauty' },
  { id: 'dappled', label: 'Dappled' }, { id: 'caustics', label: 'Pool light' }, { id: 'hard-sun', label: 'Hard sun' },
];

const BACKDROPS: { id: BackdropPreset; label: string; color: string; color2: string }[] = [
  { id: 'studio-sweep', label: 'Studio sweep', color: '#d8d8d6', color2: '#b4b3b0' },
  { id: 'solid', label: 'Solid', color: '#e8e4dc', color2: '#c8c2b8' },
  { id: 'gradient', label: 'Gradient', color: '#f1ece3', color2: '#9e978b' },
  { id: 'wood', label: 'Oak table', color: '#8a5a36', color2: '#5c3a22' },
  { id: 'linen', label: 'Linen', color: '#d8cfbf', color2: '#b8ad99' },
  { id: 'concrete', label: 'Concrete', color: '#9c9a96', color2: '#6f6d69' },
  { id: 'paper', label: 'Paper', color: '#f3eee3', color2: '#d9d1c1' },
  { id: 'marble', label: 'Marble', color: '#eceae6', color2: '#9a9690' },
  { id: 'felt', label: 'Felt', color: '#2f4a3e', color2: '#1f3229' },
  { id: 'transparent', label: 'Transparent', color: '#00000000', color2: '#00000000' },
];

/**
 * A look that names a surface (Wood table, Marble) without colours takes the surface's own, as
 * picking it from the backdrop list does: otherwise the wood kept the last set's grey and the
 * planks came out bleached.
 */
function withSurface<T extends { backdrop?: string; color?: string; color2?: string }>(set: T): T {
  if (set.color || !set.backdrop) return set;
  const b = BACKDROPS.find((x) => x.id === set.backdrop);
  return b && b.id !== 'studio-sweep' && b.id !== 'solid' && b.id !== 'gradient' ? { ...set, color: b.color, color2: b.color2 } : set;
}

const ORIENTATIONS = [
  { id: 'landscape', label: 'Landscape 3:2', w: 3, h: 2 },
  { id: 'wide', label: 'Wide 16:9', w: 16, h: 9 },
  { id: 'portrait', label: 'Portrait 4:5', w: 4, h: 5 },
  { id: 'square', label: 'Square 1:1', w: 1, h: 1 },
  { id: 'story', label: 'Story 9:16', w: 9, h: 16 },
] as const;
type OrientationId = (typeof ORIENTATIONS)[number]['id'];

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
function sizeFor(o: OrientationId, longEdge: number) {
  const r = ORIENTATIONS.find((x) => x.id === o)!;
  return r.w >= r.h ? { w: even(longEdge), h: even((longEdge * r.h) / r.w) } : { w: even((longEdge * r.w) / r.h), h: even(longEdge) };
}
const focal = (fov: number) => Math.round(12 / Math.tan((fov * Math.PI) / 360));

/**
 * Products on set: the active one, or a line-up: the whole range with the active product first,
 * only the products of its kind in their own order (a range of flavours, left to right), or the
 * products of its category (a stationery set, which the scene lays out as a flat lay).
 */
function onSet(products: Product[], activeId: string, lineup: boolean, kind: 'packs' | 'all' | 'same' | 'family'): Product[] {
  const active = products.find((p) => p.id === activeId) ?? products[0];
  if (!active) return [];
  if (!lineup) return [active];
  if (kind === 'packs' && isPack(active)) {
    // The range on its own: a tote on its stand or a T-shirt beside 30 ml bottles makes them specks.
    const packs = products.filter((p) => p.id !== active.id && isPack(p));
    if (packs.length) return [active, ...packs].slice(0, 7);
  }
  if (kind === 'family') {
    const cat = getTemplate(active.template).category;
    const family = products.filter((p) => p.id !== active.id && getTemplate(p.template).category === cat);
    if (family.length) return [active, ...family].slice(0, 7);
  }
  if (kind === 'same') {
    const same = products.filter((p) => p.template === active.template);
    if (same.length > 1) {
      // Seven at most, keeping the active one on set.
      const i = same.findIndex((p) => p.id === active.id);
      const start = Math.max(0, Math.min(i - 3, same.length - 7));
      return same.slice(start, start + 7);
    }
  }
  return [active, ...products.filter((p) => p.id !== active.id)].slice(0, 7);
}

/**
 * Packaging (what the brand sells its product in) and the serve (a poured pint beside the can), as
 * against merchandise, apparel, print and signs.
 */
const PACK_CATEGORIES = ['Cans', 'Bottles', 'Beauty', 'Boxes', 'Packaging'];
const isPack = (p: Product) => { const t = getTemplate(p.template); return PACK_CATEGORIES.includes(t.category) || ['paper-bag', 'cup', 'pint'].includes(t.id); };

const LYING = ['card', 'gift-card', 'letterhead', 'folder', 'pillow', 'envelope', 'compliments', 'sticker', 'swing-tag', 'notebook'];
const ROLLING = ['can', 'bottle', 'jar', 'tube', 'cup', 'water-bottle'];
const FOLDING = ['tuck-reverse', 'tuck-straight', 'mailer', 'sleeve', 'pillow', 'paper-bag'];
const OPENING = ['sleeve', 'tube', 'card', 'gift-card', 'noodles', 'envelope', 'greeting-card', 'brochure', 'folder', 'notebook', 'menu'];
const POURING = ['can', 'bottle'];
const DRINKS = ['can', 'bottle', 'cup'];

export default function Viewer3D() {
  const project = useStore((s) => s.project);
  const activeId = useStore((s) => s.product);
  const fontVersion = useFontStore((s) => s.version);
  const st = useScene3D();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ProductScene | null>(null);
  const modelsRef = useRef<ProductModel[]>([]);
  const texRef = useRef(new Map<string, { product: Product; version: number; tex: SurfaceTextures; ppp: number }>());
  /** Density the hero's textures were built at (px per pt), and the latest state the sharpener reads. */
  const densityRef = useRef<{ id: string; ppp: number }>({ id: '', ppp: 0 });
  const liveRef = useRef<{ project: typeof project; products: Product[]; fontVersion: number }>({ project, products: [], fontVersion });
  const sharpenRef = useRef<{ busy: boolean; again: boolean; done: Promise<void> | null }>({ busy: false, again: false, done: null });
  const [playing, setPlaying] = useState(true);
  const [building, setBuilding] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Texture failures are their own message: cleared on the next successful pass, not left over the view. */
  const [texError, setTexError] = useState<string | null>(null);
  /** Bumps when the Blender assets (cloth garments, ice, normal maps) have loaded: models rebuild. */
  const [assetsReady, setAssetsReady] = useState(0);
  useEffect(() => { let live = true; void preloadAssets().then(() => { if (live) setAssetsReady((v) => v + 1); }); return () => { live = false; }; }, []);
  const [scrub, setScrub] = useState(0);
  /** A still posed by hand (fold, pour, open): the label the bar shows instead of the animation's. */
  const [posed, setPosed] = useState<string | null>(null);
  const [fold, setFold] = useState(1);
  const [open, setOpen] = useState(0);
  const [pour, setPour] = useState(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setNarrow(el.clientWidth < 760));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const products = useMemo(() => onSet(project.products, activeId, st.lineup, st.lineupKind), [project.products, activeId, st.lineup, st.lineupKind]);
  liveRef.current = { project, products, fontVersion };
  const hero = products[0] ?? null;
  const geoKey = products.map((p) => `${p.id}:${p.template}`).join(',');
  // One string, so the effect's dependency list keeps its length as the line-up grows or shrinks.
  const optionsKey = JSON.stringify(products.map((p) => p.options));
  const traits = useMemo(() => {
    if (!hero) return {};
    const id = hero.template;
    return { lying: LYING.includes(id), rollRadius: ROLLING.includes(id) ? 1 : undefined, hasFold: FOLDING.includes(id), hasOpen: OPENING.includes(id) && !(id === 'menu' && hero.options?.fold === 'flat'), canPour: POURING.includes(id), drink: POURING.includes(id) };
  }, [hero]);
  const multi = st.lineup && products.length > 1;
  const anims = useMemo(() => (hero ? (multi ? ANIMATIONS.filter((a) => ['turntable', 'hero', 'float', 'reveal'].includes(a.id)) : animationsFor(getTemplate(hero.template).animations, traits)) : []), [hero, traits, multi]);
  const mode: AnimationMode = anims.some((a) => a.id === st.mode) ? st.mode : (anims[0]?.id ?? 'none');
  const baseDuration = anims.find((a) => a.id === mode)?.duration ?? 6;

  const call = <T,>(fn: (s: ProductScene) => T): T | undefined => {
    const s = sceneRef.current;
    if (!s) return undefined;
    try { return fn(s); } catch (e) { console.warn(e); return undefined; }
  };

  useEffect(() => {
    const canvas = canvasRef.current!;
    let sc: ProductScene;
    try {
      sc = new ProductScene(canvas, { preserveDrawingBuffer: true });
    } catch (e) {
      setError(`WebGL is not available in this browser (${(e as Error).message}).`);
      return;
    }
    sceneRef.current = sc;
    if (import.meta.env.DEV) (window as unknown as { __scene: ProductScene }).__scene = sc;
    // Re-rasterise the hero's art when the camera settles closer than its textures can resolve.
    let timer = 0;
    sc.onCameraChange = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { void sharpen(); }, 380); };
    const ro = new ResizeObserver(() => {
      const el = wrapRef.current;
      if (el) sc.resize(el.clientWidth, el.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    });
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => {
      ro.disconnect(); window.clearTimeout(timer); sc.onCameraChange = null;
      // An export still running would keep the GPU busy on a dead renderer, then download anyway.
      useExportJob.getState().cancel?.();
      sc.dispose(); sceneRef.current = null;
    };
  }, []);

  // Automatic: what the product on set says it is (a beer can pours beer).
  const drink = st.liquid === 'auto' ? drinkFor(project, hero) : { liquid: st.liquid, color: null, ice: undefined };
  const refreshOpts = () => ({
    dew: { amount: st.dew, size: st.dewSize, drips: st.drips, frost: st.dew > 0 ? st.frost : 0 },
    ice: st.ice, iceBed: st.iceBed, glass: st.glass, liquid: drink.liquid, liquidColor: st.liquidColor ?? drink.color, glassIce: drink.ice === false ? 0 : st.glassIce,
  });
  function applyAll() {
    call((s) => s.setRefresh(refreshOpts()));
    call((s) => s.setToneMapping(st.tone));
    call((s) => s.setMono(!!st.mono));
    call((s) => s.setEnvironment(st.env === 'auto' ? autoEnv(st.lighting) : st.env));
    call((s) => s.setLighting({ preset: st.lighting, ...st.light }));
    call((s) => s.setBackdrop({ preset: st.backdrop, color: st.color, color2: st.color2, showGround: st.ground, glow: st.glow }));
    call((s) => s.setCamera({ fov: st.fov }));
  }

  const startMode = (m: AnimationMode, play = true) => {
    st.set({ mode: m });
    setPosed(null);
    const s = sceneRef.current;
    if (!s) return;
    const base = anims.find((a) => a.id === m)?.duration ?? 6;
    s.setAnimation(m, { loop: st.loop, duration: base / st.speed });
    if (play) { s.play(); setPlaying(true); } else s.pause();
  };

  // Geometry follows templates and options; artwork arrives separately as textures.
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    try {
      const brand = { name: project.brand.name, bodyFamily: cssFamily(project.brand.fonts.body) };
      const models = products.map((p) => buildModel({ template: p.template, options: optionsOf(p), dieline: dielineOf(p), scale: SCENE_UNITS_PER_PT, anisotropy: 8, brand }));
      modelsRef.current = models;
      models.forEach((m, i) => { const t = texRef.current.get(products[i].id); if (t) m.applyTextures(t.tex); });
      s.setModels(models);
      applyAll();
      startMode(mode, playing);
      setError(null);
    } catch (e) {
      console.error(e);
      setError(`Could not build the 3D model: ${(e as Error).message}`);
    }
  }, [geoKey, assetsReady, project.brand.name, project.brand.fonts.body, optionsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Textures follow every visual change (debounced).
  useEffect(() => {
    const signal = { cancelled: false };
    setBuilding(true);
    const t = setTimeout(async () => {
      try {
        let failed: string | null = null;
        for (let i = 0; i < products.length; i++) {
          const p = products[i];
          const prev = texRef.current.get(p.id);
          if (prev && prev.product === p && prev.version === fontVersion) {
            if (i === 0) { densityRef.current = { id: p.id, ppp: prev.ppp }; void sharpen(); }
            continue;
          }
          // One product's failure leaves the others of a line-up textured.
          try {
            const want = i === 0 ? demandNow() : 0;
            const tex = await buildProductTextures(project, p, { signal, maxPx: i === 0 ? 2560 : 1400, ppp: want || undefined });
            if (!tex || signal.cancelled) return;
            const ppp = i === 0 ? effectiveDensity(p, want) : 0;
            texRef.current.set(p.id, { product: p, version: fontVersion, tex, ppp });
            if (i === 0) densityRef.current = { id: p.id, ppp };
            modelsRef.current[i]?.applyTextures(tex);
            sceneRef.current?.invalidate();
          } catch (e) {
            console.error(e);
            failed ??= `Could not render the artwork of ${p.name}: ${(e as Error).message}`;
          }
        }
        if (!signal.cancelled) setTexError(failed);
      } finally {
        if (!signal.cancelled) setBuilding(false);
      }
    }, 300);
    return () => { signal.cancelled = true; clearTimeout(t); };
  }, [project, products, fontVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { call((s) => s.setLighting({ preset: st.lighting, ...st.light })); }, [st.lighting, st.light]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setEnvironment(st.env === 'auto' ? autoEnv(st.lighting) : st.env)); }, [st.env, st.lighting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setToneMapping(st.tone)); }, [st.tone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setMono(!!st.mono)); }, [st.mono]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setRefresh(refreshOpts())); }, [st.dew, st.dewSize, st.drips, st.frost, st.ice, st.iceBed, st.glass, drink.liquid, drink.color, drink.ice, st.liquidColor, st.glassIce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setBackdrop({ preset: st.backdrop, color: st.color, color2: st.color2, showGround: st.ground, glow: st.glow })); }, [st.backdrop, st.color, st.color2, st.ground, st.glow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { call((s) => s.setCamera({ fov: st.fov })); }, [st.fov]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { startMode(mode, playing); }, [mode, st.speed, st.loop]); // eslint-disable-line react-hooks/exhaustive-deps
  // The time slider follows the playhead while an animation plays (and notices a one-shot run ending).
  useEffect(() => {
    if (!playing || mode === 'none') return;
    const id = window.setInterval(() => {
      const s = sceneRef.current;
      if (!s) return;
      const d = s.getAnimationDuration();
      setScrub(d > 0 ? Math.min(1, (s.getTime() % (d + 1e-9)) / d) : 0);
      if (!s.isPlaying()) setPlaying(false);
    }, 120);
    return () => window.clearInterval(id);
  }, [playing, mode]);

  /** The density the view asks of the hero's art, rounded up to steps of √2 (fewer rebuilds). */
  function demandNow(width?: number, height?: number): number {
    const d = sceneRef.current?.getTextureDemand(width, height) ?? 0;
    return d > 0 ? Math.pow(2, Math.ceil(Math.log2(d) * 2) / 2) : 0;
  }
  /** The highest density any of a product's surfaces actually gets for a request. */
  function effectiveDensity(p: Product, want: number): number {
    let best = 0;
    for (const sf of dielineOf(p).surfaces) best = Math.max(best, surfaceDensity({ w: sf.w + 2 * sf.bleed, h: sf.h + 2 * sf.bleed }, { maxPx: 2560, ppp: want || undefined }));
    return best;
  }
  /** Sharpen the hero's textures for the current view (or an export of width × height). */
  async function sharpen(width?: number, height?: number): Promise<void> {
    const flight = sharpenRef.current;
    if (flight.busy) {
      // An export needs the sharpness of its own size: wait for the pass in flight, then ask again.
      // (Returning at once sent exports out with textures sized for the screen.)
      if (width && height && flight.done) { await flight.done.catch(() => undefined); return sharpen(width, height); }
      flight.again = true;
      return;
    }
    const { project: pr, products: list, fontVersion: fv } = liveRef.current;
    const hero = list[0];
    const s = sceneRef.current;
    if (!hero || !s) return;
    const want = demandNow(width, height);
    const cur = densityRef.current;
    if (cur.id !== hero.id || !want) return;
    const eff = effectiveDensity(hero, want);
    if (eff <= cur.ppp * 1.15) return;
    flight.busy = true;
    let settle: () => void = () => undefined;
    flight.done = new Promise<void>((r) => { settle = r; });
    try {
      const tex = await buildProductTextures(pr, hero, { maxPx: 2560, ppp: want });
      if (!tex || liveRef.current.products[0] !== hero) return;
      texRef.current.set(hero.id, { product: hero, version: fv, tex, ppp: eff });
      modelsRef.current[0]?.applyTextures(tex);
      densityRef.current = { id: hero.id, ppp: eff };
      sceneRef.current?.invalidate();
    } catch (e) {
      console.warn('3D textures: could not sharpen', e);
    } finally {
      flight.busy = false;
      settle();
      if (flight.again) { flight.again = false; void sharpen(); }
    }
  }

  const togglePlay = () => {
    const s = sceneRef.current;
    if (!s) return;
    if (mode === 'none') return;
    if (s.isPlaying()) { s.pause(); setPlaying(false); return; }
    // Resume from where the time slider stands.
    setPosed(null);
    const d = baseDuration / st.speed;
    s.setAnimation(mode, { loop: st.loop, duration: d });
    if (scrub > 0 && scrub < 0.999) s.seek(scrub * d);
    s.play(); setPlaying(true);
  };

  const bgCss = st.backdrop === 'transparent' ? 'repeating-conic-gradient(#3a3940 0% 25%, #2b2a2f 0% 50%) 50% / 16px 16px' : st.color;

  return (
    <div ref={rootRef} className="relative flex h-full w-full">
      {st.panel && (
        <aside className={clsx('scroll-thin w-[268px] shrink-0 overflow-y-auto border-r border-ink-700 bg-ink-850', narrow && 'absolute inset-y-0 left-0 z-10 max-w-[85%] shadow-2xl')}>
          <ProductPicker />
          <ScenePanel anims={anims} mode={mode} posed={!!posed} startMode={(m) => startMode(m)} drink={drink} />
          <ExportPanel scene={sceneRef} wrap={wrapRef} title={`${project.brand.name}-${hero?.name ?? 'product'}`} mode={mode} duration={baseDuration / st.speed} prepare={(w, h) => sharpen(w, h)} onDone={() => { applyAll(); startMode(mode, playing); }} />
        </aside>
      )}
      <div ref={wrapRef} className="relative min-w-0 flex-1" style={{ background: bgCss }}>
        <canvas ref={canvasRef} className="block h-full w-full" />
        {!hero && <div className="absolute inset-0 flex items-center justify-center text-[12px] text-ink-700">Add a product to see it in 3D.</div>}
        {error && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-[13px] text-ink-900">{error}</div>}
        {!error && texError && <div className="absolute inset-x-3 top-12 rounded bg-black/60 px-2 py-1 text-center text-[11px] text-white">{texError}</div>}
        {building && !error && hero && <div className="absolute left-3 top-3 rounded bg-black/55 px-2 py-1 text-[11px] text-white">Rendering artwork…</div>}
        {!st.panel && <ExportOverlay />}
        <div className="absolute right-3 top-3 flex items-center gap-1 rounded-lg bg-black/50 p-1 backdrop-blur">
          <button type="button" title={st.panel ? 'Hide scene panel' : 'Show scene panel'} className="rounded p-1.5 text-white/80 hover:bg-white/10" onClick={() => st.set({ panel: !st.panel })}><PanelLeft size={14} /></button>
          <button type="button" title="Reset camera" className="rounded p-1.5 text-white/80 hover:bg-white/10" onClick={() => sceneRef.current?.resetCamera()}><RotateCcw size={14} /></button>
          <button type="button" title="Quick snapshot (current view)" className="rounded p-1.5 text-white/80 hover:bg-white/10" onClick={() => {
            const url = sceneRef.current?.snapshot();
            if (url) { const a = document.createElement('a'); a.href = url; a.download = `${safeName(hero?.name ?? 'product')}-3d.png`; a.click(); }
          }}><Camera size={14} /></button>
        </div>
        {hero && (
          <div className="absolute bottom-3 left-1/2 flex w-[min(680px,calc(100%-24px))] -translate-x-1/2 flex-wrap items-center gap-3 rounded-xl bg-black/55 px-3 py-2 text-white backdrop-blur">
            <button type="button" onClick={togglePlay} className="rounded-full bg-white/15 p-1.5 hover:bg-white/25" title={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
            <span className="min-w-[80px] truncate text-[11.5px] text-white/80" title={posed ? 'Posed by hand: press Play to run the animation again' : undefined}>{posed ?? anims.find((a) => a.id === mode)?.label ?? 'Still'}</span>
            <label className="flex min-w-[120px] flex-1 items-center gap-1.5 text-[10.5px] text-white/70" title="Scrub the animation">
              Time
              <input type="range" className="w-full" min={0} max={1} step={0.001} value={scrub} onChange={(e) => {
                const v = parseFloat(e.target.value);
                setScrub(v);
                setPosed(null);
                const s = sceneRef.current;
                if (!s) return;
                if (!s.isPlaying() && mode !== 'none') s.setAnimation(mode, { loop: st.loop, duration: baseDuration / st.speed });
                s.pause(); setPlaying(false);
                s.seek(v * s.getAnimationDuration());
                s.render();
              }} />
            </label>
            {traits.hasFold && !multi && (
              <label className="flex items-center gap-1.5 text-[10.5px] text-white/70">Fold
                <input type="range" className="w-20" min={0} max={1} step={0.01} value={fold} onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setFold(v); setPlaying(false); setPosed(`Fold · ${Math.round(v * 100)} %`);
                  sceneRef.current?.setAnimation('none');
                  sceneRef.current?.setManual({ fold: v });
                }} />
              </label>
            )}
            {traits.canPour && !multi && (st.glass || mode === 'pour') && (
              <label className="flex items-center gap-1.5 text-[10.5px] text-white/70" title="A still of the pour: 0 = empty glass, the middle = mid-pour, 1 = full">Pour
                <input type="range" className="w-20" min={0} max={1} step={0.01} value={pour} onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setPour(v); setPlaying(false); setPosed(`Pour · ${Math.round(v * 100)} %`);
                  sceneRef.current?.setAnimation('none');
                  sceneRef.current?.setManual({ pour: v });
                }} />
              </label>
            )}
            {traits.hasOpen && !multi && (
              <label className="flex items-center gap-1.5 text-[10.5px] text-white/70">Open
                <input type="range" className="w-20" min={0} max={1} step={0.01} value={open} onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setOpen(v); setPlaying(false); setPosed(`Open · ${Math.round(v * 100)} %`);
                  sceneRef.current?.setAnimation('none');
                  sceneRef.current?.setManual({ open: v });
                }} />
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Panels                                                                      */
/* -------------------------------------------------------------------------- */

/** "Stand-up pouch" → "Stand-up pouches", "Cup noodles" stays. */
const plural = (n: string) => (/s$/i.test(n) ? n : /(ch|sh|x)$/i.test(n) ? `${n}es` : `${n}s`);

function ProductPicker() {
  const products = useStore((s) => s.project.products);
  const active = useStore((s) => s.product);
  const st = useScene3D();
  const activeProduct = products.find((p) => p.id === active);
  const sameKind = activeProduct ? products.filter((p) => p.template === activeProduct.template).length : 0;
  const kindName = activeProduct ? plural(getTemplate(activeProduct.template).name) : '';
  const category = activeProduct ? getTemplate(activeProduct.template).category : '';
  const family = activeProduct ? products.filter((p) => getTemplate(p.template).category === category).length : 0;
  const packs = activeProduct && isPack(activeProduct) ? products.filter(isPack).length : 0;
  const kinds = [
    // Short labels so three fit the panel on one line; the counts are in the tooltips.
    ...(packs > 1 && packs < products.length ? [{ value: 'packs' as const, label: 'Packs', title: `The ${Math.min(7, packs)} packs (and a poured glass), this one first, without totes, garments, print and signs` }] : []),
    { value: 'all' as const, label: 'All', title: `All ${Math.min(7, products.length)} products, this one first` },
    ...(family > 1 && family > sameKind ? [{ value: 'family' as const, label: category, title: `The ${Math.min(7, family)} ${category.toLowerCase()} products together: a set of flat things is laid out as a flat lay` }] : []),
    ...(sameKind > 1 ? [{ value: 'same' as const, label: kindName, title: `Only the ${sameKind} ${kindName.toLowerCase()}, in order: a range of flavours side by side` }] : []),
  ];
  return (
    <Section title="On set" id="s3d-product">
      <Select label="Product" value={active} options={products.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => useStore.getState().setProduct(v)} />
      {products.length > 1 && <Toggle label="Line-up: more products on set" hint="Packs stand side by side; a set of flat things (cards, letterheads, envelopes) is laid out as a flat lay" checked={st.lineup} onChange={(v) => st.set({ lineup: v })} />}
      {products.length > 1 && st.lineup && kinds.length > 1 && (
        <Segmented size="sm" value={kinds.some((k) => k.value === st.lineupKind) ? st.lineupKind : 'all'} onChange={(v) => st.set({ lineupKind: v })} options={kinds} />
      )}
      <Hint>Glass, liquids, closures, coatings and print methods are in the Product tab on the right.</Hint>
    </Section>
  );
}

/**
 * One-click looks: lighting, backdrop, environment and refreshments that go together. Each sets
 * only what it names, so the user's other choices stay.
 */
const LOOKS: { id: string; label: string; swatch: string; set: Parameters<ReturnType<typeof useScene3D.getState>['set']>[0] }[] = [
  { id: 'clean', label: 'Clean studio', swatch: '#e6e5e2', set: { lighting: 'studio', light: {}, glow: 0, backdrop: 'studio-sweep', color: '#e3e2df', color2: '#bdbcb8', ground: true, env: 'auto', dew: 0, ice: 0, iceBed: false, glass: false, mono: false } },
  { id: 'cold', label: 'Ice cold', swatch: '#cfe6ee', set: { lighting: 'soft-box', light: {}, glow: 0, backdrop: 'gradient', color: '#dbeef3', color2: '#9fc6d4', ground: true, env: 'auto', dew: 0.8, frost: 0.4, drips: true, ice: 5, iceBed: false, mono: false } },
  { id: 'golden', label: 'Golden hour', swatch: '#e9b36a', set: { lighting: 'golden-hour', light: {}, glow: 0, backdrop: 'linen', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'luxe', label: 'Dark luxe', swatch: 'radial-gradient(ellipse 70% 90% at 50% 75%, #7a5f3a, #2a231c 45%, #121115 80%)', set: { lighting: 'dramatic', light: {}, backdrop: 'solid', color: '#18171b', color2: '#0d0c0f', glow: 0.85, ground: true, env: 'auto', dew: 0, ice: 0, iceBed: false, glass: false, mono: false } },
  { id: 'gallery', label: 'Gallery', swatch: '#b9b6b0', set: { lighting: 'gallery', light: {}, glow: 0, backdrop: 'concrete', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'dappled', label: 'Dappled sun', swatch: 'radial-gradient(ellipse 26% 14% at 28% 30%, #7a6a4c 55%, transparent 62%), radial-gradient(ellipse 20% 11% at 70% 64%, #7a6a4c 55%, transparent 62%), radial-gradient(ellipse 16% 9% at 40% 78%, #7a6a4c 55%, transparent 62%), #f2dfb8', set: { lighting: 'dappled', light: {}, glow: 0, backdrop: 'paper', color: '#f1e8d8', color2: '#dccdb4', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'pool', label: 'Poolside', swatch: 'radial-gradient(ellipse 30% 22% at 30% 35%, transparent 70%, #f4fdff 76%, transparent 82%), radial-gradient(ellipse 26% 20% at 68% 62%, transparent 70%, #f4fdff 76%, transparent 82%), radial-gradient(ellipse 22% 18% at 36% 80%, transparent 68%, #e8fbff 75%, transparent 82%), #7cc4cf', set: { lighting: 'caustics', light: {}, glow: 0, backdrop: 'studio-sweep', color: '#a9dbe1', color2: '#7fbcc6', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'hardsun', label: 'Hard sun', swatch: 'linear-gradient(128deg, #5b7ff0 0 56%, #33489e 56%)', set: { lighting: 'hard-sun', light: {}, glow: 0, backdrop: 'solid', color: '#4f74e4', color2: '#3a5ac4', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'pastel', label: 'Pastel', swatch: 'linear-gradient(160deg, #f6dbe3, #dccbef)', set: { lighting: 'soft-box', light: {}, glow: 0, backdrop: 'gradient', color: '#f5dde4', color2: '#d8c6ec', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'kitchen', label: 'Wood table', swatch: '#a87a52', set: { lighting: 'window', light: {}, glow: 0, backdrop: 'wood', ground: true, env: 'auto', mono: false } },
  { id: 'marble', label: 'Marble', swatch: '#ecebe8', set: { lighting: 'overcast', light: {}, glow: 0, backdrop: 'marble', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'spot', label: 'Spotlight', swatch: 'radial-gradient(circle at 50% 30%, #6b6a70, #111014 70%)', set: { lighting: 'spotlight', light: {}, glow: 0, backdrop: 'solid', color: '#141317', color2: '#08070a', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'neon', label: 'Neon night', swatch: 'linear-gradient(135deg, #ff2fb4, #2a0a3c 55%, #21e3ff)', set: { lighting: 'neon', light: {}, glow: 0, backdrop: 'gradient', color: '#3a0d4a', color2: '#12061c', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'sunset', label: 'Sunset', swatch: 'linear-gradient(180deg, #f6a65a, #c4503a)', set: { lighting: 'sunset', light: {}, glow: 0, backdrop: 'gradient', color: '#f1b07a', color2: '#b95a44', ground: true, env: 'auto', mono: false } },
  { id: 'noir', label: 'Noir', swatch: 'repeating-linear-gradient(170deg, #d8d8d8 0 4px, #101010 4px 9px)', set: { lighting: 'noir', light: {}, glow: 0, backdrop: 'solid', color: '#1a1a1c', color2: '#0b0b0c', ground: true, env: 'auto', dew: 0, ice: 0, mono: true } },
  { id: 'beauty', label: 'Beauty', swatch: 'radial-gradient(circle at 50% 42%, #f6f1ec 0 7%, #9a929c 14%, #3a3840 34%, #0e0d11 75%)', set: { lighting: 'beauty', light: {}, glow: 0, backdrop: 'gradient', color: '#2a292f', color2: '#0c0b0f', ground: true, env: 'auto', dew: 0, ice: 0, mono: false } },
  { id: 'rim', label: 'Backlit', swatch: 'radial-gradient(circle at 50% 50%, #1a1a1e 45%, #e8e4dc 100%)', set: { lighting: 'rim', light: {}, glow: 1, backdrop: 'solid', color: '#121115', color2: '#070609', ground: true, env: 'auto', mono: false } },
  { id: 'cutout', label: 'Cut-out', swatch: 'repeating-conic-gradient(#3a3940 0% 25%, #2b2a2f 0% 50%) 50% / 8px 8px', set: { lighting: 'studio', light: {}, glow: 0, backdrop: 'transparent', ground: false, mono: false } },
];

function ScenePanel({ anims, mode, posed, startMode, drink }: { anims: typeof ANIMATIONS; mode: AnimationMode; posed: boolean; startMode: (m: AnimationMode) => void; drink: ReturnType<typeof drinkFor> }) {
  const st = useScene3D();
  const light = (k: keyof LightingOptions, v: number) => st.set({ light: { ...st.light, [k]: v } });
  const L = resolveLighting({ preset: st.lighting, ...st.light });
  return (
    <div>
      <Section title="Look" id="s3d-look">
        {/* Three across, so every name reads in full ("Golden hour", not "Golden h…"). */}
        <div className="grid grid-cols-3 gap-1.5">
          {LOOKS.map((l) => {
            const on = Object.entries(l.set).every(([k, v]) => typeof v === 'object' || (st as unknown as Record<string, unknown>)[k] === v);
            return (
              <button key={l.id} type="button" title={l.label} onClick={() => st.set(withSurface(l.set))} className={clsx('flex flex-col items-center gap-1 rounded-md border p-1 transition', on ? 'border-rubric bg-rubric/15' : 'border-ink-700 hover:border-ink-500')}>
                <span className="h-8 w-full rounded shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" style={{ background: l.swatch }} />
                <span className={clsx('w-full truncate text-center text-[10.5px]', on ? 'text-ink-100' : 'text-ink-300')}>{l.label}</span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Animation" id="s3d-anim">
        <div className="space-y-0.5">
          {anims.map((a) => (
            <button key={a.id} type="button" title={a.description} onClick={() => startMode(a.id)}
              className={clsx('flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11.5px]', mode === a.id && !posed ? 'bg-rubric/25 text-ink-100' : mode === a.id ? 'text-ink-100 ring-1 ring-inset ring-ink-600' : 'text-ink-300 hover:bg-ink-750')}>
              <span>{a.label}</span>
              <span className="tabular-nums text-[10px] text-ink-500">{(a.duration / st.speed).toFixed(1)} s</span>
            </button>
          ))}
        </div>
        <Slider label="Speed" value={st.speed} min={0.25} max={3} step={0.05} onChange={(v) => st.set({ speed: v })} format={(v) => `${v.toFixed(2)}×`} />
        <div className="flex items-center justify-between">
          <Toggle label="Loop" checked={st.loop} onChange={(v) => st.set({ loop: v })} />
          <Button variant="ghost" onClick={() => startMode(mode)}>Restart</Button>
        </div>
      </Section>
      <Section title="Lighting" id="s3d-light">
        <div className="grid grid-cols-3 gap-1">
          {LIGHTS.map((l) => (
            <button key={l.id} type="button" onClick={() => st.set({ lighting: l.id, light: {} })}
              className={clsx('h-7 rounded border text-[10.5px]', st.lighting === l.id ? 'border-rubric bg-rubric/20 text-ink-100' : 'border-ink-700 text-ink-400 hover:text-ink-100')}>{l.label}</button>
          ))}
        </div>
        <Select label="Environment (reflections)" value={st.env} options={[{ value: 'auto', label: 'Auto (follows the lighting)' }, ...ENV_PRESETS.map((e) => ({ value: e.id, label: e.label }))]} onChange={(v) => st.set({ env: v as typeof st.env })} />
        <Toggle label="Black & white" checked={!!st.mono} onChange={(v) => st.set({ mono: v })} />
        <Select label="Tone mapping" value={st.tone} options={[{ value: 'neutral', label: 'Neutral (true brand colours)' }, { value: 'agx', label: 'AgX (filmic, soft highlights)' }, { value: 'aces', label: 'ACES (contrasty)' }]} onChange={(v) => st.set({ tone: v as typeof st.tone })} />
        <Slider label="Intensity" value={L.intensity} min={0} max={3} onChange={(v) => light('intensity', v)} />
        <Slider label="Key light direction" value={L.azimuth} min={-180} max={180} step={1} onChange={(v) => light('azimuth', v)} format={(v) => `${Math.round(v)}°`} />
        <Slider label="Key light height" value={L.elevation} min={5} max={85} step={1} onChange={(v) => light('elevation', v)} format={(v) => `${Math.round(v)}°`} />
        <Slider label="Warmth" value={L.warmth} min={-1} max={1} onChange={(v) => light('warmth', v)} format={(v) => (v > 0.05 ? 'warm' : v < -0.05 ? 'cool' : 'neutral')} />
        <Slider label="Exposure" value={L.exposure} min={0.3} max={3} onChange={(v) => light('exposure', v)} />
        <Slider label="Shadow softness" value={L.shadowSoftness} min={0} max={1} onChange={(v) => light('shadowSoftness', v)} />
        <Slider label="Ambient bounce" value={L.ambient} min={0} max={2} onChange={(v) => light('ambient', v)} />
      </Section>
      <Section title="Backdrop" id="s3d-backdrop">
        <div className="grid grid-cols-2 gap-1">
          {BACKDROPS.map((b) => (
            <button key={b.id} type="button" onClick={() => st.set({ backdrop: b.id, color: b.color, color2: b.color2 })}
              className={clsx('flex h-7 items-center gap-1.5 rounded border px-1.5 text-left text-[10.5px]', st.backdrop === b.id ? 'border-rubric bg-rubric/20 text-ink-100' : 'border-ink-700 text-ink-400 hover:text-ink-100')}>
              <span className={clsx('h-3.5 w-3.5 shrink-0 rounded-sm border border-white/15', b.id === 'transparent' && 'checker')} style={b.id === 'transparent' ? undefined : { background: `linear-gradient(135deg, ${b.color}, ${b.color2})` }} />
              {b.label}
            </button>
          ))}
        </div>
        {st.backdrop !== 'transparent' && (
          <div className="grid grid-cols-2 gap-2">
            <ColorField label={st.backdrop === 'gradient' ? 'Top' : 'Colour'} value={st.color} onChange={(v) => v && st.set({ color: v })} />
            {st.backdrop !== 'solid' && st.backdrop !== 'studio-sweep' && <ColorField label={st.backdrop === 'gradient' ? 'Bottom' : 'Grain / vein'} value={st.color2} onChange={(v) => v && st.set({ color2: v })} />}
          </div>
        )}
        {st.backdrop === 'solid' && <Slider label="Glow behind" value={st.glow} min={0} max={1} onChange={(v) => st.set({ glow: v })} format={(v) => (v < 0.02 ? 'off' : `${Math.round(v * 100)}%`)} />}
        {st.backdrop === 'solid' && st.glow > 0.02 && <Hint>A background light on the wall behind the product. Glass shows it through the liquid, so a perfume or spirit glows on a dark set.</Hint>}
        <Toggle label="Ground & contact shadow" checked={st.ground} onChange={(v) => st.set({ ground: v })} />
        {st.backdrop === 'transparent' && <Hint>Stills export as PNG with alpha; WebM keeps transparency where the encoder supports it.</Hint>}
      </Section>
      <Section title="Refreshing" id="s3d-refresh">
        <Hint>Cold-drink styling for cans, bottles and cups: dew, ice and a glass to pour into.</Hint>
        <Slider label="Condensation" value={st.dew} min={0} max={1} onChange={(v) => st.set({ dew: v })} format={(v) => (v < 0.02 ? 'off' : `${Math.round(v * 100)}%`)} />
        {st.dew > 0.01 && (
          <>
            <Slider label="Droplet size" value={st.dewSize} min={0.5} max={2} onChange={(v) => st.set({ dewSize: v })} format={(v) => `${v.toFixed(2)}×`} />
            <Slider label="Frost haze" value={st.frost} min={0} max={1} onChange={(v) => st.set({ frost: v })} format={(v) => `${Math.round(v * 100)}%`} />
            <Toggle label="Running drips" checked={st.drips} onChange={(v) => st.set({ drips: v })} />
          </>
        )}
        <Slider label="Ice cubes around" value={st.ice} min={0} max={12} step={1} onChange={(v) => st.set({ ice: v })} format={(v) => (v ? String(Math.round(v)) : 'none')} />
        <Toggle label="Stand in crushed ice" checked={st.iceBed} onChange={(v) => st.set({ iceBed: v })} />
        <Toggle label="Glass on set (pour into it)" checked={st.glass} onChange={(v) => st.set({ glass: v })} />
        <Select label="Drink" value={st.liquid} options={[{ value: 'auto', label: `Automatic · ${LIQUIDS[drink.liquid].label}` }, ...(Object.keys(LIQUIDS) as LiquidKind[]).map((k) => ({ value: k, label: LIQUIDS[k].label }))]} onChange={(v) => st.set({ liquid: v as DrinkSetting, liquidColor: null })} />
        <ColorField label="Drink colour" value={st.liquidColor ?? drink.color ?? LIQUIDS[drink.liquid].color} onChange={(v) => st.set({ liquidColor: v || null })} />
        <Slider label="Ice in the glass" value={st.glassIce} min={0} max={5} step={1} onChange={(v) => st.set({ glassIce: v })} format={(v) => (v ? String(Math.round(v)) : 'none')} />
        <Hint>Pick the Pour or Fizz animation, or use the Pour slider under the view for a mid-pour still.</Hint>
      </Section>
      <Section title="Camera" id="s3d-camera">
        <Slider label="Lens" value={st.fov} min={15} max={75} step={1} onChange={(v) => st.set({ fov: v })} format={(v) => `${focal(v)} mm`} hint="Longer lenses flatten perspective for product shots" />
        <Hint>Drag to orbit, scroll to zoom, right-drag to pan; the reset button returns to automatic framing.</Hint>
      </Section>
    </div>
  );
}

/**
 * The export in progress (still, photo or video), shared by the scene panel that started it and the
 * view: hiding the panel keeps the export and shows its progress and Cancel over the view; leaving
 * the 3D view cancels it.
 */
const useExportJob = create<{ label: string | null; p: number; cancel: (() => void) | null }>(() => ({ label: null, p: 0, cancel: null }));

/** Progress of an export over the view while the scene panel (and its Cancel button) is hidden. */
function ExportOverlay() {
  const job = useExportJob();
  if (!job.label) return null;
  return (
    <div className="absolute left-3 top-3 flex items-center gap-2 rounded bg-black/60 px-2 py-1 text-[11px] text-white backdrop-blur">
      <span>Exporting {job.label.toLowerCase()} · {Math.round(job.p * 100)}%</span>
      {job.cancel && <button type="button" className="rounded px-1.5 py-0.5 text-white/80 hover:bg-white/15" onClick={() => job.cancel?.()}>Cancel</button>}
    </div>
  );
}

function ExportPanel({ scene, wrap, title, mode, duration, prepare, onDone }: { scene: React.MutableRefObject<ProductScene | null>; wrap: React.RefObject<HTMLDivElement | null>; title: string; mode: AnimationMode; duration: number; prepare: (w: number, h: number) => Promise<void>; onDone: () => void }) {
  const st = useScene3D();
  const [orientation, setOrientation] = useState<OrientationId>('portrait');
  const [stillEdge, setStillEdge] = useState(2400);
  const [videoEdge, setVideoEdge] = useState(1080);
  const [format, setFormat] = useState<VideoFormat>('mp4');
  const [fps, setFps] = useState(30);
  const [support, setSupport] = useState<VideoSupport | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [endCard, setEndCard] = useState(false);
  const [cardStyle, setCardStyle] = useState<MotionStyle>('rise');
  const [cardGround, setCardGround] = useState<MotionGround>('primary');
  const total = duration + (endCard ? END_CARD_SECONDS : 0);
  const [photoSamples, setPhotoSamples] = useState(128);
  const [photoDenoise, setPhotoDenoise] = useState(true);
  const [photo, setPhoto] = useState<{ p: number; samples: number; t0: number } | null>(null);
  const photoAbort = useRef<AbortController | null>(null);

  useEffect(() => { void getVideoSupport().then((s) => { setSupport(s); if (!s.mp4) setFormat(s.webm ? 'webm' : 'gif'); }); }, []);
  useEffect(() => { if (format === 'gif') { setFps(15); setVideoEdge((e) => Math.min(e, 800)); } }, [format]);

  const job = useExportJob();
  const busy = job.label != null;
  const restore = () => {
    const s = scene.current, el = wrap.current;
    s?.endExport();
    if (s && el) s.resize(el.clientWidth, el.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    useExportJob.setState({ label: null, p: 0, cancel: null });
  };
  const begin = (label: string, controller: AbortController | null) => {
    scene.current?.beginExport();
    useExportJob.setState({ label, p: 0, cancel: controller ? () => controller.abort() : null });
  };

  const still = async () => {
    const s = scene.current;
    if (!s) return;
    const { w, h } = sizeFor(orientation, stillEdge);
    if (useExportJob.getState().label) return;
    begin('Still', null);
    try {
      // Art as sharp as the export resolution needs.
      await prepare(w, h);
      const canvas = s.renderStill(w, h);
      const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'));
      downloadBlob(blob, `${safeName(title)}-${orientation}-${w}x${h}.png`);
      markMilestone('3d');
      useStore.getState().notify(`Still exported — ${w} × ${h} px.`);
    } catch (e) {
      useStore.getState().notify(`Still export failed: ${(e as Error).message}`, 'error');
    } finally {
      restore();
    }
  };

  const renderPhoto = async () => {
    const s = scene.current;
    if (!s) return;
    const { w, h } = sizeFor(orientation, stillEdge);
    if (useExportJob.getState().label) return;
    photoAbort.current = new AbortController();
    begin('Photo', photoAbort.current);
    const t0 = performance.now();
    setPhoto({ p: 0, samples: 0, t0 });
    s.pause();
    try {
      await prepare(w, h);
      const canvas = await s.renderPhoto({ width: w, height: h, samples: photoSamples, denoise: photoDenoise ? {} : false, signal: photoAbort.current.signal, onProgress: (p, n) => { setPhoto({ p, samples: n, t0 }); useExportJob.setState({ p }); } });
      const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'));
      downloadBlob(blob, `${safeName(title)}-photo-${w}x${h}.png`);
      markMilestone('3d');
      useStore.getState().notify(`Photo rendered — ${w} × ${h}, ${photoSamples} samples in ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') useStore.getState().notify(`Photo render failed: ${(e as Error).message}`, 'error');
    } finally {
      setPhoto(null);
      restore();
      onDone();
    }
  };

  const video = async () => {
    const s = scene.current;
    if (!s || mode === 'none') return;
    const { w, h } = sizeFor(orientation, videoEdge);
    if (useExportJob.getState().label) return;
    abort.current = new AbortController();
    begin(format.toUpperCase(), abort.current);
    setProgress(0);
    try {
      await prepare(w, h);
      s.pause();
      s.setAnimation(mode, { loop: false, duration });
      // With the end card, the film crossfades into the logo animation.
      const film = endCard ? await withEndCard(useStore.getState().project, s, duration, { style: cardStyle, ground: cardGround }) : s;
      const blob = await exportVideo(film, { format, width: w, height: h, fps, duration: total, onProgress: (p) => { setProgress(p); useExportJob.setState({ p }); }, signal: abort.current.signal });
      downloadBlob(blob, `${safeName(title)}-${mode}${endCard ? '-endcard' : ''}-${orientation}.${format}`);
      markMilestone('3d');
      useStore.getState().notify(`${format.toUpperCase()} exported — ${w} × ${h}, ${(blob.size / 1e6).toFixed(1)} MB.`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') useStore.getState().notify(`Video export failed: ${(e as Error).message}`, 'error');
    } finally {
      setProgress(null);
      restore();
      onDone();
    }
  };

  const vs = sizeFor(orientation, videoEdge), ss = sizeFor(orientation, stillEdge);
  return (
    <Section title="Export stills & motion" id="s3d-export">
      <span className="text-[10.5px] text-ink-400">Aspect</span>
      <div className="grid grid-cols-5 gap-1">
        {ORIENTATIONS.map((o) => (
          <button key={o.id} type="button" onClick={() => setOrientation(o.id)} title={o.label}
            className={clsx('flex h-12 flex-col items-center justify-center gap-1 rounded border text-[9px]', orientation === o.id ? 'border-rubric bg-rubric/20 text-ink-100' : 'border-ink-700 text-ink-400 hover:text-ink-100')}>
            <span className="block rounded-[2px] border border-current" style={{ width: o.w >= o.h ? 20 : (20 * o.w) / o.h, height: o.w >= o.h ? (20 * o.h) / o.w : 20 }} />
            {o.label.split(' ')[0]}
          </button>
        ))}
      </div>
      <div className="rounded-md border border-ink-700 p-2">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] text-ink-200"><ImageIcon size={12} /> Still image</div>
        <Select label="Long edge" value={String(stillEdge)} options={[1200, 1600, 2400, 3200, 4096].map((v) => ({ value: String(v), label: `${v} px` }))} onChange={(v) => setStillEdge(Number(v))} />
        <Button variant="primary" className="mt-2 w-full" disabled={busy} onClick={still}>Render PNG · {ss.w} × {ss.h}</Button>
      </div>
      <div className="rounded-md border border-ink-700 p-2">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] text-ink-200"><Camera size={12} /> Photo (path-traced)</div>
        <Select label="Samples" value={String(photoSamples)} options={[32, 64, 128, 256, 512, 1024].map((v) => ({ value: String(v), label: `${v} samples${v <= 32 ? ' · preview' : v <= 64 ? ' · draft' : v === 128 ? ' · good' : v >= 512 ? ' · final' : ''}` }))} onChange={(v) => setPhotoSamples(Number(v))} />
        <Toggle label="Denoise (keeps print sharp)" checked={photoDenoise} onChange={setPhotoDenoise} />
        {photo ? (
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 overflow-hidden rounded bg-ink-700"><div className="h-full bg-rubric" style={{ width: `${Math.round(photo.p * 100)}%` }} /></div>
            <div className="flex items-center justify-between text-[11px] text-ink-300">
              <span>Tracing… {Math.floor(photo.samples)} / {photoSamples}{photo.p > 0.04 ? ` · ~${Math.max(1, Math.round(((performance.now() - photo.t0) / 1000) * (1 / photo.p - 1)))} s left` : ''}</span>
              <Button variant="ghost" onClick={() => photoAbort.current?.abort()}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button variant="primary" className="mt-2 w-full" disabled={busy} onClick={renderPhoto}>Render photo · {ss.w} × {ss.h}</Button>
        )}
        <Hint>Path-traces the shot with the studio HDRI: real refraction through glass, drinks, ice and drops, and soft shadows. Uses the still&apos;s aspect and size; the live view stays fast. At 1600 px, 128 samples take a few minutes on a laptop GPU.</Hint>
      </div>
      <div className="rounded-md border border-ink-700 p-2">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] text-ink-200"><Film size={12} /> Motion · {ANIMATIONS.find((a) => a.id === mode)?.label ?? 'choose an animation'}</div>
        <Select<VideoFormat> label="Format" value={format} options={[
          { value: 'mp4', label: `MP4 · H.264${support && !support.mp4 ? ' (unsupported here)' : ''}` },
          { value: 'webm', label: `WebM · VP9${support && !support.webm ? ' (unsupported here)' : ''}` },
          { value: 'gif', label: 'GIF' },
        ]} onChange={setFormat} />
        <div className="mt-1 grid grid-cols-2 gap-2">
          <Select label="Long edge" value={String(videoEdge)} options={(format === 'gif' ? [480, 640, 800] : [720, 1080, 1920, 2160]).map((v) => ({ value: String(v), label: `${v} px` }))} onChange={(v) => setVideoEdge(Number(v))} />
          <Select label="Frame rate" value={String(fps)} options={(format === 'gif' ? [10, 12, 15, 20] : [24, 25, 30, 60]).map((f) => ({ value: String(f), label: `${f} fps` }))} onChange={(v) => setFps(Number(v))} />
        </div>
        <div className="mt-2"><Toggle label="End on the logo" checked={endCard} onChange={setEndCard} hint={`Crossfades into the logo animation for ${END_CARD_SECONDS} s: ready for ads and reels`} /></div>
        {endCard && (
          <div className="mt-1 grid grid-cols-2 gap-2">
            <Select<MotionStyle> label="Logo motion" value={cardStyle} options={MOTION_STYLES.map((m) => ({ value: m.id, label: m.label }))} onChange={setCardStyle} />
            <Select<MotionGround> label="Ground" value={cardGround} options={MOTION_GROUNDS.map((g) => ({ value: g.id, label: g.label }))} onChange={setCardGround} />
          </div>
        )}
        {progress != null ? (
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 overflow-hidden rounded bg-ink-700"><div className="h-full bg-rubric" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            <div className="flex items-center justify-between text-[11px] text-ink-300">Encoding… {Math.round(progress * 100)}%<Button variant="ghost" onClick={() => abort.current?.abort()}>Cancel</Button></div>
          </div>
        ) : (
          <Button variant="primary" className="mt-2 w-full" disabled={busy || mode === 'none' || (format === 'mp4' && support != null && !support.mp4) || (format === 'webm' && support != null && !support.webm)} onClick={video}>Render {format.toUpperCase()} · {vs.w} × {vs.h} · {total.toFixed(1)} s</Button>
        )}
        <Hint>Frames render one by one at full quality and encode in your browser; the framing adapts to the aspect. {st.backdrop === 'transparent' ? 'WebM keeps the transparent backdrop where supported.' : ''}</Hint>
      </div>
    </Section>
  );
}
