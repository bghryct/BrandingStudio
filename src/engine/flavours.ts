/**
 * Ranges: one pack made into several flavours (scents, colourways), each with its own name and
 * colour, the way a drinks or beauty range is designed. The pack's lead colour becomes the
 * flavour's colour, and so does every tint, shade and mix of it in the artwork (pattern dots,
 * gradients, duotones, contents), so each pack keeps the design and only changes its colour. A
 * second colour that would vanish against the new one steps aside, and type and logos that would
 * lose their contrast turn light or dark. The flavour name on the pack is swapped and each
 * flavour gets the next barcode number.
 */
import type { BrandCopy, BrandKit, Element, OptionValue, Product, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import { luminance, mix, parseColor, toHex } from '../lib/color';
import { uid } from '../lib/random';
import { cloneElement } from '../model/factory';
import { dielineOf, getTemplate, panelOrigin } from '../products';

const HEX = /^#[0-9a-f]{6}$/i;
const norm = (hex: string) => hex.toLowerCase();

/* -------------------------------------------------------------------------- */
/* Colour science (OKLab)                                                      */
/* -------------------------------------------------------------------------- */

type Lab = [number, number, number];
const toLin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255;

export function oklab(hex: string): Lab {
  const { r, g, b } = parseColor(hex);
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH to hex, pulling chroma in until the colour is printable on screen (no hue shift). */
export function fromOklch(L: number, C: number, h: number): string {
  L = Math.max(0, Math.min(1, L));
  let c = Math.max(0, C);
  for (let i = 0; i < 24; i++) {
    const rgb = labToRgb([L, c * Math.cos(h), c * Math.sin(h)]);
    if (rgb.every((v) => v >= -0.001 && v <= 1.001) || c < 1e-4) {
      return toHex({ r: toSrgb(Math.max(0, rgb[0])), g: toSrgb(Math.max(0, rgb[1])), b: toSrgb(Math.max(0, rgb[2])) });
    }
    c *= 0.9;
  }
  return toHex({ r: toSrgb(L), g: toSrgb(L), b: toSrgb(L) });
}

export function oklch(hex: string): { L: number; C: number; h: number } {
  const [L, a, b] = oklab(hex);
  return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) };
}

/** Perceptual distance (OKLab; 0.02 is a just-visible step, 0.1 a clear difference). */
export function okDist(x: string, y: string): number {
  const a = oklab(x), b = oklab(y);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export const contrastRatio = (a: string, b: string) => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/* -------------------------------------------------------------------------- */
/* Flavour names → colours                                                     */
/* -------------------------------------------------------------------------- */

/** What a flavour, scent or style looks like, longest names first so "blood orange" wins over "orange". */
const LEXICON: [string, string][] = ([
  ['blood orange', '#d4432c'], ['pink grapefruit', '#ee7b7f'], ['key lime', '#a5cf4f'], ['green apple', '#8cc152'],
  ['wild berry', '#9b2f63'], ['passion fruit', '#e8a33a'], ['green tea', '#8fae56'], ['sea salt', '#cfe0e6'],
  ['pale ale', '#e7bd55'], ['dragon fruit', '#e0457b'], ['black cherry', '#6e1830'], ['sea fennel', '#7fa88f'],
  ['grapefruit', '#ef8a74'], ['orange', '#f08a24'], ['mandarin', '#f39a1f'], ['tangerine', '#f2892a'], ['clementine', '#f39a2b'],
  ['yuzu', '#efd23c'], ['lemon', '#f2db43'], ['lime', '#86c240'], ['mango', '#f6a531'], ['peach', '#f5a582'],
  ['apricot', '#f2a35e'], ['pineapple', '#f4c840'], ['banana', '#f2d65a'], ['coconut', '#eee7d9'], ['watermelon', '#ef5d69'],
  ['strawberry', '#df3a4a'], ['raspberry', '#cf2a5e'], ['cherry', '#b0182f'], ['blackcurrant', '#5a2347'], ['cassis', '#5a2347'],
  ['blueberry', '#4a5db0'], ['blackberry', '#3e2b52'], ['berry', '#93305f'], ['cranberry', '#b0263c'], ['pomegranate', '#a6253b'],
  ['grape', '#6e3b86'], ['plum', '#7a3160'], ['fig', '#6c405f'], ['apple', '#9ac455'], ['pear', '#c6d36b'], ['kiwi', '#7db446'],
  ['melon', '#b9da8f'], ['rhubarb', '#d4566e'], ['elderflower', '#e8e2b0'], ['ginger', '#d79f48'], ['mint', '#6ccf98'],
  ['cucumber', '#9bcd8b'], ['basil', '#5f9c56'], ['matcha', '#8aa84a'], ['tea', '#b98140'], ['hibiscus', '#c01f5c'],
  ['rosehip', '#c4453f'], ['rose', '#e58ba6'], ['lavender', '#9c88c9'], ['violet', '#7e58c2'], ['jasmine', '#f1e9cc'],
  ['neroli', '#f0d3a2'], ['bergamot', '#c4d26c'], ['calendula', '#f0a02c'], ['oat', '#e3d3b2'], ['vanilla', '#f2e3bb'],
  ['caramel', '#c58543'], ['honey', '#e6a53b'], ['chocolate', '#6a3e27'], ['cocoa', '#6a3e27'], ['coffee', '#5b3b23'],
  ['espresso', '#4a2f1d'], ['cola', '#4b2719'], ['vetiver', '#6f7a52'], ['oud', '#4b2e2a'], ['amber', '#c47f2f'],
  ['ambre', '#c47f2f'], ['sandalwood', '#c59a6c'], ['cedar', '#9b6b44'], ['musk', '#d8c7b7'], ['leather', '#7a4c2d'],
  ['smoke', '#5b5b60'], ['ocean', '#2f7ea4'], ['marine', '#2f6f9e'], ['sea', '#3a86a8'], ['night', '#232a4a'],
  ['nuit', '#232a4a'], ['noir', '#1e1d22'], ['dorée', '#c9a24a'], ['gold', '#c9a24a'], ['blanc', '#f1eee6'],
  ['soie', '#e7dbc9'], ['silk', '#e7dbc9'], ['ipa', '#df9f37'], ['hazy', '#efbf5e'], ['porter', '#2c1e17'],
  ['stout', '#231915'], ['pils', '#eec84b'], ['pilsner', '#eec84b'], ['lager', '#edc650'], ['wheat', '#e8c46b'],
  ['sour', '#e36d7d'], ['ethiopia', '#a0522d'], ['colombia', '#7b4a2a'], ['kenya', '#8c3b2f'], ['sumatra', '#4f3a2a'],
  ['red', '#c8323a'], ['blue', '#2f5fa8'], ['green', '#3f8f5a'], ['yellow', '#f0cf3a'], ['pink', '#ec8fb0'],
  ['purple', '#6e3f96'], ['black', '#1f1f22'], ['white', '#f4f2ec'], ['grey', '#8d8d92'], ['gray', '#8d8d92'],
  ['navy', '#1f2f57'], ['olive', '#6b7340'], ['sand', '#d9c39c'], ['cream', '#efe6cf'], ['charcoal', '#3a3a3f'],
] as [string, string][]).sort((a, b) => b[0].length - a[0].length);

/** The colour a name suggests ("Yuzu Lime" → a yellow lime), or null when no word is known. */
export function colorForName(name: string): string | null {
  let s = ` ${name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const found: { at: number; hex: string }[] = [];
  for (const [word, hex] of LEXICON) {
    const at = s.indexOf(` ${word} `);
    if (at < 0) continue;
    found.push({ at, hex });
    s = s.slice(0, at + 1) + ' '.repeat(word.length) + s.slice(at + 1 + word.length);
  }
  if (!found.length) return null;
  found.sort((a, b) => a.at - b.at);
  return found.length > 1 ? mix(found[0].hex, found[1].hex, 0.35) : found[0].hex;
}

/** A colour tuned toward the brand's own tone: its lightness and chroma move a third of the way to the lead's. */
export function tuneTo(hex: string, lead: string): string {
  const a = oklch(hex), b = oklch(lead);
  if (b.C < 0.03) return hex;
  return fromOklch(a.L + (b.L - a.L) * 0.3, a.C + (b.C - a.C) * 0.3, a.h);
}

/** The i-th fallback flavour colour: the lead turned around the colour wheel by the golden angle. */
export function rotatedColor(lead: string, i: number): string {
  const c = oklch(lead);
  const C = c.C < 0.04 ? 0.13 : c.C;
  const L = c.C < 0.04 ? 0.7 : c.L;
  return fromOklch(L, C, c.h + i * 2.39996);
}

/** A colour for a flavour: from its name, tuned to the brand, or else around the wheel from the lead. */
export function suggestColor(name: string, lead: string, i: number, taken: string[] = []): string {
  const named = colorForName(name);
  let c = named ? tuneTo(named, lead) : rotatedColor(lead, i);
  for (let k = 1; k < 6 && taken.some((t) => okDist(t, c) < 0.05); k++) {
    const o = oklch(c);
    c = fromOklch(o.L, o.C, o.h + 0.35 * k);
  }
  return c;
}

/* -------------------------------------------------------------------------- */
/* What colours a pack is made of                                             */
/* -------------------------------------------------------------------------- */

/** Keys that hold words, ids or path data rather than colours. */
const SKIP = new Set(['text', 'id', 'd', 'name', 'anchor', 'assetId', 'fontFamily', 'svg', 'markup', 'src']);

/** Every colour property in an element, with how much of the print it covers (a rough share of the box). */
function colourProps(el: Element, visit: (hex: string, weight: number, set: (v: string) => void) => void): void {
  const area = Math.abs(el.w * el.h) * (el.hidden ? 0 : el.opacity);
  const share: Record<string, number> = { fill: 1, background: 1, color: el.type === 'text' ? 0.08 : 0.15, color2: 0.08, stroke: 0.04 };
  const walk = (o: Record<string, unknown> | unknown[], weight: number) => {
    const keys = Array.isArray(o) ? o.map((_, i) => i) : Object.keys(o);
    for (const k of keys) {
      if (typeof k === 'string' && SKIP.has(k)) continue;
      const v = (o as Record<string | number, unknown>)[k];
      if (typeof v === 'string') {
        if (HEX.test(v)) visit(v, weight * (typeof k === 'string' ? share[k] ?? 0.05 : 1), (nv) => { (o as Record<string | number, unknown>)[k] = nv; });
      } else if (v && typeof v === 'object') {
        const arr = Array.isArray(v);
        walk(v as Record<string, unknown>, arr ? weight / Math.max(1, (v as unknown[]).length) : weight);
      }
    }
  };
  walk(el as unknown as Record<string, unknown>, area);
}

export interface PackColour { hex: string; weight: number; chroma: number }

/** The colours a product's artwork prints, heaviest first (grounds count by area, type and logos lightly). */
export function packColours(product: Product): PackColour[] {
  const w = new Map<string, number>();
  const add = (hex: string, n: number) => { const k = norm(hex); w.set(k, (w.get(k) ?? 0) + n); };
  for (const s of dielineOf(product).surfaces) {
    const art = product.surfaces[s.id];
    if (!art) continue;
    if (art.background && HEX.test(art.background)) add(art.background, s.w * s.h);
    for (const el of art.elements) colourProps(el, (hex, n) => add(hex, n));
  }
  return [...w.entries()].map(([hex, weight]) => ({ hex, weight, chroma: oklch(hex).C })).sort((a, b) => b.weight - a.weight);
}

/** The colour a range changes: the heaviest colourful one (else the heaviest). */
export function leadColour(colours: PackColour[]): string | null {
  return (colours.find((c) => c.chroma > 0.04) ?? colours[0])?.hex ?? null;
}

/** The flavour name printed on a pack, from the brand's list of names (the longest that appears). */
export function nameOnPack(product: Product, names: string[]): string {
  const texts = Object.values(product.surfaces).flatMap((a) => a.elements.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text.toLowerCase()));
  return [...names].sort((a, b) => b.length - a.length).find((n) => n.trim() && texts.some((t) => t.includes(n.toLowerCase()))) ?? '';
}

/** The first line of a product's artwork named `name`, a line set in two read as one. */
function lineOnPack(product: Product, name: string): string {
  for (const art of Object.values(product.surfaces)) {
    for (const e of art.elements) {
      if (e.type === 'text' && e.name === name && !e.hidden && e.text.trim()) return e.text.trim().replace(/\s*\n\s*/g, ' · ').replace(/\s+/g, ' ');
    }
  }
  return '';
}

const SIZE_AFTER = /^\s*·\s*[\d.,]+\s*(ml|cl|l|g|kg|oz|fl\.?\s?oz)\b/i;

/**
 * What a product is, as its own pack says it ("Scented candle"), else `fallback` (the copy's line).
 * The copy's line wins when it is the pack's with more after it, but a size written into the copy
 * gives way to the one the pack prints: "Eau de parfum · 50 ml" on a 75 ml flacon reads
 * "Eau de parfum · 75 ml".
 */
export function packDescriptor(product: Product, fallback: string): string {
  const own = lineOnPack(product, 'Descriptor');
  if (!own) return fallback;
  if (!fallback.toLowerCase().startsWith(own.toLowerCase())) return own;
  const size = lineOnPack(product, 'Size').split(' · ')[0];
  return size && SIZE_AFTER.test(fallback.slice(own.length)) ? `${own} · ${size}` : fallback;
}

/**
 * How a product is named to customers: the name on its pack and what it is ("West Coast IPA",
 * "India pale ale · 6.4% abv", or what its pack says it is), or, with no product name on it (a tee, a tote), its own name and
 * kind. Two packs of one product (a jar and its gift tube) say which is which.
 */
export function shownAs(products: Product[], copy: BrandCopy): Map<string, { title: string; sub: string }> {
  const out = new Map<string, { title: string; sub: string }>();
  for (const p of products) {
    const kind = getTemplate(p.template).name;
    const onPack = nameOnPack(p, copy.variants);
    const i = onPack ? copy.variants.indexOf(onPack) : -1;
    const said = (i >= 0 ? copy.variantDescriptors?.[i] : '') || copy.descriptor;
    // A product named for its kind ("Tote bag") gets no second line saying it again.
    out.set(p.id, onPack ? { title: onPack, sub: (said ? packDescriptor(p, said) : '') || kind } : { title: p.name, sub: p.name.trim().toLowerCase() === kind.toLowerCase() ? '' : kind });
  }
  const seen = new Map<string, number>();
  for (const v of out.values()) seen.set(v.title, (seen.get(v.title) ?? 0) + 1);
  for (const p of products) {
    const v = out.get(p.id)!;
    if ((seen.get(v.title) ?? 0) > 1 && v.sub !== getTemplate(p.template).name) v.sub = v.sub ? `${v.sub} · ${getTemplate(p.template).name}` : getTemplate(p.template).name;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Recolouring                                                                 */
/* -------------------------------------------------------------------------- */

type V3 = [number, number, number];
const rgb = (hex: string): V3 => { const c = parseColor(hex); return [c.r, c.g, c.b]; };

/** Where c sits on the line from x to y (t), and how far off the line it is (RGB units). */
function onSegment(c: V3, x: V3, y: V3): { t: number; off: number } | null {
  const d: V3 = [y[0] - x[0], y[1] - x[1], y[2] - x[2]];
  const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  if (len2 < 400) return null;
  const t = ((c[0] - x[0]) * d[0] + (c[1] - x[1]) * d[1] + (c[2] - x[2]) * d[2]) / len2;
  if (t < 0.015 || t > 0.985) return null;
  const off = Math.hypot(c[0] - x[0] - t * d[0], c[1] - x[1] - t * d[1], c[2] - x[2] - t * d[2]);
  return { t, off };
}

/**
 * A colour map from a few changed colours: exact matches change, and so does any colour that is a
 * mix of a changed colour with another known one (tints with white, shades with the ink, blends
 * with a second brand colour), which becomes the same mix of the new colours.
 */
export function colourMap(changes: Map<string, string>, anchors: string[]): (hex: string) => string {
  const keys = [...changes.keys()];
  const primary = [...new Set([...anchors.map(norm), '#000000', '#ffffff'])];
  const memo = new Map<string, string>();
  const to = (h: string) => changes.get(h) ?? h;
  return (hex: string) => {
    if (!HEX.test(hex)) return hex;
    const k = norm(hex);
    const hit = changes.get(k) ?? memo.get(k);
    if (hit) return hit;
    const c = rgb(k);
    let best: { off: number; out: string } | null = null;
    for (const x of keys) {
      for (const y of primary) {
        if (y === x) continue;
        const s = onSegment(c, rgb(x), rgb(y));
        if (s && s.off < 4.5 && (!best || s.off < best.off)) best = { off: s.off, out: mix(to(x), to(y), s.t) };
      }
    }
    const out = best?.out ?? k;
    memo.set(k, out);
    return out;
  };
}

/** A replacement for a colour that would vanish against the flavour colour. */
function stepAside(flavour: string, lead: string, kit: BrandKit): string {
  const pal = kit.palette.map((s) => norm(s.hex));
  const byL = [...pal].sort((a, b) => luminance(b) - luminance(a));
  const candidates = [byL[0], '#ffffff', norm(lead), byL[byL.length - 1], '#1b1b1e'].filter(Boolean);
  return candidates.find((c) => okDist(c, flavour) >= 0.16) ?? (luminance(flavour) > 0.4 ? '#1b1b1e' : '#ffffff');
}

/** The colour behind an element's centre: the topmost solid shape under it, else the ground. */
function backdropAt(art: SurfaceArt, index: number, surface: DielineSurface): string {
  const el = art.elements[index];
  const o = panelOrigin(surface, el.anchor);
  const cx = o.x + el.x + el.w / 2, cy = o.y + el.y + el.h / 2;
  for (let j = index - 1; j >= 0; j--) {
    const s = art.elements[j];
    if (s.type !== 'shape' || s.hidden || s.opacity < 0.6 || !s.fill || !HEX.test(s.fill)) continue;
    const so = panelOrigin(surface, s.anchor);
    const x = so.x + s.x, y = so.y + s.y;
    if (s.shape === 'ellipse') {
      const dx = (cx - (x + s.w / 2)) / (s.w / 2), dy = (cy - (y + s.h / 2)) / (s.h / 2);
      if (dx * dx + dy * dy <= 1) return s.fill;
    } else if (cx >= x && cx <= x + s.w && cy >= y && cy <= y + s.h) return s.fill;
  }
  return art.background && HEX.test(art.background) ? art.background : surface.substrate;
}

/** The next number in a barcode's sequence, the same number of digits. */
function nextCode(code: string, step: number): string {
  if (!/^\d+$/.test(code) || step <= 0) return code;
  const n = (BigInt(code) + BigInt(step)) % 10n ** BigInt(code.length);
  return n.toString().padStart(code.length, '0');
}

export interface FlavourOptions {
  kit: BrandKit;
  /** The pack colour that becomes the flavour's colour. */
  lead: string;
  /** The flavour name printed on the source pack ('' when there is none to swap). */
  fromName: string;
  name: string;
  /**
   * What the source pack says it is, and what this flavour is ("India pale ale" → "Robust
   * porter"), when the brand's product names give their own; swapped like the name.
   */
  fromDescriptor?: string;
  descriptor?: string;
  color: string;
  /** Place in the range (0 = the source pack); barcodes count on from it. */
  index: number;
  /** Contents colours (a bottle's drink, a jar's contents) take the flavour colour. */
  contents: boolean;
}

/** The colour of a flavour's contents: a little deeper than the pack. */
export function contentsColour(flavour: string): string {
  const c = oklch(flavour);
  return fromOklch(Math.min(c.L * 0.88, 0.8), Math.max(c.C * 1.12, 0.05), c.h);
}

/** A product name for a flavour ("Soda can 355 ml · Yuzu Lime"). */
export function flavourProductName(base: string, fromName: string, name: string): string {
  if (fromName && base.includes(fromName)) return base.replace(fromName, name);
  const root = base.split(' · ')[0];
  return name ? `${root} · ${name}` : root;
}

/** One flavour of a pack: recoloured, renamed and numbered (index 0 keeps the source's own colour). */
export function makeFlavour(src: Product, o: FlavourOptions): Product {
  const out = JSON.parse(JSON.stringify(src)) as Product;
  out.id = uid('pr');
  out.name = flavourProductName(src.name, o.fromName, o.name);
  const surfaces = dielineOf(src).surfaces;
  const lead = norm(o.lead), flavour = norm(o.color);

  // Colours that change: the lead, and any heavy colour the flavour would swallow.
  const changes = new Map<string, string>([[lead, flavour]]);
  const colours = packColours(src);
  const total = colours.reduce((s, c) => s + c.weight, 0) || 1;
  const anchors = [...o.kit.palette.map((s) => s.hex), ...colours.map((c) => c.hex)];
  const related = colourMap(new Map([[lead, '#000001']]), anchors);
  for (const c of colours) {
    if (c.hex === lead || c.weight < total * 0.04 || related(c.hex) !== c.hex) continue;
    if (okDist(c.hex, flavour) < 0.13 && lead !== flavour) changes.set(c.hex, stepAside(flavour, lead, o.kit));
  }
  const map = lead === flavour && changes.size === 1 ? (h: string) => h : colourMap(changes, anchors);

  for (const s of surfaces) {
    const before = src.surfaces[s.id];
    const art = out.surfaces[s.id];
    if (!art || !before) continue;
    art.elements = art.elements.map((e) => cloneElement(e));
    if (art.background && HEX.test(art.background)) art.background = map(art.background);
    for (const el of art.elements) colourProps(el, (hex, _w, set) => set(map(hex)));
    // Type and logos keep their contrast with what is behind them.
    const pal = o.kit.palette.map((p) => norm(p.hex));
    const byL = [...pal].sort((a, b) => luminance(a) - luminance(b));
    const inks = [byL[0], byL[byL.length - 1], '#111114', '#ffffff'].filter(Boolean);
    art.elements.forEach((el, i) => {
      // A nutrition panel stays legible on its own ground (or what shows through it).
      if (el.type === 'nutrition') {
        const ground = el.background && HEX.test(el.background) ? el.background : backdropAt(art, i, s);
        if (HEX.test(el.color) && contrastRatio(el.color, ground) < 4.5) {
          el.color = inks.find((c) => contrastRatio(c, ground) >= 4.5) ?? (luminance(ground) > 0.4 ? '#111114' : '#ffffff');
        }
        return;
      }
      if (el.type !== 'text' && el.type !== 'logo') return;
      const oldBg = backdropAt(before, i, s), newBg = backdropAt(art, i, s);
      const fix = (oldC: string | null | undefined, newC: string | null | undefined): string | null => {
        if (!oldC || !newC || !HEX.test(oldC) || !HEX.test(newC)) return null;
        if (contrastRatio(newC, newBg) >= 3 || contrastRatio(oldC, oldBg) < 3) return null;
        const good = inks.filter((c) => contrastRatio(c, newBg) >= 4.5);
        return good[0] ?? inks.reduce((a, b) => (contrastRatio(b, newBg) > contrastRatio(a, newBg) ? b : a));
      };
      const prev = before.elements[i];
      if (el.type === 'text' && prev.type === 'text') { const f = fix(prev.style.color, el.style.color); if (f) el.style.color = f; }
      if (el.type === 'logo' && prev.type === 'logo') {
        const f = fix(prev.color, el.color); if (f) el.color = f;
        const f2 = fix(prev.color2, el.color2); if (f2) el.color2 = f2;
      }
    });
    // The flavour's name, and its own barcode number.
    for (const el of art.elements) {
      if (el.type === 'text' && o.fromName && o.name && o.fromName !== o.name) {
        el.text = el.text.split(o.fromName).join(o.name).split(o.fromName.toUpperCase()).join(o.name.toUpperCase());
      }
      if (el.type === 'text' && o.fromDescriptor && o.descriptor && o.fromDescriptor !== o.descriptor) {
        // Also as set on two lines, broken at its middot.
        const two = (t: string) => t.replace(/\s·\s/, '\n');
        for (const [from, to] of [[o.fromDescriptor, o.descriptor], [two(o.fromDescriptor), two(o.descriptor)]]) {
          el.text = el.text.split(from).join(to).split(from.toUpperCase()).join(to.toUpperCase());
        }
      }
      if (el.type === 'barcode') el.code = nextCode(el.code, o.index);
    }
  }

  // Product colours: contents take the flavour, the rest follow the map (a lid in the lead colour).
  const opts: Record<string, OptionValue> = { ...out.options };
  for (const spec of getTemplate(src.template).options) {
    if (spec.kind !== 'color') continue;
    const v = opts[spec.key];
    if (typeof v !== 'string' || !HEX.test(v)) continue;
    opts[spec.key] = spec.group === 'Contents' && o.contents ? contentsColour(flavour) : map(v);
  }
  out.options = opts;
  return out;
}

/** Whether a template makes sense as a range (packs, drinkware, apparel; not stationery or posts). */
export function rangeable(template: string): boolean {
  return !['social', 'card', 'gift-card', 'letterhead', 'folder', 'envelope', 'compliments'].includes(template);
}

/** What the members of a range are called for a template. */
export function rangeNoun(template: string): { one: string; many: string } {
  if (template === 'perfume') return { one: 'scent', many: 'scents' };
  if (template === 'squeeze-tube') return { one: 'variant', many: 'variants' };
  if (['tee', 'hoodie', 'cap', 'tote', 'paper-bag', 'mug', 'water-bottle', 'notebook', 'poster', 'rollup', 'flyer', 'billboard', 'shop-sign', 'aboard', 'reception', 'menu', 'booth', 'van', 'umbrella', 'lanyard', 'pin', 'greeting-card', 'brochure', 'sticker', 'swing-tag'].includes(template)) return { one: 'colourway', many: 'colourways' };
  return { one: 'flavour', many: 'flavours' };
}
