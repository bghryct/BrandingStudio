/**
 * The brand palette in the formats designers and developers load it from:
 *
 *  • Adobe Swatch Exchange (.ase) — Illustrator, InDesign, Photoshop, Affinity: an RGB group and a
 *    print group with the CMYK builds, spot references as spot swatches.
 *  • CSS custom properties, SCSS variables, a Tailwind `colors` module (v3) and `@theme` (v4).
 *  • JSON design tokens in the W3C Design Tokens Community Group format ($type / $value), with
 *    roles as aliases and the typefaces as fontFamily tokens.
 *  • A GIMP / Inkscape / Krita palette (.gpl) and a CSV for spreadsheets.
 *  • A swatch sheet (SVG with outlined type, and PNG) drawn like the brand board.
 */
import type { Project, Swatch, CMYK } from '../model/types';
import type { Prim } from '../render/primitives';
import { rectPath } from '../render/primitives';
import { compileElementLocal, elementMatrix, type CompileContext } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas, preloadImages } from '../render/canvasBackend';
import { makeText, textStyle } from '../model/factory';
import { parseColor, rgbToCmyk, luminance } from '../lib/color';
import { getFamily, ensureProjectFonts } from '../engine/fonts';

export interface PaletteColor {
  name: string;
  /** Unique, code-safe name (kebab-case). */
  slug: string;
  hex: string;
  rgb: [number, number, number];
  cmyk: CMYK;
  /** The swatch has its own CMYK build (rather than a conversion). */
  exactCmyk: boolean;
  spot?: string;
  role?: string;
}

const ROLE_ORDER = ['primary', 'secondary', 'accent', 'neutral', 'background'];

function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const hex6 = (hex: string) => {
  const { r, g, b } = parseColor(hex);
  const h = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
};

/** The palette with unique slugs, exact hex, RGB and CMYK. */
export function paletteColors(palette: Swatch[]): PaletteColor[] {
  const used = new Set<string>();
  return palette.map((s, i) => {
    let base = slugify(s.name || '') || `color-${i + 1}`;
    if (/^\d/.test(base)) base = `c-${base}`;
    let slug = base;
    for (let k = 2; used.has(slug); k++) slug = `${base}-${k}`;
    used.add(slug);
    const hex = hex6(s.hex);
    const { r, g, b } = parseColor(hex);
    return {
      name: (s.name || '').trim() || `Colour ${i + 1}`, slug, hex, rgb: [r, g, b], cmyk: s.cmyk ?? rgbToCmyk(hex), exactCmyk: !!s.cmyk,
      spot: s.spot?.trim() || undefined, role: s.role,
    };
  });
}

/** Colours by role (first swatch of each role). */
function roles(colors: PaletteColor[]): [string, PaletteColor][] {
  const out: [string, PaletteColor][] = [];
  for (const r of ROLE_ORDER) {
    const c = colors.find((x) => x.role === r);
    if (c) out.push([r, c]);
  }
  return out;
}

const cmykText = (c: CMYK) => `C${Math.round(c.c)} M${Math.round(c.m)} Y${Math.round(c.y)} K${Math.round(c.k)}`;
const stamp = () => new Date().toISOString().slice(0, 10);
const describe = (c: PaletteColor) => [c.role ? c.role[0].toUpperCase() + c.role.slice(1) : '', `RGB ${c.rgb.join(' ')}`, `${cmykText(c.cmyk)}${c.exactCmyk ? '' : ' (converted)'}`, c.spot ? `Spot ${c.spot}` : ''].filter(Boolean).join(' · ');
/** Text safe inside a CSS / JS block comment. */
const cmt = (s: string) => s.replace(/\*\//g, '* /');
/** Lines for the inside of a block comment (each after " * "). */
const block = (s: string) => cmt(s).replace(/\n/g, '\n * ');

/* -------------------------------------------------------------------------- */
/* Adobe Swatch Exchange                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Adobe Swatch Exchange 1.0: "ASEF", version 1.0, a block count, then blocks (group start
 * 0xC001, colour 0x0001, group end 0xC002), each with a 32-bit length. Names are UTF-16BE with a
 * terminating null, their length counted in code units including it. Colour values are 32-bit
 * big-endian floats (RGB 0–1, CMYK 0–1), then the type: 0 global, 1 spot, 2 normal.
 */
export function paletteAse(project: Project): Uint8Array {
  const colors = paletteColors(project.brand.palette);
  const brand = project.brand.name || 'Brand';
  type Block = { type: number; body: number[] };
  const blocks: Block[] = [];
  const nameBytes = (s: string) => {
    const out: number[] = [];
    const units = s.length + 1;
    out.push((units >> 8) & 0xff, units & 0xff);
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); out.push((c >> 8) & 0xff, c & 0xff); }
    out.push(0, 0);
    return out;
  };
  const f32 = (v: number) => {
    const dv = new DataView(new ArrayBuffer(4));
    dv.setFloat32(0, v, false);
    return [dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)];
  };
  const ascii4 = (s: string) => [...s.padEnd(4, ' ').slice(0, 4)].map((c) => c.charCodeAt(0));
  const u16 = (v: number) => [(v >> 8) & 0xff, v & 0xff];
  const color = (name: string, model: 'RGB ' | 'CMYK', values: number[], type: 0 | 1 | 2): Block =>
    ({ type: 0x0001, body: [...nameBytes(name), ...ascii4(model), ...values.flatMap(f32), ...u16(type)] });

  blocks.push({ type: 0xc001, body: nameBytes(brand) });
  for (const c of colors) blocks.push(color(c.name, 'RGB ', c.rgb.map((v) => v / 255), 0));
  blocks.push({ type: 0xc002, body: [] });
  blocks.push({ type: 0xc001, body: nameBytes(`${brand} · Print`) });
  for (const c of colors) {
    const v = [c.cmyk.c, c.cmyk.m, c.cmyk.y, c.cmyk.k].map((x) => Math.max(0, Math.min(100, x)) / 100);
    blocks.push(c.spot ? color(c.spot, 'CMYK', v, 1) : color(`${c.name} CMYK`, 'CMYK', v, 0));
  }
  blocks.push({ type: 0xc002, body: [] });

  const size = 12 + blocks.reduce((s, b) => s + 6 + b.body.length, 0);
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  out.set([0x41, 0x53, 0x45, 0x46], 0); // ASEF
  dv.setUint16(4, 1, false);
  dv.setUint16(6, 0, false);
  dv.setUint32(8, blocks.length, false);
  let o = 12;
  for (const b of blocks) {
    dv.setUint16(o, b.type, false);
    dv.setUint32(o + 2, b.body.length, false);
    out.set(b.body, o + 6);
    o += 6 + b.body.length;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Code                                                                        */
/* -------------------------------------------------------------------------- */

function header(project: Project, what: string): string {
  return `${project.brand.name || 'Brand'} — ${what}\nExported from Branding Studio on ${stamp()}.`;
}

export function paletteCss(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const lines = [`/*\n * ${block(header(project, 'colour palette (CSS custom properties)'))}\n * Use: color: var(--color-${colors[0]?.slug ?? 'name'}); or rgb(var(--color-${colors[0]?.slug ?? 'name'}-rgb) / 50%)\n */`, ':root {'];
  for (const c of colors) {
    lines.push(`  /* ${cmt(c.name)} · ${cmt(describe(c))} */`);
    lines.push(`  --color-${c.slug}: ${c.hex};`);
    lines.push(`  --color-${c.slug}-rgb: ${c.rgb.join(' ')};`);
  }
  const r = roles(colors);
  if (r.length) {
    lines.push('', '  /* Roles */');
    for (const [role, c] of r) lines.push(`  --brand-${role}: var(--color-${c.slug});`);
  }
  lines.push('}', '');
  return lines.join('\n');
}

export function paletteScss(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const lines = [`// ${header(project, 'colour palette (SCSS)').replace(/\n/g, '\n// ')}`, ''];
  for (const c of colors) lines.push(`$color-${c.slug}: ${c.hex}; // ${c.name} · ${describe(c)}`);
  const r = roles(colors);
  if (r.length) {
    lines.push('', '// Roles');
    for (const [role, c] of r) lines.push(`$brand-${role}: $color-${c.slug};`);
  }
  lines.push('', '// Every colour, for @each loops: @each $name, $value in $brand-colors { … }', '$brand-colors: (');
  colors.forEach((c, i) => lines.push(`  "${c.slug}": $color-${c.slug}${i < colors.length - 1 ? ',' : ''}`));
  lines.push(');', '');
  return lines.join('\n');
}

/** Tailwind CSS v3: a module for `theme.extend.colors`. */
export function paletteTailwind(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const r = roles(colors);
  const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const lines = [
    `/**\n * ${block(header(project, 'colours for Tailwind CSS v3'))}\n *\n * In tailwind.config.js:\n *   theme: { extend: { colors: require('./tailwind.colors.js') } }\n * then use bg-${colors[0]?.slug ?? 'name'}, text-brand-primary …\n * (Tailwind v4: import tailwind-theme.css instead.)\n */`,
    'module.exports = {',
  ];
  for (const c of colors) lines.push(`  ${q(c.slug)}: ${q(c.hex)}, // ${c.name}`);
  if (r.length) {
    lines.push('  brand: {');
    for (const [role, c] of r) lines.push(`    ${role}: ${q(c.hex)}, // ${c.name}`);
    lines.push('  },');
  }
  lines.push('};', '');
  return lines.join('\n');
}

/** Tailwind CSS v4: the same colours as `@theme` variables. */
export function paletteTailwindTheme(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const lines = [`/*\n * ${block(header(project, 'colours for Tailwind CSS v4'))}\n * @import "tailwindcss"; @import "./tailwind-theme.css"; then bg-${colors[0]?.slug ?? 'name'}, text-brand-primary …\n */`, '@theme {'];
  for (const c of colors) lines.push(`  --color-${c.slug}: ${c.hex}; /* ${cmt(c.name)} */`);
  for (const [role, c] of roles(colors)) lines.push(`  --color-brand-${role}: ${c.hex}; /* = ${cmt(c.name)} */`);
  lines.push('}', '');
  return lines.join('\n');
}

/**
 * Design tokens in the W3C Design Tokens Community Group draft format: colours as `color`
 * tokens, roles as aliases ("{color.blood-orange}"), typefaces as `fontFamily` tokens. CMYK, spot
 * and role travel in `$extensions`.
 */
export function paletteTokens(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const k = project.brand;
  const color: Record<string, unknown> = {};
  for (const c of colors) {
    color[c.slug] = {
      $type: 'color',
      $value: c.hex,
      $description: `${c.name} · ${describe(c)}`,
      $extensions: { 'app.brandingstudio': { name: c.name, rgb: c.rgb, cmyk: c.cmyk, cmykExact: c.exactCmyk, ...(c.spot ? { spot: c.spot } : {}), ...(c.role ? { role: c.role } : {}) } },
    };
  }
  const brand: Record<string, unknown> = {};
  for (const [role, c] of roles(colors)) brand[role] = { $type: 'color', $value: `{color.${c.slug}}` };
  const fam = (id: string, role: string) => {
    const f = getFamily(id);
    const generic = f.category === 'serif' ? 'serif' : f.category === 'mono' ? 'monospace' : f.category === 'script' ? 'cursive' : 'sans-serif';
    return { $type: 'fontFamily', $value: [f.name, generic], $description: role };
  };
  const tokens = {
    $description: `${k.name || 'Brand'} design tokens (W3C Design Tokens Community Group format). Exported from Branding Studio on ${stamp()}.`,
    color,
    ...(Object.keys(brand).length ? { brand } : {}),
    font: {
      headline: fam(k.fonts.headline, 'Headlines and the logo'),
      body: fam(k.fonts.body, 'Body copy, legal and small print'),
      accent: fam(k.fonts.accent, 'Accents and callouts'),
    },
  };
  return `${JSON.stringify(tokens, null, 2)}\n`;
}

/** GIMP palette: also read by Inkscape, Krita, Aseprite and Scribus. */
export function paletteGpl(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const name = (project.brand.name || 'Brand').replace(/[\r\n]+/g, ' ');
  const lines = ['GIMP Palette', `Name: ${name}`, `Columns: ${Math.max(1, Math.min(8, colors.length))}`, `# ${header(project, 'colour palette').replace(/\n/g, '. ')}`];
  for (const c of colors) lines.push(`${c.rgb.map((v) => String(v).padStart(3, ' ')).join(' ')}\t${c.name.replace(/[\r\n\t]+/g, ' ')}`);
  return `${lines.join('\n')}\n`;
}

/** A CSV for spreadsheets and briefs. */
export function paletteCsv(project: Project): string {
  const colors = paletteColors(project.brand.palette);
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = [['Name', 'Role', 'HEX', 'R', 'G', 'B', 'C', 'M', 'Y', 'K', 'CMYK source', 'Spot']];
  for (const c of colors) rows.push([c.name, c.role ?? '', c.hex.toUpperCase(), ...c.rgb.map(String), ...[c.cmyk.c, c.cmyk.m, c.cmyk.y, c.cmyk.k].map((v) => String(Math.round(v * 10) / 10)), c.exactCmyk ? 'Brand build' : 'Converted', c.spot ?? '']);
  return `${rows.map((r) => r.map(q).join(',')).join('\r\n')}\r\n`;
}

/* -------------------------------------------------------------------------- */
/* Swatch sheet                                                                */
/* -------------------------------------------------------------------------- */

const SHEET_W = 1200;

/** The swatch sheet as primitives (pt) and its size. */
export function swatchSheetPrims(project: Project): { prims: Prim[]; w: number; h: number } {
  const k = project.brand;
  const colors = paletteColors(k.palette);
  const ctx: CompileContext = { project, product: null, surface: null };
  const out: Prim[] = [];
  const text = (t: string, x: number, y: number, w: number, h: number, st: Parameters<typeof textStyle>[0]) => {
    const el = makeText({ text: t, x, y, w, h, style: textStyle({ hyphenate: false, fontFamily: k.fonts.body, ...st }) });
    out.push({ t: 'group', matrix: elementMatrix(el), children: compileElementLocal(el, ctx) });
  };
  const m = 60, gap = 20;
  // One row up to five colours (paint chips), then rows of three or four.
  const cols = colors.length <= 5 ? Math.max(1, colors.length) : colors.length === 6 || colors.length === 9 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(colors.length / cols));
  const cw = (SHEET_W - 2 * m - gap * (cols - 1)) / cols;
  const ch = 300;
  const top = 150;
  const h = top + rows * ch + (rows - 1) * gap + m + 30;
  out.push({ t: 'path', d: rectPath(0, 0, SHEET_W, h), fill: '#f4f2ee' });
  text(k.name || 'Brand', m, 52, 700, 40, { fontFamily: k.fonts.headline, fontSize: 30, leading: 34, weight: 700, color: '#16151a' });
  text('Colour palette', m, 94, 500, 20, { fontSize: 11, leading: 14, weight: 600, tracking: 160, textTransform: 'uppercase', color: '#6b6870' });
  text(`HEX · RGB · CMYK${colors.some((c) => c.spot) ? ' · Spot' : ''}`, SHEET_W - m - 400, 94, 400, 20, { fontSize: 11, leading: 14, align: 'right', color: '#6b6870' });
  colors.forEach((c, i) => {
    const x = m + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
    const sh = ch - 104;
    out.push({ t: 'path', d: rectPath(x, y, cw, ch, 8), fill: '#ffffff', stroke: '#e2ded6', strokeWidth: 1 });
    // The colour fills the top of the card, its corners rounded by the card's outline.
    out.push({ t: 'group', clip: rectPath(x, y, cw, ch, 8), children: [{ t: 'path', d: rectPath(x, y, cw, sh), fill: c.hex }] });
    if (luminance(c.hex) > 0.86) out.push({ t: 'path', d: `M${x} ${y + sh}H${x + cw}`, stroke: '#e2ded6', strokeWidth: 1, fill: null });
    const on = luminance(c.hex) > 0.45 ? '#16151a' : '#ffffff';
    if (c.role) text(c.role.toUpperCase(), x + 16, y + 16, cw - 32, 14, { fontSize: 9, leading: 11, weight: 700, tracking: 140, color: on });
    text(c.name, x + 16, y + sh + 14, cw - 32, 20, { fontSize: 15, leading: 18, weight: 700, color: '#16151a' });
    const spec = [`HEX  ${c.hex.toUpperCase()}`, `RGB  ${c.rgb.join(' ')}`, `CMYK ${Math.round(c.cmyk.c)} ${Math.round(c.cmyk.m)} ${Math.round(c.cmyk.y)} ${Math.round(c.cmyk.k)}`, ...(c.spot ? [`SPOT ${c.spot}`] : [])].join('\n');
    text(spec, x + 16, y + sh + 40, cw - 32, 60, { fontFamily: 'ibm-plex-mono', fontSize: 9.5, leading: 13, color: '#3a3940' });
  });
  text(`Exported from Branding Studio · ${stamp()}`, m, h - m + 6, 600, 14, { fontSize: 8.5, leading: 11, color: '#9a968f' });
  return { prims: out, w: SHEET_W, h };
}

/** The swatch sheet as SVG (type as outlines) and PNG (2×). */
export async function swatchSheet(project: Project): Promise<{ svg: string; png: Blob }> {
  await ensureProjectFonts(project);
  const { prims, w, h } = swatchSheetPrims(project);
  await preloadImages(prims);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}pt" height="${h}pt" viewBox="0 0 ${w} ${h}"><title>${(project.brand.name || 'Brand').replace(/&/g, '&amp;').replace(/</g, '&lt;')} colour palette</title>${primsToSvg(prims, { pxPerPt: 2, idPrefix: 'sw', outlineText: true })}</svg>\n`;
  const canvas = renderToCanvas(prims, { x: 0, y: 0, w, h }, 2);
  const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('the swatch sheet could not be encoded'))), 'image/png'));
  return { svg, png };
}
