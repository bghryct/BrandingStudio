/**
 * The deliverables package: one ZIP with the brand kit, built from a plan the Deliver view edits.
 *
 *   <brand>-brand-kit/
 *     01 Logo        every variant × colourway as SVG and PNG, favicon and app icons, avatar, email signature,
 *                    the logo animation, the brand's icon set and illustrations
 *     02 Colour      ASE, GPL, CSV, CSS, SCSS, JSON tokens, Tailwind, swatch sheet
 *     03 Brand book  brand board and mood board (PNG + SVG), the brand book PDF, office templates
 *     04 Print       print-ready PDF per product
 *     05 Artwork     flat artwork per product surface (SVG + PNG)
 *     06 Mockups     3D stills per product: angles, sizes, backdrop or cut-out
 *     07 Video       3D animations per product (MP4, WebM or GIF)
 *     08 Social      social posts (PNG / JPG, 1× and 2×)
 *     09 Website     a one-page website (HTML, CSS, fonts, logo and product shots)
 *     10 Library     the client's own pictures, footage and music, as uploaded
 *     11 Source      the project file (.brand.json)
 *     README.txt     what's where, the colours and typefaces, anything that couldn't be made
 *
 * The plan becomes a list of items (one per product for the per-product parts), each with a file
 * count and a time estimate, so the view can show both before anything runs. Building runs the
 * items in turn: files go into the ZIP as they are made, one item failing doesn't stop the others
 * (it is listed in the README), and the AbortSignal stops the build between and inside items.
 * All 3D work shares one off-screen studio, disposed at the end.
 */
import type { Product, Project } from '../model/types';
import type { VideoFormat, VideoSupport } from './video';
import type { OffscreenStudio } from '../three/offscreen';
import type { AnimationMode } from '../three/types';
import { ZipWriter, ZipLimitError } from '../lib/zip';
import { safeName, projectFileBlob } from '../ui/projectIO';
import { getTemplate, dielineOf } from '../products';
import { ANIMATIONS } from '../three/animation';
import { ensureProjectFonts, getFamily } from '../engine/fonts';
import { siteFileCount, siteProducts } from './website';
import { iconPackCount, writeIconPack } from './iconPack';
import { illustrationPackCount, writeIllustrationPack } from './illustrationPack';
import { writeLogoPack, logoPackCount, LOGO_COLOURWAYS, logoVariantsOf, canvasPng, DEFAULT_LOGO_PNG_SIZES } from './logoPack';
import { paletteAse, paletteCss, paletteScss, paletteTokens, paletteTailwind, paletteTailwindTheme, paletteGpl, paletteCsv, swatchSheet, paletteColors } from './palette';
import { brandColors } from '../engine/generators/logo';
import { ReelScene, reelSoundtrack, reelFileName, reelFrame, reelSeconds } from './reel';
import { mediaBlob } from '../engine/media';

/* -------------------------------------------------------------------------- */
/* Plan                                                                        */
/* -------------------------------------------------------------------------- */

export type GroupId = 'logo' | 'colour' | 'book' | 'print' | 'artwork' | 'mockups' | 'video' | 'social' | 'web' | 'library' | 'source';

export const FOLDERS: Record<GroupId, string> = {
  logo: '01 Logo', colour: '02 Colour', book: '03 Brand book', print: '04 Print', artwork: '05 Artwork',
  mockups: '06 Mockups', video: '07 Video', social: '08 Social', web: '09 Website', library: '10 Library', source: '11 Source',
};
export const GROUP_ORDER: GroupId[] = ['logo', 'colour', 'book', 'print', 'artwork', 'mockups', 'video', 'social', 'web', 'library', 'source'];

/** Explicit choices by product id; products not in it follow the section's default. */
export type Picks = Record<string, boolean>;

export type StillFrame = 'square' | 'portrait' | 'landscape';
export type VideoFrame = 'square' | 'portrait' | 'story' | 'landscape';
export type StillBackground = 'backdrop' | 'transparent' | 'both';
export type BookFormat = 'a4' | 'letter' | 'slides';
export type SocialMotion = 'none' | 'rise' | 'pop' | 'wipe' | 'focus';
export const SOCIAL_MOTIONS: SocialMotion[] = ['none', 'rise', 'pop', 'wipe', 'focus'];

export interface PackagePlan {
  /** `iconSet`, `illustrations`: the brand's icon set and illustrations (missing in plans saved before they existed: on). */
  logo: { on: boolean; svg: boolean; png: boolean; icons: boolean; avatar: boolean; signature?: boolean; motion?: boolean; iconSet?: boolean; illustrations?: boolean };
  colour: { on: boolean; swatches: boolean; code: boolean; sheet: boolean; pattern?: boolean };
  /** Office templates: `slides` (.pptx), `letter` (.docx), `invoice` (.xlsx), and `mood`, the mood board. Missing in plans saved before they existed (on). */
  book: { board: boolean; book: boolean; format: BookFormat; slides?: boolean; letter?: boolean; invoice?: boolean; mood?: boolean; site?: boolean };
  print: { on: boolean; products: Picks };
  artwork: { on: boolean; products: Picks; svg: boolean; png: boolean; dpi: number };
  mockups: { on: boolean; products: Picks; angles: number[]; sizes: number[]; frame: StillFrame; background: StillBackground };
  /** `film`: the brand film cut in the Film view (missing: on, when there is one). */
  video: { on: boolean; products: Picks; modes: Record<string, string>; format: VideoFormat; frames: VideoFrame[]; duration: number; endCard?: boolean; film?: boolean };
  /** `motion`: a motion version of every post in that style (missing or 'none': stills only). */
  social: { on: boolean; products: Picks; png: boolean; jpg: boolean; scales: (1 | 2)[]; motion?: SocialMotion };
  /** A one-page website from the brand (with cut-out 3D shots of the range). */
  web: { on: boolean; shots: boolean };
  /** The client's own files, as uploaded: pictures (Assets), and the footage and music in the Film view. */
  library: { on: boolean; images: boolean; footage: boolean; music: boolean };
  source: { on: boolean };
}

/** What the library holds: uploaded pictures, and uploaded video and audio (not the app's own 3D shots). */
export function libraryOf(project: Project) {
  const media = project.media ?? [];
  return {
    images: Object.values(project.assets ?? {}).filter((a) => a && typeof a.src === 'string' && a.src && !a.generated && !/ · 3D shot$/.test(a.name)),
    footage: media.filter((m) => m.kind === 'video'),
    music: media.filter((m) => m.kind === 'audio'),
  };
}

export const STILL_ANGLES: { value: number; label: string; file: string }[] = [
  { value: 0, label: 'Front', file: 'front' },
  { value: 30, label: '30°', file: '30deg' },
  { value: 45, label: '45°', file: '45deg' },
  { value: 90, label: 'Side 90°', file: 'side' },
  { value: 180, label: 'Back', file: 'back' },
  { value: 330, label: '−30°', file: 'minus-30deg' },
];
export const STILL_SIZES = [1080, 2048, 4096];
export const STILL_FRAMES: { value: StillFrame; label: string; ratio: number }[] = [
  { value: 'square', label: 'Square', ratio: 1 },
  { value: 'portrait', label: 'Portrait 4:5', ratio: 4 / 5 },
  { value: 'landscape', label: 'Landscape 3:2', ratio: 3 / 2 },
];
export const VIDEO_FRAMES: { value: VideoFrame; label: string; w: number; h: number }[] = [
  { value: 'square', label: 'Square', w: 1080, h: 1080 },
  { value: 'portrait', label: 'Portrait 4:5', w: 1080, h: 1350 },
  { value: 'story', label: 'Story 9:16', w: 1080, h: 1920 },
  { value: 'landscape', label: 'Landscape 16:9', w: 1920, h: 1080 },
];
export const VIDEO_DURATIONS = [4, 6, 8, 12];
export const ARTWORK_DPI = [150, 300, 600];

export const isSocial = (p: Product) => p.template === 'social';

/** The default rule of each per-product section. */
const DEFAULT_PICK: Record<'print' | 'artwork' | 'mockups' | 'video' | 'social', (p: Product, i: number, all: Product[]) => boolean> = {
  print: (p) => !isSocial(p),
  artwork: (p) => !isSocial(p),
  mockups: (p) => !isSocial(p),
  video: (p, _i, all) => !isSocial(p) && all.filter((x) => !isSocial(x))[0]?.id === p.id,
  social: (p) => isSocial(p),
};

/** Whether a product is chosen in a section. */
export function picked(plan: PackagePlan, section: keyof typeof DEFAULT_PICK, project: Project, p: Product): boolean {
  const v = plan[section].products[p.id];
  if (typeof v === 'boolean') return v;
  const i = project.products.indexOf(p);
  return DEFAULT_PICK[section](p, i, project.products);
}

export const pickedProducts = (plan: PackagePlan, section: keyof typeof DEFAULT_PICK, project: Project) =>
  project.products.filter((p) => picked(plan, section, project, p));

/** Animations a product offers in the package (its own first, then turntable and hero orbit). */
export function animationChoices(p: Product): { id: AnimationMode; label: string }[] {
  const own = getTemplate(p.template).animations;
  const ids = [...own, 'turntable', 'hero'].filter((v, i, a) => a.indexOf(v) === i);
  return ids.map((id) => ANIMATIONS.find((a) => a.id === id)).filter((a): a is (typeof ANIMATIONS)[number] => !!a).map((a) => ({ id: a.id, label: a.label }));
}

export function animationOf(plan: PackagePlan, p: Product): AnimationMode {
  const choices = animationChoices(p);
  const want = plan.video.modes[p.id];
  return (choices.find((c) => c.id === want) ?? choices[0] ?? { id: 'turntable' as AnimationMode }).id;
}

/* -------------------------------------------------------------------------- */
/* Presets                                                                     */
/* -------------------------------------------------------------------------- */

export type PresetId = 'everything' | 'print' | 'social' | 'web' | 'presentation';

export const PRESETS: { id: PresetId; label: string; description: string }[] = [
  { id: 'everything', label: 'Everything', description: 'The whole kit: logos, colour, books, print, artwork, 3D stills and video, social, your own photos and footage, source.' },
  { id: 'print', label: 'Print kit', description: 'For printers and packaging suppliers: print-ready PDFs, flat artwork, vector logos, CMYK and spot swatches, letter and invoice templates.' },
  { id: 'social', label: 'Social kit', description: 'For social media: posts, an avatar, square and story videos, product shots.' },
  { id: 'web', label: 'Web kit', description: 'For developers: SVG logos, favicon and app icons, CSS, SCSS, tokens, Tailwind, cut-out product shots.' },
  { id: 'presentation', label: 'Presentation', description: 'For pitches: slide and letter templates, brand board, brand book, large 3D renders and a hero film.' },
];

const all = (project: Project, rule: (p: Product) => boolean): Picks => Object.fromEntries(project.products.map((p) => [p.id, rule(p)]));
const physical = (p: Product) => !isSocial(p);

export function presetPlan(id: PresetId, project: Project, support?: VideoSupport | null): PackagePlan {
  const mp4 = support ? (support.mp4 ? 'mp4' : support.webm ? 'webm' : 'gif') : 'mp4';
  const base: PackagePlan = {
    logo: { on: true, svg: true, png: true, icons: true, avatar: true, signature: true, motion: true },
    colour: { on: true, swatches: true, code: true, sheet: true, pattern: true },
    book: { board: true, book: true, format: 'a4', slides: true, letter: true, invoice: true, site: true },
    print: { on: true, products: all(project, physical) },
    artwork: { on: true, products: all(project, physical), svg: true, png: true, dpi: 300 },
    mockups: { on: true, products: all(project, physical), angles: [0, 30, 90, 180], sizes: [2048], frame: 'square', background: 'both' },
    video: { on: true, products: all(project, physical), modes: {}, format: mp4, frames: ['square'], duration: 6 },
    social: { on: true, products: all(project, isSocial), png: true, jpg: false, scales: [1, 2], motion: 'rise' },
    web: { on: true, shots: true },
    library: { on: true, images: true, footage: true, music: true },
    source: { on: true },
  };
  const hasSocial = project.products.some(isSocial);
  switch (id) {
    case 'everything':
      base.social.on = hasSocial;
      return base;
    case 'print':
      return {
        ...base,
        logo: { on: true, svg: true, png: true, icons: false, avatar: false, illustrations: false },
        colour: { on: true, swatches: true, code: false, sheet: true, pattern: true },
        book: { board: false, book: true, format: 'a4', slides: false, letter: true, invoice: true, mood: false, site: false },
        mockups: { ...base.mockups, on: false },
        video: { ...base.video, on: false },
        social: { ...base.social, on: false },
        web: { ...base.web, on: false },
        library: { on: true, images: true, footage: false, music: false },
      };
    case 'social':
      return {
        ...base,
        logo: { on: true, svg: true, png: true, icons: false, avatar: true, signature: true, motion: true, iconSet: false },
        colour: { on: true, swatches: true, code: false, sheet: true, pattern: true },
        book: { board: false, book: false, format: 'a4', slides: false, letter: false, invoice: false, mood: false, site: false },
        print: { ...base.print, on: false },
        artwork: { ...base.artwork, on: false },
        mockups: { ...base.mockups, angles: [0, 30], sizes: [1080, 2048], frame: 'portrait', background: 'backdrop' },
        video: { ...base.video, frames: ['square', 'story'], duration: 6 },
        social: { ...base.social, on: hasSocial, png: true, jpg: true, scales: [1, 2], motion: 'rise' },
        web: { ...base.web, on: false },
        library: { on: true, images: true, footage: true, music: true },
        source: { on: false },
      };
    case 'web':
      return {
        ...base,
        logo: { on: true, svg: true, png: true, icons: true, avatar: true, signature: true },
        colour: { on: true, swatches: false, code: true, sheet: true, pattern: true },
        book: { board: false, book: false, format: 'a4', slides: false, letter: false, invoice: false, mood: false, site: true },
        print: { ...base.print, on: false },
        artwork: { ...base.artwork, on: false },
        mockups: { ...base.mockups, angles: [0, 30], sizes: [2048], frame: 'square', background: 'transparent' },
        video: { ...base.video, on: false, format: support?.webm ? 'webm' : mp4, frames: ['landscape'] },
        social: { ...base.social, on: hasSocial, png: true, jpg: false, scales: [1, 2], motion: 'none' },
        library: { on: true, images: true, footage: true, music: false },
        source: { on: false },
      };
    case 'presentation':
      return {
        ...base,
        logo: { on: true, svg: true, png: true, icons: false, avatar: false, motion: true, iconSet: false },
        colour: { on: true, swatches: false, code: false, sheet: true },
        book: { board: true, book: true, format: 'slides', slides: true, letter: true, invoice: false, site: true },
        print: { ...base.print, on: false },
        artwork: { ...base.artwork, on: false },
        mockups: { ...base.mockups, angles: [0, 30, 180], sizes: [4096], frame: 'landscape', background: 'backdrop' },
        video: { ...base.video, modes: Object.fromEntries(project.products.map((p) => [p.id, 'hero'])), frames: ['landscape'], duration: 8 },
        social: { ...base.social, on: false },
        web: { ...base.web, on: false },
        library: { on: true, images: true, footage: true, music: true },
        source: { on: false },
      };
  }
}

/** The plan in a form two plans can be compared by (picks resolved against the project). */
export function planSignature(plan: PackagePlan, project: Project): string {
  const res = (s: keyof typeof DEFAULT_PICK) => project.products.filter((p) => picked(plan, s, project, p)).map((p) => p.id);
  const modes = project.products.map((p) => animationOf(plan, p));
  const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
  return JSON.stringify({
    logo: plan.logo, colour: plan.colour, book: plan.book, source: plan.source, web: plan.web, library: plan.library,
    print: plan.print.on && res('print'),
    artwork: plan.artwork.on && { p: res('artwork'), s: plan.artwork.svg, n: plan.artwork.png, d: plan.artwork.dpi },
    mockups: plan.mockups.on && { p: res('mockups'), a: sorted(plan.mockups.angles), s: sorted(plan.mockups.sizes), f: plan.mockups.frame, b: plan.mockups.background },
    video: plan.video.on && { p: res('video'), m: modes, f: plan.video.format, r: [...plan.video.frames].sort(), d: plan.video.duration, e: !!plan.video.endCard, fl: plan.video.film !== false && !!project.reel?.clips.length },
    social: plan.social.on && { p: res('social'), png: plan.social.png, jpg: plan.social.jpg, s: [...plan.social.scales].sort(), m: plan.social.motion ?? 'none' },
  });
}

/** A stored plan merged over a fresh one (new fields get their defaults; unknown products drop out). */
export function mergePlan(stored: unknown, project: Project, support?: VideoSupport | null): PackagePlan {
  const base = presetPlan('everything', project, support);
  if (!stored || typeof stored !== 'object') return base;
  const s = stored as Partial<PackagePlan>;
  const out = { ...base } as PackagePlan;
  for (const k of Object.keys(base) as (keyof PackagePlan)[]) {
    const v = s[k];
    if (v && typeof v === 'object') (out as unknown as Record<string, unknown>)[k] = { ...(base[k] as object), ...(v as object) };
  }
  const ids = new Set(project.products.map((p) => p.id));
  for (const k of ['print', 'artwork', 'mockups', 'video', 'social'] as const) {
    const picks = out[k].products && typeof out[k].products === 'object' ? out[k].products : {};
    out[k] = { ...out[k], products: Object.fromEntries(Object.entries(picks).filter(([id, v]) => ids.has(id) && typeof v === 'boolean')) } as never;
  }
  const arr = <T,>(v: unknown, ok: (x: unknown) => boolean, d: T[]): T[] => (Array.isArray(v) ? (v.filter(ok) as T[]) : d);
  out.mockups.angles = arr(out.mockups.angles, (x) => STILL_ANGLES.some((a) => a.value === x), base.mockups.angles);
  out.mockups.sizes = arr(out.mockups.sizes, (x) => STILL_SIZES.includes(x as number), base.mockups.sizes);
  out.video.frames = arr(out.video.frames, (x) => VIDEO_FRAMES.some((f) => f.value === x), base.video.frames);
  out.social.scales = arr(out.social.scales, (x) => x === 1 || x === 2, base.social.scales);
  if (!STILL_FRAMES.some((f) => f.value === out.mockups.frame)) out.mockups.frame = base.mockups.frame;
  if (!['backdrop', 'transparent', 'both'].includes(out.mockups.background)) out.mockups.background = base.mockups.background;
  if (!['mp4', 'webm', 'gif'].includes(out.video.format)) out.video.format = base.video.format;
  if (!VIDEO_DURATIONS.includes(out.video.duration)) out.video.duration = base.video.duration;
  if (!ARTWORK_DPI.includes(out.artwork.dpi)) out.artwork.dpi = base.artwork.dpi;
  if (!SOCIAL_MOTIONS.includes(out.social.motion ?? 'none')) out.social.motion = base.social.motion;
  if (!out.video.modes || typeof out.video.modes !== 'object') out.video.modes = {};
  return out;
}

/* -------------------------------------------------------------------------- */
/* Items                                                                       */
/* -------------------------------------------------------------------------- */

export interface ItemContext {
  project: Project;
  signal: AbortSignal;
  /** Add a file, path relative to the item's group folder. */
  add(path: string, data: Blob | Uint8Array | string): Promise<void>;
  progress(fraction: number, label?: string): void;
  /** Something in the item didn't work, but the rest did. */
  warn(message: string): void;
  /** The shared off-screen 3D studio (made on first use). */
  studio(): Promise<OffscreenStudio>;
  /** Front stills by product id (for the brand book's applications pages). */
  mockups: Map<string, HTMLCanvasElement>;
}

export interface PackageItem {
  id: string;
  group: GroupId;
  label: string;
  detail: string;
  /** Files it writes (estimate when the item can't know in advance). */
  files: number;
  /** Seconds of 3D and video rendering (0 for quick items). */
  seconds: number;
  /** 3D work (shown in the time estimate). */
  heavy: boolean;
  /** Rough weight for the overall progress bar. */
  weight: number;
  productId?: string;
  run(ctx: ItemContext): Promise<void>;
}

/** Labels for products, unique (folder names), keeping the user's wording. */
export function productLabels(project: Project): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Map<string, number>();
  for (const p of project.products) {
    const base = folderName(p.name || getTemplate(p.template).name);
    const k = base.toLowerCase();
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    out.set(p.id, n > 1 ? `${base} ${n}` : base);
  }
  return out;
}

/** A name that is safe as a folder on Windows, macOS and Linux. */
function folderName(s: string): string {
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80) || 'Product';
}

const notAvailable = (e: unknown) => /not available yet/i.test((e as Error)?.message ?? '');
const aborted = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException('Cancelled', 'AbortError'); };
const bytes = (u: Uint8Array) => new Blob([u.slice().buffer as ArrayBuffer]);
const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);

/** Still size for a long edge and a frame. */
export function stillSize(long: number, frame: StillFrame): { w: number; h: number } {
  const r = STILL_FRAMES.find((f) => f.value === frame)?.ratio ?? 1;
  return r >= 1 ? { w: long, h: even(long / r) } : { w: even(long * r), h: long };
}

/** Seconds for one still (rough: a laptop GPU), PNG encoding included. */
const stillSeconds = (w: number, h: number) => 0.35 + (w * h) / 1e6 * 0.12;
/** Seconds for one video. */
function videoSeconds(format: VideoFormat, w: number, h: number, duration: number): number {
  const fps = format === 'gif' ? 15 : 30;
  const scale = format === 'gif' ? Math.min(1, 640 / Math.max(w, h)) ** 2 : 1;
  const mp = (w * h * scale) / 1e6;
  return 1 + duration * fps * (0.02 + mp * (format === 'gif' ? 0.09 : 0.025));
}

export interface PlanEnv {
  support?: VideoSupport | null;
}

/** The items a plan makes, in the order they run. */
export function planItems(project: Project, plan: PackagePlan, env: PlanEnv = {}): PackageItem[] {
  const items: PackageItem[] = [];
  const brand = safeName(project.brand.name);
  const labels = productLabels(project);
  const label = (p: Product) => labels.get(p.id) ?? p.name;
  const fileOf = (p: Product) => safeName(label(p));

  // 01 Logo
  if (plan.logo.on && (plan.logo.svg || plan.logo.png || plan.logo.icons || plan.logo.avatar)) {
    const o = { ...plan.logo, pngSizes: DEFAULT_LOGO_PNG_SIZES };
    const files = logoPackCount(project, o);
    const nv = logoVariantsOf(project).length;
    const parts = [plan.logo.svg || plan.logo.png ? `${nv} variant${nv === 1 ? '' : 's'} × ${LOGO_COLOURWAYS.length} colourways` : '', plan.logo.icons ? 'favicon & app icons' : '', plan.logo.avatar ? 'avatar' : ''].filter(Boolean);
    items.push({
      id: 'logo', group: 'logo', label: 'Logo pack', detail: parts.join(' · '), files, seconds: 0, heavy: false, weight: 2 + files * 0.15,
      run: (ctx) => writeLogoPack(project, { ...o, signal: ctx.signal, onProgress: (f, l) => ctx.progress(f, l) }, (f) => ctx.add(f.path, f.data)),
    });
  }

  if (plan.logo.on && plan.logo.iconSet !== false) {
    const files = iconPackCount(project);
    items.push({
      id: 'icon-set', group: 'logo', label: 'Brand icons', detail: `${(files - 3) / 4} icons · SVG in colour, black and white · PNG · sprite`, files, seconds: 0, heavy: false, weight: 1 + files * 0.03,
      run: (ctx) => writeIconPack(project, (f) => ctx.add(f.path, f.data), { signal: ctx.signal, onProgress: (f, l) => ctx.progress(f, l) }),
    });
  }

  if (plan.logo.on && plan.logo.illustrations !== false) {
    const files = illustrationPackCount(project);
    items.push({
      id: 'illustrations', group: 'logo', label: 'Illustrations', detail: `The brand scene at 3:2, 4:5 and 16:9 · ${(files - 7) / 2} motifs · SVG and PNG`, files, seconds: 0, heavy: false, weight: 1 + files * 0.05,
      run: (ctx) => writeIllustrationPack(project, (f) => ctx.add(f.path, f.data), { signal: ctx.signal, onProgress: (f, l) => ctx.progress(f, l) }),
    });
  }

  if (plan.logo.on && plan.logo.signature) {
    items.push({
      id: 'signature', group: 'logo', label: 'Email signature', detail: 'HTML to copy · plain text · logo PNG', files: 4, seconds: 0, heavy: false, weight: 1,
      run: async (ctx) => {
        const { emailSignature } = await import('./signature');
        const sig = await emailSignature(project);
        aborted(ctx.signal);
        await ctx.add('Email signature/signature.html', sig.page);
        await ctx.add('Email signature/signature-snippet.html', sig.snippet);
        await ctx.add('Email signature/signature.txt', sig.text);
        await ctx.add(`Email signature/${sig.logoName}`, sig.logo);
      },
    });
  }

  if (plan.logo.on && plan.logo.motion) {
    const fmt: VideoFormat = env.support ? (env.support.mp4 ? 'mp4' : env.support.webm ? 'webm' : 'gif') : 'mp4';
    items.push({
      id: 'logo:motion', group: 'logo', label: 'Logo animation', detail: `Landscape, square and portrait · ${fmt.toUpperCase()}`, files: 3, seconds: 3, heavy: false, weight: 3,
      run: async (ctx) => {
        const { exportLogoMotion, MOTION_SIZES } = await import('./logoMotion');
        for (const [i, size] of MOTION_SIZES.entries()) {
          aborted(ctx.signal);
          const blob = await exportLogoMotion(project, {
            style: 'rise', ground: 'primary', size: size.id, format: fmt, signal: ctx.signal,
            onProgress: (f) => ctx.progress((i + f) / MOTION_SIZES.length, `${size.label} ${size.w} × ${size.h}`),
          });
          await ctx.add(`Logo animation/${brand}-logo-${size.id}.${fmt}`, blob);
        }
      },
    });
  }

  const sonic = project.brand.sonic;
  if (plan.logo.on && sonic) {
    items.push({
      id: 'logo:sonic', group: 'logo', label: 'Sonic logo', detail: 'WAV · 48 kHz stereo', files: 1, seconds: 1, heavy: false, weight: 1,
      run: async (ctx) => {
        const { renderSonic, wavBlob } = await import('../engine/sonicLogo');
        await ctx.add(`Sonic logo/${brand}-sonic-logo.wav`, wavBlob(await renderSonic(project, sonic)));
      },
    });
  }

  // 02 Colour
  if (plan.colour.on && (plan.colour.swatches || plan.colour.code || plan.colour.sheet || plan.colour.pattern)) {
    const c = plan.colour;
    const files = (c.swatches ? 3 : 0) + (c.code ? 5 : 0) + (c.sheet ? 2 : 0) + (c.pattern ? 4 : 0);
    items.push({
      id: 'colour', group: 'colour', label: 'Colour palette', detail: [c.swatches && 'ASE · GPL · CSV', c.code && 'CSS · SCSS · tokens · Tailwind', c.sheet && 'swatch sheet', c.pattern && 'brand pattern'].filter(Boolean).join(' · '),
      files, seconds: 0, heavy: false, weight: 1.5,
      run: async (ctx) => {
        if (c.swatches) {
          await ctx.add(`Swatches/${brand}-palette.ase`, paletteAse(project));
          await ctx.add(`Swatches/${brand}-palette.gpl`, paletteGpl(project));
          await ctx.add(`Swatches/${brand}-palette.csv`, paletteCsv(project));
          ctx.progress(0.3);
        }
        if (c.code) {
          await ctx.add('Code/palette.css', paletteCss(project));
          await ctx.add('Code/_palette.scss', paletteScss(project));
          await ctx.add('Code/tokens.json', paletteTokens(project));
          await ctx.add('Code/tailwind.colors.js', paletteTailwind(project));
          await ctx.add('Code/tailwind-theme.css', paletteTailwindTheme(project));
          ctx.progress(0.6);
        }
        if (c.sheet) {
          const s = await swatchSheet(project);
          await ctx.add(`${brand}-swatches.svg`, s.svg);
          await ctx.add(`${brand}-swatches.png`, s.png);
          ctx.progress(0.8);
        }
        if (c.pattern) {
          const { brandPatternTiles } = await import('./patternTiles');
          for (const t of await brandPatternTiles(project)) {
            await ctx.add(`Pattern/${brand}-pattern-${t.name}.svg`, t.svg);
            await ctx.add(`Pattern/${brand}-pattern-${t.name}.png`, t.png);
          }
        }
      },
    });
  }

  // 03 Brand board
  if (plan.book.board) {
    items.push({
      id: 'board', group: 'book', label: 'Brand board', detail: project.book?.boardMockups ? 'PNG · SVG · range as 3D mockups' : 'PNG · SVG', files: 2,
      seconds: project.book?.boardMockups ? Math.min(8, project.products.length) * 1.2 : 0, heavy: !!project.book?.boardMockups, weight: project.book?.boardMockups ? 6 : 2,
      run: async (ctx) => {
        const [{ boardPrims, boardProducts, BOARD }, { renderToCanvas, preloadImages }, { primsToSvg }] = await Promise.all([import('../render/board'), import('../render/canvasBackend'), import('../render/svgString')]);
        // The range as the board shows it: 3D mockups (cached, shared with the brand book) or artwork.
        let mockups: Record<string, string> | undefined;
        if (project.book?.boardMockups) {
          // Stills already rendered on screen are reused; the rest come from the package's 3D studio.
          const { cachedMockups, MOCKUP_SIZE } = await import('../render/book/mockups');
          const range = boardProducts(project);
          mockups = cachedMockups(project, range);
          const todo = range.filter((p) => !mockups![p.id]);
          if (todo.length) {
            const studio = await ctx.studio();
            await studio.applySettings({ transparent: false });
            for (const [i, p] of todo.entries()) {
              aborted(ctx.signal);
              ctx.progress((0.6 * i) / todo.length, `3D mockup · ${p.name}`);
              await studio.show(project, [p], { signal: ctx.signal, maxPx: 2048 });
              mockups[p.id] = studio.still(MOCKUP_SIZE.w, MOCKUP_SIZE.h).toDataURL('image/jpeg', 0.9);
            }
          }
        }
        const p = boardPrims(project, { mockups });
        await preloadImages(p);
        ctx.progress(0.7);
        const canvas = renderToCanvas(p, { x: 0, y: 0, ...BOARD }, 2);
        await ctx.add(`${brand}-brand-board.png`, await canvasPng(canvas));
        ctx.progress(0.85);
        const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${BOARD.w}pt" height="${BOARD.h}pt" viewBox="0 0 ${BOARD.w} ${BOARD.h}">${primsToSvg(p, { pxPerPt: 2, idPrefix: 'bb', outlineText: true })}</svg>\n`;
        await ctx.add(`${brand}-brand-board.svg`, svg);
      },
    });
  }

  // 03 Mood board
  if (plan.book.mood !== false) {
    items.push({
      id: 'mood', group: 'book', label: 'Mood board', detail: 'PNG · SVG', files: 2, seconds: 0, heavy: false, weight: 2,
      run: async (ctx) => {
        const [{ moodPrims, MOOD }, { boardProducts }, { cachedMockups }, { renderToCanvas, preloadImages }, { primsToSvg }] = await Promise.all([
          import('../render/moodboard'), import('../render/board'), import('../render/book/mockups'), import('../render/canvasBackend'), import('../render/svgString'),
        ]);
        // 3D shots already rendered fill the picture tiles the client's images don't.
        const p = moodPrims(project, { mockups: cachedMockups(project, boardProducts(project)) });
        await preloadImages(p);
        ctx.progress(0.4);
        await ctx.add(`${brand}-mood-board.png`, await canvasPng(renderToCanvas(p, { x: 0, y: 0, ...MOOD }, 2)));
        ctx.progress(0.8);
        await ctx.add(`${brand}-mood-board.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${MOOD.w}pt" height="${MOOD.h}pt" viewBox="0 0 ${MOOD.w} ${MOOD.h}">${primsToSvg(p, { pxPerPt: 2, idPrefix: 'mb', outlineText: true })}</svg>\n`);
      },
    });
  }

  // 03 Presentation template
  if (plan.book.slides !== false) {
    items.push({
      id: 'slides', group: 'book', label: 'Presentation template', detail: '.pptx · PowerPoint, Keynote, Google Slides', files: 1, seconds: 0, heavy: false, weight: 2,
      run: async (ctx) => {
        const { brandSlideTemplate } = await import('./slideTemplate');
        aborted(ctx.signal);
        await ctx.add(`${brand}-slides.pptx`, await brandSlideTemplate(project));
      },
    });
  }

  // 03 Letter template
  if (plan.book.letter !== false) {
    items.push({
      id: 'letter', group: 'book', label: 'Letter template', detail: '.docx · Word, Pages, Google Docs', files: 1, seconds: 0, heavy: false, weight: 1,
      run: async (ctx) => {
        const { brandLetterTemplate } = await import('./letterTemplate');
        aborted(ctx.signal);
        await ctx.add(`${brand}-letter.docx`, await brandLetterTemplate(project));
      },
    });
  }

  // 03 Invoice template
  if (plan.book.invoice !== false) {
    items.push({
      id: 'invoice', group: 'book', label: 'Invoice template', detail: '.xlsx · Excel, Numbers, Google Sheets', files: 1, seconds: 0, heavy: false, weight: 1,
      run: async (ctx) => {
        const { brandInvoiceTemplate } = await import('./invoiceTemplate');
        aborted(ctx.signal);
        await ctx.add(`${brand}-invoice.xlsx`, await brandInvoiceTemplate(project));
      },
    });
  }

  const bookItem = (): PackageItem => ({
    id: 'book', group: 'book', label: 'Brand book', detail: `PDF · ${plan.book.format === 'slides' ? '16:9 slides' : plan.book.format === 'letter' ? 'US Letter' : 'A4'}`, files: 1, seconds: 0, heavy: false, weight: 6,
    run: async (ctx) => {
      const { exportBrandBookPdf } = await import('../render/brandbook');
      const mockups = Object.fromEntries(ctx.mockups);
      const pdf = await exportBrandBookPdf(project, { format: plan.book.format, ...(Object.keys(mockups).length ? { mockups } : {}) });
      aborted(ctx.signal);
      await ctx.add(`${brand}-brand-book.pdf`, bytes(pdf));
    },
  });
  // The brand book runs after the 3D stills when there are some: its applications pages use them.
  const bookAfterStills = plan.book.book && plan.mockups.on && pickedProducts(plan, 'mockups', project).length > 0 && plan.mockups.sizes.length > 0 && plan.mockups.angles.length > 0;
  if (plan.book.book && !bookAfterStills) items.push(bookItem());

  const siteItem = (): PackageItem => ({
      id: 'book:site', group: 'book', label: 'Guidelines website', detail: 'The guidelines as a website, with every file to download', files: logoPackCount(project, { svg: true, png: true, pngSizes: [1000, 3000], icons: true, avatar: true }) + 7 + iconPackCount(project) + illustrationPackCount(project) + 4 + 3 + Math.min(9, project.products.length) + 6, seconds: 4, heavy: false, weight: 10,
      run: async (ctx) => {
        const { buildGuidelinesSite } = await import('./guidelinesSite');
        const shots = Object.fromEntries(ctx.mockups);
        const site = await buildGuidelinesSite(project, {
          signal: ctx.signal, motion: env.support ? env.support.mp4 || env.support.webm : true, onProgress: (f, l) => ctx.progress(f, l),
          ...(Object.keys(shots).length ? { mockups: shots } : {}),
        });
        for (const f of site.files) { aborted(ctx.signal); await ctx.add(`Guidelines website/${f.path}`, f.data); }
        for (const n of site.notes) ctx.warn(n);
      },
  });
  // Like the book, after the 3D stills when there are some: its applications use them.
  const siteAfterStills = !!plan.book.site && plan.mockups.on && pickedProducts(plan, 'mockups', project).length > 0 && plan.mockups.sizes.length > 0 && plan.mockups.angles.length > 0;
  if (plan.book.site && !siteAfterStills) items.push(siteItem());

  // 04 Print
  if (plan.print.on) {
    for (const p of pickedProducts(plan, 'print', project)) {
      const n = dielineOf(p).surfaces.length;
      items.push({
        id: `print:${p.id}`, group: 'print', label: label(p), detail: `Print PDF · ${n} page${n === 1 ? '' : 's'}`, files: 1, seconds: 0, heavy: false, weight: 2 + n, productId: p.id,
        run: async (ctx) => {
          const { exportPdf, DEFAULT_PDF_OPTIONS } = await import('./pdf');
          const pdf = await exportPdf(project, [p], { ...DEFAULT_PDF_OPTIONS, onProgress: (f, l) => { ctx.progress(f, l); } });
          aborted(ctx.signal);
          await ctx.add(`${brand}-${fileOf(p)}-print.pdf`, bytes(pdf));
        },
      });
    }
  }

  // 05 Artwork
  if (plan.artwork.on && (plan.artwork.svg || plan.artwork.png)) {
    const a = plan.artwork;
    for (const p of pickedProducts(plan, 'artwork', project)) {
      const surfaces = dielineOf(p).surfaces;
      const files = surfaces.length * ((a.svg ? 1 : 0) + (a.png ? 1 : 0));
      items.push({
        id: `artwork:${p.id}`, group: 'artwork', label: label(p), detail: `${surfaces.length} surface${surfaces.length === 1 ? '' : 's'} · ${[a.svg && 'SVG', a.png && `PNG ${a.dpi} dpi`].filter(Boolean).join(' + ')}`,
        files, seconds: 0, heavy: false, weight: 1 + files * (a.dpi >= 600 ? 1.5 : 0.6), productId: p.id,
        run: async (ctx) => {
          const { exportSurfaceSvg, exportSurfacePng } = await import('./svg');
          let i = 0;
          for (const s of surfaces) {
            const o = { surfaceId: s.id, bleed: true, dieline: true, outlineText: true, substrate: false, rasterScale: 3 };
            try {
              if (a.svg) {
                const r = await exportSurfaceSvg(project, p, o);
                await ctx.add(`${label(p)}/${brand}-${fileOf(p)}-${safeName(s.id)}.svg`, r.blob);
                ctx.progress(++i / files, `${s.label} · SVG`);
              }
              aborted(ctx.signal);
              if (a.png) {
                const r = await exportSurfacePng(project, p, { ...o, dpi: a.dpi, transparent: false });
                await ctx.add(`${label(p)}/${brand}-${fileOf(p)}-${safeName(s.id)}.png`, r.blob);
                ctx.progress(++i / files, `${s.label} · PNG`);
              }
            } catch (e) {
              if ((e as Error)?.name === 'AbortError' || e instanceof ZipLimitError) throw e;
              ctx.warn(`${s.label}: ${(e as Error)?.message ?? e}`);
            }
            aborted(ctx.signal);
          }
        },
      });
    }
  }

  // 06 Mockups
  if (plan.mockups.on && plan.mockups.angles.length && plan.mockups.sizes.length) {
    const m = plan.mockups;
    const bgs: ('backdrop' | 'transparent')[] = m.background === 'both' ? ['backdrop', 'transparent'] : [m.background];
    const angles = STILL_ANGLES.filter((a) => m.angles.includes(a.value));
    const sizes = [...m.sizes].sort((x, y) => x - y);
    const per = angles.length * sizes.length * bgs.length;
    const secs = 2 + bgs.length * 0.5 + angles.length * bgs.length * sizes.reduce((s, L) => { const { w, h } = stillSize(L, m.frame); return s + stillSeconds(w, h); }, 0);
    for (const p of pickedProducts(plan, 'mockups', project)) {
      items.push({
        id: `mockups:${p.id}`, group: 'mockups', label: label(p), detail: `${angles.length} angle${angles.length === 1 ? '' : 's'} · ${sizes.map((s) => `${s}`).join('/')} px${bgs.length > 1 ? ' · backdrop + cut-out' : bgs[0] === 'transparent' ? ' · cut-out' : ''}`,
        files: per, seconds: secs, heavy: true, weight: secs, productId: p.id,
        run: async (ctx) => {
          const studio = await ctx.studio();
          ctx.progress(0.02, 'Setting the scene');
          await studio.applySettings({ transparent: false });
          await studio.show(project, [p], { signal: ctx.signal, maxPx: Math.min(3200, Math.max(1600, sizes[sizes.length - 1])) });
          let done = 0;
          for (const bg of bgs) {
            await studio.applySettings({ transparent: bg === 'transparent' });
            for (const a of angles) {
              for (const L of sizes) {
                aborted(ctx.signal);
                const { w, h } = stillSize(L, m.frame);
                try {
                  const c = studio.still(w, h, { angle: a.value, transparent: bg === 'transparent' });
                  if ((bg === 'backdrop' || !bgs.includes('backdrop')) && !ctx.mockups.has(p.id) && (a.value === 0 || a === angles[0])) ctx.mockups.set(p.id, downscale(c, 1600));
                  await ctx.add(`${label(p)}/${brand}-${fileOf(p)}-${a.file}-${L}px${bg === 'transparent' ? '-cutout' : ''}.png`, await canvasPng(c));
                } catch (e) {
                  if ((e as Error)?.name === 'AbortError' || e instanceof ZipLimitError) throw e;
                  ctx.warn(`${a.label} at ${L} px${bg === 'transparent' ? ' (cut-out)' : ''}: ${(e as Error)?.message ?? e}`);
                }
                ctx.progress(0.05 + (0.95 * ++done) / per, `${a.label} · ${L} px${bg === 'transparent' ? ' · cut-out' : ''}`);
                // Let the page paint between renders.
                await new Promise((r) => setTimeout(r, 0));
              }
            }
          }
          await studio.applySettings({ transparent: false });
        },
      });
    }
  }

  if (bookAfterStills) items.push(bookItem());
  if (siteAfterStills) items.push(siteItem());

  // 07 Video: the brand film first, then a film of each product.
  const reel = project.reel;
  if (plan.video.on && plan.video.film !== false && reel?.clips.length) {
    const support = env.support;
    const want = plan.video.format;
    const format: VideoFormat = !support || (want === 'mp4' ? support.mp4 : want === 'webm' ? support.webm : true) ? want : support.mp4 ? 'mp4' : support.webm ? 'webm' : 'gif';
    const f = reelFrame(reel);
    const total = reelSeconds(reel);
    const secs = 3 + videoSeconds(format, f.w, f.h, total) * 1.4;
    items.push({
      id: 'video:film', group: 'video', label: 'Brand film', detail: `${reel.clips.length} clips · ${f.ratio} · ${Math.round(total)} s · ${format.toUpperCase()}${reel.music && format !== 'gif' ? ' with music' : ''}`,
      files: 1, seconds: secs, heavy: true, weight: secs,
      run: async (ctx) => {
        ctx.progress(0.01, 'Loading the clips');
        const scene = await ReelScene.create(project, reel);
        try {
          const audio = format !== 'gif' ? await reelSoundtrack(project, reel, total).catch((e) => { ctx.warn(`The ${reel.music ? 'music' : 'sonic logo'} couldn’t be made (${(e as Error)?.message ?? e}): the film is silent.`); return null; }) : null;
          const { exportVideo } = await import('./video');
          const blob = await exportVideo(scene, {
            format, width: f.w, height: f.h, fps: format === 'gif' ? 20 : 30, duration: total, audio, signal: ctx.signal,
            onProgress: (x) => ctx.progress(0.02 + 0.98 * x, `${Math.round(x * 100)}%`), onWarning: (m) => ctx.warn(m),
          });
          await ctx.add(reelFileName(project, reel, format), blob);
        } finally {
          scene.dispose();
        }
      },
    });
  }
  if (plan.video.on && plan.video.frames.length) {
    const v = plan.video;
    const support = env.support;
    const format: VideoFormat = !support || (v.format === 'mp4' ? support.mp4 : v.format === 'webm' ? support.webm : true) ? v.format : support.mp4 ? 'mp4' : support.webm ? 'webm' : 'gif';
    const frames = VIDEO_FRAMES.filter((f) => v.frames.includes(f.value));
    const secs = 2 + frames.reduce((s, f) => s + videoSeconds(format, f.w, f.h, v.duration), 0);
    for (const p of pickedProducts(plan, 'video', project)) {
      const mode = animationOf(plan, p);
      const modeLabel = ANIMATIONS.find((a) => a.id === mode)?.label ?? mode;
      items.push({
        id: `video:${p.id}`, group: 'video', label: label(p), detail: `${modeLabel} · ${format.toUpperCase()} · ${frames.map((f) => f.label.split(' ')[0].toLowerCase()).join(', ')} · ${v.duration} s${v.endCard ? ' + logo end card' : ''}`,
        files: frames.length, seconds: secs, heavy: true, weight: secs, productId: p.id,
        run: async (ctx) => {
          const studio = await ctx.studio();
          ctx.progress(0.01, 'Setting the scene');
          await studio.applySettings({ transparent: false });
          await studio.show(project, [p], { signal: ctx.signal });
          let i = 0;
          for (const f of frames) {
            aborted(ctx.signal);
            try {
              const blob = await studio.video({
                format, width: f.w, height: f.h, mode, duration: v.duration, fps: format === 'gif' ? 15 : 30, signal: ctx.signal,
                endCard: v.endCard ? { project, style: 'rise', ground: 'primary' } : undefined,
                onProgress: (x) => ctx.progress(0.02 + (0.98 * (i + x)) / frames.length, `${f.label} · ${Math.round(x * 100)}%`),
              });
              await ctx.add(`${label(p)}/${brand}-${fileOf(p)}-${mode}-${f.value}.${format}`, blob);
            } catch (e) {
              if ((e as Error)?.name === 'AbortError' || ctx.signal.aborted || e instanceof ZipLimitError) throw e;
              ctx.warn(`${f.label}: ${(e as Error)?.message ?? e}`);
            }
            i++;
          }
        },
      });
    }
  }

  // 08 Social
  const socialMotion = plan.social.motion ?? 'none';
  if (plan.social.on && (((plan.social.png || plan.social.jpg) && plan.social.scales.length) || socialMotion !== 'none')) {
    const s = plan.social;
    const formats = [s.png && 'png', s.jpg && 'jpg'].filter(Boolean) as ('png' | 'jpg')[];
    const scales = formats.length ? [...s.scales].sort() : [];
    for (const p of pickedProducts(plan, 'social', project)) {
      if (!formats.length || !scales.length) break;
      const files = formats.length * scales.length;
      items.push({
        id: `social:${p.id}`, group: 'social', label: label(p), detail: `${formats.map((f) => f.toUpperCase()).join(' + ')} · ${scales.map((x) => `${x}×`).join(' + ')}`,
        files, seconds: 0, heavy: false, weight: 1 + files * 0.5, productId: p.id,
        run: async (ctx) => {
          const { exportSocialImage } = await import('./social');
          let i = 0;
          for (const format of formats) {
            for (const scale of scales) {
              aborted(ctx.signal);
              try {
                const r = await exportSocialImage(project, p, { format, scale });
                await ctx.add(`${brand}-${fileOf(p)}${scale === 2 ? '@2x' : ''}.${format}`, r.blob);
              } catch (e) {
                // "Not available yet" stops the item (every format would say the same).
                if ((e as Error)?.name === 'AbortError' || notAvailable(e) || e instanceof ZipLimitError) throw e;
                ctx.warn(`${format.toUpperCase()} ${scale}×: ${(e as Error)?.message ?? e}`);
              }
              ctx.progress(++i / files);
            }
          }
        },
      });
    }
    if (socialMotion !== 'none') {
      const fmt: VideoFormat = env.support ? (env.support.mp4 ? 'mp4' : env.support.webm ? 'webm' : 'gif') : 'mp4';
      const style = socialMotion;
      for (const p of pickedProducts(plan, 'social', project)) {
        items.push({
          id: `social-motion:${p.id}`, group: 'social', label: `${label(p)} · motion`, detail: `${style[0].toUpperCase()}${style.slice(1)} · ${fmt.toUpperCase()} · 6 s`,
          files: 1, seconds: 2, heavy: false, weight: 3, productId: p.id,
          run: async (ctx) => {
            aborted(ctx.signal);
            const { exportPostMotion } = await import('./postMotion');
            const r = await exportPostMotion(project, p, { style, seconds: 6, ending: 'hold', format: fmt, signal: ctx.signal, onProgress: (f) => ctx.progress(f) });
            await ctx.add(`${brand}-${fileOf(p)}.${fmt}`, r.blob);
          },
        });
      }
    }
    const posts = pickedProducts(plan, 'social', project);
    if (posts.length) {
      items.push({
        id: 'social:captions', group: 'social', label: 'Captions', detail: 'captions.txt · the words for every post', files: 1, seconds: 0, heavy: false, weight: 0.5,
        run: async (ctx) => {
          const { captionsText } = await import('../engine/captions');
          await ctx.add('captions.txt', captionsText(project, posts));
        },
      });
      // The launch plan, naming the artwork as this package does (the first image format and size
      // chosen; the motion version for Reels and TikTok when videos are in the package).
      items.push({
        id: 'social:launch', group: 'social', label: 'Launch plan', detail: 'calendar · spreadsheet · run sheet', files: 3, seconds: 0, heavy: false, weight: 0.5,
        run: async (ctx) => {
          const { launchPlan, planCsv, planIcs, planText } = await import('../engine/launchPlan');
          const s = plan.social;
          const img = s.png ? 'png' : s.jpg ? 'jpg' : 'png';
          const at2 = s.scales.length && !s.scales.includes(1) ? '@2x' : '';
          const vid: VideoFormat = env.support ? (env.support.mp4 ? 'mp4' : env.support.webm ? 'webm' : 'gif') : 'mp4';
          const name = (p: Product, video: boolean) => `${brand}-${fileOf(p)}${video && socialMotion !== 'none' ? `.${vid}` : `${at2}.${img}`}`;
          const slots = launchPlan(project);
          await ctx.add('Launch plan/calendar.ics', planIcs(project, slots, vid, name));
          await ctx.add('Launch plan/plan.csv', planCsv(project, slots, vid, name));
          await ctx.add('Launch plan/run-sheet.txt', planText(project, slots, vid, name));
        },
      });
    }
  }

  // 09 Website
  if (plan.web.on) {
    const shots = plan.web.shots ? siteProducts(project).length : 0;
    const secs = shots ? 2 + shots * 1.6 : 0;
    items.push({
      id: 'web', group: 'web', label: 'Website', detail: `One-page site · HTML, CSS, fonts${shots ? ` · ${shots} product shot${shots === 1 ? '' : 's'}` : ''}`,
      files: siteFileCount(project, plan.web.shots), seconds: secs, heavy: shots > 0, weight: 2 + secs,
      run: async (ctx) => {
        const { buildWebsite } = await import('./website');
        const site = await buildWebsite(project, { shots: plan.web.shots, signal: ctx.signal, onProgress: (f, l) => ctx.progress(f, l), ...(shots ? { studio: () => ctx.studio() } : {}) });
        for (const f of site.files) { aborted(ctx.signal); await ctx.add(f.path, f.data); }
        for (const n of site.notes) ctx.warn(n);
      },
    });
  }

  // 10 Library: the client's own files, as they were uploaded (nothing re-encoded).
  if (plan.library.on) {
    const lib = libraryOf(project);
    const names = uniqueNames();
    const kinds = [
      { key: 'images' as const, list: lib.images.map((a) => ({ name: a.name, mime: a.mime, get: () => fetch(a.src).then((r) => r.blob()) })), folder: 'Images', label: 'Images', what: (n: number) => `${n} picture${n === 1 ? '' : 's'} from Assets, as uploaded` },
      { key: 'footage' as const, list: lib.footage.map((m) => ({ name: m.name, mime: m.mime, get: () => mediaBlob(m.id) })), folder: 'Footage', label: 'Footage', what: (n: number) => `${n} video${n === 1 ? '' : 's'} from Film, as uploaded` },
      { key: 'music' as const, list: lib.music.map((m) => ({ name: m.name, mime: m.mime, get: () => mediaBlob(m.id) })), folder: 'Music', label: 'Music', what: (n: number) => `${n} track${n === 1 ? '' : 's'} from Film, as uploaded` },
    ];
    for (const k of kinds) {
      if (!plan.library[k.key] || !k.list.length) continue;
      items.push({
        id: `library:${k.key}`, group: 'library', label: k.label, detail: k.what(k.list.length), files: k.list.length, seconds: 0, heavy: false, weight: 0.5 + k.list.length * (k.key === 'images' ? 0.05 : 0.4),
        run: async (ctx) => {
          for (const [i, f] of k.list.entries()) {
            aborted(ctx.signal);
            ctx.progress(i / k.list.length, f.name);
            const blob = await f.get().catch(() => null);
            if (!blob) { ctx.warn(`${f.name} isn’t in this browser (the project was opened from a file without it): upload it again to include it.`); continue; }
            await ctx.add(`${k.folder}/${names(f.name, f.mime || blob.type)}`, blob);
          }
        },
      });
    }
  }

  // 11 Source
  if (plan.source.on) {
    items.push({
      id: 'source', group: 'source', label: 'Project file', detail: '.brand.json · open it in Branding Studio', files: 1, seconds: 0, heavy: false, weight: 1,
      run: async (ctx) => {
        const missing: string[] = [];
        const blob = await projectFileBlob(project, missing);
        await ctx.add(`${safeName(project.name)}.brand.json`, blob);
        if (missing.length) ctx.warn(`Saved without ${missing.join(', ')}: ${missing.length === 1 ? 'that font isn’t' : 'those fonts aren’t'} in this browser.`);
      },
    });
  }
  return items;
}

const EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/svg+xml': 'svg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
  'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/x-flac': 'flac',
};

/** File names as uploaded, made safe and unique (a second "photo.jpg" becomes "photo 2.jpg"); the extension follows the file type when the name has none. */
function uniqueNames() {
  const seen = new Map<string, number>();
  return (name: string, mime: string): string => {
    const m = /^(.*?)(\.[a-z0-9]{2,5})?$/i.exec(name.trim()) ?? [];
    const stem = folderName(m[1] || 'file');
    const ext = (m[2] ?? '').toLowerCase() || (EXT[mime.toLowerCase()] ? `.${EXT[mime.toLowerCase()]}` : '');
    const key = `${stem}${ext}`.toLowerCase();
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n > 1 ? `${stem} ${n}${ext}` : `${stem}${ext}`;
  };
}

function downscale(c: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(c.width, c.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(c.width * k));
  out.height = Math.max(1, Math.round(c.height * k));
  out.getContext('2d')!.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

/** Files and 3D seconds of a list of items (+1 for the README). */
export function estimate(items: PackageItem[]): { files: number; seconds: number; byGroup: Record<GroupId, number> } {
  const byGroup = Object.fromEntries(GROUP_ORDER.map((g) => [g, 0])) as Record<GroupId, number>;
  let files = 1, seconds = 0;
  for (const it of items) { files += it.files; seconds += it.heavy ? it.seconds : 0; byGroup[it.group] += it.files; }
  return { files, seconds, byGroup };
}

/* -------------------------------------------------------------------------- */
/* Build                                                                       */
/* -------------------------------------------------------------------------- */

export type ItemStatus = 'pending' | 'running' | 'done' | 'warning' | 'error' | 'unavailable' | 'skipped';

export interface ItemState {
  status: ItemStatus;
  progress: number;
  /** What it is doing now. */
  label?: string;
  files: number;
  message?: string;
  warnings: string[];
}

export interface PackageIssue {
  item: string;
  group: GroupId;
  kind: 'error' | 'warning' | 'unavailable';
  message: string;
}

export interface PackageResult {
  blob: Blob;
  name: string;
  files: { path: string; size: number }[];
  issues: PackageIssue[];
  seconds: number;
}

export interface BuildOptions {
  signal: AbortSignal;
  support?: VideoSupport | null;
  onItem?: (id: string, state: ItemState) => void;
  onProgress?: (fraction: number, label: string) => void;
}

export const packageName = (project: Project) => `${safeName(project.brand.name)}-brand-kit.zip`;

/** Build the package. Throws an AbortError when cancelled; item failures go to `issues`. */
export async function buildPackage(project: Project, plan: PackagePlan, o: BuildOptions): Promise<PackageResult> {
  const t0 = performance.now();
  const items = planItems(project, plan, { support: o.support });
  const root = packageName(project).replace(/\.zip$/, '');
  const zip = new ZipWriter();
  const written: { path: string; size: number }[] = [];
  const issues: PackageIssue[] = [];
  const states = new Map<string, ItemState>(items.map((it) => [it.id, { status: 'pending', progress: 0, files: 0, warnings: [] }]));
  const totalWeight = items.reduce((s, it) => s + it.weight, 0) + 0.5;
  let doneWeight = 0;
  const emit = (it: PackageItem, patch: Partial<ItemState>) => {
    const s = { ...states.get(it.id)!, ...patch };
    states.set(it.id, s);
    o.onItem?.(it.id, s);
    o.onProgress?.(Math.min(1, (doneWeight + it.weight * s.progress) / totalWeight), `${FOLDERS[it.group].slice(3)} · ${it.label}${s.label ? ` · ${s.label}` : ''}`);
  };

  let studio: OffscreenStudio | null = null;
  let studioError: Error | null = null;
  const getStudio = async () => {
    if (studio) return studio;
    if (studioError) throw studioError;
    try {
      const { OffscreenStudio } = await import('../three/offscreen');
      studio = await OffscreenStudio.create();
      return studio;
    } catch (e) {
      studioError = new Error(`3D rendering isn't available in this browser (${(e as Error)?.message ?? e}).`);
      throw studioError;
    }
  };
  const mockups = new Map<string, HTMLCanvasElement>();

  try {
    o.onProgress?.(0, 'Loading fonts');
    const late = await ensureProjectFonts(project);
    if (late.length) issues.push({ item: 'Fonts', group: 'source', kind: 'warning', message: `${late.join(', ')} had not loaded after 15 s, so a stand-in font sets that text.` });

    for (const it of items) {
      aborted(o.signal);
      emit(it, { status: 'running', progress: 0 });
      const ctx: ItemContext = {
        project, signal: o.signal, mockups,
        studio: getStudio,
        add: async (path, data) => {
          aborted(o.signal);
          const r = await zip.add(`${root}/${FOLDERS[it.group]}/${path}`, data);
          written.push({ path: r.name.slice(root.length + 1), size: r.size });
          emit(it, { files: states.get(it.id)!.files + 1 });
        },
        progress: (f, label) => emit(it, { progress: Math.max(0, Math.min(1, f)), ...(label ? { label } : {}) }),
        warn: (message) => {
          const w = [...states.get(it.id)!.warnings, message];
          emit(it, { warnings: w });
          issues.push({ item: `${FOLDERS[it.group]} · ${it.label}`, group: it.group, kind: 'warning', message });
        },
      };
      try {
        await it.run(ctx);
        const s = states.get(it.id)!;
        emit(it, { status: s.warnings.length ? 'warning' : 'done', progress: 1, label: undefined });
      } catch (e) {
        if ((e as Error)?.name === 'AbortError' || o.signal.aborted) throw e;
        const msg = (e as Error)?.message ?? String(e);
        const kind = notAvailable(e) ? 'unavailable' : 'error';
        console.warn(`Package: ${it.label} failed:`, e);
        issues.push({ item: `${FOLDERS[it.group]} · ${it.label}`, group: it.group, kind, message: msg });
        emit(it, { status: kind, progress: 1, message: msg, label: undefined });
        if (e instanceof ZipLimitError) {
          // Nothing more fits: the rest is skipped, the package so far is kept.
          for (const rest of items.slice(items.indexOf(it) + 1)) emit(rest, { status: 'skipped', message: 'The package reached the 4 GB limit.' });
          doneWeight += it.weight;
          break;
        }
      }
      doneWeight += it.weight;
    }

    aborted(o.signal);
    o.onProgress?.(0.99, 'Writing README.txt');
    const seconds = (performance.now() - t0) / 1000;
    const readme = readmeText(project, plan, items, states, written, issues);
    await zip.add(`${root}/README.txt`, readme);
    written.push({ path: 'README.txt', size: new TextEncoder().encode(readme).length });
    const blob = zip.finish(`${project.brand.name || 'Brand'} brand kit · Branding Studio`);
    o.onProgress?.(1, 'Done');
    return { blob, name: packageName(project), files: written, issues, seconds };
  } finally {
    // Read once: the variable is assigned in a callback, which TypeScript can't follow.
    const s = studio as OffscreenStudio | null;
    s?.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* README                                                                      */
/* -------------------------------------------------------------------------- */

const GROUP_BLURB: Record<GroupId, (plan: PackagePlan, project: Project, has: (re: RegExp) => boolean) => string> = {
  logo: (plan, project) => {
    const prim = paletteColors(project.brand.palette).find((c) => c.hex === brandColors(project.brand).primary)?.name ?? 'the primary colour';
    return [
      plan.logo.svg || plan.logo.png ? `Every logo variant in full colour, black, white and reversed on ${prim}${plan.logo.svg ? ', as SVG (type as outlines)' : ''}${plan.logo.png ? `${plan.logo.svg ? ' and' : ','} transparent PNG at ${DEFAULT_LOGO_PNG_SIZES.join(' and ')} px` : ''}.` : '',
      plan.logo.icons ? 'Favicon & app icons: favicon.ico (16, 32, 48), favicon.svg, Apple touch icon, Android and maskable icons, site.webmanifest and the HTML to paste.' : '',
      plan.logo.avatar ? 'Social avatar: 400 × 400 px; platforms crop it to a circle.' : '',
      plan.logo.iconSet !== false ? 'Brand icons: the icon set from Identity › Icons as SVG in the brand colours, black and white, 256 px PNG and an SVG sprite for websites (how to use it in its README).' : '',
      plan.logo.illustrations !== false ? 'Illustrations: the brand scene in the illustration style from the brand book, at 3:2, 4:5 and 16:9, and each motif on its own, as SVG and PNG (the style brief in its README).' : '',
      plan.logo.signature ? 'Email signature: open signature.html in a browser, click Copy signature and paste it into Apple Mail, Outlook or Gmail (steps on the page); plain-text version and the logo PNG alongside.' : '',
      plan.logo.motion ? 'Logo animation: a 4-second sting on the brand colour for video intros, reels and presentations, landscape (1920 × 1080), square and portrait. Other styles and grounds: Identity › Logo animation.' : '',
    ].filter(Boolean).join('\n');
  },
  colour: (plan) => [
    plan.colour.swatches ? 'Swatches: Adobe Swatch Exchange (.ase) for Illustrator, InDesign, Photoshop and Affinity (an RGB group and a print group with the CMYK builds and spot colours); .gpl for GIMP, Inkscape and Krita; .csv.' : '',
    plan.colour.code ? 'Code: CSS custom properties, SCSS variables, W3C design tokens (tokens.json), Tailwind v3 (tailwind.colors.js) and v4 (tailwind-theme.css).' : '',
    plan.colour.sheet ? 'A swatch sheet as SVG and PNG.' : '',
    plan.colour.pattern ? 'Pattern: the brand mark repeat as seamless tiles on the primary colour and on light. Drag the SVG into Illustrator\'s Swatches panel (or use it as a Figma image fill, tiled); on the web: background-image: url(pattern.png); background-size: 96px.' : '',
  ].filter(Boolean).join('\n'),
  book: (_plan, _project, has) => [has(/-brand-board\.(png|svg)$/) ? 'The brand board as PNG and SVG.' : '', has(/-mood-board\.(png|svg)$/) ? 'The mood board (the reference images, colour story, textures, type and tone words) as PNG and SVG.' : '', has(/-brand-book\.pdf$/) ? 'The brand book (brand guidelines) as a PDF.' : '', has(/-slides\.pptx$/) ? 'The presentation template (.pptx): the brand’s colours, typefaces and logo on a slide master with nine layouts and sample slides. It opens in PowerPoint, Keynote and Google Slides; install the brand fonts first.' : '', has(/-letter\.docx$/) ? 'The letter template (.docx): the logo in the header, the contact details in the footer, the brand type as Word styles and a sample letter to type over. It opens in Word, Pages and Google Docs.' : '', has(/\/Guidelines website\/index\.html$/) ? 'Guidelines website/: the brand guidelines as a website, with the logo, colour files, fonts, icons, illustrations, pattern, motion, sound and the PDF to download beside each chapter. Open index.html to look; upload the folder to any static host to share it with a team or agency (see its README.txt).' : '', has(/-invoice\.xlsx$/) ? 'The invoice template (.xlsx): the logo, your details and the brand colours, with line items whose amounts, subtotal, tax and total calculate themselves. Type the tax rate into its label cell (0.2 for 20%). It opens in Excel, Numbers and Google Sheets and prints on one page.' : ''].filter(Boolean).join('\n'),
  print: () => 'Print-ready PDFs, one per product: CMYK, 3 mm bleed, crop and registration marks, colour bars, the dieline on the CutContour and Fold spot layers, finishes on named spot plates.',
  artwork: (plan) => `Flat artwork of every printed surface, with bleed and the dieline as separate layers${plan.artwork.svg ? ': SVG (type as outlines, 1 unit = 1 pt)' : ''}${plan.artwork.png ? `${plan.artwork.svg ? ' and' : ':'} PNG at ${plan.artwork.dpi} dpi` : ''}.`,
  mockups: (plan) => `3D product shots (${STILL_FRAMES.find((f) => f.value === plan.mockups.frame)?.label.toLowerCase()}), lit as in the 3D view${plan.mockups.background !== 'backdrop' ? '; "-cutout" files have a transparent background' : ''}.`,
  video: (plan) => `3D animations, ${plan.video.duration} s each${plan.video.format === 'gif' ? ', GIF loops' : plan.video.format === 'webm' ? ', WebM (VP9/VP8)' : ', MP4 (H.264)'}.`,
  social: (plan) => `Social posts and banners at each platform's exact pixel size ("@2x" files are double size, for retina screens)${(plan.social.motion ?? 'none') !== 'none' ? ', a 6-second motion version of each (the video beside each image: the post comes together item by item, for stories, reels and video feeds)' : ''}, captions.txt with the words for each: captions and hashtags, bios, titles, subject lines, ad headlines; and the launch plan (Social › Launch plan) as a calendar to import, a spreadsheet and a day-by-day run sheet.`,
  web: () => 'A one-page website in the brand: open index.html to preview, upload the folder to any static host to publish (see its README.txt).',
  library: (_plan, _project, has) => [has(/\/Images\//) ? 'Images/: the pictures uploaded to the project (photography, textures, reference images, logos supplied as files), as they were uploaded.' : '', has(/\/Footage\//) ? 'Footage/: the video clips uploaded for the brand film, as they were uploaded (the cut film itself is in 07 Video).' : '', has(/\/Music\//) ? 'Music/: the music uploaded for the brand film. Check its licence before using it anywhere else.' : ''].filter(Boolean).join('\n'),
  source: () => 'The project file: open it in Branding Studio (File › Open project) to edit everything in this kit.',
};

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
export { fmtBytes as formatBytes };

function readmeText(project: Project, plan: PackagePlan, items: PackageItem[], states: Map<string, ItemState>, written: { path: string; size: number }[], issues: PackageIssue[]): string {
  const k = project.brand;
  const name = k.name || 'Brand';
  const L: string[] = [];
  const rule = (s: string, ch = '=') => { L.push(s, ch.repeat(Math.min(78, [...s].length))); };
  const when = new Date();
  rule(`${name.toUpperCase()} — BRAND KIT`);
  if (k.tagline) L.push(k.tagline);
  L.push('', `Made with Branding Studio on ${when.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} at ${when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.`);
  L.push(`${written.length + 1} files.`, '');

  rule("WHAT'S INSIDE", '-');
  const count = new Map<string, number>();
  for (const f of written) { const top = f.path.split('/')[0]; count.set(top, (count.get(top) ?? 0) + 1); }
  for (const g of GROUP_ORDER) {
    const folder = FOLDERS[g];
    const n = count.get(folder) ?? 0;
    if (!n) continue;
    L.push(`${folder}/  (${n} file${n === 1 ? '' : 's'})`);
    const has = (re: RegExp) => written.some((f) => f.path.startsWith(`${folder}/`) && re.test(f.path));
    for (const line of GROUP_BLURB[g](plan, project, has).split('\n')) if (line) L.push(`    ${line}`);
    const products = items.filter((it) => it.group === g && it.productId && (states.get(it.id)?.files ?? 0) > 0).map((it) => it.label);
    if (products.length && g !== 'print' && g !== 'social') L.push(`    Products: ${products.join(', ')}.`);
    L.push('');
  }
  L.push('README.txt', '    This file.', '');

  rule('COLOURS', '-');
  const colors = paletteColors(k.palette);
  const w = Math.max(6, ...colors.map((c) => [...c.name].length));
  for (const c of colors) {
    const role = c.role ? c.role[0].toUpperCase() + c.role.slice(1) : '';
    L.push(`${c.name.padEnd(w)}  ${role.padEnd(10)}  ${c.hex.toUpperCase()}  RGB ${c.rgb.map((v) => String(v).padStart(3)).join(' ')}  CMYK ${[c.cmyk.c, c.cmyk.m, c.cmyk.y, c.cmyk.k].map((v) => String(Math.round(v)).padStart(3)).join(' ')}${c.exactCmyk ? '' : ' (converted)'}${c.spot ? `  Spot ${c.spot}` : ''}`);
  }
  L.push('');

  rule('TYPEFACES', '-');
  const fam = (id: string) => { const f = getFamily(id); return `${f.name}${f.classification ? ` (${f.classification})` : ''}`; };
  L.push(`Headlines & logo   ${fam(k.fonts.headline)}`, `Body               ${fam(k.fonts.body)}`, `Accent             ${fam(k.fonts.accent)}`);
  const uploaded = (project.fonts ?? []).map((f) => f.family).filter((v, i, a) => v && a.indexOf(v) === i);
  if (uploaded.length) L.push(`Uploaded           ${uploaded.join(', ')} (licensed separately; the project file carries them for editing)`);
  L.push('Font files are not part of this kit: install the typefaces from their foundry or Google Fonts to set new text.', '');

  if (issues.length) {
    rule('NOT INCLUDED OR INCOMPLETE', '-');
    for (const i of issues) {
      const head = i.kind === 'unavailable' ? 'Not available in this version' : i.kind === 'error' ? 'Failed' : 'Note';
      L.push(`- ${i.item} — ${head}: ${i.message}`);
    }
    L.push('');
  }

  rule('FILE INDEX', '-');
  const pw = Math.min(90, Math.max(...written.map((f) => [...f.path].length), 10));
  for (const f of written) L.push(`${f.path.padEnd(pw)}  ${fmtBytes(f.size).padStart(9)}`);
  L.push('README.txt', '');
  return L.join('\r\n');
}
