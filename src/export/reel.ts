/**
 * The brand film: clips cut together into one video for reels, stories, ads and presentations.
 * The logo sting, title cards, 3D product films, animated social posts, photos and uploaded
 * videos, each with a transition in and an optional caption, over an optional soundtrack.
 *
 * ReelScene is a VideoScene, so the video exporter renders it frame by frame (MP4, WebM, GIF).
 * Each clip has a source that draws its frame at the film's size. prepare(t) gets the clip at t
 * ready first: the 3D studio puts the clip's product on set, a video seeks to the frame. A
 * transition blends the clip with the last frame of the clip before (kept when the cut is reached),
 * so one 3D studio serves every product clip, one at a time.
 */
import type { Product, Project, Reel, ReelClip, ReelClipKind, ReelFill, ReelFrame, ReelMove, ReelTransition } from '../model/types';
import type { VideoScene } from './video';
import type { OffscreenStudio } from '../three/offscreen';
import type { AnimationMode } from '../three/types';
import { drawLogoMotion, logoMotionParts, type MotionGround, type MotionParts, type MotionStyle } from './logoMotion';
import { drawPostMotion, postMotionParts, type PostParts } from './postMotion';
import { brandColors, onColor } from '../engine/generators/logo';
import { cssFamily, ensureProjectFonts } from '../engine/fonts';
import { mediaBlob, mediaEvent, mediaUrl } from '../engine/media';
import { getTemplate } from '../products';
import { ANIMATIONS } from '../three/animation';

/* -------------------------------------------------------------------------- */
/* What a film is made of                                                      */
/* -------------------------------------------------------------------------- */

export const REEL_FRAMES: { id: ReelFrame; label: string; ratio: string; hint: string; w: number; h: number }[] = [
  { id: 'story', label: 'Vertical', ratio: '9:16', hint: 'Reels, Stories, TikTok and Shorts', w: 1080, h: 1920 },
  { id: 'portrait', label: 'Portrait', ratio: '4:5', hint: 'Instagram and Facebook feeds', w: 1080, h: 1350 },
  { id: 'square', label: 'Square', ratio: '1:1', hint: 'Feeds and LinkedIn', w: 1080, h: 1080 },
  { id: 'landscape', label: 'Landscape', ratio: '16:9', hint: 'YouTube, websites and presentations', w: 1920, h: 1080 },
];

export const reelFrame = (r: Reel) => REEL_FRAMES.find((f) => f.id === r.frame) ?? REEL_FRAMES[0];

export const TRANSITIONS: { id: ReelTransition; label: string; hint: string }[] = [
  { id: 'cut', label: 'Cut', hint: 'Straight in' },
  { id: 'fade', label: 'Fade', hint: 'A crossfade from the clip before' },
  { id: 'slide', label: 'Slide', hint: 'Pushes the clip before off to the left' },
  { id: 'zoom', label: 'Zoom', hint: 'The clip before grows and fades as this one settles' },
  { id: 'wipe', label: 'Wipe', hint: 'A band of the brand colour sweeps across' },
];

export const MOVES: { id: ReelMove; label: string }[] = [
  { id: 'in', label: 'Push in' },
  { id: 'out', label: 'Pull out' },
  { id: 'left', label: 'Pan left' },
  { id: 'right', label: 'Pan right' },
  { id: 'none', label: 'Still' },
];

export const FILLS: { id: ReelFill; label: string }[] = [
  { id: 'primary', label: 'Primary' },
  { id: 'secondary', label: 'Secondary' },
  { id: 'accent', label: 'Accent' },
  { id: 'neutral', label: 'Dark' },
  { id: 'background', label: 'Light' },
];

export const CLIP_KINDS: { id: ReelClipKind; label: string; seconds: number; hint: string }[] = [
  { id: 'logo', label: 'Logo sting', seconds: 4, hint: 'The logo animation' },
  { id: 'title', label: 'Title card', seconds: 3, hint: 'A line of type on a brand colour' },
  { id: 'product', label: '3D product', seconds: 6, hint: 'A product film from the 3D studio' },
  { id: 'post', label: 'Social post', seconds: 5, hint: 'A post, animated' },
  { id: 'image', label: 'Photo', seconds: 3.5, hint: 'A picture with a slow camera move' },
  { id: 'video', label: 'Video', seconds: 5, hint: 'Your own footage' },
];

/** The 3D animations a product clip can use (the template's own first). */
export function clipAnimations(p: Product | undefined): { id: AnimationMode; label: string }[] {
  const generic = ['hero', 'turntable', 'reveal', 'float'];
  const own = p ? getTemplate(p.template)?.animations ?? [] : [];
  const drink = p && (p.template === 'can' || p.template === 'bottle');
  const ids = [...new Set([...generic, ...own, ...(drink ? ['pour', 'fizz'] : [])])];
  return ids.map((id) => ANIMATIONS.find((a) => a.id === id)).filter((a): a is (typeof ANIMATIONS)[number] => !!a).map((a) => ({ id: a.id, label: a.label }));
}

export const reelSeconds = (r: Reel) => r.clips.reduce((s, c) => s + c.seconds, 0);

/** The clip on screen at t and the time inside it (the last clip holds at the end). */
export function clipAt(r: Reel, t: number): { i: number; lt: number } {
  let start = 0;
  for (let i = 0; i < r.clips.length; i++) {
    const d = r.clips[i].seconds;
    if (t < start + d || i === r.clips.length - 1) return { i, lt: Math.max(0, Math.min(d, t - start)) };
    start += d;
  }
  return { i: -1, lt: 0 };
}

/** Where each clip starts (s). */
export const clipStarts = (r: Reel) => r.clips.reduce<number[]>((a, c, i) => (a.push(i ? a[i - 1] + r.clips[i - 1].seconds : 0), a), []);

/** Seconds of the transition into clip i (none for the first clip or a cut). */
export function transitionSeconds(r: Reel, i: number): number {
  if (i <= 0 || i >= r.clips.length) return 0;
  const c = r.clips[i];
  if (c.transition === 'cut') return 0;
  return Math.min(0.6, c.seconds * 0.35, r.clips[i - 1].seconds * 0.35);
}

/** What a clip shows, in a few words (the timeline and the inspector). */
export function clipLabel(project: Project, c: ReelClip): string {
  switch (c.kind) {
    case 'logo': return 'Logo sting';
    case 'title': return c.title?.trim() || 'Title card';
    case 'product': case 'post': return project.products.find((p) => p.id === c.productId)?.name ?? 'Missing product';
    case 'image': return project.assets[c.assetId ?? '']?.name ?? 'Missing photo';
    case 'video': return project.media?.find((m) => m.id === c.mediaId)?.name ?? 'Missing video';
  }
}

/** What's missing for a clip to render (a deleted product, photo or video), or null. */
export function clipProblem(project: Project, c: ReelClip): string | null {
  if ((c.kind === 'product' || c.kind === 'post') && !project.products.some((p) => p.id === c.productId)) return 'Pick a product';
  if (c.kind === 'image' && !project.assets[c.assetId ?? '']) return 'Pick a photo';
  if (c.kind === 'video' && !project.media?.some((m) => m.id === c.mediaId)) return 'Upload a video';
  return null;
}

/* -------------------------------------------------------------------------- */
/* Drawing helpers                                                             */
/* -------------------------------------------------------------------------- */

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function fit(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c.getContext('2d')!;
}

/** Draw a picture to cover w × h, with a slow camera move at progress k (0–1). */
function cover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number, move: ReelMove, k: number) {
  const base = Math.max(w / sw, h / sh);
  const e = ease(k) * 0.65 + k * 0.35;
  let z = 1, px = 0;
  if (move === 'in') z = 1 + 0.12 * e;
  else if (move === 'out') z = 1.12 - 0.12 * e;
  else if (move === 'left' || move === 'right') { z = 1.12; px = (move === 'left' ? 1 : -1) * (e - 0.5); }
  const dw = sw * base * z, dh = sh * base * z;
  const slack = dw - w;
  ctx.drawImage(src, (w - dw) / 2 + px * slack, (h - dh) / 2, dw, dh);
}

/**
 * A picture of another shape shown whole: over a soft, darkened blur of itself filling the frame,
 * with a shadow (the camera move plays on the picture).
 */
function floatOver(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number, move: ReelMove = 'none', k = 0, inset = 1) {
  ctx.save();
  ctx.filter = `blur(${Math.round(Math.min(w, h) * 0.035)}px) saturate(1.1)`;
  cover(ctx, src, sw, sh, w, h, 'none', 0);
  ctx.filter = 'none';
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w / sw, h / sh) * inset;
  const dw = sw * scale, dh = sh * scale, dx = (w - dw) / 2, dy = (h - dh) / 2;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = Math.min(w, h) * 0.04;
  ctx.shadowOffsetY = Math.min(w, h) * 0.012;
  ctx.fillStyle = '#000';
  ctx.fillRect(dx, dy, dw, dh);
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  // The move happens inside the picture's own frame.
  ctx.translate(dx, dy);
  cover(ctx, src, sw, sh, dw, dh, move, k);
  ctx.restore();
}

/** A neutral frame naming what's missing, so the film still renders. */
function missing(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  ctx.fillStyle = '#26252b';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#9c9aa6';
  ctx.font = `500 ${Math.round(Math.min(w, h) * 0.04)}px "BRS Inter", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
}

/** Lines of text that fit `max` wide at the current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Clip sources                                                                */
/* -------------------------------------------------------------------------- */

interface Source {
  /** The film the source draws for (rebound when an edited film keeps the clip). */
  s: Shared;
  /** Load what the clip needs once (fonts, pictures, the video file). */
  load(): Promise<void>;
  /** Get ready to draw lt (put the product on set, seek the video). */
  prepare(lt: number, w: number, h: number): Promise<void>;
  /** Draw the clip at lt over the whole w × h. */
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number): void;
  /** The film moved to another clip. */
  leave?(): void;
  dispose?(): void;
}

/**
 * The 3D studio product clips share, and what it has on set. A film owns one; the Film view's
 * preview keeps one across edits so the studio isn't rebuilt each time a clip changes.
 */
export class Stage {
  /** The product on set (its object: edited artwork is a new object) and the animation key. */
  product: Product | null = null;
  key: string | null = null;
  studio: OffscreenStudio | null = null;
  private p: Promise<OffscreenStudio> | null = null;
  private closed = false;
  private queue: Promise<unknown> = Promise.resolve();
  /** Run set changes one at a time (an old and a new preview never load products at once). */
  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => undefined);
    return next;
  }
  get(): Promise<OffscreenStudio> {
    if (!this.p) {
      this.p = import('../three/offscreen').then(async ({ OffscreenStudio }) => {
        const st = await OffscreenStudio.create();
        if (this.closed) { st.dispose(); throw new DOMException('The film was closed.', 'AbortError'); }
        st.scene.beginExport();
        this.studio = st;
        return st;
      });
      this.p.catch(() => { this.p = null; });
    }
    return this.p;
  }
  /** Take the 3D settings again (lighting, backdrop) and reload what's on set. */
  async refresh(): Promise<void> {
    if (!this.studio) return;
    await this.studio.applySettings();
    this.product = null; this.key = null;
  }
  dispose(): void {
    this.closed = true;
    void this.p?.then((st) => { st.scene.endExport(); st.dispose(); }).catch(() => undefined);
    this.p = null; this.studio = null; this.product = null; this.key = null;
  }
}

interface Shared {
  project: Project;
  live: boolean;
  colors: ReturnType<typeof brandColors>;
  stage: Stage;
}

class LogoSource implements Source {
  private parts: MotionParts | null = null;
  constructor(public s: Shared, private c: ReelClip) {}
  async load() { this.parts = await logoMotionParts(this.s.project, (this.c.ground as MotionGround) || 'primary', { tagline: true }); }
  async prepare() { /* 2D */ }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    if (!this.parts) return missing(ctx, w, h, 'Logo');
    drawLogoMotion(ctx, this.parts, (this.c.style as MotionStyle) || 'rise', lt, w, h);
  }
}

class TitleSource implements Source {
  constructor(public s: Shared, private c: ReelClip) {}
  async load() { /* fonts are loaded for the whole film */ }
  async prepare() { /* 2D */ }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    const kit = this.s.project.brand;
    const ground = this.s.colors[this.c.fill ?? 'primary'] ?? this.s.colors.primary;
    const ink = onColor(ground);
    ctx.save();
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    const u = Math.min(w, h);
    const title = (this.c.title ?? '').trim() || kit.tagline || kit.name;
    const sub = (this.c.subtitle ?? '').trim();
    const maxW = w * 0.82;
    let size = u * 0.12;
    let lines: string[] = [];
    const head = cssFamily(kit.fonts.headline);
    for (let n = 0; n < 12; n++) {
      ctx.font = `700 ${size}px ${head}`;
      lines = wrap(ctx, title, maxW);
      if (lines.length <= 4 && lines.every((l) => ctx.measureText(l).width <= maxW)) break;
      size *= 0.88;
    }
    const lead = size * 1.08;
    const subSize = Math.max(u * 0.028, size * 0.3);
    const blockH = lines.length * lead + (sub ? subSize * 2.6 : 0);
    let y = h / 2 - blockH / 2 + size * 0.82;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    lines.forEach((l, i) => {
      const k = easeOut((lt - 0.1 - i * 0.12) / 0.7);
      ctx.globalAlpha = k;
      ctx.font = `700 ${size}px ${head}`;
      ctx.fillText(l, w / 2, y + (1 - k) * size * 0.45);
      y += lead;
    });
    if (sub) {
      const k = easeOut((lt - 0.35 - lines.length * 0.12) / 0.7);
      ctx.globalAlpha = k * 0.86;
      ctx.font = `600 ${subSize}px ${cssFamily(kit.fonts.body)}`;
      try { (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${subSize * 0.16}px`; } catch { /* older browsers */ }
      ctx.fillText(sub.toUpperCase(), w / 2, y + subSize * 1.1 + (1 - k) * subSize);
    }
    ctx.restore();
  }
}

class ProductSource implements Source {
  constructor(public s: Shared, private c: ReelClip, private p: Product | undefined) {}
  async load() { /* the product goes on set when its clip comes up */ }
  private key() { return `${this.p?.id}|${this.c.mode}|${this.c.seconds}`; }
  async prepare(_lt: number, w: number, h: number) {
    const p = this.p;
    if (!p) return;
    const stage = this.s.stage;
    if (stage.product === p && stage.key === this.key()) return;
    const st = await stage.get();
    await stage.run(async () => {
      if (stage.product === p && stage.key === this.key()) return;
      if (stage.product !== p) {
        stage.product = null;
        stage.key = null;
        await st.show(this.s.project, [p], { maxPx: Math.min(3200, Math.max(w, h) * (this.s.live ? 1.2 : 1.6)) });
        stage.product = p;
      }
      const mode = (clipAnimations(p).some((a) => a.id === this.c.mode) ? this.c.mode : 'hero') as AnimationMode;
      st.scene.setAnimation(mode, { loop: false, duration: this.c.seconds });
      stage.key = this.key();
    });
  }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    const stage = this.s.stage;
    const st = stage.studio;
    if (!this.p) return missing(ctx, w, h, 'Pick a product');
    if (!st || stage.product !== this.p || stage.key !== this.key()) return missing(ctx, w, h, 'Setting up the 3D studio…');
    // A caption sits a little below the middle: the product moves up to leave it room.
    const lift = this.c.caption?.trim() ? (w < h ? 0.15 : 0.06) : 0;
    ctx.drawImage(st.scene.renderFrame(lt, w, h, lift), 0, 0, w, h);
  }
}

class PostSource implements Source {
  private parts: PostParts | null = null;
  private post = document.createElement('canvas');
  constructor(public s: Shared, private c: ReelClip, private p: Product | undefined) {}
  async load() { if (this.p) this.parts = await postMotionParts(this.s.project, this.p); }
  async prepare() { /* 2D */ }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    const parts = this.parts;
    if (!parts) return missing(ctx, w, h, 'Pick a post');
    const scale = Math.min(w / parts.W, h / parts.H);
    const pw = Math.max(2, Math.round(parts.W * scale)), ph = Math.max(2, Math.round(parts.H * scale));
    const pc = fit(this.post, pw, ph);
    drawPostMotion(pc, parts, { style: (this.c.style as MotionStyle) || 'rise', seconds: Math.max(1, this.c.seconds - 0.5), ending: 'hold' }, lt, pw, ph);
    // The same shape as the film: edge to edge. Otherwise the post floats over a blurred copy of itself.
    if (Math.abs(pw - w) <= 2 && Math.abs(ph - h) <= 2) { ctx.drawImage(this.post, 0, 0, w, h); return; }
    floatOver(ctx, this.post, pw, ph, w, h, 'none', 0, 0.9);
  }
}

class ImageSource implements Source {
  private img: HTMLImageElement | null = null;
  constructor(public s: Shared, private c: ReelClip) {}
  async load() {
    const a = this.s.project.assets[this.c.assetId ?? ''];
    if (!a) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = a.src;
    await img.decode().catch(() => undefined);
    if (img.naturalWidth) this.img = img;
  }
  async prepare() { /* loaded */ }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    if (!this.img) return missing(ctx, w, h, 'Pick a photo');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const iw = this.img.naturalWidth, ih = this.img.naturalHeight;
    if (this.c.fit === 'fit') floatOver(ctx, this.img, iw, ih, w, h, this.c.move ?? 'in', lt / this.c.seconds, 0.92);
    else cover(ctx, this.img, iw, ih, w, h, this.c.move ?? 'in', lt / this.c.seconds);
  }
}

class VideoSource implements Source {
  private v: HTMLVideoElement | null = null;
  private error: string | null = null;
  constructor(public s: Shared, private c: ReelClip) {}
  async load() {
    const url = this.c.mediaId ? await mediaUrl(this.c.mediaId) : null;
    if (!url) { this.error = this.c.mediaId ? 'Video not in this browser: upload it again' : 'Upload a video'; return; }
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    const ready = mediaEvent(v, 'loadeddata', 15000);
    v.src = url;
    try { await ready; this.v = v; } catch (e) { this.error = `The video can’t be played: ${(e as Error).message}`; }
  }
  private target(lt: number) {
    const v = this.v!;
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    return Math.max(0, Math.min(Math.max(0, d - 0.04), (this.c.start ?? 0) + lt));
  }
  async prepare(lt: number) {
    const v = this.v;
    if (!v) return;
    const t = this.target(lt);
    if (this.s.live) {
      // Preview: let the video play, nudging it back in step when it drifts.
      if (v.paused) { v.currentTime = t; void v.play().catch(() => undefined); }
      else if (Math.abs(v.currentTime - t) > 0.35) v.currentTime = t;
      return;
    }
    // Export: the exact frame.
    if (Math.abs(v.currentTime - t) < 0.004 && v.readyState >= 2) return;
    const seeked = mediaEvent(v, 'seeked', 6000);
    v.currentTime = t;
    await seeked.catch(() => undefined);
  }
  draw(ctx: CanvasRenderingContext2D, lt: number, w: number, h: number) {
    const v = this.v;
    if (!v) return missing(ctx, w, h, this.error ?? 'Video');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (v.readyState < 2) return;
    if (this.c.fit === 'fit') floatOver(ctx, v, v.videoWidth, v.videoHeight, w, h, this.c.move ?? 'none', lt / this.c.seconds, 0.94);
    else cover(ctx, v, v.videoWidth, v.videoHeight, w, h, this.c.move ?? 'none', lt / this.c.seconds);
  }
  leave() { this.v?.pause(); }
  dispose() { if (this.v) { this.v.pause(); this.v.removeAttribute('src'); this.v.load(); } }
}

/* -------------------------------------------------------------------------- */
/* The film                                                                    */
/* -------------------------------------------------------------------------- */

/** Blend the last frame of the clip before (a) into this clip (b) at progress k. */
function transition(ctx: CanvasRenderingContext2D, kind: ReelTransition, a: HTMLCanvasElement, b: HTMLCanvasElement, k: number, w: number, h: number, band: string) {
  const e = ease(k);
  ctx.save();
  switch (kind) {
    case 'slide':
      ctx.drawImage(a, -e * w, 0, w, h);
      ctx.drawImage(b, (1 - e) * w, 0, w, h);
      break;
    case 'zoom': {
      const za = 1 + 0.18 * e, zb = 1.08 - 0.08 * e;
      ctx.drawImage(a, (w - w * za) / 2, (h - h * za) / 2, w * za, h * za);
      ctx.globalAlpha = e;
      ctx.drawImage(b, (w - w * zb) / 2, (h - h * zb) / 2, w * zb, h * zb);
      break;
    }
    case 'wipe': {
      // A band sweeps in from the left over the old clip, then off to the right over the new one.
      const lead = Math.min(1, e * 2), trail = Math.max(0, e * 2 - 1);
      ctx.drawImage(e < 0.5 ? a : b, 0, 0, w, h);
      ctx.fillStyle = band;
      const x0 = ease(trail) * w, x1 = ease(lead) * w;
      if (x1 > x0) ctx.fillRect(x0, 0, x1 - x0, h);
      break;
    }
    default:
      ctx.drawImage(a, 0, 0, w, h);
      ctx.globalAlpha = e;
      ctx.drawImage(b, 0, 0, w, h);
  }
  ctx.restore();
}

export interface ReelSceneOptions {
  /** Preview: videos play rather than seek frame by frame; smaller 3D textures. */
  live?: boolean;
  /** A 3D stage to use (kept when the film is disposed); otherwise the film has its own. */
  stage?: Stage;
}

export class ReelScene implements VideoScene {
  readonly canvas: HTMLCanvasElement = document.createElement('canvas');
  private sources: Source[] = [];
  /** Sources handed on to the film that replaced this one (not disposed with it). */
  private given = new Set<Source>();
  private layer = document.createElement('canvas');
  private lastFrames = new Map<number, HTMLCanvasElement>();
  private lastSize = '';
  private current = -1;
  private shared: Shared;
  private ownStage: boolean;
  private disposed = false;

  private constructor(readonly project: Project, readonly reel: Reel, o: ReelSceneOptions) {
    this.ownStage = !o.stage;
    this.shared = { project, live: !!o.live, colors: brandColors(project.brand), stage: o.stage ?? new Stage() };
  }

  /**
   * A film ready to render: fonts, posts, pictures and videos loaded. With `prev` (the film before
   * an edit, same brand and stage), clips that didn't change keep their loaded sources.
   */
  static async create(project: Project, reel: Reel, o: ReelSceneOptions = {}, prev?: ReelScene | null): Promise<ReelScene> {
    const scene = new ReelScene(project, reel, o);
    await ensureProjectFonts(project);
    const byId = (id?: string) => project.products.find((p) => p.id === id);
    const pool = new Map<ReelClip, Source>();
    if (prev && !prev.disposed && prev.project.brand === project.brand && prev.shared.stage === scene.shared.stage) {
      const before = (id?: string) => prev.project.products.find((p) => p.id === id);
      prev.reel.clips.forEach((c, i) => { if (prev.sources[i] && !prev.given.has(prev.sources[i]) && before(c.productId) === byId(c.productId)) pool.set(c, prev.sources[i]); });
    }
    const fresh: Source[] = [];
    scene.sources = reel.clips.map((c): Source => {
      const kept = pool.get(c);
      if (kept && prev) { pool.delete(c); prev.given.add(kept); kept.s = scene.shared; return kept; }
      const made = ReelScene.source(scene.shared, c, byId(c.productId));
      fresh.push(made);
      return made;
    });
    await Promise.all(fresh.map((s) => s.load().catch(() => undefined)));
    return scene;
  }

  private static source(shared: Shared, c: ReelClip, p: Product | undefined): Source {
    {
      switch (c.kind) {
        case 'logo': return new LogoSource(shared, c);
        case 'title': return new TitleSource(shared, c);
        case 'product': return new ProductSource(shared, c, p);
        case 'post': return new PostSource(shared, c, p);
        case 'image': return new ImageSource(shared, c);
        case 'video': return new VideoSource(shared, c);
      }
    }
  }

  get seconds(): number { return reelSeconds(this.reel); }

  async prepare(t: number, width: number, height: number): Promise<void> {
    if (this.disposed) return;
    const { i, lt } = clipAt(this.reel, t);
    if (i < 0) return;
    const size = `${width}x${height}`;
    if (size !== this.lastSize) { this.lastFrames.clear(); this.lastSize = size; }
    if (i !== this.current) {
      if (this.current >= 0) this.sources[this.current]?.leave?.();
      // The last frame of the clip before, for the transition in (kept before the set changes).
      if (transitionSeconds(this.reel, i) > 0 && !this.lastFrames.has(i - 1)) {
        const prev = this.sources[i - 1];
        const end = Math.max(0, this.reel.clips[i - 1].seconds - 1 / 60);
        const live = this.shared.live;
        this.shared.live = false;
        try {
          await prev.prepare(end, width, height);
          const c = canvas(width, height);
          prev.draw(c.getContext('2d')!, end, width, height);
          this.lastFrames.set(i - 1, c);
        } finally {
          this.shared.live = live;
          prev.leave?.();
        }
      }
      this.current = i;
    }
    await this.sources[i].prepare(lt, width, height);
  }

  renderFrame(t: number, width: number, height: number): HTMLCanvasElement {
    const ctx = fit(this.canvas, width, height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    const { i, lt } = clipAt(this.reel, t);
    if (i < 0) {
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return this.canvas;
    }
    const clip = this.reel.clips[i];
    const lc = fit(this.layer, width, height);
    lc.save();
    lc.setTransform(1, 0, 0, 1, 0, 0);
    try { this.sources[i].draw(lc, lt, width, height); } catch (e) { missing(lc, width, height, (e as Error)?.message ?? 'This clip could not be drawn'); }
    lc.restore();
    const T = transitionSeconds(this.reel, i);
    const before = this.lastFrames.get(i - 1);
    if (T > 0 && lt < T && before) transition(ctx, clip.transition, before, this.layer, lt / T, width, height, this.shared.colors.accent);
    else ctx.drawImage(this.layer, 0, 0);
    if (clip.caption?.trim()) this.caption(ctx, clip, lt, width, height);
    ctx.restore();
    return this.canvas;
  }

  /** The caption: brand type on a pill of the primary colour, above the platforms' own controls. */
  private caption(ctx: CanvasRenderingContext2D, clip: ReelClip, lt: number, w: number, h: number) {
    const kit = this.project.brand;
    const k = Math.min(easeOut((lt - 0.25) / 0.45), easeOut((clip.seconds - lt) / 0.3));
    if (k <= 0) return;
    const u = Math.min(w, h);
    const size = u * (w < h ? 0.052 : 0.046);
    ctx.save();
    ctx.font = `700 ${size}px ${cssFamily(kit.fonts.body)}`;
    const lines = wrap(ctx, clip.caption!.trim(), w * 0.78).slice(0, 3);
    const lead = size * 1.22;
    const padX = size * 0.7, padY = size * 0.5;
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2;
    const bh = lines.length * lead + padY * 2 - (lead - size) ;
    // Vertical films keep clear of the like / comment column and the caption area at the bottom.
    const cy = h * (w < h ? 0.7 : 0.8) + (1 - k) * size * 0.6;
    const x = (w - bw) / 2, y = cy - bh / 2;
    const fill = this.shared.colors.primary;
    ctx.globalAlpha = k;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, Math.min(bh / 2, size * 0.6));
    ctx.fill();
    ctx.fillStyle = onColor(fill);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    lines.forEach((l, n) => ctx.fillText(l, w / 2, y + padY + size * 0.8 + n * lead));
    ctx.restore();
  }

  resize(): void { /* frames are drawn at the export size */ }
  hasTransparentBackground(): boolean { return false; }
  isPlaying(): boolean { return false; }
  play(): void { /* offline */ }
  pause(): void { for (const s of this.sources) s.leave?.(); }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of this.sources) if (!this.given.has(s)) s.dispose?.();
    if (this.ownStage) this.shared.stage.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* Soundtrack                                                                  */
/* -------------------------------------------------------------------------- */

export const AUDIO_RATE = 48000;

/**
 * The soundtrack mixed down for the film: 48 kHz stereo, exactly `seconds` long (looped when
 * shorter), at the film's volume, with a short fade in and a fade out over the last seconds.
 */
export async function reelAudio(reel: Reel, seconds: number): Promise<AudioBuffer | null> {
  if (!reel.music) return null;
  const blob = await mediaBlob(reel.music);
  if (!blob) return null;
  const frames = Math.max(1, Math.ceil(seconds * AUDIO_RATE));
  const off = new OfflineAudioContext(2, frames, AUDIO_RATE);
  const decoded = await off.decodeAudioData(await blob.arrayBuffer());
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.loop = decoded.duration < seconds;
  const gain = off.createGain();
  const vol = Math.min(1, Math.max(0, reel.volume ?? 0.8));
  const fadeOut = Math.min(2, seconds * 0.25);
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(vol, Math.min(0.08, seconds / 4));
  gain.gain.setValueAtTime(vol, Math.max(0.1, seconds - fadeOut));
  gain.gain.linearRampToValueAtTime(0, seconds);
  src.connect(gain).connect(off.destination);
  src.start(0);
  return off.startRendering();
}

/**
 * The film's sound: its music; or, with none, the sonic logo, starting as the last logo sting does.
 */
export async function reelSoundtrack(project: Project, reel: Reel, seconds: number): Promise<AudioBuffer | null> {
  if (reel.music) return reelAudio(reel, seconds);
  const sonic = project.brand.sonic;
  if (!sonic || sonic.silent) return null;
  let i = -1;
  reel.clips.forEach((c, k) => { if (c.kind === 'logo') i = k; });
  if (i < 0) return null;
  const at = clipStarts(reel)[i];
  if (at >= seconds - 0.3) return null;
  const { renderSonic } = await import('../engine/sonicLogo');
  const sound = await renderSonic(project, sonic, Math.min(4.5, seconds - at));
  const frames = Math.max(1, Math.ceil(seconds * AUDIO_RATE));
  const out = new AudioBuffer({ numberOfChannels: 2, length: frames, sampleRate: AUDIO_RATE });
  const from = Math.round(at * AUDIO_RATE);
  for (let c = 0; c < 2; c++) out.getChannelData(c).set(sound.getChannelData(c).subarray(0, frames - from), from);
  return out;
}

/** `<brand>-film-<ratio>.<ext>` */
export const reelFileName = (project: Project, reel: Reel, ext: string) =>
  `${(project.brand.name || project.name || 'brand').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand'}-film-${reelFrame(reel).ratio.replace(':', 'x')}.${ext}`;

/* -------------------------------------------------------------------------- */
/* A first cut                                                                 */
/* -------------------------------------------------------------------------- */

const clipId = () => `cl_${Math.random().toString(36).slice(2, 10)}`;

/** A clip of a kind with its defaults (the caller fills in what it shows). */
export function newClip(kind: ReelClipKind, o: Partial<ReelClip> = {}): ReelClip {
  const base: ReelClip = { id: clipId(), kind, seconds: CLIP_KINDS.find((k) => k.id === kind)!.seconds, transition: 'fade' };
  if (kind === 'logo') Object.assign(base, { style: 'rise', ground: 'primary' });
  if (kind === 'title') Object.assign(base, { fill: 'neutral' });
  if (kind === 'product') Object.assign(base, { mode: 'hero' });
  if (kind === 'post') Object.assign(base, { style: 'rise' });
  if (kind === 'image') Object.assign(base, { move: 'in' });
  if (kind === 'video') Object.assign(base, { move: 'none', start: 0 });
  return { ...base, ...o };
}

/**
 * A brand film from what the project has: the logo sting, the tagline, up to four products in
 * 3D (each with its own move and, as a caption, the name on its pack), up to two mood-board photos and two
 * posts, and the logo again to close. About half a minute.
 */
/** The name a product's own artwork shows (its "Product name" line, as edited), else its name in the project. */
function packName(p: Product): string {
  for (const art of Object.values(p.surfaces)) {
    for (const e of art.elements) if (e.type === 'text' && e.name === 'Product name' && e.text.trim()) return e.text.trim().replace(/\s+/g, ' ');
  }
  return p.name;
}

export function autoReel(project: Project, frame: ReelFrame = 'story'): Reel {
  const kit = project.brand;
  const clips: ReelClip[] = [newClip('logo', { seconds: 3.5, transition: 'cut' })];
  if (kit.tagline?.trim()) clips.push(newClip('title', { title: kit.tagline.trim(), subtitle: kit.name, fill: 'neutral', transition: 'wipe', seconds: 3 }));
  const products = project.products.filter((p) => p.template !== 'social').slice(0, 4);
  const moves: { mode: string; transition: ReelTransition }[] = [
    { mode: 'hero', transition: 'zoom' }, { mode: 'turntable', transition: 'slide' }, { mode: 'reveal', transition: 'fade' }, { mode: 'float', transition: 'slide' },
  ];
  products.forEach((p, i) => {
    const m = moves[i % moves.length];
    const own = clipAnimations(p).map((a) => a.id as string);
    const mode = i === 0 && own.includes('pour') ? 'pour' : own.includes(m.mode) ? m.mode : 'hero';
    clips.push(newClip('product', { productId: p.id, mode, transition: m.transition, seconds: i === 0 ? 6 : 4.5, caption: packName(p) }));
  });
  for (const id of (project.book?.mood?.images ?? []).filter((a) => project.assets[a]).slice(0, 2)) clips.push(newClip('image', { assetId: id, move: clips.length % 2 ? 'in' : 'left', transition: 'fade', seconds: 3 }));
  for (const p of project.products.filter((x) => x.template === 'social').slice(0, 2)) clips.push(newClip('post', { productId: p.id, transition: 'slide', seconds: 4.5 }));
  clips.push(newClip('logo', { style: 'pop', seconds: 3.5, transition: 'fade' }));
  return { frame, clips, music: null, volume: 0.8 };
}
