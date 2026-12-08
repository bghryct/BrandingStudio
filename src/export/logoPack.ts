/**
 * The logo pack: every logo variant (lockup, stacked, wordmark, mark, badge, monogram) in four
 * colourways (full colour, black, white, and reversed on the primary colour) as SVG (type as
 * outlines) and transparent PNG at two sizes, trimmed to the artwork; a favicon and app-icon set
 * (favicon.ico with real ICO encoding of 16, 32 and 48 px PNGs, favicon.svg, the 180 px Apple
 * touch icon, Android 192 and 512, a maskable icon with the safe-zone padding, a web manifest and
 * the HTML to paste); and a 400 × 400 social avatar.
 *
 * One-colour versions are true one-colour artwork: details the full-colour logo paints in a
 * contrasting colour (a letter in a circle, the vein of a leaf) are knocked out — a mask in the
 * SVG, cut out of the PNG — so the white logo works on a photo and the black one on any paper.
 */
import type { LogoVariant, Project } from '../model/types';
import type { Prim, Paint } from '../render/primitives';
import { compileElementLocal, type CompileContext } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas, preloadImages } from '../render/canvasBackend';
import { makeLogo } from '../model/factory';
import { brandColors, onColor } from '../engine/generators/logo';
import { ensureProjectFonts, useFontStore } from '../engine/fonts';
import { safeName } from '../ui/projectIO';

export type LogoColourway = 'full-colour' | 'black' | 'white' | 'on-primary';

export const LOGO_VARIANTS: { id: LogoVariant; label: string; w: number; h: number }[] = [
  { id: 'lockup', label: 'Lockup', w: 480, h: 120 },
  { id: 'stacked', label: 'Stacked', w: 360, h: 300 },
  { id: 'wordmark', label: 'Wordmark', w: 480, h: 110 },
  { id: 'mark', label: 'Mark', w: 240, h: 240 },
  { id: 'badge', label: 'Badge', w: 300, h: 300 },
  { id: 'monogram', label: 'Monogram', w: 240, h: 240 },
];

export const LOGO_COLOURWAYS: { id: LogoColourway; label: string; hint: string }[] = [
  { id: 'full-colour', label: 'Full colour', hint: 'Transparent, for light backgrounds' },
  { id: 'black', label: 'Black', hint: 'One colour, transparent' },
  { id: 'white', label: 'White', hint: 'One colour, transparent, for dark backgrounds and photos' },
  { id: 'on-primary', label: 'On primary', hint: 'Reversed on the primary colour, with clear space' },
];

export interface LogoPackOptions {
  svg: boolean;
  png: boolean;
  /** PNG long edges, px. */
  pngSizes: number[];
  icons: boolean;
  avatar: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
}

export const DEFAULT_LOGO_PNG_SIZES = [1000, 3000];

export interface PackFile {
  path: string;
  data: Blob | Uint8Array | string;
}

/** Sentinel knock-out colour: light (so the generator picks it for details) and never a brand colour. */
const KNOCK = '#fefdfe';

/** The variants a project's logo has: an uploaded logo replaces every generated one but the wordmark. */
export function logoVariantsOf(project: Project): { id: LogoVariant; label: string; w: number; h: number; file: string }[] {
  const up = project.brand.logo.assetId && project.assets[project.brand.logo.assetId];
  if (up) {
    const a = project.assets[project.brand.logo.assetId!];
    const r = a.width && a.height ? a.width / a.height : 1;
    const w = r >= 1 ? 480 : 480 * r, h = r >= 1 ? 480 / r : 480;
    return [{ id: 'lockup', label: 'Logo', w, h, file: 'logo' }, { ...LOGO_VARIANTS[2], file: 'wordmark' }];
  }
  return LOGO_VARIANTS.map((v) => ({ ...v, file: v.id }));
}

/** Files the pack writes (for estimates). */
export function logoPackCount(project: Project, o: Pick<LogoPackOptions, 'svg' | 'png' | 'pngSizes' | 'icons' | 'avatar'>): number {
  const per = (o.svg ? 1 : 0) + (o.png ? o.pngSizes.length : 0);
  return logoVariantsOf(project).length * LOGO_COLOURWAYS.length * per + (o.icons ? ICON_FILES : 0) + (o.avatar ? 1 : 0);
}

/* -------------------------------------------------------------------------- */
/* Artwork                                                                     */
/* -------------------------------------------------------------------------- */

const mono = (c: LogoColourway) => c !== 'full-colour';

/** The colour a one-colour version is drawn in. */
function inkOf(project: Project, c: LogoColourway): string {
  if (c === 'black') return '#000000';
  if (c === 'white') return '#ffffff';
  return onColor(brandColors(project.brand).primary);
}

/** Logo primitives in the element box (0, 0, w, h). One-colour versions use the knock-out sentinel. */
function rawPrims(project: Project, variant: LogoVariant, w: number, h: number, colourway: LogoColourway): Prim[] {
  if (!mono(colourway)) {
    const ctx: CompileContext = { project, product: null, surface: null };
    return compileElementLocal(makeLogo({ variant, w, h }), ctx);
  }
  const ink = inkOf(project, colourway);
  // Background and neutral become the sentinel, so the details the generator paints in them are
  // recognisable; the badge's accent (its ring and mark sit on the disc) is knocked out too.
  const palette = project.brand.palette.filter((s) => s.role !== 'background' && s.role !== 'neutral');
  palette.push({ id: '_k1', name: 'k', hex: KNOCK, role: 'background' }, { id: '_k2', name: 'k', hex: KNOCK, role: 'neutral' });
  const p2: Project = { ...project, brand: { ...project.brand, palette } };
  const ctx: CompileContext = { project: p2, product: null, surface: null };
  return compileElementLocal(makeLogo({ variant, w, h, color: ink, color2: variant === 'badge' ? KNOCK : ink }), ctx);
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Split one-colour artwork into what is inked (recoloured to `ink`) and what is knocked out
 * (the sentinel, and the contrasting colour the generator puts on an ink disc).
 */
function splitKnock(prims: Prim[], ink: string): { ink: Prim[]; knock: Prim[]; hasImages: boolean } {
  const knockColours = [KNOCK, onColor(ink)].filter((c) => !same(c, ink));
  const isKnock = (p: Paint | null | undefined) => typeof p === 'string' && knockColours.some((k) => same(k, p));
  let hasImages = false;
  const walk = (ps: Prim[], keepKnock: boolean): Prim[] => {
    const out: Prim[] = [];
    for (const p of ps) {
      switch (p.t) {
        case 'path': {
          const fill = p.fill == null ? null : isKnock(p.fill) === keepKnock ? (keepKnock ? '#000000' : ink) : null;
          const stroke = p.stroke == null ? null : isKnock(p.stroke) === keepKnock ? (keepKnock ? '#000000' : ink) : null;
          if (fill || stroke) out.push({ ...p, fill, stroke });
          break;
        }
        case 'text': {
          const runs = p.runs.filter((r) => isKnock(r.color) === keepKnock).map((r) => ({ ...r, color: keepKnock ? '#000000' : ink }));
          if (runs.length) out.push({ ...p, runs });
          break;
        }
        case 'group': {
          const children = walk(p.children, keepKnock);
          if (children.length) out.push({ ...p, children });
          break;
        }
        default:
          // Placed bitmaps and rasters: inked (the PNG and SVG tint them to the one colour).
          if (!keepKnock) { out.push(p); hasImages = true; }
      }
    }
    return out;
  };
  const inkPrims = walk(prims, false);
  const knock = walk(prims, true);
  return { ink: inkPrims, knock, hasImages };
}

export interface LogoArt {
  /** Trimmed box of the artwork (pt), clear space included. */
  box: { x: number; y: number; w: number; h: number };
  ink: Prim[];
  knock: Prim[];
  /** Tint everything inked to this colour (one-colour versions). */
  tint: string | null;
  background: string | null;
  hasImages: boolean;
}

/** Bounds of the painted pixels of prims in a box, in the box's units (null when nothing is painted). */
function paintedBounds(prims: Prim[], box: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } | null {
  const ppp = 1200 / Math.max(box.w, box.h);
  const c = renderToCanvas(prims, box, ppp);
  const ctx = c.getContext('2d', { willReadFrequently: true }) ?? c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const sx = box.w / c.width, sy = box.h / c.height;
  return { x: box.x + x0 * sx, y: box.y + y0 * sy, w: (x1 - x0 + 1) * sx, h: (y1 - y0 + 1) * sy };
}

const boundsCache = new WeakMap<object, Map<string, { x: number; y: number; w: number; h: number }>>();

/** The artwork of one variant in one colourway, trimmed (bounds shared by every colourway). */
export function logoArt(project: Project, variant: LogoVariant, w: number, h: number, colourway: LogoColourway, o: { clearSpace?: number } = {}): LogoArt {
  const full = rawPrims(project, variant, w, h, 'full-colour');
  let cache = boundsCache.get(project.brand);
  if (!cache) { cache = new Map(); boundsCache.set(project.brand, cache); }
  const key = `${variant}|${w}|${h}|${useFontStore.getState().version}|${project.brand.logo.assetId ? project.assets[project.brand.logo.assetId]?.src.length ?? 0 : 0}`;
  let b = cache.get(key);
  if (!b) {
    const m = Math.max(w, h) * 0.12;
    b = paintedBounds(full, { x: -m, y: -m, w: w + 2 * m, h: h + 2 * m }) ?? { x: 0, y: 0, w, h };
    cache.set(key, b);
  }
  const reversed = colourway === 'on-primary';
  // Clear space around the reversed logo: about a third of its height (of a wordmark's line, at
  // least a fifth of its width, so a long wordmark doesn't sit on a thin band).
  const pad = reversed ? (o.clearSpace ?? 0.3) * Math.max(Math.min(b.w, b.h), 0.18 * Math.max(b.w, b.h)) : Math.max(b.w, b.h) * 0.012;
  const box = { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad };
  if (!mono(colourway)) return { box, ink: full, knock: [], tint: null, background: null, hasImages: false };
  const ink = inkOf(project, colourway);
  const split = splitKnock(rawPrims(project, variant, w, h, colourway), ink);
  return { box, ink: split.ink, knock: split.knock, tint: ink, background: reversed ? brandColors(project.brand).primary : null, hasImages: split.hasImages };
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n = (v: number) => String(+v.toFixed(3));

/** The artwork as a standalone SVG document. */
export function logoArtSvg(art: LogoArt, title: string, id = 'logo'): string {
  const { box } = art;
  const vb = `${n(box.x)} ${n(box.y)} ${n(box.w)} ${n(box.h)}`;
  const pre = id.replace(/[^a-z0-9]/gi, '') || 'logo';
  let defs = '';
  let attrs = '';
  if (art.knock.length) {
    defs += `<mask id="${pre}-knock" maskUnits="userSpaceOnUse" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}"><rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" fill="#ffffff"/>${primsToSvg(art.knock, { pxPerPt: 4, idPrefix: `${pre}k`, outlineText: true })}</mask>`;
    attrs += ` mask="url(#${pre}-knock)"`;
  }
  if (art.tint && art.hasImages) {
    defs += `<filter id="${pre}-tint" color-interpolation-filters="sRGB"><feFlood flood-color="${art.tint}"/><feComposite in2="SourceAlpha" operator="in"/></filter>`;
    attrs += ` filter="url(#${pre}-tint)"`;
  }
  const bg = art.background ? `<rect id="Background" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" fill="${art.background}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.round(box.w)}" height="${Math.round(box.h)}" viewBox="${vb}">
<title>${esc(title)}</title>
${defs ? `<defs>${defs}</defs>\n` : ''}${bg}<g id="Logo"${attrs}>${primsToSvg(art.ink, { pxPerPt: 4, idPrefix: `${pre}i`, outlineText: true })}</g>
</svg>
`;
}

/** The artwork on a canvas whose long edge is `long` px (or exactly w × h with `fit`). */
export function logoArtCanvas(art: LogoArt, size: { long: number } | { w: number; h: number; inset: number }): HTMLCanvasElement {
  let box = art.box;
  let W: number, H: number;
  if ('long' in size) {
    const k = size.long / Math.max(box.w, box.h);
    W = Math.max(1, Math.round(box.w * k)); H = Math.max(1, Math.round(box.h * k));
  } else {
    // Fit the trimmed artwork (without its own clear space) inside the canvas minus the inset.
    W = size.w; H = size.h;
    const k = Math.min((W * (1 - 2 * size.inset)) / box.w, (H * (1 - 2 * size.inset)) / box.h);
    const bw = W / k, bh = H / k;
    box = { x: box.x + box.w / 2 - bw / 2, y: box.y + box.h / 2 - bh / 2, w: bw, h: bh };
  }
  const ppp = W / box.w;
  const ink = renderToCanvas(art.ink, box, ppp);
  // renderToCanvas rounds the size: draw into exactly W × H.
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  const ictx = ink.getContext('2d')!;
  // renderToCanvas leaves its pt → px transform on the context: composite in pixels.
  ictx.setTransform(1, 0, 0, 1, 0, 0);
  if (art.tint) {
    ictx.globalCompositeOperation = 'source-in';
    ictx.fillStyle = art.tint;
    ictx.fillRect(0, 0, ink.width, ink.height);
  }
  if (art.knock.length) {
    const k = renderToCanvas(art.knock, box, ppp);
    ictx.globalCompositeOperation = 'destination-out';
    ictx.drawImage(k, 0, 0);
  }
  ictx.globalCompositeOperation = 'source-over';
  if (art.background) {
    ctx.fillStyle = art.background;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.drawImage(ink, 0, 0, W, H);
  return out;
}

export const canvasPng = (c: HTMLCanvasElement, type = 'image/png', quality?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('the image could not be encoded (too large for this browser?)'))), type, quality));

/* -------------------------------------------------------------------------- */
/* ICO                                                                         */
/* -------------------------------------------------------------------------- */

/**
 * An .ico of PNG images (Windows Vista and later, every current browser): the ICONDIR header,
 * one 16-byte ICONDIRENTRY per image (a width or height of 256 is written as 0), then the PNGs.
 */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const head = 6 + 16 * images.length;
  const total = head + images.reduce((s, i) => s + i.png.length, 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true);                 // reserved
  dv.setUint16(2, 1, true);                 // type: icon
  dv.setUint16(4, images.length, true);
  let offset = head;
  images.forEach((img, i) => {
    const e = 6 + 16 * i;
    const s = Math.max(1, Math.min(256, Math.round(img.size)));
    out[e] = s >= 256 ? 0 : s;              // width
    out[e + 1] = s >= 256 ? 0 : s;          // height
    out[e + 2] = 0;                         // colours in palette (0: no palette)
    out[e + 3] = 0;                         // reserved
    dv.setUint16(e + 4, 1, true);           // colour planes
    dv.setUint16(e + 6, 32, true);          // bits per pixel
    dv.setUint32(e + 8, img.png.length, true);
    dv.setUint32(e + 12, offset, true);
    out.set(img.png, offset);
    offset += img.png.length;
  });
  return out;
}

/* -------------------------------------------------------------------------- */
/* The pack                                                                    */
/* -------------------------------------------------------------------------- */

/** Files of the icon set: ico, svg, 16/32/48 PNG, apple 180, android 192/512, maskable 192/512, manifest, snippet. */
const ICON_FILES = 12;

/** The art used for icons: the mark (or monogram when the brand has no mark). */
function iconVariant(project: Project): LogoVariant {
  const up = project.brand.logo.assetId && project.assets[project.brand.logo.assetId];
  if (up) return 'mark';
  return project.brand.logo.mark === 'none' ? 'monogram' : 'mark';
}

/**
 * Write the logo pack through `emit` (paths relative to the pack's folder), file by file, so a
 * large pack never sits in memory at once.
 */
export async function writeLogoPack(project: Project, o: LogoPackOptions, emit: (f: PackFile) => Promise<void>): Promise<void> {
  await ensureProjectFonts(project);
  const brand = safeName(project.brand.name);
  const variants = logoVariantsOf(project);
  const total = Math.max(1, logoPackCount(project, o));
  let done = 0;
  const tick = async (label: string) => {
    done++;
    o.onProgress?.(Math.min(1, done / total), label);
    if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    // Let the page breathe between files (progress bar, Cancel button).
    await new Promise((r) => setTimeout(r, 0));
  };
  const name = project.brand.name || 'Brand';
  for (const v of variants) {
    for (const cw of LOGO_COLOURWAYS) {
      const art = logoArt(project, v.id, v.w, v.h, cw.id);
      await preloadImages([...art.ink, ...art.knock]);
      const stem = `${brand}-${v.file}-${cw.id}`;
      if (o.svg) {
        await emit({ path: `SVG/${stem}.svg`, data: logoArtSvg(art, `${name} — ${v.label}, ${cw.label.toLowerCase()}`, `${v.file}-${cw.id}`) });
        await tick(`${v.label} · ${cw.label} · SVG`);
      }
      if (o.png) {
        for (const long of o.pngSizes) {
          await emit({ path: `PNG/${stem}-${long}px.png`, data: await canvasPng(logoArtCanvas(art, { long })) });
          await tick(`${v.label} · ${cw.label} · ${long} px`);
        }
      }
    }
  }
  if (o.icons || o.avatar) {
    const iv = iconVariant(project);
    const spec = variants.find((v) => v.id === iv) ?? LOGO_VARIANTS[3];
    // Favicons: the full-colour mark on transparent, filling the square.
    const fav = logoArt(project, iv, spec.w, spec.h, 'full-colour');
    // App icons and the avatar: the reversed mark on the primary colour.
    const tile = logoArt(project, iv, spec.w, spec.h, 'on-primary', { clearSpace: 0 });
    await preloadImages([...fav.ink, ...tile.ink]);
    const square = async (art: LogoArt, s: number, inset: number) => canvasPng(logoArtCanvas(art, { w: s, h: s, inset }));
    if (o.icons) {
      const dir = 'Favicon & app icons';
      const icoParts: { size: number; png: Uint8Array }[] = [];
      for (const s of [16, 32, 48]) {
        const png = await square(fav, s, s <= 16 ? 0 : 0.04);
        icoParts.push({ size: s, png: new Uint8Array(await png.arrayBuffer()) });
        if (s !== 48) { await emit({ path: `${dir}/favicon-${s}x${s}.png`, data: png }); await tick(`Favicon ${s} px`); }
      }
      await emit({ path: `${dir}/favicon.ico`, data: encodeIco(icoParts) });
      await tick('favicon.ico');
      await emit({ path: `${dir}/favicon.svg`, data: logoArtSvg(squareArt(fav), `${name} favicon`, 'favicon') });
      await tick('favicon.svg');
      await emit({ path: `${dir}/favicon-48x48.png`, data: new Blob([icoParts[2].png.slice().buffer as ArrayBuffer], { type: 'image/png' }) });
      await tick('Favicon 48 px');
      await emit({ path: `${dir}/apple-touch-icon.png`, data: await square(tile, 180, 0.2) });
      await tick('Apple touch icon');
      for (const s of [192, 512]) { await emit({ path: `${dir}/android-chrome-${s}x${s}.png`, data: await square(tile, s, 0.2) }); await tick(`Android ${s} px`); }
      // Maskable: launchers crop to a circle (or squircle) of 80 % of the width; keep the mark well inside it.
      for (const s of [192, 512]) { await emit({ path: `${dir}/maskable-icon-${s}x${s}.png`, data: await square(tile, s, 0.3) }); await tick(`Maskable ${s} px`); }
      const primary = brandColors(project.brand).primary, bg = brandColors(project.brand).background;
      const manifest = {
        name, short_name: name.length > 12 ? name.split(/\s+/)[0].slice(0, 12) : name,
        icons: [
          { src: 'android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        theme_color: primary, background_color: bg, display: 'standalone',
      };
      await emit({ path: `${dir}/site.webmanifest`, data: `${JSON.stringify(manifest, null, 2)}\n` });
      await tick('Web manifest');
      await emit({
        path: `${dir}/favicon-snippet.html`,
        data: `<!-- ${name.replace(/-{2,}/g, '–')}: paste into <head>; put the files at the site root. -->
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="${primary}">
`,
      });
      await tick('HTML snippet');
    }
    if (o.avatar) {
      // Platforms crop avatars to a circle: the mark sits inside it.
      await emit({ path: `Social avatar/${brand}-avatar-400x400.png`, data: await square(tile, 400, 0.24) });
      await tick('Social avatar');
    }
  }
}

/** The art in a square box (favicon.svg), centred. */
function squareArt(art: LogoArt): LogoArt {
  const s = Math.max(art.box.w, art.box.h);
  return { ...art, box: { x: art.box.x + art.box.w / 2 - s / 2, y: art.box.y + art.box.h / 2 - s / 2, w: s, h: s } };
}

/** A small SVG preview of a variant in a colourway (for the Deliver view). */
export function logoPreviewSvg(project: Project, variant: LogoVariant, colourway: LogoColourway): { markup: string; box: LogoArt['box']; background: string | null } {
  const v = logoVariantsOf(project).find((x) => x.id === variant) ?? LOGO_VARIANTS.find((x) => x.id === variant)!;
  const art = logoArt(project, variant, v.w, v.h, colourway);
  const id = `pv${variant}${colourway}`.replace(/[^a-z0-9]/gi, '');
  let defs = '';
  let attrs = '';
  if (art.knock.length) {
    const b = art.box;
    defs = `<mask id="${id}" maskUnits="userSpaceOnUse" x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}"><rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" fill="#fff"/>${primsToSvg(art.knock, { pxPerPt: 1, idPrefix: `${id}k` })}</mask>`;
    attrs = ` mask="url(#${id})"`;
  }
  return { markup: `${defs ? `<defs>${defs}</defs>` : ''}<g${attrs}>${primsToSvg(art.ink, { pxPerPt: 1, idPrefix: `${id}i` })}</g>`, box: art.box, background: art.background };
}
