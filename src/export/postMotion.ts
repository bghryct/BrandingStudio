/**
 * Motion posts: a social post brought to life for stories, reels and video feeds. Every item of
 * the layout is drawn once on its own transparent layer, then the layers come in one after the
 * other in reading order: the set first (colour blocks, patterns, panels), then the pictures, the
 * words line by line, buttons and the logo last, in one of the logo animation's four styles so a
 * brand's films all move alike. The finished post holds with a slow push-in, and can loop or end
 * on the logo animation. Encoded by the video exporter (MP4, WebM, GIF) at the format's own size.
 */
import type { BlendMode, Element, Product, Project } from '../model/types';
import type { VideoFormat, VideoScene } from './video';
import { compileSurface, contextFor, placedElement } from '../render/compile';
import { preloadImages, renderToCanvas } from '../render/canvasBackend';
import { rectPath, type Prim } from '../render/primitives';
import { ensureProjectFonts } from '../engine/fonts';
import { brandColors } from '../engine/generators/logo';
import { luminance } from '../lib/color';
import { dielineOf } from '../products';
import { socialFileName } from './social';
import { END_CARD_SECONDS, withEndCard, type MotionStyle } from './logoMotion';

export type PostEnding = 'hold' | 'loop' | 'logo';

export const POST_ENDINGS: { id: PostEnding; label: string; hint: string }[] = [
  { id: 'hold', label: 'Hold', hint: 'The finished post stays on screen to the end' },
  { id: 'loop', label: 'Loop', hint: 'Everything leaves again at the end, so the post plays round seamlessly' },
  { id: 'logo', label: 'Logo', hint: `Ends on the logo animation (${END_CARD_SECONDS} s more)` },
];

/** Lengths offered, in seconds: a feed post, a story, a long story or reel. */
export const POST_SECONDS = [6, 10, 15] as const;

export const POST_STYLE_HINTS: Record<MotionStyle, string> = {
  rise: 'Each line of type rises out of its own mask; pictures settle in',
  pop: 'Everything springs into place, a beat apart',
  wipe: 'A block of the accent colour sweeps over each line and leaves it behind',
  focus: 'Out of a soft blur into focus, slow and quiet',
};

/* -------------------------------------------------------------------------- */
/* Timing                                                                      */
/* -------------------------------------------------------------------------- */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const outCubic = (x: number) => 1 - (1 - x) ** 3;
const outQuint = (x: number) => 1 - (1 - x) ** 5;
const inOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const outBack = (x: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };

/** Seconds each item takes to arrive, by style. */
const ENTER: Record<MotionStyle, number> = { rise: 0.75, pop: 0.6, wipe: 0.8, focus: 1.15 };
/** Seconds between the lines of one text item. */
const LINE_STEP: Record<MotionStyle, number> = { rise: 0.085, pop: 0.07, wipe: 0.11, focus: 0.12 };
/** Seconds the loop ending takes to clear the post. */
const EXIT = 0.6;

/* -------------------------------------------------------------------------- */
/* Layers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * What an item is to the choreography:
 *   backdrop  a full-bleed picture, there from the first frame, slowly zooming
 *   set       colour blocks, panels, patterns and faint marks: they come first
 *   image     pictures, product shots, a large logo
 *   text      words (line by line)
 *   accent    buttons, bullets, small shapes, in reading order with the words
 *   rule      lines, drawn from one end
 *   logo      a small logo or badge, the sign-off
 */
type Role = 'backdrop' | 'set' | 'image' | 'text' | 'accent' | 'rule' | 'logo';

interface Band { y: number; h: number }

interface Layer {
  role: Role;
  img: HTMLCanvasElement;
  /** Where the layer sits, in the parts' pixels. */
  x: number; y: number;
  blend: GlobalCompositeOperation;
  /** The lines of a text item (null: animate it whole). */
  lines: Band[] | null;
  /** Seconds when it starts to arrive. */
  start: number;
}

export interface PostParts {
  /** The size the layers were drawn at, in pixels. */
  W: number; H: number;
  /** The paper and background colour. */
  ground: HTMLCanvasElement;
  /** In stacking order. */
  layers: Layer[];
  /** Seconds when the last item has arrived (style independent: the longest style). */
  built: Record<MotionStyle, number>;
  /** The wipe's block colour. */
  block: string;
}

const COMPOSITE: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten',
  'color-dodge': 'color-dodge', 'color-burn': 'color-burn', 'hard-light': 'hard-light', 'soft-light': 'soft-light',
  difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity',
};

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** Crop a layer to what is drawn on it (anything not fully clear, so soft shadows survive). */
function cropLayer(src: HTMLCanvasElement): { img: HTMLCanvasElement; x: number; y: number } | null {
  const { width: w, height: h } = src;
  const data = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    let first = -1, last = -1;
    for (let x = 0; x < w; x++) if (data[row + x * 4 + 3] > 1) { first = x; break; }
    if (first < 0) continue;
    for (let x = w - 1; x >= first; x--) if (data[row + x * 4 + 3] > 1) { last = x; break; }
    if (first < x0) x0 = first;
    if (last > x1) x1 = last;
    if (y < y0) y0 = y;
    y1 = y;
  }
  if (x1 < 0) return null;
  const img = document.createElement('canvas');
  img.width = x1 - x0 + 1; img.height = y1 - y0 + 1;
  img.getContext('2d')!.drawImage(src, x0, y0, img.width, img.height, 0, 0, img.width, img.height);
  return { img, x: x0, y: y0 };
}

/** The lines of a rendered text item: runs of rows with ink, accents kept with their line. */
function lineBands(img: HTMLCanvasElement): Band[] | null {
  const { width: w, height: h } = img;
  if (h < 6) return null;
  const data = img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const bands: Band[] = [];
  let start = -1;
  for (let y = 0; y <= h; y++) {
    let ink = false;
    if (y < h) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) if (data[row + x * 4 + 3] > 24) { ink = true; break; }
    }
    if (ink && start < 0) start = y;
    else if (!ink && start >= 0) { bands.push({ y: start, h: y - start }); start = -1; }
  }
  if (bands.length < 2) return null;
  // Slivers (accents above a line, a descender below it) join the nearest line.
  const tall = Math.max(...bands.map((b) => b.h));
  const out: Band[] = [];
  for (const b of bands) {
    const prev = out[out.length - 1];
    if (prev && (b.h < tall * 0.34 || prev.h < tall * 0.34)) { prev.h = b.y + b.h - prev.y; continue; }
    out.push({ ...b });
  }
  if (out.length < 2) return null;
  // Each band reaches halfway into the gaps around it, so nothing is clipped.
  for (let i = 0; i < out.length; i++) {
    const top = i ? (out[i - 1].y + out[i - 1].h + out[i].y) / 2 : 0;
    const bottom = i < out.length - 1 ? (out[i].y + out[i].h + out[i + 1].y) / 2 : h;
    out[i] = { y: Math.floor(top), h: Math.ceil(bottom) - Math.floor(top) };
  }
  return out;
}

function roleOf(el: Element, cover: number): Role {
  if (el.type === 'text' || el.type === 'barcode' || el.type === 'qr' || el.type === 'nutrition') return 'text';
  if (el.type === 'rule') return 'rule';
  if ((el.type === 'image' || el.type === 'svg') && cover > 0.6) return 'backdrop';
  // A faint mark or texture is part of the set, whatever it is.
  if (el.opacity < 0.4) return 'set';
  if (el.type === 'pattern' || el.type === 'gradient' || el.type === 'drawing') return cover > 0.03 ? 'set' : 'accent';
  if (el.type === 'logo') return cover > 0.1 ? 'image' : 'logo';
  if (el.type === 'image' || el.type === 'svg') return 'image';
  return cover > 0.15 ? 'set' : 'accent';
}

/**
 * Draw a post's items as separate layers, `long` pixels on its long side (default: the format's
 * own pixel size), fonts and images loaded first.
 */
export async function postMotionParts(project: Project, product: Product, o: { long?: number } = {}): Promise<PostParts> {
  await ensureProjectFonts(project);
  const surface = dielineOf(product).surfaces[0];
  if (!surface) throw new Error(`“${product.name}” has nothing to animate.`);
  const k = o.long ? Math.min(2, o.long / Math.max(surface.w, surface.h)) : 1;
  const W = Math.max(2, Math.round(surface.w * k)), H = Math.max(2, Math.round(surface.h * k));
  const box = { x: 0, y: 0, w: surface.w, h: surface.h };
  const art = product.surfaces[surface.id];

  const groundPrims = compileSurface(project, product, surface.id, { substrate: true, clip: true, filter: () => false });
  const ground = renderToCanvas(groundPrims, box, k, { background: '#ffffff' });

  const ctx = contextFor(project, product, surface.id);
  const clip = rectPath(0, 0, surface.w, surface.h);
  const items = (art?.elements ?? []).filter((el) => !el.hidden);
  // Each item drawn alone and unblended: its blend mode applies when it is composited.
  const prims: Prim[][] = items.map((el) => [{ t: 'group', clip, children: [placedElement({ ...el, blend: 'normal' } as Element, ctx)] }]);
  await preloadImages(prims.flat());

  const layers: Layer[] = [];
  items.forEach((el, i) => {
    const full = renderToCanvas(prims[i], box, k);
    const cut = cropLayer(full);
    full.width = full.height = 0;
    if (!cut) return;
    const cover = (cut.img.width * cut.img.height) / (W * H);
    const role = roleOf(el, cover);
    const vertical = el.type === 'text' && el.style.writingMode === 'vertical';
    layers.push({
      role, img: cut.img, x: cut.x, y: cut.y, blend: COMPOSITE[el.blend] ?? 'source-over',
      lines: role === 'text' && !vertical ? lineBands(cut.img) : null, start: 0,
    });
  });

  // The choreography: the set, then everything else in reading order, the small logo last.
  const sets = layers.filter((l) => l.role === 'set');
  sets.forEach((l, i) => { l.start = Math.min(0.55, 0.04 + i * 0.12); });
  const row = H * 0.04;
  const read = layers.filter((l) => l.role === 'image' || l.role === 'text' || l.role === 'accent' || l.role === 'rule')
    .sort((a, b) => Math.round(a.y / row) - Math.round(b.y / row) || a.x - b.x);
  const seq = [...read, ...layers.filter((l) => l.role === 'logo')];
  const t0 = sets.length ? 0.42 : 0.15;
  const step = seq.length > 1 ? Math.max(0.08, Math.min(0.2, 1.9 / (seq.length - 1))) : 0;
  seq.forEach((l, i) => { l.start = t0 + i * step; });

  const built = {} as Record<MotionStyle, number>;
  for (const s of ['rise', 'pop', 'wipe', 'focus'] as MotionStyle[]) {
    built[s] = Math.max(0.6, ...layers.map((l) => l.start + ENTER[s] + (l.lines ? (l.lines.length - 1) * LINE_STEP[s] : 0)));
  }

  // The wipe's block: the brand colour that shows best on the post's ground.
  const c = brandColors(project.brand);
  const bg = art?.background ?? surface.substrate ?? '#ffffff';
  const groundHex = /^#[0-9a-f]{6}$/i.test(bg) ? bg : '#ffffff';
  const block = [c.accent, c.secondary, c.primary, c.neutral].find((x) => contrast(x, groundHex) >= 1.7) ?? (luminance(groundHex) > 0.4 ? '#16151a' : '#ffffff');

  return { W, H, ground, layers, built, block };
}

/* -------------------------------------------------------------------------- */
/* Drawing                                                                     */
/* -------------------------------------------------------------------------- */

interface Frame { t: number; style: MotionStyle; seconds: number; ending: PostEnding; u: number; block: string }

/** Draw part of a layer (a line, or all of it) at its place with a pose. */
function blit(ctx: CanvasRenderingContext2D, l: Layer, band: Band | null, pose: { alpha?: number; dx?: number; dy?: number; scale?: number; sx?: number; rot?: number; blur?: number; ox?: number }) {
  const a = pose.alpha ?? 1;
  if (a <= 0.002) return;
  const sy0 = band ? band.y : 0, sh = band ? band.h : l.img.height;
  const w = l.img.width;
  const x = l.x, y = l.y + sy0;
  ctx.save();
  ctx.globalAlpha *= a;
  const ox = pose.ox ?? 0.5;
  const cx = x + w * ox, cy = y + sh / 2;
  ctx.translate(cx + (pose.dx ?? 0), cy + (pose.dy ?? 0));
  if (pose.rot) ctx.rotate(pose.rot);
  const s = pose.scale ?? 1;
  if (s !== 1 || pose.sx !== undefined) ctx.scale(s * (pose.sx ?? 1), s);
  if (pose.blur && pose.blur > 0.25) ctx.filter = `blur(${pose.blur.toFixed(1)}px)`;
  ctx.drawImage(l.img, 0, sy0, w, sh, -w * ox, -sh / 2, w, sh);
  ctx.restore();
}

/** A text line (or a whole item) rising out of a mask at its own place. */
function riseLine(ctx: CanvasRenderingContext2D, l: Layer, band: Band | null, e: number) {
  if (e <= 0) return;
  const sy0 = band ? band.y : 0, sh = band ? band.h : l.img.height;
  ctx.save();
  ctx.beginPath();
  ctx.rect(l.x - 4, l.y + sy0 - 2, l.img.width + 8, sh + 4);
  ctx.clip();
  blit(ctx, l, band, { alpha: clamp01(e * 1.8), dy: (1 - e) * sh * 1.05 });
  ctx.restore();
}

/** The block reveal: a block grows over the line from the left, then pulls away to the right. */
function blockLine(ctx: CanvasRenderingContext2D, l: Layer, band: Band | null, p: number, color: string) {
  if (p <= 0) return;
  const sy0 = band ? band.y : 0, sh = band ? band.h : l.img.height;
  const x = l.x, y = l.y + sy0, w = l.img.width;
  const grow = inOutCubic(span(p, 0, 0.5)), shrink = inOutCubic(span(p, 0.5, 1));
  if (p >= 0.5) blit(ctx, l, band, {});
  const bx = x + w * shrink, bw = w * (grow - shrink);
  if (bw > 0.5) { ctx.fillStyle = color; ctx.fillRect(bx, y + sh * 0.06, bw, sh * 0.88); }
}

/** One layer's entrance at the frame's time. */
function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, f: Frame) {
  const { t, style, u } = f;
  const d = ENTER[style];
  const p = (start: number) => span(t, start, start + d);

  if (l.role === 'backdrop') {
    // There from the start, easing back from a slight zoom.
    const e = outCubic(span(t, 0, 2.4));
    blit(ctx, l, null, { scale: 1 + 0.07 * (1 - e), alpha: style === 'focus' ? 0.35 + 0.65 * outCubic(span(t, 0, 1.2)) : 1, blur: style === 'focus' ? (1 - e) * u * 0.012 : 0 });
    return;
  }

  if (l.role === 'rule') {
    // Lines draw from their start, whatever the style.
    const e = outQuint(p(l.start));
    if (e <= 0) return;
    const horizontal = l.img.width >= l.img.height;
    ctx.save();
    ctx.beginPath();
    if (horizontal) ctx.rect(l.x, l.y - 2, l.img.width * e, l.img.height + 4);
    else ctx.rect(l.x - 2, l.y, l.img.width + 4, l.img.height * e);
    ctx.clip();
    blit(ctx, l, null, {});
    ctx.restore();
    return;
  }

  const lines = l.lines ?? [null];
  const ls = LINE_STEP[style];
  switch (style) {
    case 'rise': {
      if (l.role === 'text') { lines.forEach((b, j) => riseLine(ctx, l, b, outQuint(p(l.start + j * ls)))); return; }
      const e = outCubic(p(l.start));
      if (l.role === 'set') blit(ctx, l, null, { alpha: e, scale: 0.985 + 0.015 * e });
      else if (l.role === 'image') blit(ctx, l, null, { alpha: clamp01(e * 1.4), scale: 1.06 - 0.06 * e, dy: (1 - e) * u * 0.03 });
      else blit(ctx, l, null, { alpha: e, dy: (1 - e) * u * 0.022 });
      return;
    }
    case 'pop': {
      if (l.role === 'text') {
        lines.forEach((b, j) => {
          const s = p(l.start + j * ls);
          if (s > 0) blit(ctx, l, b, { alpha: clamp01(s * 4), scale: 0.55 + 0.45 * outBack(s) });
        });
        return;
      }
      const s = p(l.start);
      if (s <= 0) return;
      if (l.role === 'set') blit(ctx, l, null, { alpha: clamp01(s * 3), scale: 0.86 + 0.14 * outCubic(s) });
      else if (l.role === 'image') blit(ctx, l, null, { alpha: clamp01(s * 3), scale: 0.7 + 0.3 * outBack(s), rot: (1 - outCubic(s)) * -0.06 });
      else blit(ctx, l, null, { alpha: clamp01(s * 4), scale: outBack(s), rot: (1 - outCubic(s)) * -0.2 });
      return;
    }
    case 'wipe': {
      if (l.role === 'set') {
        // The set is uncovered by a sweep from the left.
        const e = inOutCubic(p(l.start));
        if (e <= 0) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(l.x - 2, l.y - 2, (l.img.width + 4) * e, l.img.height + 4);
        ctx.clip();
        blit(ctx, l, null, {});
        ctx.restore();
        return;
      }
      if (l.role === 'text') { lines.forEach((b, j) => blockLine(ctx, l, b, span(t, l.start + j * ls, l.start + j * ls + d), f.block)); return; }
      if (l.role === 'image' || l.role === 'logo') { blockLine(ctx, l, null, p(l.start), f.block); return; }
      const e = outCubic(p(l.start));
      blit(ctx, l, null, { alpha: e, sx: 0.4 + 0.6 * e, ox: 0 });
      return;
    }
    case 'focus': {
      if (l.role === 'text') {
        lines.forEach((b, j) => {
          const e = outCubic(span(t, l.start + j * ls, l.start + j * ls + d));
          blit(ctx, l, b, { alpha: e, blur: (1 - e) * u * 0.014, dy: (1 - e) * u * 0.006 });
        });
        return;
      }
      const e = outCubic(p(l.start));
      blit(ctx, l, null, { alpha: e, blur: (1 - e) * u * (l.role === 'set' ? 0.03 : 0.018), scale: 1.04 - 0.04 * e });
    }
  }
}

export interface PostMotionOptions {
  style: MotionStyle;
  /** Seconds of the post (the logo ending adds its own). */
  seconds: number;
  ending: PostEnding;
}

/** One frame of the motion post at t seconds, filling the canvas (w × h pixels). */
export function drawPostMotion(ctx: CanvasRenderingContext2D, parts: PostParts, o: PostMotionOptions, t: number, w: number, h: number) {
  const { W, H } = parts;
  const T = o.seconds;
  ctx.save();
  ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(parts.ground, 0, 0, W, H);

  const f: Frame = { t, style: o.style, seconds: T, ending: o.ending, u: Math.min(W, H), block: parts.block };
  // The loop ending clears the post again, so it plays round without a jump.
  const out = o.ending === 'loop' ? inOutCubic(span(t, T - EXIT - 0.1, T - 0.1)) : 0;
  const built = parts.built[o.style];
  // A slow push-in once everything is there, so the hold is alive (it eases back for a loop).
  const push = 1 + 0.016 * inOutCubic(span(t, built, Math.max(built + 0.5, T))) * (1 - out);
  ctx.translate(W / 2, H / 2);
  ctx.scale(push, push);
  ctx.translate(-W / 2, -H / 2);

  for (const l of parts.layers) {
    ctx.save();
    ctx.globalCompositeOperation = l.blend;
    if (out > 0 && l.role !== 'backdrop') {
      ctx.globalAlpha = 1 - out;
      if (l.role !== 'set') ctx.translate(0, -out * f.u * 0.02);
    }
    if (l.role === 'backdrop' && out > 0) {
      // The backdrop zooms back to where it started.
      const z = 1 + 0.07 * out;
      ctx.translate(l.x + l.img.width / 2, l.y + l.img.height / 2);
      ctx.scale(z, z);
      ctx.translate(-(l.x + l.img.width / 2), -(l.y + l.img.height / 2));
      blit(ctx, l, null, {});
    } else {
      drawLayer(ctx, l, f);
    }
    ctx.restore();
  }
  ctx.restore();
}

/** The motion post as a scene the video exporter renders frame by frame. */
export class PostMotionScene implements VideoScene {
  readonly canvas: HTMLCanvasElement = document.createElement('canvas');
  constructor(private parts: PostParts, private o: PostMotionOptions) {}
  renderFrame(t: number, width: number, height: number): HTMLCanvasElement {
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    drawPostMotion(this.canvas.getContext('2d')!, this.parts, this.o, t, width, height);
    return this.canvas;
  }
  resize(): void { /* frames are drawn at the export size */ }
  hasTransparentBackground(): boolean { return false; }
  isPlaying(): boolean { return false; }
  play(): void { /* offline */ }
  pause(): void { /* offline */ }
}

/** Total seconds of a motion post with its ending. */
export const postMotionSeconds = (o: PostMotionOptions) => o.seconds + (o.ending === 'logo' ? END_CARD_SECONDS : 0);

/** A scene for the options: the post, with the logo end card when asked for. */
export async function postMotionScene(project: Project, parts: PostParts, o: PostMotionOptions): Promise<VideoScene> {
  const scene = new PostMotionScene(parts, o);
  return o.ending === 'logo' ? withEndCard(project, scene, o.seconds, { style: o.style, ground: 'primary' }) : scene;
}

/** `<brand>-<format-id>.mp4|webm|gif` */
export const postMotionFileName = (project: Project, product: Product, format: VideoFormat) =>
  socialFileName(project, product).replace(/\.png$/, `.${format}`);

export interface PostMotionExport extends PostMotionOptions {
  format: VideoFormat;
  fps?: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

/** Render and encode one post's motion version at the format's pixel size. */
export async function exportPostMotion(project: Project, product: Product, o: PostMotionExport): Promise<{ blob: Blob; name: string }> {
  const parts = await postMotionParts(project, product);
  const scene = await postMotionScene(project, parts, o);
  const { exportVideo } = await import('./video');
  const blob = await exportVideo(scene, {
    format: o.format, width: parts.W, height: parts.H, fps: o.fps ?? (o.format === 'gif' ? 20 : 30),
    duration: postMotionSeconds(o), signal: o.signal, onProgress: o.onProgress,
  });
  return { blob, name: postMotionFileName(project, product, o.format) };
}
