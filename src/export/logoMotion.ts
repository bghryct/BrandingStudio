/**
 * The logo animation (a "sting" for video intros, reels and presentations): the mark and the
 * wordmark come in separately, in one of four styles, on the brand colour, a light or a dark
 * ground, with the tagline after them. Drawn on a 2D canvas from the logo pack's artwork, so it
 * is pixel-for-pixel the logo, and encoded by the video exporter (MP4, WebM, GIF).
 */
import type { Project } from '../model/types';
import type { VideoFormat, VideoScene } from './video';
import { brandColors, onColor } from '../engine/generators/logo';
import { cssFamily, ensureFamily, ensureProjectFonts } from '../engine/fonts';
import { luminance } from '../lib/color';
import { logoArt, logoArtCanvas, logoVariantsOf, type LogoColourway } from './logoPack';

export type MotionStyle = 'rise' | 'pop' | 'wipe' | 'focus';
export type MotionGround = 'primary' | 'light' | 'dark';

export const MOTION_STYLES: { id: MotionStyle; label: string; hint: string }[] = [
  { id: 'rise', label: 'Rise', hint: 'The mark and the name lift into place, one after the other' },
  { id: 'pop', label: 'Pop', hint: 'The mark springs in, then the name unrolls beside it' },
  { id: 'wipe', label: 'Wipe', hint: 'A band of the accent colour sweeps across and leaves the logo behind' },
  { id: 'focus', label: 'Focus', hint: 'Out of a soft blur into sharp focus, slow and quiet' },
];

export const MOTION_GROUNDS: { id: MotionGround; label: string }[] = [
  { id: 'primary', label: 'Brand colour' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export const MOTION_SIZES = [
  { id: '16x9', label: 'Landscape', hint: '1920 × 1080, for video intros and presentations', w: 1920, h: 1080 },
  { id: '1x1', label: 'Square', hint: '1080 × 1080, for feed posts', w: 1080, h: 1080 },
  { id: '9x16', label: 'Portrait', hint: '1080 × 1920, for stories and reels', w: 1080, h: 1920 },
] as const;
export type MotionSizeId = (typeof MOTION_SIZES)[number]['id'];

/** Seconds: the reveal takes about two, the rest holds the logo for a cut. */
export const MOTION_SECONDS = 4;

export interface MotionParts {
  bg: string;
  /** Colour of the tagline. */
  ink: string;
  /** Colour of the wipe's band. */
  band: string;
  /** The mark, trimmed (null for a brand without one, or an uploaded logo). */
  mark: HTMLCanvasElement | null;
  /** The wordmark, trimmed (or the whole uploaded logo). */
  word: HTMLCanvasElement;
  tagline: string;
  taglineFont: string;
}

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** The artwork and colours for one ground (fonts loaded first). */
export async function logoMotionParts(project: Project, ground: MotionGround, o: { tagline?: boolean } = {}): Promise<MotionParts> {
  await ensureProjectFonts(project);
  const kit = project.brand;
  const c = brandColors(kit);
  const bg = ground === 'primary' ? c.primary
    : ground === 'light' ? (luminance(c.background) > 0.75 ? c.background : '#ffffff')
      : (luminance(c.neutral) < 0.06 ? c.neutral : '#16151a');
  const cw: LogoColourway = ground === 'primary' ? 'on-primary' : ground === 'light' ? 'full-colour' : 'white';
  const ink = ground === 'primary' ? onColor(c.primary) : ground === 'dark' ? '#ffffff' : contrast(c.neutral, bg) >= 4.5 ? c.neutral : '#16151a';
  // The band must show on the ground: the accent, else the secondary, else the ink.
  const band = [c.accent, c.secondary, ink].find((x) => contrast(x, bg) >= 1.6) ?? ink;
  const draw = (variant: Parameters<typeof logoArt>[1], w: number, h: number, long: number) => {
    const art = logoArt(project, variant, w, h, cw, { clearSpace: 0 });
    return logoArtCanvas({ ...art, background: null }, { long });
  };
  const uploaded = !!(kit.logo.assetId && project.assets[kit.logo.assetId]);
  let mark: HTMLCanvasElement | null = null;
  let word: HTMLCanvasElement;
  if (uploaded) {
    const v = logoVariantsOf(project)[0];
    word = draw(v.id, v.w, v.h, 2400);
  } else {
    if (kit.logo.mark !== 'none') mark = draw('mark', 240, 240, 1400);
    word = draw('wordmark', 480, 110, 2800);
  }
  const tag = kit.tagline.trim();
  const tagline = o.tagline !== false && tag && tag !== 'Your tagline here' ? tag : '';
  if (tagline) await ensureFamily(kit.fonts.body).catch(() => undefined);
  return { bg, ink, band, mark, word, tagline, taglineFont: cssFamily(kit.fonts.body) };
}

/* -------------------------------------------------------------------------- */
/* Timing                                                                      */
/* -------------------------------------------------------------------------- */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Progress of t through [a, b], 0 to 1. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const outCubic = (x: number) => 1 - (1 - x) ** 3;
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
const inOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const outBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };

/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

interface Rect { x: number; y: number; w: number; h: number }
interface Layout { mark: Rect | null; word: Rect; tag: { x: number; y: number; size: number } | null; stacked: boolean; gap: number }

function layout(p: MotionParts, W: number, H: number): Layout {
  const u = Math.min(W, H);
  const wr = p.word.width / p.word.height;
  const tagSize = p.tagline ? Math.max(14, u * 0.036) : 0;
  const tagBlock = p.tagline ? tagSize * 2.6 : 0;
  let mark: Rect | null = null, word: Rect;
  let stacked = false, gap = 0;
  if (!p.mark) {
    // One piece: as wide as it can be without crowding the frame or growing too tall.
    let ww = Math.min(W * 0.62, u * 0.17 * wr), wh = ww / wr;
    if (wh > u * 0.42) { wh = u * 0.42; ww = wh * wr; }
    word = { x: (W - ww) / 2, y: (H - wh - tagBlock) / 2, w: ww, h: wh };
  } else {
    const mr = p.mark.width / p.mark.height;
    if (W / H > 1.3) {
      // Side by side.
      let mh = u * 0.24, wh = mh * 0.4;
      gap = mh * 0.3;
      const total = mh * mr + gap + wh * wr;
      const k = Math.min(1, (W * 0.74) / total);
      mh *= k; wh *= k; gap *= k;
      const x0 = (W - (mh * mr + gap + wh * wr)) / 2, cy = (H - tagBlock) / 2;
      mark = { x: x0, y: cy - mh / 2, w: mh * mr, h: mh };
      word = { x: x0 + mh * mr + gap, y: cy - wh / 2, w: wh * wr, h: wh };
    } else {
      // Stacked: the mark above the name.
      stacked = true;
      const mh = u * 0.3;
      let wh = mh * 0.34, ww = wh * wr;
      if (ww > W * 0.76) { ww = W * 0.76; wh = ww / wr; }
      gap = mh * 0.24;
      const y0 = (H - (mh + gap + wh) - tagBlock) / 2;
      mark = { x: (W - mh * mr) / 2, y: y0, w: mh * mr, h: mh };
      word = { x: (W - ww) / 2, y: y0 + mh + gap, w: ww, h: wh };
    }
  }
  const bottom = word.y + word.h;
  const tag = p.tagline ? { x: W / 2, y: bottom + tagSize * 1.9, size: tagSize } : null;
  return { mark, word, tag, stacked, gap };
}

/* -------------------------------------------------------------------------- */
/* Drawing                                                                     */
/* -------------------------------------------------------------------------- */

interface Pose { alpha?: number; dx?: number; dy?: number; scale?: number; rot?: number; blur?: number }

function drawImg(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, r: Rect, pose: Pose) {
  const a = pose.alpha ?? 1;
  if (a <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= a;
  const cx = r.x + r.w / 2 + (pose.dx ?? 0), cy = r.y + r.h / 2 + (pose.dy ?? 0);
  ctx.translate(cx, cy);
  if (pose.rot) ctx.rotate(pose.rot);
  const s = pose.scale ?? 1;
  if (s !== 1) ctx.scale(s, s);
  if (pose.blur && pose.blur > 0.3) ctx.filter = `blur(${pose.blur.toFixed(1)}px)`;
  ctx.drawImage(img, -r.w / 2, -r.h / 2, r.w, r.h);
  ctx.restore();
}

function drawTag(ctx: CanvasRenderingContext2D, p: MotionParts, L: Layout, pose: Pose) {
  if (!L.tag || !p.tagline) return;
  const a = pose.alpha ?? 1;
  if (a <= 0.001) return;
  ctx.save();
  // A touch softer than the logo where the ink has contrast to spare; full strength on a mid-tone
  // ground (white on orange), where 86% faded the line to 2.6:1.
  ctx.globalAlpha *= a * (contrast(p.ink, p.bg) >= 7 ? 0.86 : 1);
  ctx.fillStyle = p.ink;
  ctx.font = `400 ${L.tag.size.toFixed(1)}px ${p.taglineFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(L.tag.size * 0.04).toFixed(2)}px`;
  if (pose.blur && pose.blur > 0.3) ctx.filter = `blur(${pose.blur.toFixed(1)}px)`;
  // Long taglines shrink to the frame.
  const max = ctx.canvas.width * 0.84;
  const w = ctx.measureText(p.tagline).width;
  if (w > max) ctx.font = `400 ${(L.tag.size * max / w).toFixed(1)}px ${p.taglineFont}`;
  ctx.fillText(p.tagline, L.tag.x + (pose.dx ?? 0), L.tag.y + (pose.dy ?? 0));
  ctx.restore();
}

/** One frame of the animation at t seconds, filling the canvas. */
export function drawLogoMotion(ctx: CanvasRenderingContext2D, p: MotionParts, style: MotionStyle, t: number, W: number, H: number) {
  const L = layout(p, W, H);
  const u = Math.min(W, H);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // A slow push-in once the logo has arrived, so the hold doesn't look frozen.
  const settle = style === 'focus' ? 2.2 : 1.8;
  const drift = 1 + 0.018 * span(t, settle, MOTION_SECONDS) * (style === 'wipe' ? 0.6 : 1);
  ctx.translate(W / 2, H / 2);
  ctx.scale(drift, drift);
  ctx.translate(-W / 2, -H / 2);

  switch (style) {
    case 'rise': {
      const lift = u * 0.05;
      const m = outCubic(span(t, 0.15, 1.05)), w = outCubic(span(t, 0.5, 1.4)), g = outCubic(span(t, 0.95, 1.8));
      if (L.mark && p.mark) drawImg(ctx, p.mark, L.mark, { alpha: m, dy: (1 - m) * lift, scale: 0.94 + 0.06 * m });
      drawImg(ctx, p.word, L.word, { alpha: L.mark ? w : m, dy: (1 - (L.mark ? w : m)) * lift * 0.8 });
      drawTag(ctx, p, L, { alpha: g, dy: (1 - g) * lift * 0.5 });
      break;
    }
    case 'pop': {
      if (L.mark && p.mark) {
        const s = span(t, 0.1, 0.75);
        const scale = s <= 0 ? 0 : outBack(s);
        // The mark arrives in the middle of the frame, then moves over to make room for the name.
        const move = inOutCubic(span(t, 0.85, 1.45));
        const home = { x: L.mark.x + L.mark.w / 2, y: L.mark.y + L.mark.h / 2 };
        const dx = (1 - move) * (W / 2 - home.x), dy = (1 - move) * ((L.stacked ? H / 2 : home.y) - home.y);
        drawImg(ctx, p.mark, L.mark, { alpha: clamp01(s * 4), scale: scale * (1 + 0.12 * (1 - move)), rot: (1 - outCubic(s)) * -0.45, dx, dy });
        // The name unrolls out from behind the mark.
        const r = outCubic(span(t, 1.15, 1.85));
        if (r > 0) {
          ctx.save();
          ctx.beginPath();
          if (L.stacked) ctx.rect(0, L.word.y - u * 0.02, W, (L.word.h + u * 0.04) * r);
          else ctx.rect(L.word.x - L.gap * 0.5, 0, (L.word.w + L.gap) * r, H);
          ctx.clip();
          drawImg(ctx, p.word, L.word, { alpha: clamp01(r * 3), dx: L.stacked ? 0 : (1 - r) * -L.gap, dy: L.stacked ? (1 - r) * -L.gap : 0 });
          ctx.restore();
        }
      } else {
        const s = span(t, 0.1, 0.8);
        drawImg(ctx, p.word, L.word, { alpha: clamp01(s * 4), scale: s <= 0 ? 0 : outBack(s), rot: (1 - outCubic(s)) * -0.12 });
      }
      const g = outCubic(span(t, 1.6, 2.3));
      drawTag(ctx, p, L, { alpha: g, dy: (1 - g) * u * 0.02 });
      break;
    }
    case 'wipe': {
      // Two bands cross the frame, the band colour and then the ink; the logo is there behind them.
      const bw = W * 0.38 + u * 0.1;
      const lead = inOutCubic(span(t, 0.1, 1.25)), trail = inOutCubic(span(t, 0.22, 1.4));
      const x1 = -bw + lead * (W + bw * 1.6), x2 = -bw + trail * (W + bw * 1.6);
      const reveal = Math.max(0, Math.min(W, x2 - bw * 0.1));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, reveal, H);
      ctx.clip();
      if (L.mark && p.mark) drawImg(ctx, p.mark, L.mark, {});
      drawImg(ctx, p.word, L.word, {});
      ctx.restore();
      const skew = H * 0.18;
      const band = (x: number, w: number, fill: string) => {
        if (x + w + skew < 0 || x - skew > W) return;
        ctx.beginPath();
        ctx.moveTo(x + skew, 0); ctx.lineTo(x + w + skew, 0); ctx.lineTo(x + w - skew, H); ctx.lineTo(x - skew, H);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      band(x1, bw, p.band);
      band(x2, bw * 0.16, p.ink === p.band ? p.bg : p.ink);
      const g = outCubic(span(t, 1.3, 2.0));
      drawTag(ctx, p, L, { alpha: g, dy: (1 - g) * u * 0.015 });
      break;
    }
    case 'focus': {
      const f = span(t, 0.05, 1.9);
      const e = outExpo(f), a = outCubic(span(t, 0.05, 1.2));
      const blur = (1 - outCubic(f)) * u * 0.035;
      // The whole logo, scaled about the frame centre.
      ctx.save();
      const k = 1.14 - 0.14 * e;
      ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2);
      if (L.mark && p.mark) drawImg(ctx, p.mark, L.mark, { alpha: a, blur });
      drawImg(ctx, p.word, L.word, { alpha: a, blur });
      ctx.restore();
      const g = outCubic(span(t, 1.5, 2.4));
      drawTag(ctx, p, L, { alpha: g, blur: (1 - g) * u * 0.01 });
      break;
    }
  }
  ctx.restore();
}

/** The animation as a scene the video exporter can render frame by frame. */
export class LogoMotionScene implements VideoScene {
  readonly canvas: HTMLCanvasElement = document.createElement('canvas');
  constructor(private parts: MotionParts, private style: MotionStyle) {}
  renderFrame(t: number, width: number, height: number): HTMLCanvasElement {
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    const ctx = this.canvas.getContext('2d')!;
    drawLogoMotion(ctx, this.parts, this.style, t, width, height);
    return this.canvas;
  }
  resize(): void { /* frames are drawn at the export size */ }
  hasTransparentBackground(): boolean { return false; }
  isPlaying(): boolean { return false; }
  play(): void { /* offline */ }
  pause(): void { /* offline */ }
}

export interface LogoMotionExport {
  style: MotionStyle;
  ground: MotionGround;
  size: MotionSizeId;
  format: VideoFormat;
  tagline?: boolean;
  fps?: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  onWarning?: (message: string) => void;
}

/** Render and encode the animation. */
export async function exportLogoMotion(project: Project, o: LogoMotionExport): Promise<Blob> {
  const parts = await logoMotionParts(project, o.ground, { tagline: o.tagline });
  const size = MOTION_SIZES.find((s) => s.id === o.size) ?? MOTION_SIZES[0];
  // The encoders load only when a video is made.
  const { exportVideo } = await import('./video');
  // The sonic logo under it (MP4 and WebM), timed so its last note lands as the name settles.
  const sonic = project.brand.sonic;
  const audio = sonic && !sonic.silent && o.format !== 'gif' ? await import('../engine/sonicLogo').then((m) => m.renderSonic(project, sonic, MOTION_SECONDS)) : null;
  return exportVideo(new LogoMotionScene(parts, o.style), {
    format: o.format, width: size.w, height: size.h, fps: o.fps ?? (o.format === 'gif' ? 25 : 30), duration: MOTION_SECONDS,
    signal: o.signal, onProgress: o.onProgress, audio, onWarning: o.onWarning,
  });
}

/** Seconds the end card adds after a product film (the crossfade is inside it). */
export const END_CARD_SECONDS = 3.2;
const END_CARD_FADE = 0.45;

/**
 * A film with the logo as its end card: plays `inner` for `mainSeconds`, then crossfades from its
 * last frame into the logo animation. Wraps the 3D scene for ad-ready product videos.
 */
export class EndCardScene implements VideoScene {
  private out = document.createElement('canvas');
  private last: HTMLCanvasElement | null = null;
  constructor(private inner: VideoScene, private card: LogoMotionScene, private mainSeconds: number) {}
  /** The live canvas (so the exporter restores its on-screen size). */
  get canvas(): HTMLCanvasElement { return this.inner.canvas; }
  renderFrame(t: number, width: number, height: number): HTMLCanvasElement {
    if (this.out.width !== width || this.out.height !== height) { this.out.width = width; this.out.height = height; this.last = null; }
    const ctx = this.out.getContext('2d')!;
    if (t < this.mainSeconds) {
      ctx.drawImage(this.inner.renderFrame(t, width, height), 0, 0, width, height);
      return this.out;
    }
    const tc = t - this.mainSeconds;
    if (tc < END_CARD_FADE) {
      if (!this.last) {
        // The film's final pose, kept for the crossfade.
        this.last = document.createElement('canvas');
        this.last.width = width; this.last.height = height;
        this.last.getContext('2d')!.drawImage(this.inner.renderFrame(this.mainSeconds, width, height), 0, 0, width, height);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(this.last, 0, 0);
      ctx.globalAlpha = tc / END_CARD_FADE;
      ctx.drawImage(this.card.renderFrame(tc, width, height), 0, 0);
      ctx.globalAlpha = 1;
      return this.out;
    }
    ctx.drawImage(this.card.renderFrame(tc, width, height), 0, 0);
    return this.out;
  }
  resize(width: number, height: number, pixelRatio?: number): void { this.inner.resize(width, height, pixelRatio); }
  /** The card is opaque, so the film is too. */
  hasTransparentBackground(): boolean { return false; }
  isPlaying(): boolean { return this.inner.isPlaying(); }
  play(): void { this.inner.play(); }
  pause(): void { this.inner.pause(); }
}

export interface EndCard {
  style: MotionStyle;
  ground: MotionGround;
}

/** Wrap a scene with the logo end card (fonts and artwork prepared first). */
export async function withEndCard(project: Project, inner: VideoScene, mainSeconds: number, card: EndCard): Promise<EndCardScene> {
  const parts = await logoMotionParts(project, card.ground, { tagline: true });
  return new EndCardScene(inner, new LogoMotionScene(parts, card.style), mainSeconds);
}
