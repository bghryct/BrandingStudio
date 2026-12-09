/**
 * An off-screen 3D studio: renders stills and videos of any product without the 3D view being
 * open. The brand book, the deliverables package and social posts use it to get mockups of every
 * product, with the same lighting, backdrop and refreshments the user set in the 3D view.
 *
 *   const studio = await OffscreenStudio.create();
 *   await studio.show(project, [product]);
 *   const png = studio.still(1600, 1200, { angle: 30 });
 *   const mp4 = await studio.video({ format: 'mp4', width: 1080, height: 1350, mode: 'turntable', duration: 6, fps: 30 });
 *   studio.dispose();
 *
 * One WebGL context per studio: dispose it when done (browsers cap live contexts at ~16).
 */
import type { Product, Project } from '../model/types';
import type { AnimationMode } from './types';
import { ProductScene, SCENE_UNITS_PER_PT } from './ProductScene';
import { buildModel, type ProductModel } from './models';
import { preloadAssets } from './assets';
import { autoEnv } from './env';
import { buildProductTextures } from '../render/productTextures';
import { dielineOf, optionsOf } from '../products';
import { useScene3D } from '../ui/scene3d';
import { exportVideo, type VideoFormat } from '../export/video';
import { END_CARD_SECONDS, withEndCard, type MotionGround, type MotionStyle } from '../export/logoMotion';
import { cssFamily, ensureProjectFonts } from '../engine/fonts';
import { drinkFor } from '../engine/drink';

export interface StillOptions {
  /** Turntable angle in degrees (0 = the product's front, as the 3D view frames it). */
  angle?: number;
  /** Transparent background instead of the backdrop (PNG cut-outs). */
  transparent?: boolean;
}

export interface StudioVideoOptions {
  format: VideoFormat;
  width: number;
  height: number;
  mode?: AnimationMode;
  duration?: number;
  fps?: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  /** End on the logo animation (adds END_CARD_SECONDS). */
  endCard?: { project: Project; style: MotionStyle; ground: MotionGround };
}

export class OffscreenStudio {
  private models: ProductModel[] = [];
  private disposed = false;
  /** What is on set, for an Automatic drink (a beer can pours beer). */
  private onSet: { project: Project; hero: Product | null } | null = null;
  private constructor(readonly scene: ProductScene, private readonly canvas: HTMLCanvasElement) {}

  /** A studio with the user's 3D settings applied (lighting, environment, backdrop, refreshments). */
  static async create(): Promise<OffscreenStudio> {
    await preloadAssets();
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 900;
    const scene = new ProductScene(canvas, { preserveDrawingBuffer: true });
    scene.resize(1200, 900, 1);
    const studio = new OffscreenStudio(scene, canvas);
    await studio.applySettings();
    return studio;
  }

  /** The user's 3D view settings, as the viewer applies them. */
  async applySettings(overrides: { transparent?: boolean } = {}): Promise<void> {
    const st = useScene3D.getState();
    const s = this.scene;
    s.setRefresh(this.refreshOptions());
    s.setToneMapping(st.tone);
    s.setMono(!!st.mono);
    s.setLighting({ preset: st.lighting, ...st.light });
    s.setBackdrop(overrides.transparent ? { preset: 'transparent', color: st.color, color2: st.color2, showGround: false } : { preset: st.backdrop, color: st.color, color2: st.color2, showGround: st.ground, glow: st.glow });
    s.setCamera({ fov: st.fov });
    await s.setEnvironment(st.env === 'auto' ? autoEnv(st.lighting) : st.env);
  }

  private refreshOptions() {
    const st = useScene3D.getState();
    const drink = st.liquid === 'auto' ? drinkFor(this.onSet?.project ?? null, this.onSet?.hero) : { liquid: st.liquid, color: null, ice: undefined };
    return {
      dew: { amount: st.dew, size: st.dewSize, drips: st.drips, frost: st.dew > 0 ? st.frost : 0 },
      ice: st.ice, iceBed: st.iceBed, glass: st.glass, liquid: drink.liquid, liquidColor: st.liquidColor ?? drink.color, glassIce: drink.ice === false ? 0 : st.glassIce,
    };
  }

  /** Put products on set (the first is the hero; others line up beside it) with their artwork. */
  async show(project: Project, products: Product[], o: { maxPx?: number; signal?: AbortSignal } = {}): Promise<void> {
    if (this.disposed) throw new Error('The 3D studio was closed.');
    await ensureProjectFonts(project);
    for (const m of this.models) m.dispose();
    const brand = { name: project.brand.name, bodyFamily: cssFamily(project.brand.fonts.body) };
    this.models = products.map((p) => buildModel({ template: p.template, options: optionsOf(p), dieline: dielineOf(p), scale: SCENE_UNITS_PER_PT, anisotropy: 8, brand }));
    this.scene.setModels(this.models);
    this.onSet = { project, hero: products[0] ?? null };
    if (useScene3D.getState().liquid === 'auto') this.scene.setRefresh(this.refreshOptions());
    for (let i = 0; i < products.length; i++) {
      if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const tex = await buildProductTextures(project, products[i], { maxPx: o.maxPx ?? (i === 0 ? 3200 : 1600) });
      if (tex) this.models[i].applyTextures(tex);
    }
    this.scene.setAnimation('none', {});
    this.scene.resetCamera();
    this.scene.invalidate();
  }

  /** A still at exactly width × height (a separate canvas the caller keeps). */
  still(width: number, height: number, o: StillOptions = {}): HTMLCanvasElement {
    const s = this.scene;
    s.beginExport();
    try {
      if (o.angle) {
        // The turntable at a fraction of a turn: the same framing as the 3D view's turntable.
        s.setAnimation('turntable', { loop: true, duration: 360 });
        const c = s.renderFrame(((o.angle % 360) + 360) % 360, width, height);
        const out = document.createElement('canvas');
        out.width = width; out.height = height;
        out.getContext('2d')!.drawImage(c, 0, 0, width, height);
        s.setAnimation('none', {});
        return out;
      }
      return s.renderStill(width, height);
    } finally {
      s.endExport();
    }
  }

  /** A video of an animation (turntable by default), encoded as MP4, WebM or GIF. */
  async video(o: StudioVideoOptions): Promise<Blob> {
    const s = this.scene;
    s.beginExport();
    try {
      const duration = o.duration ?? 6;
      s.setAnimation(o.mode ?? 'turntable', { loop: false, duration });
      const scene = o.endCard ? await withEndCard(o.endCard.project, s, duration, o.endCard) : s;
      const total = duration + (o.endCard ? END_CARD_SECONDS : 0);
      return await exportVideo(scene, { format: o.format, width: o.width, height: o.height, fps: o.fps ?? 30, duration: total, onProgress: o.onProgress, signal: o.signal });
    } finally {
      s.endExport();
      s.setAnimation('none', {});
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const m of this.models) m.dispose();
    this.models = [];
    this.scene.dispose();
    // Free the WebGL context now rather than at garbage collection (browsers cap live contexts).
    const gl = this.canvas.getContext('webgl2') ?? this.canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** Render one still of a product (a studio made and disposed for the call). */
export async function renderProductStill(project: Project, product: Product, width: number, height: number, o: StillOptions = {}): Promise<HTMLCanvasElement> {
  const studio = await OffscreenStudio.create();
  try {
    if (o.transparent) await studio.applySettings({ transparent: true });
    await studio.show(project, [product], { maxPx: Math.min(3200, Math.max(width, height) * 1.5) });
    return studio.still(width, height, o);
  } finally {
    studio.dispose();
  }
}
