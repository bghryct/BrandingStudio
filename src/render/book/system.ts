/**
 * Brand book sections about the system around the logo: colour (palette, proportion, accessible
 * pairings), typography (typefaces, scale, pairing), graphic elements (the patterns and textures
 * the designs use) and the applications (products, social formats, stationery).
 */
import type { ColorRole, Element, GradientElement, PatternElement, Product, Project, Swatch } from '../../model/types';
import type { Prim } from '../primitives';
import { circlePath, rectPath, translate } from '../primitives';
import { compileElementLocal, compileSurface } from '../compile';
import { makeGradient, makePattern } from '../../model/factory';
import { mix, parseColor, rgbToCmyk } from '../../lib/color';
import { ICON_LOOKS, brandIconSet, iconPrims, iconStyle } from '../../engine/icons';
import { getFamily } from '../../engine/fonts';
import { PATTERN_KINDS } from '../../engine/generators/patterns';
import { onColor } from '../../engine/generators/logo';
import { dielineOf, getTemplate, piecePath } from '../../products';
import type { DielineSurface } from '../../products/types';
import { BRAND_PRESETS, brandCopy, ownCopy } from '../../model/brands';
import { makeProduct } from '../../model/factory';
import { designProduct, sampleLetter } from '../../engine/designer';
import { useFontStore } from '../../engine/fonts';
import { SOCIAL_FORMATS } from '../../products/social';
import {
  type Book, type Box, type Draft, type TextSpec, Page, M, CT, col, contentBottom, contrast, fitBox, header, styles, textWidth, uploadedLogo,
} from './kit';

const ROLE_ORDER: (ColorRole | undefined)[] = ['primary', 'secondary', 'accent', 'neutral', 'background', undefined];
const ROLE_LABEL: Record<ColorRole, string> = { primary: 'Primary', secondary: 'Secondary', accent: 'Accent', neutral: 'Neutral', background: 'Background' };
const byRole = (p: Swatch[]) => [...p].sort((a, c) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(c.role));
const mmOf = (pt: number) => Math.round((pt / 72) * 25.4);

function caption(pg: Page, x: number, y: number, w: number, title: string, text?: string) {
  const st = styles(pg.b, pg.sc);
  pg.text(title, x, y, w, st.label, { fit: true });
  if (text) pg.text(text, x, y + 13, w, st.small, { h: 22 });
}

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

export function colourPages(b: Book, no: string): Draft[] {
  const palette = byRole(b.brand.palette);
  if (!palette.length) return [];
  return [palettePage(b, no, palette), usePage(b, no, palette)];
}

function palettePage(b: Book, no: string, palette: Swatch[]): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const n = palette.length;
  const spot = palette.some((s) => s.spot);
  header(pg, no, 'Colour', 'Colour palette', `${n === 1 ? 'One colour carries' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n] ?? n} colours carry`} the brand. Use the exact values: HEX and RGB on screen, CMYK in print${spot ? ' and the spot inks wherever the printer offers them' : ''}.`);
  const bottom = contentBottom(b);
  const rows = Math.ceil(n / 6), per = Math.ceil(n / rows);
  const gap = 10, specH = 66;
  const rowH = (bottom - CT - (rows - 1) * 16) / rows;
  const cw = (b.W - 2 * M - (per - 1) * gap) / per;
  palette.forEach((s, i) => {
    const x = M + (i % per) * (cw + gap), y = CT + Math.floor(i / per) * (rowH + 16);
    const bh = rowH - specH;
    pg.swatch(x, y, cw, bh, s.hex);
    const on = onColor(s.hex);
    const onSc = { ...st.eyebrow, color: on, size: 6.4 };
    if (s.role) pg.text(ROLE_LABEL[s.role], x + 12, y + 13, cw - 24, { ...onSc, color: on }, { fit: true });
    pg.text(s.name, x + 12, y + bh - 26, cw - 24, { ...st.sub, size: Math.min(17, cw / 7), color: on }, { fit: true });
    const { r, g, b: bl } = parseColor(s.hex);
    const c = s.cmyk ?? rgbToCmyk(s.hex);
    const specs: [string, string][] = [
      ['HEX', s.hex.toUpperCase()],
      ['RGB', `${Math.round(r)} ${Math.round(g)} ${Math.round(bl)}`],
      ['CMYK', `${Math.round(c.c)} ${Math.round(c.m)} ${Math.round(c.y)} ${Math.round(c.k)}`],
      ['Spot', s.spot || '—'],
    ];
    const labW = Math.min(30, cw * 0.3);
    specs.forEach(([k, v], j) => {
      const yy = y + bh + 10 + j * 14;
      pg.text(k, x, yy, labW, { ...st.eyebrow, size: 5.6, tracking: 120 }, { fit: true });
      pg.text(v, x + labW + 4, yy - 0.6, cw - labW - 4, st.mono, { fit: true });
    });
  });
  return pg.draft('Colour palette');
}

/** Suggested share of each colour in a layout, by role. */
const SHARE: Record<ColorRole, number> = { background: 48, primary: 26, secondary: 12, accent: 8, neutral: 6 };

function usePage(b: Book, no: string, palette: Swatch[]): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const name = (r: ColorRole) => palette.find((s) => s.role === r)?.name;
  const lead = name('background') ?? palette[0].name, voice = name('primary') ?? palette[0].name, spark = name('accent');
  header(pg, no, 'Colour', 'Proportion & contrast', `Balance matters as much as the colours themselves. Lead with ${lead}, let ${voice} speak for the brand${spark ? ` and keep ${spark} for moments of emphasis` : ''}. Set text only in the pairings that pass.`);
  const bottom = contentBottom(b);

  // Proportion bar.
  const L = col(b, 0, 6);
  pg.text('Proportion', L.x, CT + 4, L.w, st.eyebrow);
  const weights = palette.map((s) => (s.role ? SHARE[s.role] : 5));
  const total = weights.reduce((a, c) => a + c, 0);
  // Whole percentages that add up to 100 (largest remainder).
  const raw = weights.map((w) => (w / total) * 100);
  const pct = raw.map(Math.floor);
  raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, c) => c[0] - a[0]).slice(0, 100 - pct.reduce((a, c) => a + c, 0)).forEach(([, i]) => pct[i]++);
  const barY = CT + 22, barH = Math.min(150, (bottom - CT) * 0.4);
  // Largest share first, in the bar and in the legend.
  const order = palette.map((_, i) => i).sort((a, c) => pct[c] - pct[a]);
  let x = L.x;
  order.forEach((i) => {
    const s = palette[i];
    const w = (L.w * pct[i]) / 100;
    pg.swatch(x, barY, w, barH, s.hex);
    if (w > 30) pg.text(`${pct[i]}%`, x + 8, barY + barH - 24, w - 12, { font: b.font.head, size: Math.min(16, w * 0.3), weight: b.font.headWeight, color: onColor(s.hex) }, { fit: true });
    x += w;
  });
  const uses: Record<ColorRole, string> = {
    background: 'Grounds, space and calm', primary: 'The brand’s voice: packs, headlines', secondary: 'Supporting fills and patterns',
    accent: 'Highlights and calls to action', neutral: 'Text, rules and fine print',
  };
  const ly0 = barY + barH + 18, lh = Math.min(26, (bottom - ly0) / palette.length);
  order.forEach((i, row) => {
    const s = palette[i];
    const y = ly0 + row * lh;
    pg.swatch(L.x, y, 10, 10, s.hex, sc.ground, 2);
    pg.text(s.name, L.x + 18, y + 1.5, L.w * 0.34, st.label, { fit: true });
    pg.text(s.role ? uses[s.role] : 'Use sparingly', L.x + 18 + L.w * 0.36, y + 1.5, L.w * 0.5, st.small, { fit: true });
    pg.text(`${pct[i]}%`, L.x + L.w - 40, y + 1.5, 40, { ...st.mono, align: 'right' });
  });

  // Accessible pairings: for each ground, the palette colour that reads best on it.
  const R = col(b, 7, 5);
  pg.text('Accessible pairings', R.x, CT + 4, R.w, st.eyebrow);
  // For each ground the best-reading colour, skipping a pairing already shown the other way round
  // (Night on Pith and Pith on Night say the same thing twice).
  const pairs: { fg: Swatch; bg: Swatch; ratio: number; avoid?: boolean }[] = [];
  const shown = new Set<string>();
  for (const bg of palette) {
    const cands = palette.filter((fg) => fg !== bg && !shown.has(`${bg.id}|${fg.id}`))
      .map((fg) => ({ fg, ratio: contrast(fg.hex, bg.hex) })).sort((a, c) => c.ratio - a.ratio);
    const best = cands[0];
    if (best && best.ratio >= 3) { pairs.push({ fg: best.fg, bg, ratio: best.ratio }); shown.add(`${best.fg.id}|${bg.id}`); }
  }
  pairs.sort((a, c) => c.ratio - a.ratio);
  // And one pairing to avoid: the near miss someone would be tempted by (a bright colour on a
  // brand ground that looks fine but doesn't pass), not two darks nobody would put together.
  let worst: { fg: Swatch; bg: Swatch; ratio: number } | null = null;
  for (const bg of palette) for (const fg of palette) {
    if (fg === bg || !(fg.role === 'accent' || fg.role === 'secondary' || fg.role === 'primary')) continue;
    const r = contrast(fg.hex, bg.hex);
    if (r < 3 && r >= 1.3 && (!worst || r > worst.ratio)) worst = { fg, bg, ratio: r };
  }
  const rowH = 40;
  const maxRows = Math.floor((bottom - CT - 22) / rowH);
  const list = pairs.slice(0, Math.max(1, maxRows - (worst ? 1 : 0)));
  if (worst) list.push({ ...worst, avoid: true });
  list.forEach((p, i) => {
    const y = CT + 22 + i * rowH;
    pg.line(R.x, y, R.x + R.w, y, sc.faint, 0.5);
    const chip = { x: R.x, y: y + 6, w: 50, h: rowH - 12 };
    pg.swatch(chip.x, chip.y, chip.w, chip.h, p.bg.hex, sc.ground, 2);
    pg.text('Aa', chip.x, chip.y + (chip.h - 13 * 0.7) / 2, chip.w, { font: b.font.head, size: 13, weight: b.font.headWeight, color: p.fg.hex, align: 'center' });
    const tx = chip.x + chip.w + 10;
    const badgesW = 74;
    pg.text(`${p.fg.name} on ${p.bg.name}`, tx, y + 9, R.x + R.w - tx - badgesW - 40, st.label, { fit: true });
    pg.text(p.avoid ? 'Avoid for text of any size' : p.ratio >= 4.5 ? 'Text of any size' : 'Large text and graphics only', tx, y + 22, R.x + R.w - tx - badgesW - 40, st.small, { fit: true });
    pg.text(`${p.ratio.toFixed(1)}:1`, R.x + R.w - badgesW - 44, y + 15, 40, { ...st.mono, size: 7.4, align: 'right' });
    const levels = p.ratio >= 7 ? ['AA', 'AAA'] : p.ratio >= 4.5 ? ['AA'] : p.ratio >= 3 ? ['AA Large'] : ['Fail'];
    let bx = R.x + R.w;
    for (const l of [...levels].reverse()) {
      const fail = l === 'Fail';
      const w = textWidth({ font: b.font.body, size: 6, weight: 700, color: sc.ink, tracking: 60, caps: true }, l) + 11 * 0.9;
      bx -= w;
      pg.pill(l, bx, y + 13.5, { fill: fail ? null : sc.ink, stroke: fail ? '#e0352b' : undefined, color: fail ? '#e0352b' : sc.ground });
      bx -= 4;
    }
  });
  pg.line(R.x, CT + 22 + list.length * rowH, R.x + R.w, CT + 22 + list.length * rowH, sc.faint, 0.5);
  pg.text('Contrast ratios per WCAG 2.2: AA needs 4.5:1 for text (3:1 when large, 18 pt or 14 pt bold); AAA needs 7:1.', R.x, Math.min(bottom - 16, CT + 32 + list.length * rowH), R.w, st.small, { h: 22 });
  return pg.draft('Proportion & contrast');
}

/* -------------------------------------------------------------------------- */
/* Typography                                                                  */
/* -------------------------------------------------------------------------- */

export function weightsOf(id: string): string {
  const fam = getFamily(id);
  const roman = fam.faces.filter((f) => !f.italic);
  const ws = roman.flatMap((f) => (Array.isArray(f.weight) ? f.weight : [f.weight, f.weight]));
  const lo = Math.min(...ws), hi = Math.max(...ws);
  const variable = roman.some((f) => Array.isArray(f.weight));
  const italic = fam.faces.some((f) => f.italic);
  return `${variable ? 'Variable' : roman.length > 1 ? `${roman.length} weights` : 'One weight'} · ${lo === hi ? lo : `${lo}–${hi}`}${italic ? ' · with italics' : ''}`;
}

export function typographyPages(b: Book, no: string): Draft[] {
  return [typefacesPage(b, no), scalePage(b, no)];
}

function typefacesPage(b: Book, no: string): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const H = getFamily(b.font.head), Bd = getFamily(b.font.body), A = getFamily(b.font.accent);
  header(pg, no, 'Typography', 'Typefaces', `${H.name} for headlines and the logo, ${Bd.name} for reading${A.id !== H.id && A.id !== Bd.id ? `, and ${A.name} for accents` : ''}. Together they give ${b.brand.name} one consistent voice in type.`);
  const bottom = contentBottom(b);
  const copy = ownCopy(b.brand);
  const faces: { role: string; id: string; weight: number; use: string; sample: string; sampleSpec: Omit<TextSpec, 'font' | 'color'> & { color?: string } }[] = [
    {
      role: 'Headline', id: b.font.head, weight: b.font.headWeight, use: 'Headlines, product names and the wordmark. Set tight and confident, in sentence case.',
      sample: b.brand.tagline, sampleSpec: { size: 21, leading: 24, weight: b.font.headWeight, tracking: -10 },
    },
    {
      role: 'Body', id: b.font.body, weight: 400, use: 'Body copy, captions, ingredients and legal text. Comfortable leading, never below 6 pt in print.',
      sample: copy?.blurb ?? `${b.brand.name} sets its reading text in this face: open, even and comfortable at small sizes, from labels to long-form copy.`, sampleSpec: { size: 8.6, leading: 13, color: sc.muted },
    },
    {
      role: 'Accent', id: b.font.accent, weight: 500, use: 'Labels, details and moments of contrast. Use sparingly: one accent per layout.',
      sample: copy?.claim ?? b.brand.tagline, sampleSpec: { size: 12, leading: 16, weight: 500, tracking: 120, caps: true, color: sc.hi },
    },
  ];
  faces.forEach((f, i) => {
    const c = col(b, i * 4, 4);
    const fam = getFamily(f.id);
    if (i) pg.line(c.x - 7, CT, c.x - 7, bottom, sc.faint, 0.5);
    const x = c.x + (i ? 8 : 0), w = c.w - (i ? 8 : 0);
    pg.text(f.role, x, CT + 4, w, st.eyebrow);
    pg.text('Aa', x, CT + 26, w, { font: f.id, size: 86, leading: 90, weight: f.weight, color: i === 0 ? sc.hi : sc.ink, tracking: -20 }, { fit: true });
    const ny = CT + 26 + 86 * 0.72 + 30;
    pg.text(fam.name, x, ny, w, { font: f.id, size: 17, leading: 20, weight: Math.max(500, f.weight), color: sc.ink }, { fit: true });
    pg.text(`${fam.classification}\n${weightsOf(f.id)}`, x, ny + 24, w, st.small, { h: 24 });
    const set = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789 & ! ? @ % ( ) “ ” €';
    pg.text(set, x, ny + 60, w, { font: f.id, size: 10.5, leading: 16, weight: f.weight === 400 ? 400 : Math.min(f.weight, 600), color: sc.ink }, { h: 60 });
    // The face in use, between the character set and the note.
    const useTop = ny + 136, useBottom = bottom - 44;
    if (useBottom - useTop > 30) {
      pg.line(x, useTop - 12, x + w, useTop - 12, sc.faint, 0.5);
      pg.text(f.sample, x, useTop, w * 0.96, { ...f.sampleSpec, font: f.id, color: f.sampleSpec.color ?? sc.ink }, { h: useBottom - useTop });
    }
    pg.text(f.use, x, bottom - 28, w * 0.94, st.small, { h: 30, va: 'bottom' });
  });
  return pg.draft('Typefaces');
}

function scalePage(b: Book, no: string): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  header(pg, no, 'Typography', 'Type scale & pairing', 'A fixed scale keeps every layout in proportion, from a shelf wobbler to a website. Print sizes are in pt; on screen use the px values.');
  const bottom = contentBottom(b);
  const copy = ownCopy(b.brand);
  const sentence = (copy?.blurb ?? `${b.brand.name}: ${b.brand.tagline}.`).split(/(?<=[.!?])\s/)[0];
  const rows: { name: string; font: string; weight: number; size: number; lead: number; px: string; sample: string; lines?: number; caps?: boolean; tracking?: number }[] = [
    { name: 'Display', font: b.font.head, weight: b.font.headWeight, size: 44, lead: 46, px: '96 / 100', sample: b.brand.name, tracking: -20 },
    { name: 'Heading 1', font: b.font.head, weight: b.font.headWeight, size: 28, lead: 32, px: '64 / 72', sample: b.brand.tagline, tracking: -10 },
    { name: 'Heading 2', font: b.font.head, weight: b.font.headWeight, size: 19, lead: 24, px: '40 / 48', sample: copy?.descriptor ?? 'A heading that leads a section' },
    { name: 'Heading 3', font: b.font.body, weight: 600, size: 13, lead: 18, px: '28 / 36', sample: copy?.claim ?? 'Subheads and product names' },
    { name: 'Body', font: b.font.body, weight: 400, size: 9.5, lead: 14, px: '18 / 28', sample: sentence, lines: 2 },
    { name: 'Caption', font: b.font.body, weight: 500, size: 7, lead: 10, px: '13 / 18', sample: copy?.web ? `Caption · ${copy.web}` : 'Captions, legal lines and small print', caps: true, tracking: 80 },
  ];
  const T = col(b, 0, 7);
  const lab = 96;
  const need = rows.reduce((a, r) => a + r.lead * (r.lines ?? 1) + 22, 0);
  const extra = Math.max(0, (bottom - CT - need) / rows.length);
  let y = CT;
  for (const r of rows) {
    const h = r.lead * (r.lines ?? 1) + 22 + extra;
    pg.line(T.x, y, T.x + T.w, y, sc.faint, 0.5);
    pg.text(r.name, T.x, y + 11, lab - 8, st.label, { fit: true });
    pg.text(`${r.size} / ${r.lead} pt`, T.x, y + 24, lab - 8, { ...st.mono, color: sc.muted }, { fit: true });
    pg.text(`${r.px} px`, T.x, y + 35, lab - 8, { ...st.mono, color: sc.muted }, { fit: true });
    const spec: TextSpec = { font: r.font, size: r.size, leading: r.lead, weight: r.weight, color: sc.ink, caps: r.caps, tracking: r.tracking };
    pg.text(r.sample, T.x + lab, y + 11, T.w - lab, spec, r.lines ? { h: r.lead * r.lines + 2 } : { fit: true });
    y += h;
  }

  // Pairing: two do's and two don'ts, each a miniature layout.
  const P = col(b, 8, 4);
  pg.text('Pairing', P.x, CT + 4, P.w, st.eyebrow);
  const cw = (P.w - 10) / 2, capH = 40;
  const ch = (bottom - CT - 22 - 2 * capH - 8) / 2;
  const cards: { kind: 'do' | 'dont'; title: string; text: string; draw: (pg: Page, x: number, y: number, w: number, h: number) => void }[] = [
    {
      kind: 'do', title: 'Headline + body', text: 'One face to lead, one to read.',
      draw: (p, x, y, w, h) => {
        p.text('Fresh from the source', x, y, w, { font: b.font.head, size: 12, leading: 13.5, weight: b.font.headWeight, color: sc.ink }, { h: h * 0.45 });
        p.text('Set body copy in the body face at a comfortable size with generous leading, so it reads easily.', x, y + h * 0.48, w, { font: b.font.body, size: 6.2, leading: 8.6, color: sc.muted }, { h: h * 0.52 });
      },
    },
    {
      kind: 'dont', title: 'Two display faces', text: 'Headline faces tire the eye in text.',
      draw: (p, x, y, w, h) => {
        p.text('Fresh from the source', x, y, w, { font: b.font.accent === b.font.head ? b.font.body : b.font.accent, size: 12, leading: 13.5, weight: 600, color: sc.ink }, { h: h * 0.45 });
        p.text('Body copy set in the headline face is hard work to read at small sizes.', x, y + h * 0.48, w, { font: b.font.head, size: 6.2, leading: 7.6, weight: b.font.headWeight, color: sc.muted }, { h: h * 0.52 });
      },
    },
    {
      kind: 'do', title: 'Clear hierarchy', text: 'Big contrast in size, little in style.',
      draw: (p, x, y, w, h) => {
        p.text('Big idea.', x, y, w, { font: b.font.head, size: 19, leading: 20, weight: b.font.headWeight, color: sc.hi }, { fit: true });
        p.text('A quiet line of supporting text.', x, y + h * 0.62, w, { font: b.font.body, size: 6.2, leading: 8.6, color: sc.muted }, { h: h * 0.38 });
      },
    },
    {
      kind: 'dont', title: 'Too many styles', text: 'Mixed weights, italics and caps compete.',
      draw: (p, x, y, w, h) => {
        p.text('*Big* **IDEA** here', x, y, w, { font: b.font.head, size: 11, leading: 12, weight: 300, color: sc.ink }, { h: h * 0.4, markup: true });
        p.text('and ^so much^ ***more***', x, y + h * 0.42, w, { font: b.font.body, size: 9, leading: 10, color: sc.hi }, { h: h * 0.3, markup: true });
        p.text('ALL AT ONCE', x, y + h * 0.75, w, { font: b.font.accent, size: 7, weight: 800, color: sc.muted, tracking: 300 }, { fit: true });
      },
    },
  ];
  cards.forEach((c, i) => {
    const x = P.x + (i % 2) * (cw + 10), y = CT + 22 + Math.floor(i / 2) * (ch + capH + 8);
    pg.rect(x, y, cw, ch, sc.tile);
    pg.verdict(c.kind, x + 12, y + 12, 6);
    c.draw(pg, x + 12, y + 30, cw - 24, ch - 44);
    caption(pg, x, y + ch + 9, cw, c.title, c.text);
  });
  return pg.draft('Type scale & pairing');
}

/* -------------------------------------------------------------------------- */
/* Graphic elements                                                            */
/* -------------------------------------------------------------------------- */

interface Texture { kind: 'pattern' | 'gradient' | 'mark'; el?: PatternElement | GradientElement; ground: string; title: string; text: string }

/** The patterns and textures the designs use (each kind once), then suggestions to fill the page. */
export function texturesOf(b: Book): Texture[] {
  const out: Texture[] = [];
  const seen = new Set<string>();
  const nameOf = (hex: string | null) => (hex ? b.brand.palette.find((s) => s.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex.toUpperCase() : 'clear');
  for (const p of b.project.products) {
    for (const art of Object.values(p.surfaces)) {
      for (const el of art.elements) {
        if (el.hidden) continue;
        if (el.type === 'pattern') {
          const key = `p|${el.kind}|${el.color}|${el.color2}|${el.background}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const label = PATTERN_KINDS.find((k) => k.value === el.kind)?.label ?? el.kind;
          out.push({ kind: 'pattern', el, ground: el.background ?? art.background ?? b.pal.background, title: label, text: `${nameOf(el.color)} on ${nameOf(el.background ?? art.background)} · ${(el.scale / 72 * 25.4).toFixed(0)} mm repeat${el.opacity < 0.99 ? ` at ${Math.round(el.opacity * 100)}%` : ''} · ${p.name}` });
        } else if (el.type === 'gradient') {
          const key = `g|${el.base}|${el.points.map((q) => q.color).join(',')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ kind: 'gradient', el, ground: el.base, title: 'Soft colour field', text: `Mesh gradient · ${p.name}` });
        }
      }
    }
  }
  if (!uploadedLogo(b) && b.brand.logo.mark !== 'none') out.push({ kind: 'mark', ground: b.pal.primary, title: 'Supergraphic', text: 'The mark, cropped large, as a bold graphic device.' });
  // The mark as a repeat: the brand's own pattern, for tissue, linings, gift wrap and backgrounds.
  if (!out.some((t) => t.el?.type === 'pattern' && t.el.kind === 'mark-repeat')) {
    out.push({
      kind: 'pattern', ground: b.pal.primary,
      el: makePattern({ kind: 'mark-repeat', color: b.pal.background, color2: b.pal.accent, background: null, scale: 34, density: 0.5, seed: 3 }),
      title: 'Brand mark repeat', text: `Suggested · ${nameOf(b.pal.background)} and ${nameOf(b.pal.accent)} on ${nameOf(b.pal.primary)} · tissue, linings, wrap, backgrounds`,
    });
  }
  // Suggestions in the palette, so the page is never thin.
  const sugg: [PatternElement['kind'], string, string, string][] = [
    ['dots', b.pal.primary, b.pal.secondary, b.pal.background],
    ['stripes', b.pal.secondary, b.pal.accent, b.pal.primary],
    ['waves', b.pal.accent, b.pal.primary, b.pal.background],
    ['diamonds', b.pal.background, b.pal.accent, b.pal.primary],
    ['terrazzo', b.pal.primary, b.pal.accent, b.pal.background],
    ['chevron', b.pal.primary, b.pal.secondary, b.pal.secondary],
  ];
  for (const [kind, color, color2, ground] of sugg) {
    if (out.length >= 6) break;
    if (out.some((t) => t.el?.type === 'pattern' && t.el.kind === kind)) continue;
    const label = PATTERN_KINDS.find((k) => k.value === kind)?.label ?? kind;
    out.push({
      kind: 'pattern', ground,
      el: makePattern({ kind, color, color2, background: null, scale: 24, density: kind === 'dots' ? 0.42 : 0.5, seed: 5 }),
      title: label, text: `Suggested · ${nameOf(color)} on ${nameOf(ground)}`,
    });
  }
  return out.slice(0, 6);
}

export function graphicsPages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  header(pg, no, 'Graphic elements', 'Patterns & textures', 'Patterns are drawn from the palette and sit behind the brand, never in front of it. Use one per surface, at the scale shown, and keep type on calm areas.');
  const tex = texturesOf(b);
  const capH = 36, gapY = 12;
  const h = (contentBottom(b) - CT - 2 * capH - gapY) / 2;
  tex.forEach((t, i) => {
    const c = col(b, (i % 3) * 4, 4);
    const box: Box = { x: c.x, y: CT + Math.floor(i / 3) * (h + capH + gapY), w: c.w, h };
    const kids = pg.clipped(box);
    kids.push({ t: 'path', d: rectPath(box.x, box.y, box.w, box.h), fill: t.ground });
    if (t.kind === 'mark') {
      const l = new Page(b, b.brandPage, false);
      const s = box.h * 1.7;
      l.logo('mark', { x: box.x + box.w - s * 0.72, y: box.y + box.h - s * 0.66, w: s, h: s }, { color: b.brandPage.hi, color2: b.brandPage.hi });
      kids.push(...l.out);
    } else if (t.el?.type === 'pattern') {
      const el = makePattern({ ...t.el, x: 0, y: 0, w: box.w, h: box.h, rotation: 0, opacity: 1, anchor: null, hidden: false });
      kids.push({ t: 'group', matrix: translate(box.x, box.y), children: compileElementLocal(el, b.ctx) });
    } else if (t.el?.type === 'gradient') {
      const el = makeGradient({ ...t.el, x: 0, y: 0, w: box.w, h: box.h, rotation: 0, opacity: 1, anchor: null, hidden: false });
      kids.push({ t: 'group', matrix: translate(box.x, box.y), children: compileElementLocal(el, b.ctx) });
    }
    if (contrast(t.ground, pg.sc.ground) < 1.1) pg.add({ t: 'path', d: rectPath(box.x, box.y, box.w, box.h), fill: null, stroke: pg.sc.faint, strokeWidth: 0.5 });
    caption(pg, box.x, box.y + box.h + 10, box.w, t.title, t.text);
  });
  return [pg.draft('Patterns & textures')];
}

/* -------------------------------------------------------------------------- */
/* Iconography                                                                 */
/* -------------------------------------------------------------------------- */

const units = (n: number) => `${+n.toFixed(2)} unit${n === 1 ? '' : 's'}`;

export function iconPages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  const sc = pg.sc;
  const ist = iconStyle(b.brand, sc.ground);
  const set = brandIconSet(b.project);
  const round = ist.corners === 'round';
  header(pg, no, 'Iconography', 'Icons', `${set.length} icons drawn to match the logo: a ${+ist.stroke.toFixed(2)}-unit line with ${round ? 'round ends and corners' : 'square ends and sharp corners'}, in the brand's colours. Draw any new icon the same way, and never mix in icons from another set.`);
  const st = styles(b, sc);
  const capH = 36, gap = 16;
  const avail = contentBottom(b) - CT;
  const panelH = Math.min(170, Math.max(120, avail * 0.36));
  const gridH = avail - panelH - capH - gap;

  // The set.
  const rows = set.length <= 9 ? 1 : set.length <= 20 ? 2 : 3;
  const perRow = Math.max(1, Math.ceil(set.length / rows));
  const G = 10;
  const cw = (b.W - 2 * M - (perRow - 1) * G) / perRow;
  const ch = (gridH - (rows - 1) * G) / rows;
  const icon = Math.min(cw * 0.42, ch * 0.42, 40);
  set.forEach((d, i) => {
    const x = M + (i % perRow) * (cw + G), y = CT + Math.floor(i / perRow) * (ch + G);
    pg.rect(x, y, cw, ch, sc.tile, { r: 6 });
    const iy = y + (ch - icon) / 2 - 7;
    pg.add(...iconPrims(d, ist, x + (cw - icon) / 2, iy, icon));
    pg.text(d.label, x + 4, y + ch - 15, cw - 8, { ...st.small, size: 6.6, align: 'center' }, { fit: true });
  });

  const py = CT + gridH + gap;
  const panel = (i: number) => { const c = col(b, i * 4, 4); pg.rect(c.x, py, c.w, panelH, sc.tile, { r: 6 }); return c; };
  const lead = set[0];

  // Construction: the first icon large on its grid, with the keylines.
  {
    const c = panel(0);
    const g = panelH - 28, gx = c.x + 14, gy = py + 14, u = g / 24;
    const grid = mix(sc.ink, sc.tile, 0.86), key = mix(sc.hi, sc.tile, 0.45);
    pg.rect(gx, gy, g, g, sc.ground);
    let d = '';
    for (let k = 0; k <= 24; k++) d += `M${gx + k * u} ${gy}V${gy + g}M${gx} ${gy + k * u}H${gx + g}`;
    pg.add({ t: 'path', d, fill: null, stroke: grid, strokeWidth: 0.3 });
    pg.add({ t: 'path', d: rectPath(gx + 2 * u, gy + 2 * u, 20 * u, 20 * u), fill: null, stroke: key, strokeWidth: 0.6, dash: [2, 1.5] });
    pg.add({ t: 'path', d: circlePath(gx + 12 * u, gy + 12 * u, 10 * u), fill: null, stroke: key, strokeWidth: 0.6, dash: [2, 1.5] });
    if (lead) pg.add(...iconPrims(lead, ist, gx, gy, g, 'line'));
    const tx = gx + g + 14, tw = c.x + c.w - tx - 10;
    const spec: [string, string][] = [
      ['Grid', '24 × 24'], ['Margin', units(2)], ['Line', units(ist.stroke)],
      ['Ends', round ? 'Round' : 'Square'], ['Corners', round ? 'Round' : 'Sharp'], ['Keylines', 'Square 20, circle 20'],
    ];
    let y = gy + 2;
    for (const [k, v] of spec) {
      pg.text(k.toUpperCase(), tx, y, tw, { ...st.eyebrow, size: 5.6 }, { fit: true });
      pg.text(v, tx, y + 8.5, tw, { ...st.mono, size: 6.4 }, { fit: true });
      y += (g - 4) / spec.length;
    }
    caption(pg, c.x, py + panelH + 10, c.w, 'Construction', "Every icon sits on a 24-unit grid with 2 units clear on every side, inside the keylines, in the one line weight.");
  }

  // The three looks, the brand's own marked.
  {
    const c = panel(1);
    const s = Math.min(46, (c.w - 60) / 3, panelH - 64);
    const cell = c.w / 3;
    ICON_LOOKS.forEach((l, i) => {
      const x = c.x + i * cell + (cell - s) / 2, y = py + (panelH - s) / 2 - 10;
      if (lead) pg.add(...iconPrims(lead, ist, x, y, s, l.id));
      const ly = y + s + 14;
      pg.text(l.label, c.x + i * cell, ly, cell, { ...st.label, size: 7, align: 'center' }, { fit: true });
      if (l.id === ist.look) {
        const w = 40;
        pg.rect(c.x + i * cell + (cell - w) / 2, ly + 9, w, 10, sc.hi, { r: 5 });
        pg.text('BRAND', c.x + i * cell, ly + 11.6, cell, { ...st.eyebrow, size: 5.2, color: onColor(sc.hi), align: 'center' }, { fit: true });
      }
    });
    caption(pg, c.x, py + panelH + 10, c.w, 'Three looks', 'Line beside type and in interfaces; duotone for features on the web; badge on packs, stickers and labels.');
  }

  // Sizes, and the set reversed on the brand colour.
  {
    const c = panel(2);
    const sizes = [40, 28, 20, 14];
    const base = py + 14 + 40;
    let x = c.x + 16;
    const free = c.w - 32 - sizes.reduce((a, v) => a + v, 0);
    sizes.forEach((s, i) => {
      if (lead) pg.add(...iconPrims(lead, ist, x, base - s, s, 'line'));
      pg.text(['48 px', '32 px', '24 px', '16 px'][i], x - 6, base + 8, s + 12, { ...st.mono, size: 5.8, align: 'center', color: sc.muted }, { fit: true });
      x += s + free / (sizes.length - 1);
    });
    const sy = base + 22, sh = py + panelH - 10 - sy;
    const onBrand = onColor(b.pal.primary);
    pg.rect(c.x + 10, sy, c.w - 20, sh, b.pal.primary, { r: 4 });
    const rev = { ...ist, line: onBrand };
    const n = Math.min(set.length, 6), s = Math.min(18, sh - 14);
    const step = (c.w - 40) / n;
    for (let i = 0; i < n; i++) pg.add(...iconPrims(set[i], rev, c.x + 20 + i * step + (step - s) / 2, sy + (sh - s) / 2, s, 'line'));
    caption(pg, c.x, py + panelH + 10, c.w, 'Size and colour', `Never smaller than 16 px on screen or 4 mm in print. On the brand colour the line turns ${onBrand === '#ffffff' ? 'white' : 'ink'}.`);
  }
  return [pg.draft('Icons')];
}

/* -------------------------------------------------------------------------- */
/* Products                                                                    */
/* -------------------------------------------------------------------------- */

const isSocial = (p: Product) => p.template === 'social';
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const isStationery = (p: Product) => getTemplate(p.template).category === 'Stationery' && getTemplate(p.template).id === p.template;

export const applicationProducts = (project: Project) => project.products.filter((p) => !isSocial(p) && !isStationery(p));
export const socialProducts = (project: Project) => project.products.filter(isSocial);
export const stationeryProducts = (project: Project) => project.products.filter(isStationery);

/**
 * The surface that best represents a product: its front (a bottle's front label, even where the
 * back label is larger), else the largest (a can's wrap, a carton's net). Backs, necks, lids and
 * bases only stand in when there is nothing else.
 */
export function heroSurface(p: Product): DielineSurface | null {
  const weight = (s: DielineSurface) => {
    const name = `${s.id} ${s.label}`.toLowerCase();
    if (/\bfront\b/.test(name)) return 1.6;
    if (/\b(back|neck|lid|base|bottom|inner|inside|liner)\b/.test(name)) return 0.35;
    return 1;
  };
  let best: DielineSurface | null = null, bestScore = 0;
  for (const s of dielineOf(p).surfaces) {
    const score = s.w * s.h * weight(s);
    if (!best || score > bestScore * 1.15) { best = s; bestScore = score; }
  }
  return best;
}

/** A surface's flat artwork, cut to shape, fitted into a box with a soft lift. */
function flatArt(pg: Page, p: Product, s: DielineSurface, box: Box, o: { radius?: number; shadow?: boolean } = {}): Box {
  const f = fitBox(s.w, s.h, box);
  const shape = s.cutKind === 'none' ? rectPath(0, 0, s.w, s.h, (o.radius ?? 0) / f.s) : piecePath(s);
  const m = (dx: number, dy: number): [number, number, number, number, number, number] => [f.s, 0, 0, f.s, f.x + dx, f.y + dy];
  if (o.shadow !== false) {
    // A soft lift from a few offset copies (vector, so it prints crisply and costs nothing).
    for (const [dy, a] of [[3.2, 0.035], [1.8, 0.05], [0.7, 0.09]] as const) pg.add({ t: 'group', matrix: m(0, dy), opacity: a, children: [{ t: 'path', d: shape, fill: '#000000' }] });
  }
  let art: Prim[] = [];
  try { art = compileSurface(pg.b.project, p, s.id, { substrate: true, clip: false }); } catch { art = []; }
  pg.add({ t: 'group', matrix: m(0, 0), children: [{ t: 'group', clip: shape, children: art }] });
  return { x: f.x, y: f.y, w: s.w * f.s, h: s.h * f.s };
}

/**
 * Items split over as many pages as `max` a page needs, shared evenly: seven products make pages of
 * four and three, not six and a lone one on a page of its own. Yields [index of the first, items].
 */
function paged<T>(items: T[], max: number): [number, T[]][] {
  const pages = Math.ceil(items.length / max), out: [number, T[]][] = [];
  for (let k = 0, i = 0; k < pages; k++) {
    const n = Math.ceil((items.length - i) / (pages - k));
    out.push([i, items.slice(i, i + n)]);
    i += n;
  }
  return out;
}

const sizeLabel = (s: DielineSurface, social: boolean) => (social ? `${Math.round(s.w)} × ${Math.round(s.h)} px` : `${mmOf(s.w)} × ${mmOf(s.h)} mm`);

export function applicationPages(b: Book, no: string, mockups: Record<string, string> | undefined): Draft[] {
  const products = applicationProducts(b.project);
  if (!products.length) return [];
  const out: Draft[] = [];
  const intro = 'The identity across the range. Every pack follows one system (logo, palette, type and pattern) adapted to its format and material.';
  const withMock = b.settings.mockups;
  const per = withMock ? 2 : 6;
  for (const [i, chunk] of paged(products, per)) {
    const pg = new Page(b, b.light);
    const sc = pg.sc, st = styles(b, sc);
    const cont = i > 0;
    header(pg, no, 'Applications', cont ? 'Packaging & products, continued' : 'Packaging & products', cont ? undefined : intro);
    const bottom = contentBottom(b);
    if (!withMock) {
      // As few rows as the products need: three tall tiles read better than three short ones and a gap.
      const capH = 36, gapY = 12;
      const perRow = chunk.length === 4 ? 2 : Math.min(3, chunk.length);
      const rows = Math.ceil(chunk.length / perRow);
      const h = (bottom - CT - rows * capH - (rows - 1) * gapY) / rows;
      chunk.forEach((p, j) => {
        const c = col(b, (j % perRow) * (12 / perRow), 12 / perRow);
        const box: Box = { x: c.x, y: CT + Math.floor(j / perRow) * (h + capH + gapY), w: c.w, h };
        pg.rect(box.x, box.y, box.w, box.h, sc.tile);
        const s = heroSurface(p);
        if (s) flatArt(pg, p, s, { x: box.x + 16, y: box.y + 16, w: box.w - 32, h: box.h - 32 });
        caption(pg, box.x, box.y + box.h + 10, box.w, p.name, s ? `${getTemplate(p.template).name}${dielineOf(p).surfaces.length > 1 ? ` · ${s.label}` : ''} · ${sizeLabel(s, false)}` : getTemplate(p.template).name);
      });
    } else {
      const gap = 14;
      // Two products a page; one left over has the page to itself rather than half of it.
      const rowH = (bottom - CT - (chunk.length - 1) * gap) / chunk.length;
      chunk.forEach((p, j) => {
        const y = CT + j * (rowH + gap);
        const mw = Math.min(rowH * 4 / 3, (b.W - 2 * M) * 0.46);
        const mock = mockups?.[p.id];
        if (mock) {
          // The 4:3 render covers its box (a tall box trims the backdrop at the sides, not the product).
          const iw = Math.max(mw, rowH * 4 / 3), ih = iw * 0.75;
          const kids = pg.clipped({ x: M, y, w: mw, h: rowH });
          kids.push({ t: 'image', href: mock, x: M + (mw - iw) / 2, y: y + (rowH - ih) / 2, w: iw, h: ih });
        } else {
          pg.rect(M, y, mw, rowH, sc.tile);
          pg.text('3D mockup not rendered yet', M, y + rowH / 2 - 4, mw, { ...st.small, align: 'center' });
        }
        const s = heroSurface(p);
        const capW = col(b, 0, 3).w;
        const fx = M + mw + gap, fw = b.W - M - capW - gap - fx;
        pg.rect(fx, y, fw, rowH, sc.tile);
        if (s) flatArt(pg, p, s, { x: fx + 14, y: y + 14, w: fw - 28, h: rowH - 28 });
        const cx = b.W - M - capW;
        pg.line(cx, y, cx + capW, y, sc.ink, 0.8);
        pg.text(String(i + j + 1).padStart(2, '0'), cx, y + 12, 40, { font: b.font.head, size: 11, weight: b.font.headWeight, color: sc.hi });
        pg.text(p.name, cx, y + 32, capW, { ...st.sub, size: 14, leading: 17 }, { h: 36 });
        pg.text(`${getTemplate(p.template).name}${s ? `\n${s.label} · ${sizeLabel(s, false)}` : ''}`, cx, y + 70, capW, st.small, { h: 40 });
        pg.text('Left: 3D mockup. Right: the flat artwork as printed.', cx, y + rowH - 22, capW, st.small, { h: 22, va: 'bottom' });
      });
    }
    out.push(pg.draft(cont ? 'Packaging & products (continued)' : 'Packaging & products'));
  }
  return out;
}

/** Rows of items of different proportions, as large as they fit (a justified gallery). */
function gallery(aspects: number[], box: Box, gap: number, capH: number): Box[] {
  const n = aspects.length;
  let best: { score: number; boxes: Box[] } | null = null;
  for (let rows = 1; rows <= Math.min(n, 3); rows++) {
    // Split in reading order into rows of about equal total width.
    const total = aspects.reduce((a, c) => a + c, 0);
    const groups: number[][] = [];
    let cur: number[] = [], acc = 0;
    aspects.forEach((a, i) => {
      cur.push(i); acc += a;
      const left = n - i - 1, need = rows - groups.length - 1;
      if ((acc >= total / rows && need > 0 && left >= need) || left === need && need > 0) { groups.push(cur); cur = []; acc = 0; }
    });
    if (cur.length) groups.push(cur);
    const shareH = (box.h - (groups.length - 1) * gap - groups.length * capH) / groups.length;
    const heights = groups.map((g) => Math.min(shareH, (box.w - (g.length - 1) * gap) / g.reduce((a, i) => a + aspects[i], 0)));
    const score = groups.reduce((s, g, r) => s + g.reduce((a, i) => a + heights[r] * heights[r] * aspects[i], 0), 0);
    if (!best || score > best.score) {
      const usedH = heights.reduce((a, h) => a + h + capH, 0) + (groups.length - 1) * gap;
      let y = box.y + Math.max(0, (box.h - usedH) / 2);
      const boxes: Box[] = new Array(n);
      groups.forEach((g, r) => {
        const h = heights[r];
        const rowW = g.reduce((a, i) => a + aspects[i] * h, 0) + (g.length - 1) * gap;
        let x = box.x + (box.w - rowW) / 2;
        for (const i of g) { boxes[i] = { x, y, w: aspects[i] * h, h }; x += aspects[i] * h + gap; }
        y += h + capH + gap;
      });
      best = { score, boxes };
    }
  }
  return best?.boxes ?? [];
}

/** A tinted table across the content area that items are laid out on; returns the space inside. */
function table(pg: Page): Box {
  const b = pg.b;
  const h = contentBottom(b) - CT;
  pg.rect(M, CT, b.W - 2 * M, h, pg.sc.tile);
  return { x: M + 30, y: CT + 24, w: b.W - 2 * M - 60, h: h - 36 };
}

/** The formats shown before the brand has any posts of its own, in the order the gallery rows them:
 *  a thumbnail and a link preview, then a story, a portrait post and a square one. */
const EXAMPLE_FORMATS = ['yt-thumb', 'og', 'story', 'ig-portrait', 'ig-post'];
const examples = new WeakMap<object, { key: string; posts: Product[] }>();

/** The brand's social kit as the Social view would lay it out (not added to the project). */
function examplePosts(project: Project): Product[] {
  const key = `${useFontStore.getState().version}|${project.brand.name}`;
  const hit = examples.get(project.brand);
  if (hit && hit.key === key) return hit.posts;
  const look = (BRAND_PRESETS.find((x) => x.kit.name === project.brand.name) ?? BRAND_PRESETS[0]).look;
  const copy = brandCopy(project.brand);
  const posts: Product[] = [];
  EXAMPLE_FORMATS.forEach((id, variant) => {
    const f = SOCIAL_FORMATS.find((x) => x.id === id);
    if (!f) return;
    try {
      const p = makeProduct('social', f.label, { format: f.id });
      p.surfaces = designProduct(p, { kit: project.brand, copy, look, variant });
      posts.push(p);
    } catch { /* a format that fails to lay out is left out */ }
  });
  examples.set(project.brand, { key, posts });
  return posts;
}

export function socialPages(b: Book, no: string): Draft[] {
  const own = socialProducts(b.project);
  // Until the brand has posts of its own, the pages show its social kit as it would be laid out.
  const example = own.length === 0;
  const items = (example ? examplePosts(b.project) : own).flatMap((p) => { const s = heroSurface(p); return s ? [{ p, s }] : []; });
  if (!items.length) return [];
  const out: Draft[] = [];
  for (const [i, chunk] of paged(items, 6)) {
    const pg = new Page(b, b.light);
    const cont = i > 0;
    header(pg, no, 'Social', cont ? 'Social & digital, continued' : 'Social & digital', cont ? undefined : example
      ? 'On screen the brand leads with colour and big type. Keep words few, the logo clear of platform interface and every post in the palette. Shown here: the social kit as it lays out for this brand.'
      : 'On screen the brand leads with colour and big type. Keep words few, the logo clear of platform interface and every post in the palette.');
    const capH = 34;
    const boxes = gallery(chunk.map(({ s }) => s.w / s.h), table(pg), 18, capH);
    chunk.forEach(({ p, s }, j) => {
      const bx = boxes[j];
      flatArt(pg, p, s, bx, { radius: Math.min(8, bx.w * 0.04) });
      // Captions keep to their post's width, so narrow formats (stories) never run into a neighbour.
      caption(pg, bx.x, bx.y + bx.h + 9, bx.w, p.name, p.name === s.label ? sizeLabel(s, true) : `${sizeLabel(s, true)} · ${s.label}`);
    });
    out.push(pg.draft(cont ? 'Social & digital (continued)' : 'Social & digital'));
  }
  return out;
}

/** The correspondence set a studio hands over: shown on the book's stationery page when the project lacks a piece. */
const STATIONERY_SET = ['card', 'letterhead', 'compliments'];
const stationeryExamples = new WeakMap<object, { key: string; items: Product[] }>();

/** The pieces of the correspondence set the project hasn't made, designed for the brand as they would come. */
function exampleStationery(project: Project): Product[] {
  const have = new Set(stationeryProducts(project).map((p) => p.template));
  const want = STATIONERY_SET.filter((t) => !have.has(t));
  const key = `${useFontStore.getState().version}|${project.brand.name}|${want.join(',')}`;
  const hit = stationeryExamples.get(project.brand);
  if (hit && hit.key === key) return hit.items;
  const look = (BRAND_PRESETS.find((x) => x.kit.name === project.brand.name) ?? BRAND_PRESETS[0]).look;
  const copy = brandCopy(project.brand);
  const items: Product[] = [];
  for (const t of want) {
    try {
      const p = makeProduct(t);
      p.surfaces = designProduct(p, { kit: project.brand, copy, look, variant: 0 });
      items.push(p);
    } catch { /* a piece that fails to lay out is left out */ }
  }
  stationeryExamples.set(project.brand, { key, items });
  return items;
}

/** The parts a letterhead comes with; anything else on it is the user's own letter. */
const LETTERHEAD_PARTS = new Set(['Logo', 'Rule', 'Footer']);

/**
 * A bare letterhead as it will be sent: with the brand's welcome note on it, in the body face. A
 * letterhead that already carries a letter is shown as it is.
 */
function letterInUse(b: Book, p: Product, s: DielineSurface): Product {
  if (p.template !== 'letterhead') return p;
  const art = p.surfaces[s.id];
  if (!art || art.elements.some((e) => !LETTERHEAD_PARTS.has(e.name))) return p;
  const look = (BRAND_PRESETS.find((x) => x.kit.name === b.project.brand.name) ?? BRAND_PRESETS[0]).look;
  const st = b.settings;
  let letter: Element[] = [];
  try { letter = sampleLetter(p, s, { kit: b.project.brand, copy: brandCopy(b.project.brand), look, variant: 0, story: { mission: st.mission, vision: st.vision, values: st.values } }); } catch { return p; }
  return { ...p, surfaces: { ...p.surfaces, [s.id]: { ...art, elements: [...art.elements, ...letter] } } };
}

export function stationeryPages(b: Book, no: string): Draft[] {
  const own = stationeryProducts(b.project);
  // The correspondence set is completed with the pieces not made yet, as they would lay out.
  const extra = exampleStationery(b.project);
  const items = [...own, ...extra].flatMap((p) => dielineOf(p).surfaces.map((s) => ({ p, s })));
  if (!items.length) return [];
  const intro = 'Cards and letterheads carry the brand into every conversation. Print them on the stocks specified, and never re-set them in other software.'
    + (!extra.length ? '' : own.length
      ? ` Shown with ${listOf(extra.map((p) => `the ${p.name.toLowerCase()}`))} as ${extra.length > 1 ? 'they lay' : 'it lays'} out for this brand.`
      : ` Shown here: the ${listOf(extra.map((p) => p.name.toLowerCase()))} as they lay out for this brand.`);
  const out: Draft[] = [];
  for (const [i, chunk] of paged(items, 6)) {
    const pg = new Page(b, b.light);
    const cont = i > 0;
    header(pg, no, 'Stationery', cont ? 'Print & correspondence, continued' : 'Print & correspondence', cont ? undefined : intro);
    const area = table(pg);
    const capH = 34;
    // A tall sheet (letterhead) stands on the left at full height; the cards share the rest.
    const tall = chunk.filter(({ s }) => s.h > s.w * 1.2);
    const rest = chunk.filter(({ s }) => !(s.h > s.w * 1.2));
    const place = (list: typeof chunk, box: Box) => {
      const boxes = gallery(list.map(({ s }) => s.w / s.h), box, 18, capH);
      list.forEach(({ p, s }, j) => {
        const bx = boxes[j];
        flatArt(pg, letterInUse(b, p, s), s, bx);
        const title = s.label.toLowerCase() === p.name.toLowerCase() || dielineOf(p).surfaces.length < 2 ? p.name : `${p.name} · ${s.label}`;
        caption(pg, bx.x, bx.y + bx.h + 9, bx.w, title, `${sizeLabel(s, false)}${typeof p.options.stock === 'string' ? ` · ${p.options.stock} stock` : ''}`);
      });
    };
    if (tall.length && rest.length) {
      const tw = Math.min(area.w * 0.42, (area.h - capH) * tall.reduce((a, { s }) => a + s.w / s.h, 0) + (tall.length - 1) * 18);
      place(tall, { x: area.x, y: area.y, w: tw, h: area.h });
      place(rest, { x: area.x + tw + 30, y: area.y, w: area.w - tw - 30, h: area.h });
    } else place(chunk, area);
    out.push(pg.draft(cont ? 'Print & correspondence (continued)' : 'Print & correspondence'));
  }
  return out;
}
