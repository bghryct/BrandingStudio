/**
 * The brand book's page kit: format sizes, the 12-column grid, a colour scheme drawn from the
 * palette, and the drawing helpers every section shares (text frames that measure themselves,
 * logo art fitted to a box, rules, tiles, badges, the page header and the running footer).
 *
 * Pages are designed in "book units": the page scaled so its height or width matches A4
 * landscape (842 × 595 pt). Letter and 16:9 slides then only change the proportions, and every
 * size below reads as points on an A4 page. The finished page is one group scaled by `k`.
 */
import type { BookFormat, BrandKit, LogoVariant, Project, TextAlign } from '../../model/types';
import type { Matrix, Prim } from '../primitives';
import { IDENTITY, applyMatrix, circlePath, multiply, rectPath, scale, translate } from '../primitives';
import { compileElementLocal, layoutText, type CompileContext } from '../compile';
import type { FrameLayout } from '../../engine/textLayout';
import { makeLogo, makeText, textStyle } from '../../model/factory';
import { luminance, mix, parseColor } from '../../lib/color';
import { brandColors, onColor } from '../../engine/generators/logo';
import { useFontStore, resolveFont, measure, fontMetrics } from '../../engine/fonts';
import { parsePath } from '../../lib/pathData';
import type { ResolvedBook } from './settings';

export const FORMATS: Record<BookFormat, { label: string; short: string; w: number; h: number }> = {
  a4: { label: 'A4 landscape', short: 'A4', w: 841.89, h: 595.28 },
  letter: { label: 'US Letter landscape', short: 'Letter', w: 792, h: 612 },
  slides: { label: 'Slides 16:9 (1920 × 1080)', short: 'Slides', w: 1920, h: 1080 },
};

const A4W = 841.89, A4H = 595.28;

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function saturation(hex: string): number {
  const { r, g, b } = parseColor(hex);
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255;
  const l = (mx + mn) / 2;
  return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
}

/** The inks of one kind of page: a light paper page or a page in the brand's colour. */
export interface Scheme {
  ground: string;
  ink: string;
  muted: string;
  /** Hairlines. */
  faint: string;
  /** Panels and tiles that sit on the ground. */
  tile: string;
  /** Section numbers and small emphasis. */
  hi: string;
}

/* -------------------------------------------------------------------------- */
/* The book                                                                    */
/* -------------------------------------------------------------------------- */

export interface Book {
  project: Project;
  brand: BrandKit;
  settings: ResolvedBook;
  format: BookFormat;
  /** Page size in pt. */
  pw: number; ph: number;
  /** Book units → pt. */
  k: number;
  /** Page size in book units. */
  W: number; H: number;
  pal: { primary: string; secondary: string; accent: string; neutral: string; background: string };
  light: Scheme;
  /** Pages set in the primary colour (cover, statements, back cover). */
  brandPage: Scheme;
  font: { head: string; body: string; accent: string; mono: string; headWeight: number };
  ctx: CompileContext;
}

/** Side margin, top margin, content top and bottom (book units). */
export const M = 46, TOP = 40, RULE = 104, CT = 128;
export const GUTTER = 14;
export const contentBottom = (b: Book) => b.H - 60;

export function makeBook(project: Project, settings: ResolvedBook): Book {
  const f = FORMATS[settings.format];
  const k = Math.min(f.w / A4W, f.h / A4H);
  const brand = project.brand;
  const c = brandColors(brand);
  const paper = luminance(c.background) >= 0.72 ? c.background : '#fbfaf7';
  const ink = luminance(c.neutral) < 0.06 && contrast(c.neutral, paper) >= 10 ? c.neutral : '#17161b';
  // The colour for section numbers: the most vivid brand colour that still reads as small type.
  const hi = [c.primary, c.accent, c.secondary].find((x) => saturation(x) > 0.3 && contrast(x, paper) >= 3)
    ?? (contrast(c.primary, paper) >= 3 ? c.primary : ink);
  const light: Scheme = { ground: paper, ink, muted: mix(ink, paper, 0.4), faint: mix(ink, paper, 0.84), tile: mix(ink, paper, 0.945), hi };
  const on = onColor(c.primary);
  const brandHi = [c.accent, c.secondary].find((x) => contrast(x, c.primary) >= 2.6) ?? on;
  const brandPage: Scheme = { ground: c.primary, ink: on, muted: mix(on, c.primary, 0.3), faint: mix(on, c.primary, 0.72), tile: mix(on, c.primary, 0.9), hi: brandHi };
  return {
    project, brand, settings, format: settings.format, pw: f.w, ph: f.h, k, W: f.w / k, H: f.h / k,
    pal: { primary: c.primary, secondary: c.secondary, accent: c.accent, neutral: c.neutral, background: c.background },
    light, brandPage,
    font: { head: brand.fonts.headline, body: brand.fonts.body, accent: brand.fonts.accent, mono: 'ibm-plex-mono', headWeight: Math.max(500, Math.min(700, brand.logo.weight || 600)) },
    ctx: { project, product: null, surface: null },
  };
}

/** Column `i` (0–11) spanning `span` columns of the 12-column grid. */
export function col(b: Book, i: number, span = 1): { x: number; w: number } {
  const cw = (b.W - 2 * M - 11 * GUTTER) / 12;
  return { x: M + i * (cw + GUTTER), w: span * cw + (span - 1) * GUTTER };
}

export interface Box { x: number; y: number; w: number; h: number }

/** A page before it has its place in the book. */
export interface Draft { title: string; scheme: Scheme; body: Prim[]; footer: boolean }

/* -------------------------------------------------------------------------- */
/* Text                                                                        */
/* -------------------------------------------------------------------------- */

export interface TextSpec {
  font: string;
  size: number;
  leading?: number;
  weight?: number;
  italic?: boolean;
  color: string;
  /** Thousandths of an em. */
  tracking?: number;
  caps?: boolean;
  align?: TextAlign;
  features?: Record<string, boolean>;
}

export interface FrameOpts {
  /** Frame height: text that doesn't fit shrinks until it does. */
  h?: number;
  /** One line: shrink to the width. */
  fit?: boolean;
  va?: 'top' | 'middle' | 'bottom';
  /** The text carries the engine's inline markup (`**bold**`); otherwise it is set literally. */
  markup?: boolean;
}

export interface TextResult {
  /** Bottom of the last line (descenders included), relative to the frame top. */
  bottom: number;
  lines: number;
  size: number;
}

/** Text as the engine would read it, with its markup characters escaped. */
export const lit = (s: string) => s.replace(/[\\*^{<[]/g, '\\$&').replace(/^(#|-{3})/gm, '\\$1');

/*
 * Laid-out frames by content: the pages are rebuilt on every edit, but most of their text is the
 * same as last time, and setting it again is the costly part.
 */
const layouts = new Map<string, FrameLayout>();

function frameLayout(b: Book, text: string, w: number, h: number, s: TextSpec, fit: boolean, va: FrameOpts['va']): FrameLayout {
  const key = JSON.stringify([useFontStore.getState().version, text, Math.round(w * 100), Math.round(h * 100), s, fit, va]);
  const hit = layouts.get(key);
  if (hit) { layouts.delete(key); layouts.set(key, hit); return hit; }
  const el = makeText({
    text, x: 0, y: 0, w: Math.max(1, w), h: Math.max(1, h), autoFit: fit, verticalAlign: va ?? 'top',
    style: textStyle({
      fontFamily: s.font, fontSize: s.size, leading: s.leading ?? Math.round(s.size * 1.32 * 100) / 100, weight: s.weight ?? 400, italic: !!s.italic,
      color: s.color, tracking: s.tracking ?? 0, align: s.align ?? 'left', textTransform: s.caps ? 'uppercase' : 'none',
      hyphenate: false, features: s.features ?? {},
    }),
  });
  const layout = layoutText(el, b.ctx);
  layouts.set(key, layout);
  if (layouts.size > 2500) layouts.delete(layouts.keys().next().value!);
  return layout;
}

function firstRunSize(prims: Prim[]): number | null {
  for (const p of prims) {
    if (p.t === 'text' && p.runs.length) return p.runs[0].size;
    if (p.t === 'group') { const s = firstRunSize(p.children); if (s) return s; }
  }
  return null;
}

/** Width of one line of text (no wrapping). */
export function textWidth(s: TextSpec, text: string): number {
  const t = s.caps ? text.toUpperCase() : text;
  const font = resolveFont({ family: s.font, weight: s.weight ?? 400, italic: !!s.italic });
  return measure(t, font, s.size) + ((s.tracking ?? 0) / 1000) * s.size * t.length;
}

/* -------------------------------------------------------------------------- */
/* Geometry                                                                    */
/* -------------------------------------------------------------------------- */

/** Bounds of primitives (path control points, text cap height to descender, images). */
export function primBounds(prims: Prim[], m: Matrix = IDENTITY): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    const [px, py] = applyMatrix(m, x, y);
    x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
  };
  const rect = (x: number, y: number, w: number, h: number) => { add(x, y); add(x + w, y); add(x, y + h); add(x + w, y + h); };
  for (const p of prims) {
    switch (p.t) {
      case 'path':
        for (const s of parsePath(p.d)) {
          if (s.c === 'Z') continue;
          if (s.c === 'C') { add(s.x1, s.y1); add(s.x2, s.y2); }
          add(s.x, s.y);
        }
        break;
      case 'text':
        for (const r of p.runs) {
          const fm = fontMetrics(r.font);
          const desc = /[gjpqyQJ,;(){}[\]]/.test(r.text) ? -fm.descender * r.size : 0;
          rect(r.x, r.y - fm.capHeight * r.size * 1.02, r.width, fm.capHeight * r.size * 1.02 + desc);
        }
        break;
      case 'image':
        if (p.clip) rect(p.clip.x, p.clip.y, p.clip.w, p.clip.h); else rect(p.x, p.y, p.w, p.h);
        break;
      case 'raster':
        rect(p.x, p.y, p.w, p.h);
        break;
      case 'group': {
        const inner = primBounds(p.children, p.matrix ? multiply(m, p.matrix) : m);
        if (inner) { x0 = Math.min(x0, inner.x); y0 = Math.min(y0, inner.y); x1 = Math.max(x1, inner.x + inner.w); y1 = Math.max(y1, inner.y + inner.h); }
        break;
      }
    }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** Fit a w × h box into `into` keeping its proportions (centred unless aligned). */
export function fitBox(w: number, h: number, into: Box, align: 'center' | 'left' | 'right' = 'center', valign: 'middle' | 'top' | 'bottom' = 'middle', maxScale = Infinity): { s: number; x: number; y: number } {
  const s = Math.min(into.w / Math.max(w, 1e-6), into.h / Math.max(h, 1e-6), maxScale);
  const x = align === 'left' ? into.x : align === 'right' ? into.x + into.w - w * s : into.x + (into.w - w * s) / 2;
  const y = valign === 'top' ? into.y : valign === 'bottom' ? into.y + into.h - h * s : into.y + (into.h - h * s) / 2;
  return { s, x, y };
}

/* -------------------------------------------------------------------------- */
/* Logo art                                                                    */
/* -------------------------------------------------------------------------- */

/** The natural box each arrangement is drawn in (the generator fits type to it). */
const LOGO_BOX: Record<LogoVariant, [number, number]> = {
  lockup: [520, 120], stacked: [320, 270], wordmark: [520, 110], mark: [240, 240], badge: [240, 240], monogram: [240, 240],
};

export interface LogoArt { prims: Prim[]; bounds: Box }

const logoCache = new WeakMap<BrandKit, Map<string, LogoArt>>();

/** The logo in one arrangement, with its true bounds (the generator leaves space around type). */
export function logoArt(b: Book, variant: LogoVariant, color: string | null = null, color2: string | null = null): LogoArt {
  const assetKey = b.brand.logo.assetId ? (b.project.assets[b.brand.logo.assetId] ? 'a' : 'x') : '-';
  const key = `${variant}|${color}|${color2}|${useFontStore.getState().version}|${assetKey}`;
  let m = logoCache.get(b.brand);
  if (!m) { m = new Map(); logoCache.set(b.brand, m); }
  const hit = m.get(key);
  if (hit) return hit;
  const [w, h] = LOGO_BOX[variant];
  const prims = compileElementLocal(makeLogo({ variant, x: 0, y: 0, w, h, color, color2 }), b.ctx);
  const art = { prims, bounds: primBounds(prims) ?? { x: 0, y: 0, w, h } };
  m.set(key, art);
  return art;
}

/** Whether the logo is the user's uploaded artwork (no separate mark to show). */
export const uploadedLogo = (b: Book) => !!(b.brand.logo.assetId && b.project.assets[b.brand.logo.assetId]);

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

export class Page {
  readonly out: Prim[] = [];
  constructor(readonly b: Book, readonly sc: Scheme, ground = true) {
    if (ground) this.out.push({ t: 'path', d: rectPath(0, 0, b.W, b.H), fill: sc.ground });
  }

  /** A page of the same book and scheme without a ground, for building a group. */
  layer(): Page { return new Page(this.b, this.sc, false); }

  /** One page of the book as a draft (the footer and folio are added once the order is known). */
  draft(title: string, footer = true): Draft { return { title, scheme: this.sc, body: this.out, footer }; }

  add(...p: Prim[]) { this.out.push(...p); }

  rect(x: number, y: number, w: number, h: number, fill: string | null, o: { r?: number; stroke?: string; sw?: number; opacity?: number } = {}) {
    this.out.push({ t: 'path', d: rectPath(x, y, w, h, o.r ?? 0), fill, stroke: o.stroke ?? null, strokeWidth: o.sw ?? 0.5, opacity: o.opacity });
  }

  /** A rectangle that shows on its ground: a hairline when the fill is close to it. */
  swatch(x: number, y: number, w: number, h: number, fill: string, ground = this.sc.ground, r = 0) {
    const edge = contrast(fill, ground) < 1.15 ? mix(this.sc.ink, ground, 0.8) : undefined;
    this.rect(x, y, w, h, fill, { r, stroke: edge, sw: 0.5 });
  }

  line(x1: number, y1: number, x2: number, y2: number, color = this.sc.faint, sw = 0.5, dash?: number[]) {
    this.out.push({ t: 'path', d: `M${x1} ${y1}L${x2} ${y2}`, stroke: color, strokeWidth: sw, dash, fill: null });
  }

  /** Set text in a frame at (x, y) — y is the cap height of the first line. */
  text(text: string, x: number, y: number, w: number, s: TextSpec, o: FrameOpts = {}): TextResult {
    if (!text.trim() || w <= 1) return { bottom: 0, lines: 0, size: s.size };
    const src = o.markup ? text : lit(text);
    const lead = s.leading ?? s.size * 1.32;
    let layout: FrameLayout;
    if (o.fit) layout = frameLayout(this.b, src, w, o.h ?? lead * 1.25, s, true, o.va);
    else if (o.h != null) {
      layout = frameLayout(this.b, src, w, o.h, s, false, o.va);
      if (layout.overflow) layout = frameLayout(this.b, src, w, o.h, s, true, o.va);
    } else layout = frameLayout(this.b, src, w, 4000, s, false, 'top');
    this.out.push({ t: 'group', matrix: translate(x, y), children: layout.prims });
    const size = firstRunSize(layout.prims) ?? s.size;
    const last = layout.baselines.length ? layout.baselines[layout.baselines.length - 1] : 0;
    return { bottom: last + size * 0.3, lines: layout.lineCount, size };
  }

  /** Height text would take in a frame of width w (bottom of the last line), without setting it. */
  measure(text: string, w: number, s: TextSpec): number {
    if (!text.trim() || w <= 1) return 0;
    const layout = frameLayout(this.b, lit(text), w, 4000, s, false, 'top');
    const last = layout.baselines.length ? layout.baselines[layout.baselines.length - 1] : 0;
    return last + s.size * 0.3;
  }

  /** The logo fitted into a box. Returns where it landed. */
  logo(variant: LogoVariant, box: Box, o: { color?: string | null; color2?: string | null; align?: 'center' | 'left' | 'right'; valign?: 'middle' | 'top' | 'bottom'; opacity?: number; maxScale?: number } = {}): Box {
    const art = logoArt(this.b, variant, o.color ?? null, o.color2 ?? null);
    const f = fitBox(art.bounds.w, art.bounds.h, box, o.align, o.valign, o.maxScale);
    this.out.push({ t: 'group', matrix: multiply(translate(f.x, f.y), multiply(scale(f.s), translate(-art.bounds.x, -art.bounds.y))), opacity: o.opacity, children: art.prims });
    return { x: f.x, y: f.y, w: art.bounds.w * f.s, h: art.bounds.h * f.s };
  }

  /** A round ✓ (do) or ✕ (don't) badge. */
  verdict(kind: 'do' | 'dont', cx: number, cy: number, r: number) {
    const fill = kind === 'do' ? '#23935a' : '#e0352b';
    // A thin white ring keeps the badge legible on busy grounds.
    this.out.push({ t: 'path', d: circlePath(cx, cy, r + Math.max(1, r * 0.16)), fill: '#ffffff' });
    this.out.push({ t: 'path', d: circlePath(cx, cy, r), fill });
    const s = r * 0.42;
    const d = kind === 'do'
      ? `M${cx - s} ${cy + s * 0.05}L${cx - s * 0.3} ${cy + s * 0.72}L${cx + s * 1.02} ${cy - s * 0.62}`
      : `M${cx - s * 0.78} ${cy - s * 0.78}L${cx + s * 0.78} ${cy + s * 0.78}M${cx + s * 0.78} ${cy - s * 0.78}L${cx - s * 0.78} ${cy + s * 0.78}`;
    this.out.push({ t: 'path', d, fill: null, stroke: '#ffffff', strokeWidth: r * 0.2, cap: 'round', join: 'round' });
  }

  /** A small rounded label ("AA", "AAA"); returns its width. */
  pill(label: string, x: number, y: number, o: { fill?: string | null; stroke?: string; color: string; h?: number; size?: number }): number {
    const h = o.h ?? 11, size = o.size ?? 6;
    const s: TextSpec = { font: this.b.font.body, size, weight: 700, color: o.color, tracking: 60, caps: true };
    const w = textWidth(s, label) + h * 0.9;
    this.rect(x, y, w, h, o.fill ?? null, { r: h / 2, stroke: o.stroke, sw: 0.6 });
    this.text(label, x, y + (h - size * 0.72) / 2, w, { ...s, align: 'center' }, { fit: true });
    return w;
  }

  /** Clip what follows into a box (returns a group to fill). */
  clipped(box: Box, r = 0): Prim[] {
    const children: Prim[] = [];
    this.out.push({ t: 'group', clip: rectPath(box.x, box.y, box.w, box.h, r), children });
    return children;
  }
}

/* -------------------------------------------------------------------------- */
/* Shared type styles                                                          */
/* -------------------------------------------------------------------------- */

export const styles = (b: Book, sc: Scheme) => ({
  eyebrow: { font: b.font.body, size: 6.8, leading: 9, weight: 600, color: sc.muted, tracking: 150, caps: true } satisfies TextSpec,
  title: { font: b.font.head, size: 25, leading: 29, weight: b.font.headWeight, color: sc.ink, tracking: -5 } satisfies TextSpec,
  intro: { font: b.font.body, size: 8.6, leading: 13, color: sc.muted } satisfies TextSpec,
  body: { font: b.font.body, size: 8.4, leading: 12.6, color: sc.ink } satisfies TextSpec,
  small: { font: b.font.body, size: 7.2, leading: 10.2, color: sc.muted } satisfies TextSpec,
  label: { font: b.font.body, size: 7.6, leading: 10.4, weight: 600, color: sc.ink } satisfies TextSpec,
  mono: { font: b.font.mono, size: 6.6, leading: 9.6, color: sc.ink } satisfies TextSpec,
  sub: { font: b.font.head, size: 13, leading: 16, weight: b.font.headWeight, color: sc.ink } satisfies TextSpec,
});

/** The section header: number and section, page title and an introduction on the right. */
export function header(pg: Page, no: string | null, section: string, title: string, intro?: string) {
  const { b, sc } = pg;
  const st = styles(b, sc);
  let x = M;
  if (no) {
    pg.text(no, x, TOP, 30, { ...st.eyebrow, color: sc.hi, weight: 700 });
    x += textWidth({ ...st.eyebrow, weight: 700 }, no) + 10;
  }
  pg.text(section, x, TOP, col(b, 0, 6).w - (x - M), st.eyebrow, { fit: true });
  pg.text(title, M, TOP + 22, col(b, 0, 6).w, st.title, { fit: true });
  if (intro) {
    const c = col(b, 7, 5);
    pg.text(intro, c.x, TOP + 1, c.w, st.intro, { h: RULE - TOP - 14 });
  }
  pg.line(M, RULE, b.W - M, RULE, sc.faint, 0.5);
}

/** The running footer: brand and book title on the left, section and folio on the right. */
export function footer(b: Book, sc: Scheme, section: string, folio: number): Prim[] {
  const pg = new Page(b, sc, false);
  const y = b.H - 34;
  const s: TextSpec = { font: b.font.body, size: 6.4, leading: 8, color: sc.muted, tracking: 40 };
  const strong: TextSpec = { ...s, color: sc.ink, weight: 600 };
  const half = (b.W - 2 * M) / 2 - 20;
  const nameW = Math.min(half * 0.6, textWidth(strong, b.brand.name));
  pg.text(b.brand.name, M, y, nameW + 1, strong, { fit: true });
  pg.text('Brand guidelines', M + nameW + 10, y, half - nameW - 10, s, { fit: true });
  const folioText = String(folio).padStart(2, '0');
  const fw = textWidth(strong, folioText);
  pg.text(folioText, b.W - M - fw - 2, y, fw + 2, { ...strong, align: 'right' });
  pg.text(section, b.W - M - half, y, half - fw - 14, { ...s, align: 'right' }, { fit: true });
  return pg.out;
}

