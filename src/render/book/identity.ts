/**
 * Brand book sections about the identity itself: cover, contents, brand story, the logo (primary,
 * variations, clear space and minimum size, misuse) and the back cover.
 */
import type { LogoVariant } from '../../model/types';
import type { Prim } from '../primitives';
import { multiply, rectPath, rotate, scale, translate } from '../primitives';
import { compileElementLocal } from '../compile';
import { makePattern } from '../../model/factory';
import { mix, parseColor } from '../../lib/color';
import { shape, glyphPath, glyphKerns, canOutline, expandRun, getFamily } from '../../engine/fonts';
import { LOGO_MARKS } from '../../engine/generators/logo';
import { ownCopy } from '../../model/brands';
import {
  type Book, type Box, type Draft, type TextSpec, Page, M, TOP, CT, col, contentBottom, contrast, fitBox, header, logoArt, styles, uploadedLogo,
} from './kit';

const year = () => new Date().getFullYear();

/* -------------------------------------------------------------------------- */
/* Cover                                                                       */
/* -------------------------------------------------------------------------- */

export function coverPages(b: Book): Draft[] {
  const sc = b.brandPage;
  const pg = new Page(b, sc);
  const st = styles(b, sc);
  // The mark as a supergraphic, huge and faint, bleeding off the right edge.
  if (!uploadedLogo(b) && b.brand.logo.mark !== 'none') {
    const g = pg.layer();
    const s = b.H * 1.18;
    g.logo('mark', { x: b.W - s * 0.6, y: (b.H - s) / 2 + b.H * 0.06, w: s, h: s }, { color: sc.ink, color2: sc.ink });
    pg.add({ t: 'group', clip: rectPath(0, 0, b.W, b.H), opacity: 0.09, children: g.out });
  }
  pg.logo('lockup', { x: M, y: TOP, w: 210, h: 46 }, { color: sc.ink, color2: sc.hi, align: 'left', valign: 'top' });
  pg.text(b.settings.edition, b.W / 2, TOP + 2, b.W / 2 - M, { ...st.eyebrow, color: sc.muted, align: 'right' }, { fit: true });
  const titleBox = { x: M, y: b.H - 300, w: col(b, 0, 8).w, h: 186 };
  pg.text('Brand guidelines', titleBox.x, titleBox.y, titleBox.w, { font: b.font.head, size: 76, leading: 74, weight: b.font.headWeight, color: sc.ink, tracking: -20 }, { h: titleBox.h, va: 'bottom' });
  pg.text(b.brand.tagline, M, b.H - 100, col(b, 0, 7).w, { font: b.font.body, size: 12.5, leading: 17, color: sc.muted }, { h: 36 });
  pg.line(M, b.H - 60, b.W - M, b.H - 60, sc.faint, 0.5);
  const third = (b.W - 2 * M) / 3;
  pg.text(b.brand.name, M, b.H - 46, third, { ...st.eyebrow, color: sc.ink }, { fit: true });
  pg.text(b.settings.website, M + third, b.H - 46, third, { ...st.eyebrow, color: sc.muted, align: 'center' }, { fit: true });
  pg.text(`© ${year()}`, M + 2 * third, b.H - 46, third, { ...st.eyebrow, color: sc.muted, align: 'right' }, { fit: true });
  return [pg.draft('Cover', false)];
}

/* -------------------------------------------------------------------------- */
/* Contents                                                                    */
/* -------------------------------------------------------------------------- */

export interface ContentsEntry { no: string | null; title: string; page: number }

export function contentsPages(b: Book, entries: ContentsEntry[]): Draft[] {
  const sc = b.light;
  const pg = new Page(b, sc);
  const st = styles(b, sc);
  pg.text('Brand guidelines', M, TOP, col(b, 0, 5).w, st.eyebrow, { fit: true });
  pg.text('Contents', M, TOP + 22, col(b, 0, 5).w, { ...st.title, size: 44, leading: 48 }, { fit: true });
  const bottom = contentBottom(b);
  const left = col(b, 0, 4);
  const intro = `This book sets out how ${b.brand.name} looks, sounds and behaves. Use it as the reference for every design, from packaging and print to posts and presentations.`;
  const ih = 74;
  pg.logo('mark', { x: left.x, y: bottom - ih - 44, w: 30, h: 30 }, { align: 'left', color: sc.ink, color2: sc.hi });
  pg.text(intro, left.x, bottom - ih, left.w, st.intro, { h: ih });

  const list = col(b, 6, 6);
  const top = TOP + 2;
  const rh = Math.min(36, (bottom - top) / Math.max(1, entries.length));
  const numS: TextSpec = { font: b.font.body, size: 8, weight: 700, color: sc.hi, tracking: 40 };
  const titleS: TextSpec = { font: b.font.head, size: Math.min(15, rh * 0.46), leading: 18, weight: b.font.headWeight, color: sc.ink };
  const pageS: TextSpec = { font: b.font.body, size: 8, color: sc.muted, align: 'right' };
  entries.forEach((e, i) => {
    const y = top + i * rh;
    pg.line(list.x, y, list.x + list.w, y, sc.faint, 0.5);
    const capY = y + (rh - titleS.size * 0.7) / 2;
    if (e.no) pg.text(e.no, list.x, capY + (titleS.size - numS.size) * 0.7, 30, numS);
    pg.text(e.title, list.x + 42, capY, list.w - 90, titleS, { fit: true });
    pg.text(String(e.page).padStart(2, '0'), list.x + list.w - 40, capY + (titleS.size - pageS.size) * 0.7, 40, pageS);
  });
  pg.line(list.x, top + entries.length * rh, list.x + list.w, top + entries.length * rh, sc.faint, 0.5);
  return [pg.draft('Contents')];
}

/* -------------------------------------------------------------------------- */
/* Brand story                                                                 */
/* -------------------------------------------------------------------------- */

export function storyPages(b: Book, no: string): Draft[] {
  const out: Draft[] = [];
  const s = b.settings;
  const section = 'Brand story';

  // Mission and vision, as statements on the brand colour.
  if (s.mission.trim() || s.vision.trim()) {
    const pg = new Page(b, b.brandPage);
    const sc = pg.sc, st = styles(b, sc);
    header(pg, no, section, 'Mission & vision');
    const bottom = contentBottom(b);
    const lab = col(b, 0, 3), txt = col(b, 3, 9);
    const eyebrow = { ...st.eyebrow, color: sc.hi === sc.ink ? sc.muted : sc.hi };
    // The mission leads from the top; the vision closes the page at the bottom.
    let free = bottom;
    if (s.vision.trim()) {
      const vs: TextSpec = { font: b.font.head, size: 17, leading: 23, weight: Math.max(400, b.font.headWeight - 100), color: sc.ink };
      const vh = Math.min(pg.measure(s.vision, txt.w * 0.86, vs), (bottom - CT) * 0.4);
      const vy = bottom - vh;
      pg.line(txt.x, vy - 22, txt.x + txt.w, vy - 22, sc.faint, 0.5);
      pg.text('Our vision', lab.x, vy + 4, lab.w, eyebrow);
      pg.text(s.vision, txt.x, vy, txt.w * 0.86, vs, { h: vh + 2 });
      free = vy - 44;
    }
    if (s.mission.trim()) {
      pg.text('Our mission', lab.x, CT + 10, lab.w, eyebrow);
      pg.text(s.mission, txt.x, CT + 6, txt.w, { font: b.font.head, size: 29, leading: 35, weight: b.font.headWeight, color: sc.ink, tracking: -10 }, { h: free - CT - 6 });
    }
    out.push(pg.draft('Mission & vision'));
  }

  // Values, under the brand promise (the tagline).
  const values = s.values.filter((v) => v.title.trim() || v.text.trim());
  if (values.length) {
    const pg = new Page(b, b.light);
    const sc = pg.sc, st = styles(b, sc);
    header(pg, no, section, 'Our values', `The principles behind every decision ${b.brand.name} makes, from the product itself to the last line of copy.`);
    const bottom = contentBottom(b);
    pg.text('Brand promise', M, CT + 6, col(b, 0, 3).w, st.eyebrow);
    const promise = col(b, 3, 9);
    pg.text(`“${b.brand.tagline.replace(/^[“"]|[”"]$/g, '')}”`, promise.x - 10, CT, promise.w, { font: b.font.head, size: 50, leading: 54, weight: b.font.headWeight, color: sc.hi, tracking: -20 }, { h: 170 });
    const n = Math.min(6, values.length);
    const perRow = n <= 4 ? n : 3;
    const rows = Math.ceil(n / perRow);
    const span = Math.floor(12 / Math.max(perRow, 3));
    const titleS: TextSpec = { ...st.sub, size: 15, leading: 18 };
    const textS: TextSpec = { ...st.body, color: sc.muted };
    // The values sit on the bottom of the page, as tall as the longest needs (within reason).
    const avail = bottom - (CT + 110);
    const need = Math.max(...values.slice(0, n).map((v, i) => {
      const w = col(b, (i % perRow) * span, span).w;
      return 36 + Math.min(38, pg.measure(v.title, w - 8, titleS)) + 10 + pg.measure(v.text, w - 10, textS);
    }));
    const rowH = Math.min(avail / rows, need + 26);
    const top = bottom - rows * rowH + 18;
    values.slice(0, n).forEach((v, i) => {
      const c = col(b, (i % perRow) * span, span);
      const y = top + Math.floor(i / perRow) * rowH;
      pg.line(c.x, y, c.x + c.w, y, sc.ink, 0.8);
      pg.text(String(i + 1).padStart(2, '0'), c.x, y + 14, 40, { font: b.font.head, size: 11, weight: b.font.headWeight, color: sc.hi });
      const t = pg.text(v.title, c.x, y + 36, c.w - 8, titleS, { h: 38 });
      const ty = y + 36 + Math.max(t.bottom, 16) + 10;
      pg.text(v.text, c.x, ty, c.w - 10, textS, { h: y + rowH - 22 - ty });
    });
    out.push(pg.draft('Our values'));
  }

  // Voice and tone.
  const tone = s.tone.filter((t) => t.trim());
  const dos = s.voiceDo.filter((t) => t.trim()), donts = s.voiceDont.filter((t) => t.trim());
  if (tone.length || dos.length || donts.length) {
    const pg = new Page(b, b.light);
    const sc = pg.sc, st = styles(b, sc);
    header(pg, no, section, 'Voice & tone', `How ${b.brand.name} sounds in writing: on packs and labels, in posts, in emails and in every reply.`);
    const bottom = contentBottom(b);
    const left = col(b, 0, 5);
    if (tone.length) {
      pg.text('We sound', left.x, CT + 6, left.w, st.eyebrow);
      const words = tone.slice(0, 6);
      const lh = Math.min(52, (bottom - CT - 40) / words.length);
      words.forEach((w, i) => {
        const y = CT + 30 + i * lh;
        pg.text(w.trim().replace(/[.]$/, '') + '.', left.x, y, left.w, { font: b.font.head, size: Math.min(36, lh * 0.72), weight: b.font.headWeight, color: i % 2 ? sc.ink : sc.hi, tracking: -15 }, { fit: true });
      });
    }
    // A sample of the voice closes the right-hand side: the brand's own copy where there is some.
    const R = col(b, 6, 6);
    const sample = ownCopy(b.brand).blurb;
    let listBottom = bottom;
    if (sample) {
      const qs: TextSpec = { font: b.font.head, size: 15, leading: 20, weight: Math.max(400, b.font.headWeight - 100), color: sc.hi };
      const qh = Math.min(pg.measure(`“${sample}”`, R.w * 0.92, qs), 90);
      const qy = bottom - qh;
      pg.line(R.x, qy - 40, R.x + R.w, qy - 40, sc.ink, 0.8);
      pg.text('In our words', R.x, qy - 26, R.w, st.eyebrow);
      pg.text(`“${sample}”`, R.x - 6, qy, R.w * 0.92, qs, { h: qh + 2 });
      listBottom = qy - 56;
    }
    const lists: [string, 'do' | 'dont', string[]][] = [['Do', 'do', dos], ['Don’t', 'dont', donts]];
    lists.forEach(([label, kind, items], j) => {
      const c = col(b, 6 + j * 3, 3);
      pg.verdict(kind, c.x + 8, CT + 10, 8);
      pg.text(label, c.x + 24, CT + 5, c.w - 24, st.sub);
      let y = CT + 38;
      for (const item of items.slice(0, 6)) {
        if (y > listBottom - 24) break;
        pg.line(c.x, y, c.x + c.w, y, sc.faint, 0.5);
        const r = pg.text(item, c.x, y + 10, c.w - 6, { ...st.body, size: 9, leading: 13.5 }, { h: listBottom - y - 10 });
        y += r.bottom + 22;
      }
    });
    out.push(pg.draft('Voice & tone'));
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Logo                                                                        */
/* -------------------------------------------------------------------------- */

const markName = (b: Book) => (LOGO_MARKS.find((m) => m.value === b.brand.logo.mark)?.label ?? 'brand').toLowerCase();
const swatchName = (b: Book, hex: string) => b.brand.palette.find((s) => s.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex.toUpperCase();

/** A caption under a panel: a bold line and a quieter one. */
function caption(pg: Page, x: number, y: number, w: number, title: string, text?: string) {
  const st = styles(pg.b, pg.sc);
  pg.text(title, x, y, w, st.label, { fit: true });
  if (text) pg.text(text, x, y + 13, w, st.small, { h: 22 });
}

export function logoPages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  const sc = pg.sc;
  const head = getFamily(b.font.head).name;
  const intro = uploadedLogo(b)
    ? `The primary logo is the master artwork of ${b.brand.name.replace(/\.+$/, '')}. Reproduce it only from the original files, on light grounds or reversed out of ${swatchName(b, b.pal.primary)}.`
    : `The lockup pairs the ${markName(b)} mark with the wordmark set in ${head}. It is the first choice wherever there is room: on light grounds, or reversed out of ${swatchName(b, b.pal.primary)}.`;
  header(pg, no, 'Logo', 'Primary logo', intro);
  const bottom = contentBottom(b) - 34;
  const L = col(b, 0, 6), R = col(b, 6, 6);
  const lightGround = contrast(b.pal.background, sc.ground) > 1.04 ? b.pal.background : sc.tile;
  pg.rect(L.x, CT, L.w, bottom - CT, lightGround);
  pg.rect(R.x, CT, R.w, bottom - CT, b.pal.primary);
  const inset = (c: { x: number; w: number }): Box => ({ x: c.x + c.w * 0.17, y: CT + (bottom - CT) * 0.3, w: c.w * 0.66, h: (bottom - CT) * 0.4 });
  pg.logo('lockup', inset(L));
  pg.logo('lockup', inset(R), { color: b.brandPage.ink, color2: b.brandPage.hi });
  caption(pg, L.x, bottom + 12, L.w, 'On light grounds', `${swatchName(b, b.pal.background)} ${b.pal.background.toUpperCase()}, white or a light tint: always the full-colour logo.`);
  caption(pg, R.x, bottom + 12, R.w, 'Reversed', `Out of ${swatchName(b, b.pal.primary)} ${b.pal.primary.toUpperCase()}, in ${b.brandPage.ink === '#ffffff' ? 'white' : 'ink'}${b.brandPage.hi !== b.brandPage.ink ? ` with ${swatchName(b, b.brandPage.hi)}` : ''}.`);
  return [pg.draft('Primary logo')];
}

const VARIANTS: { v: LogoVariant; name: string; use: string }[] = [
  { v: 'lockup', name: 'Primary lockup', use: 'The default, wherever there is width.' },
  { v: 'stacked', name: 'Stacked', use: 'Square and tall formats: packs, posters, social.' },
  { v: 'wordmark', name: 'Wordmark', use: 'When the mark already appears nearby.' },
  { v: 'mark', name: 'Mark', use: 'App icons, favicons, stickers, tight spaces.' },
  { v: 'badge', name: 'Badge', use: 'Seals, closures, merchandise and stamps.' },
  { v: 'monogram', name: 'Monogram', use: 'Avatars, embossing, foil and details.' },
];

/** A 3 × 2 grid of tiles in the content area, with room for a two-line caption under each. */
function grid6(b: Book): Box[] {
  const capH = 36, gapY = 12;
  const h = (contentBottom(b) - CT - 2 * capH - gapY) / 2;
  return Array.from({ length: 6 }, (_, i) => {
    const c = col(b, (i % 3) * 4, 4);
    return { x: c.x, y: CT + Math.floor(i / 3) * (h + capH + gapY), w: c.w, h };
  });
}

/** Where a logo arrangement sits in a tile (wide ones wide, square ones square). */
function logoSpot(v: LogoVariant, t: Box): Box {
  const wide = v === 'lockup' || v === 'wordmark';
  const w = wide ? t.w * 0.68 : v === 'stacked' ? t.w * 0.5 : t.h * 0.56;
  const h = wide ? t.h * 0.34 : v === 'stacked' ? t.h * 0.62 : t.h * 0.56;
  return { x: t.x + (t.w - w) / 2, y: t.y + (t.h - h) / 2, w, h };
}

export function variationPages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  header(pg, no, 'Logo variations', 'The logo family', 'Six arrangements of one identity. Choose by the space available and the distance it is seen from, never by taste, and never build new ones.');
  grid6(b).forEach((t, i) => {
    const v = VARIANTS[i];
    pg.rect(t.x, t.y, t.w, t.h, pg.sc.tile);
    pg.logo(v.v, logoSpot(v.v, t));
    caption(pg, t.x, t.y + t.h + 10, t.w, v.name, v.use);
  });
  return [pg.draft('The logo family')];
}

/* -------------------------------------------------------------------------- */
/* Clear space and minimum size                                                */
/* -------------------------------------------------------------------------- */

export function clearSpacePages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  header(pg, no, 'Clear space & size', 'Room to breathe', 'Give the logo room to breathe. Nothing (type, image or the edge of the page) enters the clear space, and the logo is never reproduced below its minimum size.');
  const bottom = contentBottom(b) - 34;
  const P = col(b, 0, 7);
  pg.rect(P.x, CT, P.w, bottom - CT, sc.tile);

  const art = logoArt(b, 'lockup');
  const bb = art.bounds;
  const up = uploadedLogo(b);
  const hasMark = !up && b.brand.logo.mark !== 'none';
  // x: the height of the mark (the lockup is as tall as its mark), else the wordmark's cap height.
  const x = up ? Math.min(bb.w, bb.h) * 0.3 : bb.h;
  const pad = 30;
  const f = fitBox(bb.w + 2 * x, bb.h + 2 * x, { x: P.x + pad, y: CT + pad, w: P.w - 2 * pad, h: bottom - CT - 2 * pad });
  const X = x * f.s;
  const outer: Box = { x: f.x, y: f.y, w: (bb.w + 2 * x) * f.s, h: (bb.h + 2 * x) * f.s };
  const inner: Box = { x: outer.x + X, y: outer.y + X, w: bb.w * f.s, h: bb.h * f.s };
  pg.add({ t: 'path', d: rectPath(outer.x, outer.y, outer.w, outer.h) + rectPath(inner.x, inner.y, inner.w, inner.h), fill: sc.hi, opacity: 0.09, fillRule: 'evenodd' });
  pg.add({ t: 'path', d: rectPath(outer.x, outer.y, outer.w, outer.h), fill: null, stroke: sc.hi, strokeWidth: 0.7, dash: [3, 2] });
  pg.add({ t: 'path', d: rectPath(inner.x, inner.y, inner.w, inner.h), fill: null, stroke: sc.muted, strokeWidth: 0.4, dash: [1.5, 1.5] });
  // The unit, drawn in each margin: the mark itself (ghosted), or a square.
  const spots: Box[] = [
    { x: outer.x, y: inner.y, w: X, h: X },
    { x: inner.x + inner.w, y: inner.y, w: X, h: X },
    { x: inner.x, y: outer.y, w: X, h: X },
    { x: inner.x, y: inner.y + inner.h, w: X, h: X },
  ];
  const xLabel: TextSpec = { font: b.font.head, size: Math.max(9, Math.min(18, X * 0.34)), italic: true, weight: 500, color: sc.hi, align: 'center' };
  for (const s of spots) {
    if (hasMark) pg.logo('mark', s, { opacity: 0.2 });
    else pg.rect(s.x, s.y, s.w, s.h, sc.hi, { opacity: 0.14 });
    pg.text('x', s.x, s.y + (s.h - xLabel.size * 0.5) / 2 - xLabel.size * 0.1, s.w, xLabel);
  }
  pg.add({ t: 'group', matrix: multiply(translate(inner.x, inner.y), multiply(scale(f.s), translate(-bb.x, -bb.y))), children: art.prims });
  caption(pg, P.x, bottom + 12, P.w, 'Clear space', hasMark ? 'x = the height of the mark. Keep at least x clear on every side; more is always better.' : 'x = the cap height of the wordmark. Keep at least x clear on every side.');

  // Minimum sizes, shown at actual size on the printed page.
  const R = col(b, 8, 4);
  pg.text('Minimum size', R.x, CT + 2, R.w, st.sub);
  pg.text(b.format === 'slides' ? 'Below these sizes the details close up. Print sizes in mm, screen sizes in px.' : 'Below these sizes the details close up. Shown at actual size when this page is printed at 100%.', R.x, CT + 24, R.w, st.small, { h: 32 });
  const mm = 72 / 25.4;
  const rows: { v: LogoVariant; label: string; print: number; px: number }[] = [
    { v: 'lockup', label: 'Primary lockup', print: 25, px: 120 },
    { v: 'stacked', label: 'Stacked', print: 16, px: 80 },
    { v: 'mark', label: 'Mark', print: 8, px: 24 },
  ];
  const top = CT + 66, rh = (bottom - top - 2 * 10) / 3;
  const tx = R.x + 14 + Math.max(...rows.map((r) => r.print * mm)) + 22;
  rows.forEach((r, i) => {
    const y = top + i * (rh + 10);
    pg.rect(R.x, y, R.w, rh, sc.tile);
    const w = r.print * mm;
    const ab = logoArt(b, r.v).bounds;
    const h = Math.min(rh - 24, (w * ab.h) / ab.w);
    pg.logo(r.v, { x: R.x + 14, y: y + (rh - h) / 2, w: (h * ab.w) / ab.h, h }, { align: 'left' });
    pg.text(r.label, tx, y + rh / 2 - 15, R.x + R.w - tx - 10, st.label, { fit: true });
    pg.text(`Print   ${r.print} mm`, tx, y + rh / 2 - 1, R.x + R.w - tx - 10, st.mono, { fit: true });
    pg.text(`Screen  ${r.px} px`, tx, y + rh / 2 + 10, R.x + R.w - tx - 10, st.mono, { fit: true });
  });
  return [pg.draft('Room to breathe')];
}

/* -------------------------------------------------------------------------- */
/* Misuse                                                                      */
/* -------------------------------------------------------------------------- */

/** Every ink of some art in one colour (for shadows). */
function recolour(prims: Prim[], color: string): Prim[] {
  return prims.map((p): Prim => {
    switch (p.t) {
      case 'path': return { ...p, fill: p.fill ? color : null, stroke: p.stroke ? color : null };
      case 'text': return { ...p, runs: p.runs.map((r) => ({ ...r, color })) };
      case 'group': return { ...p, children: recolour(p.children, color) };
      default: return p;
    }
  });
}

/** Art as hairline outlines only (type converted to glyph outlines so it can be stroked). */
function outlined(prims: Prim[], color: string, sw: number): Prim[] {
  const out: Prim[] = [];
  for (const p of prims) {
    if (p.t === 'path') out.push({ ...p, fill: null, stroke: color, strokeWidth: sw, dash: undefined });
    else if (p.t === 'group') out.push({ ...p, children: outlined(p.children, color, sw) });
    else if (p.t === 'text') {
      for (const r of p.runs.flatMap((x) => expandRun(x))) {
        const sh = canOutline(r.text, r.font) ? shape(r.text, r.font) : null;
        if (!sh) { out.push({ t: 'text', runs: [{ ...r, color }], opacity: 0.35 }); continue; }
        const gk = glyphKerns(sh, r.kern);
        let x = 0;
        sh.glyphs.forEach((g, i) => {
          const gp = glyphPath(r.font, g.id);
          if (gp?.d) {
            const k = r.size / gp.upm;
            out.push({ t: 'group', matrix: [k, 0, 0, -k, r.x + x + g.xOffset * r.size, r.y - g.yOffset * r.size], children: [{ t: 'path', d: gp.d, fill: null, stroke: color, strokeWidth: sw / k }] });
          }
          x += g.xAdvance * r.size + (r.letterSpacing ?? 0) + (gk ? gk[i] : 0);
        });
      }
    } else out.push(p);
  }
  return out;
}

/** Two vivid colours as far from every palette colour as possible. */
function offPalette(b: Book): [string, string] {
  const cands = ['#1fb35a', '#2f6bff', '#9b3dff', '#ff3d9a', '#ffd000', '#00b8d9', '#ff6a00', '#7a8c00'];
  const dist = (a: string, c: string) => { const A = parseColor(a), C = parseColor(c); return Math.hypot(A.r - C.r, A.g - C.g, A.b - C.b); };
  const score = (c: string) => Math.min(...b.brand.palette.map((s) => dist(c, s.hex)), 999);
  const sorted = [...cands].sort((a, c) => score(c) - score(a));
  return [sorted[0], sorted[1]];
}

export function misusePages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  const sc = pg.sc;
  header(pg, no, 'Logo misuse', 'Handle with care', 'The logo only works when it is reproduced exactly as supplied. These are the most common mistakes: avoid every one of them.');
  const art = logoArt(b, 'lockup');
  const bb = art.bounds;
  const [off1, off2] = offPalette(b);
  const cases: { title: string; text: string }[] = [
    { title: 'Don’t stretch or squash it', text: 'Scale the logo in proportion, always.' },
    { title: 'Don’t recolour it', text: 'Only the palette colours, as shown on the logo pages.' },
    { title: 'Don’t rotate it', text: 'The logo always sits level with the page.' },
    { title: 'Don’t add effects', text: 'No drop shadows, glows, bevels or gradients.' },
    { title: 'Don’t place it on busy grounds', text: 'Use a calm area of colour or image instead.' },
    { title: 'Don’t outline it', text: 'The logo is solid. Never draw it as a keyline.' },
  ];
  grid6(b).forEach((t, i) => {
    const kids = pg.clipped(t);
    const layer = new Page(b, sc, false);
    layer.rect(t.x, t.y, t.w, t.h, sc.tile);
    const spot = logoSpot('lockup', t);
    const f = fitBox(bb.w, bb.h, { x: spot.x + spot.w * 0.08, y: spot.y, w: spot.w * 0.84, h: spot.h });
    const cx = f.x + (bb.w * f.s) / 2, cy = f.y + (bb.h * f.s) / 2;
    const place = multiply(translate(f.x, f.y), multiply(scale(f.s), translate(-bb.x, -bb.y)));
    const about = (m: [number, number, number, number, number, number]) => multiply(translate(cx, cy), multiply(m, translate(-cx, -cy)));
    switch (i) {
      case 0: layer.add({ t: 'group', matrix: multiply(about([1.3, 0, 0, 0.66, 0, 0]), place), children: art.prims }); break;
      case 1: layer.add({ t: 'group', matrix: place, children: logoArt(b, 'lockup', off1, off2).prims }); break;
      case 2: layer.add({ t: 'group', matrix: multiply(rotate(-15, cx, cy), place), children: art.prims }); break;
      case 3: {
        const shadow = recolour(art.prims, '#000000');
        for (let s = 6; s >= 1; s--) layer.add({ t: 'group', matrix: multiply(translate(s * 0.7, s * 0.9), place), opacity: 0.07, children: shadow });
        layer.add({ t: 'group', matrix: multiply(translate(-0.6, -0.6), place), opacity: 0.55, children: recolour(art.prims, '#ffffff') });
        layer.add({ t: 'group', matrix: place, children: art.prims });
        break;
      }
      case 4: {
        const pat = makePattern({ kind: 'confetti', x: 0, y: 0, w: t.w, h: t.h, color: b.pal.secondary, color2: b.pal.accent, background: mix(b.pal.secondary, '#ffffff', 0.55), scale: 26, density: 0.95, seed: 11 });
        layer.add({ t: 'group', matrix: translate(t.x, t.y), children: compileElementLocal(pat, b.ctx) });
        const pat2 = makePattern({ kind: 'stripes', x: 0, y: 0, w: t.w, h: t.h, color: b.pal.primary, color2: b.pal.primary, background: null, scale: 14, angle: 35, density: 0.3, seed: 3 });
        layer.add({ t: 'group', matrix: translate(t.x, t.y), opacity: 0.35, children: compileElementLocal(pat2, b.ctx) });
        layer.add({ t: 'group', matrix: place, children: art.prims });
        break;
      }
      default: layer.add({ t: 'group', matrix: place, children: outlined(art.prims, b.pal.primary, 1.1 / f.s) });
    }
    kids.push(...layer.out);
    pg.verdict('dont', t.x + 16, t.y + 16, 8);
    caption(pg, t.x, t.y + t.h + 10, t.w, cases[i].title, cases[i].text);
  });
  return [pg.draft('Handle with care')];
}

/* -------------------------------------------------------------------------- */
/* Back cover                                                                  */
/* -------------------------------------------------------------------------- */

export function contactPages(b: Book): Draft[] {
  const sc = b.brandPage;
  const pg = new Page(b, sc);
  const st = styles(b, sc);
  const lb = pg.logo('stacked', { x: b.W / 2 - 140, y: b.H * 0.16, w: 280, h: b.H * 0.36 }, { color: sc.ink, color2: sc.hi });
  pg.text(b.brand.tagline, b.W / 2 - 220, lb.y + lb.h + 26, 440, { font: b.font.body, size: 11, leading: 15, color: sc.muted, align: 'center' }, { h: 32 });
  const y = b.H - 150;
  pg.line(M, y, b.W - M, y, sc.faint, 0.5);
  const cols = [col(b, 0, 4), col(b, 4, 4), col(b, 8, 4)];
  const body: TextSpec = { ...st.body, color: sc.ink, size: 8.6, leading: 13 };
  pg.text('Brand questions', cols[0].x, y + 18, cols[0].w, { ...st.eyebrow, color: sc.muted });
  pg.text(b.settings.contact, cols[0].x, y + 36, cols[0].w, body, { h: b.H - y - 70 });
  pg.text('Online', cols[1].x, y + 18, cols[1].w, { ...st.eyebrow, color: sc.muted });
  pg.text(b.settings.website, cols[1].x, y + 36, cols[1].w, body, { h: 40 });
  pg.text('This edition', cols[2].x, y + 18, cols[2].w, { ...st.eyebrow, color: sc.muted });
  pg.text(`${b.settings.edition}\n© ${year()} ${b.brand.name.replace(/[.\s]+$/, '')}. All rights reserved. Artwork is supplied as master files; never redraw the logo.`, cols[2].x, y + 36, cols[2].w, body, { h: b.H - y - 70 });
  return [pg.draft('Contact', false)];
}
