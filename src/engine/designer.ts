/**
 * Generative starter designs. From a brand kit, its copy and a "look", lay out every surface of a
 * product panel by panel: hero fronts, back panels with copy and a barcode, rotated wordmarks on
 * narrow sides, logos on lids, neck bands, garment prints, business cards and letterheads. All
 * items are anchored to their panels so they follow the dieline when its dimensions change.
 */
import type { BrandKit, BrandValue, Element, Product, SurfaceArt, TextStyle } from '../model/types';
import type { BrandCopy, BrandLook } from '../model/brands';
import type { DielinePanel, DielineSurface, Opts } from '../products/types';
import { dielineOf, optionsOf } from '../products';
import { makeBarcode, makeLogo, makeNutrition, makePattern, makeRule, makeShape, makeText, textStyle } from '../model/factory';
import { nutritionFor, statedKcal } from './nutritionDefaults';
import { nutritionHeight } from './generators/nutrition';
import { wrapToFlat } from '../products/geom';
import { luminance, mix } from '../lib/color';
import { mm } from '../model/units';
import { canGeometry } from '../products/cans';
import { bottleDef } from '../products/bottles';
import { cupGeometry } from '../products/drinkware';
import { noodleGeometry } from '../products/noodles';
import { squeezeGeometry } from '../products/squeeze';
import { jarGeometry } from '../products/packaging';
import { perfumeCapacity } from '../products/perfume';
import { copyForVariant } from '../model/variants';
import { envelopeGeometry, envelopeReturnBox, greetingGeometry, stickerGeometry, swingTagGeometry } from '../products/stationery';
import { designPromo, PROMO_TEMPLATES } from './promoDesigner';
import { designMenu, designBoardBack, designSign } from './environmentDesigner';
import { designVan } from './vehicleDesigner';
import { designLanyard, designUmbrella } from './accessoryDesigner';
import { designGiftCard } from './giftCardDesigner';
import { designBooth } from './boothDesigner';
import { designBrochure } from './brochureDesigner';
import { designReception } from './receptionDesigner';
import { designPin } from './pinDesigner';
import { suggestedCopy } from '../render/book/settings';
import { measure, resolveFont } from './fonts';
import { designFolder } from './folderDesigner';

export interface DesignInput {
  kit: BrandKit;
  copy: BrandCopy;
  look: BrandLook;
  variant: number;
  /** The brand book's story as written (brochures quote it); unset, it is suggested from the brand. */
  story?: { mission: string; vision: string; values: BrandValue[] };
}

const contrast = (a: string, b: string) => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

export class Palette {
  constructor(private kit: BrandKit) {}
  role(r: string, fallback: string) { return this.kit.palette.find((s) => s.role === r)?.hex ?? fallback; }
  get primary() { return this.role('primary', '#16151a'); }
  get secondary() { return this.role('secondary', '#e8c9a0'); }
  get accent() { return this.role('accent', '#e8483b'); }
  get neutral() { return this.role('neutral', '#16151a'); }
  get background() { return this.role('background', '#ffffff'); }
  /** The palette colour that reads best on a ground (prefers the brand primary). */
  ink(bg: string): string {
    const order = [this.primary, this.neutral, this.background, '#ffffff', this.secondary, '#16151a'];
    for (const c of order) if (contrast(c, bg) >= 4.2) return c;
    return luminance(bg) > 0.4 ? '#16151a' : '#ffffff';
  }
  /** A second colour for accents on a ground (falls back to the ink). */
  pop(bg: string): string {
    for (const c of [this.accent, this.secondary, this.primary]) if (contrast(c, bg) >= 2.4 && c.toLowerCase() !== bg.toLowerCase()) return c;
    for (const c of [this.secondary, this.accent, this.background]) if (contrast(c, bg) >= 1.6 && c.toLowerCase() !== bg.toLowerCase()) return c;
    return this.ink(bg);
  }
}

interface Ctx {
  product: Product;
  surface: DielineSurface;
  input: DesignInput;
  pal: Palette;
  /** Printed ground of this surface (or the substrate when nothing is printed under the art). */
  bg: string;
  ink: string;
  pop: string;
  name: string;
  size: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function txt(text: string, x: number, y: number, w: number, h: number, style: Partial<TextStyle>, extra: Partial<Element> = {}): Element {
  return makeText({ text, x, y, w, h, style: textStyle(style), ...(extra as object) });
}

/**
 * How much of a wrap's front panel reads from the front. A can's or a cup's front is half the way
 * round (180°): type set across all of it runs round the sides ("WEST COAST IP"). The name and
 * the logo keep to the middle third of the circumference (about 110°), as can designers do. A jar's
 * label and a noodle cup's front are measured against their own circumference.
 */
function wrapReadable(tpl: string, p: DielinePanel, o: ReturnType<typeof optionsOf>): number {
  if (tpl === 'can' || tpl === 'cup' || tpl === 'tube') return 0.62;
  if (tpl === 'jar') return clamp((0.31 * jarGeometry(o).C) / p.w, 0.5, 1);
  if (tpl === 'noodles') {
    // A tapered cup: the third of the way round at the print's middle height.
    const g = noodleGeometry(o);
    return clamp((0.31 * 2 * Math.PI * g.rAt((g.y0 + g.y1) / 2)) / p.w, 0.5, 1);
  }
  return 1;
}

/**
 * A descriptor without a size written into it ("Eau de parfum · 50 ml" → "Eau de parfum"), where
 * the label has its own size line: the brand's copy named one size for every product.
 */
function withoutSize(desc: string): string {
  return desc.replace(/\s*[·•|,–—-]?\s*\d+(?:[.,]\d+)?\s*(?:ml|cl|l|g|kg|oz|fl\.?\s?oz)\b[^·•|]*$/i, '').trim() || desc;
}

function sizeLabel(product: Product): string {
  const o = optionsOf(product);
  switch (product.template) {
    case 'can': { const g = canGeometry(o); return `${g.size.ml} ml · ${g.size.oz}`; }
    case 'bottle': return `${bottleDef(o).ml} ml`;
    case 'cup': return cupGeometry(o).size.label;
    // No ℮: most faces lack it, and a stand-in "e" set in capitals read as a stray E.
    case 'perfume': { const s = perfumeCapacity(o); return `${s.ml} ml · ${s.oz}`; }
    case 'squeeze-tube': { const s = squeezeGeometry(o).size; return `${s.ml} ml · ${s.oz}`; }
    case 'jar': {
      // What the jar holds, from its size and fill: sold by weight, a cream by volume, a candle
      // by weight and burn time.
      const g = jarGeometry(o);
      const ml = Math.PI * Math.pow(g.D / 2 / mm(1) - 3.2, 2) * ((g.H - g.shoulder) / mm(1)) * Number(o.fill ?? 0.88) / 1000;
      const round = (v: number, to: number) => Math.max(to, Math.round(v / to) * to);
      const oz = (gr: number) => `${(gr / 28.35).toFixed(gr < 284 ? 1 : 0)} oz`;
      switch (String(o.fillKind ?? 'honey')) {
        case 'cream': { const v = round(ml, ml < 100 ? 5 : 10); return `${v} ml · ${(v / 29.57).toFixed(1)} fl oz`; }
        case 'beans': { const w = round(ml * 0.38, 5); return `Net wt ${w} g · ${oz(w)}`; }
        case 'granules': { const w = round(ml * 0.62, 5); return `Net wt ${w} g · ${oz(w)}`; }
        case 'wax': { const w = round(ml * 0.86, 5); return `${w} g · ${oz(w)} · ${round(w * 0.2, 5)} h burn`; }
        case 'jam': { const w = round(ml * 1.3, 10); return `${w} g · ${oz(w)}`; }
        default: { const w = round(ml * 1.42, 10); return `${w} g · ${oz(w)}`; }
      }
    }
    case 'pouch': return 'Net wt 250 g · 8.8 oz';
    case 'noodles': { const s = noodleGeometry(o).size; return `Net wt ${s.g} g · ${s.oz}`; }
    default: return '';
  }
}

/** Lines a text takes in capitals at a size and tracking (‰ of the size) across a width (greedy). */
function linesAt(text: string, family: string, size: number, tracking: number, width: number): number {
  const font = resolveFont({ family, weight: 600 });
  const wide = (t: string) => measure(t, font, size) + (tracking / 1000) * size * t.length;
  const caps = text.toUpperCase();
  if (caps.split(/\s+/).some((w) => wide(w) > width)) return Infinity;
  return lineCount(caps, wide, width);
}

/* -------------------------------------------------------------------------- */
/* Panel compositions                                                          */
/* -------------------------------------------------------------------------- */

function margin(p: DielinePanel) {
  return Math.max(p.safe, clamp(Math.min(p.w, p.h) * 0.08, mm(2), mm(14)));
}

/**
 * `top` / `bottom`: room kept clear at the top and foot of the panel (a pouch's valve, and the
 * gusset its foot folds into): the logo, the name and the size line keep inside; grounds still
 * fill the panel.
 */
function hero(p: DielinePanel, c: Ctx, readable = 1, top = 0, bottom = 0): Element[] {
  const { kit, look } = c.input;
  const out: Element[] = [];
  const m = margin(p);
  // On a wrap whose front is half the way round, only its middle faces you: `readable` keeps the
  // logo, the name and the disc there (bands and grounds still run edge to edge).
  const mx = Math.max(m, (p.w * (1 - readable)) / 2);
  const w = p.w - 2 * mx, h = p.h - 2 * m - top - bottom;
  if (w < mm(10) || h < mm(10)) return out;
  const wide = p.w > p.h * 1.25;
  const left = look.layout === 'stack';
  const align = left ? 'left' as const : 'center' as const;
  const cx = p.w / 2;
  const descSize = clamp(Math.min(p.w, p.h) * 0.042, 5.5, 13);
  const descStyle: Partial<TextStyle> = { fontFamily: kit.fonts.body, fontSize: descSize, leading: descSize * 1.25, weight: 600, tracking: 140, textTransform: 'uppercase', align, color: c.ink };
  // Vertical stack: logo at the top, size line at the bottom, the "stage" (name + descriptor) between.
  const stacked = !wide && !left;
  const logoH = clamp(h * (wide ? 0.17 : 0.15), mm(4), mm(36));
  const logoBoxH = stacked ? logoH * 1.55 : logoH;
  const logoW = Math.min(w * (left ? 0.62 : 0.78), logoH * (stacked ? 2.2 : 4.4));
  const sizeH = c.size ? descSize * 1.6 : 0;
  const y0 = m + top + logoBoxH + h * 0.06;
  const y1 = p.h - m - bottom - sizeH - h * 0.04;
  const stageH = Math.max(h * 0.3, y1 - y0);
  const stageC = y0 + stageH / 2;
  let nameW = w, nameH = stageH * 0.5, nameX = mx;
  let nameInk = c.ink, descInk = c.ink;
  if (look.layout === 'circle') {
    const d = Math.min(stageH * 1.04, w * 0.98);
    out.push(makeShape({ name: 'Disc', shape: 'ellipse', x: cx - d / 2, y: stageC - d / 2, w: d, h: d, fill: c.pop, anchor: p.id }));
    nameInk = descInk = c.pal.ink(c.pop);
    nameW = d * 0.8; nameX = cx - nameW / 2; nameH = d * 0.36;
  } else if (look.layout === 'band') {
    const bandFill = c.pal.primary.toLowerCase() === c.bg.toLowerCase() ? c.pal.neutral : c.pal.primary;
    const bh = stageH * 0.82;
    // On a bottle label whose panel keeps to the facing arc, the band still runs edge to edge.
    const full = c.surface.panels.length === 1 && p.id === 'label';
    const bx = full ? -p.x - c.surface.bleed : -mm(3), bw = full ? c.surface.w + 2 * c.surface.bleed : p.w + mm(6);
    out.push(makeShape({ name: 'Band', shape: 'rect', x: bx, y: stageC - bh / 2, w: bw, h: bh, fill: bandFill, anchor: p.id }));
    nameInk = descInk = c.pal.ink(bandFill);
    nameH = bh * 0.52;
  } else if (look.layout === 'frame') {
    const fm = m * 0.55;
    out.push(makeShape({ name: 'Frame', shape: 'rect', x: fm, y: fm, w: p.w - 2 * fm, h: p.h - bottom - 2 * fm, fill: null, stroke: c.pop, strokeWidth: clamp(Math.min(p.w, p.h) * 0.006, 0.5, 1.5), anchor: p.id, finish: look.foil ?? 'none' }));
    out.push(makeRule({ name: 'Rule', x: cx - w * 0.12, y: stageC - stageH * 0.34, w: w * 0.24, h: 4, stroke: c.pop, strokeWidth: 0.75, anchor: p.id, finish: look.foil ?? 'none' }));
  } else if (look.layout === 'split') {
    const top = stageC + stageH * 0.08;
    out.push(makeShape({ name: 'Split', shape: 'rect', x: -mm(3), y: top, w: p.w + mm(6), h: p.h - top + mm(3), fill: c.pal.secondary, anchor: p.id }));
    descInk = c.pal.ink(c.pal.secondary);
  } else if (look.layout === 'stack') {
    const s = Math.min(p.w, p.h) * 0.7;
    out.push(makeLogo({ name: 'Watermark', variant: 'mark', x: p.w - s * 0.72, y: p.h - s * 0.8, w: s, h: s, color: c.pop, color2: c.bg, opacity: 0.22, anchor: p.id }));
  }
  // Logo.
  out.push(makeLogo({ name: 'Logo', variant: stacked ? 'stacked' : 'lockup', x: left ? mx : cx - logoW / 2, y: m + top, w: logoW, h: logoBoxH, color: c.ink, anchor: p.id, finish: look.foil ?? 'none' }));
  // Product name and descriptor in the stage. On a small label (a perfume's, a tube's) the
  // descriptor goes when it can't be set in two lines of 5 pt: shrunk further it crowded into the
  // size line and out of the disc, and the name has the stage to itself.
  // A candle says it's a candle (a perfume house's own descriptor names its scent).
  const candle = c.product.template === 'jar' && optionsOf(c.product).fillKind === 'wax';
  const desc = candle && !/candle/i.test(c.input.copy.descriptor) ? 'Scented candle' : c.size ? withoutSize(c.input.copy.descriptor) : c.input.copy.descriptor;
  const withDesc = !!desc.trim() && linesAt(desc, kit.fonts.body, 5, 140, nameW) <= 2;
  const nameSize = clamp(Math.min(nameH * 0.62, nameW * 0.22), 7, 110);
  const nameY = withDesc ? stageC - nameH * 0.62 : stageC - nameH / 2;
  out.push(txt(c.name, nameX, nameY, nameW, nameH, {
    fontFamily: kit.fonts.headline, weight: Math.max(500, kit.logo.weight), align, color: nameInk,
    tracking: look.caps ? 30 : -10, textTransform: look.caps ? 'uppercase' : 'none', fontSize: nameSize, leading: nameSize * 0.98,
  }, { name: 'Product name', anchor: p.id, autoFit: true, verticalAlign: withDesc ? 'bottom' : 'middle' }));
  // Two lines break where the copy does ("India pale ale · 6.4% abv" → "India pale ale" over
  // "6.4% abv"), not wherever the width runs out ("… · 6.4%" over a lone "abv").
  // On a wrap (a can, a cup) a line that fills the readable front reaches round the sides: it
  // breaks once it would take more than 80% of it.
  const descText = withDesc && /\s·\s/.test(desc) && linesAt(desc, kit.fonts.body, descSize, 140, readable < 1 ? nameW * 0.8 : nameW) > 1 ? desc.replace(/\s·\s/, '\n') : desc;
  if (withDesc) out.push(txt(descText, nameX, nameY + nameH + descSize * 0.5, nameW, descSize * 2.7, { ...descStyle, color: descInk }, { name: 'Descriptor', anchor: p.id, autoFit: true }));
  if (c.size) out.push(txt(c.size, mx, p.h - m - bottom - sizeH, w, sizeH, { ...descStyle, fontSize: descSize * 0.85, weight: 500, tracking: 80, color: look.layout === 'split' ? c.pal.ink(c.pal.secondary) : c.ink }, { name: 'Size', anchor: p.id }));
  return out;
}

function back(p: DielinePanel, c: Ctx, withBarcode = true): Element[] {
  const { kit } = c.input;
  const out: Element[] = [];
  const m = margin(p);
  const w = p.w - 2 * m;
  if (w < mm(12) || p.h < mm(18)) return out;
  const fs = clamp(Math.min(p.w * 0.032, p.h * 0.04), 5, 9);
  const logoH = clamp(p.h * 0.1, mm(4), mm(16));
  out.push(makeLogo({ name: 'Logo', variant: 'lockup', x: m, y: m, w: Math.min(w, logoH * 4), h: logoH, color: c.ink, anchor: p.id }));
  let y = m + logoH + fs * 1.4;
  const blurbH = fs * 1.3 * 6;
  out.push(txt(c.input.copy.blurb, m, y, w, blurbH, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.32, color: c.ink, hyphenate: true }, { name: 'Story', anchor: p.id }));
  y += blurbH + fs * 0.6;
  const bc = withBarcode && p.w > mm(34) && p.h > mm(40);
  const bcW = clamp(p.w * 0.36, mm(22), mm(34)), bcH = bcW * 0.7;
  const ingH = Math.max(fs * 2, p.h - y - m - (bc ? 0 : fs * 2));
  const ingBox = Math.min(ingH, fs * 1.25 * 7);
  out.push(txt(c.input.copy.ingredients, m, y, bc ? w - bcW - fs : w, ingBox, { fontFamily: kit.fonts.body, fontSize: fs * 0.82, leading: fs * 1.05, color: c.ink }, { name: 'Ingredients', anchor: p.id }));
  // Food and drink: the nutrition panel under the ingredients, where the back has room for it.
  if (withBarcode && hasNutrition(c)) {
    // Under the ingredients as set (estimated generously, so the two never overlap).
    const perLine = Math.max(1, Math.floor((bc ? w - bcW - fs : w) / (fs * 0.82 * 0.56)));
    const used = Math.min(ingBox, Math.ceil(c.input.copy.ingredients.length / perLine) * fs * 1.05);
    const top = y + used + fs * 1.6, room = p.h - m - Math.max(bc ? bcH : 0, fs * 2.6) - fs - top;
    const panel = nutritionPanel(c, Math.min(w * 0.62, mm(60)));
    const k = Math.min(1, room / panel.h);
    if (panel.w * k >= mm(32)) out.push({ ...panel, x: m, y: top, w: panel.w * k, h: panel.h * k, anchor: p.id });
  }
  if (bc) out.push(makeBarcode({ x: p.w - m - bcW, y: p.h - m - bcH, w: bcW, h: bcH, background: '#ffffff', anchor: p.id }));
  // One line where it fits beside the barcode, otherwise the recycling note drops to a second line.
  const webW = bc ? w - bcW - fs : w;
  const oneLine = `${c.input.copy.web}  ·  Please recycle`;
  const webText = oneLine.length * fs * 0.8 * 0.6 < webW ? oneLine : `${c.input.copy.web}\nPlease recycle`;
  out.push(txt(webText, m, p.h - m - fs * 2.3, webW, fs * 2.6, { fontFamily: kit.fonts.body, fontSize: fs * 0.8, leading: fs, weight: 600, color: c.ink, tracking: 40 }, { name: 'Web', anchor: p.id, verticalAlign: 'bottom' }));
  return out;
}

/** Whether the pack carries a nutrition panel: cans and noodle cups, or any pack whose copy states its energy (not alcohol or cosmetics). */
function hasNutrition(c: Ctx): boolean {
  const copy = c.input.copy.ingredients;
  if (/%\s*vol|\balcohol|parfum|\baqua\b|cotton/i.test(copy)) return false;
  const t = c.product.template;
  return t === 'can' || t === 'noodles' || (/\bkcal\b/i.test(copy) && (t === 'bottle' || t === 'pouch'));
}

/** A nutrition panel for this pack at width `w`, in the pack's ink on its ground (height to fit). */
function nutritionPanel(c: Ctx, w: number): Element {
  const def = nutritionFor(c.product, statedKcal(c.input.copy.ingredients));
  const plain = contrast(c.ink, c.bg) >= 4.5;
  // On its own ground (so a pattern doesn't run through the figures), or black on white where the ink is too faint.
  return makeNutrition({ ...def, w, h: nutritionHeight({ ...def, w }), color: plain ? c.ink : '#111111', background: plain ? c.bg : '#ffffff' });
}

/** A can's left back zone: the nutrition panel, centred (it fills the zone's width). */
function canNutrition(p: DielinePanel, c: Ctx): Element[] {
  const m = margin(p);
  const el = nutritionPanel(c, p.w - 2 * m);
  const k = Math.min(1, (p.h - 2 * m) / el.h);
  const w = el.w * k, h = el.h * k;
  return [{ ...el, x: (p.w - w) / 2, y: (p.h - h) / 2, w, h, anchor: p.id }];
}

/**
 * The back of a noodle cup's arc-shaped wrap (left and right of the front panel, around the
 * seam): how to prepare it with the barcode on one side, the nutrition panel on the other. Each
 * block is laid out upright and turned to stand square to the cup's rim where it sits.
 */
function noodleBack(surface: DielineSurface, c: Ctx): Element[] {
  const wrap = noodleGeometry(optionsOf(c.product)).wrap;
  const front = surface.panels.find((q) => q.id === 'front');
  if (wrap.kind !== 'cone' || !front || wrap.apexSide !== 1) return [];
  const { apex, sweep, sweepPrint, rFlatTop: Rb, rFlatBottom: Rs } = wrap as Required<typeof wrap>;
  // Where the front panel's lower corner sits around the cup (u: 0 → 1 around, the seam at 0 / 1).
  const a0 = Math.atan2(front.x + front.w - apex.x, apex.y - (front.y + front.h));
  const uEdge = (a0 + sweep / 2) / sweepPrint;
  const free = 1 - uEdge;
  if (free < 0.08) return [];
  const slant = Rb - Rs;
  // Block width: what the band holds at its narrow bottom, between the front and the seam.
  const bw = Math.min(mm(40), free * sweepPrint * (Rs + slant * 0.2) * 0.78);
  const bh = slant - mm(14);
  const { kit } = c.input;
  const out: Element[] = [];
  const place = (els: Element[], u: number, h: number) => {
    const a = -sweep / 2 + sweepPrint * u;
    const C = wrapToFlat(wrap, 0.5, u);
    const cos = Math.cos(a), sin = Math.sin(a);
    for (const e of els) {
      const dx = e.x + e.w / 2 - bw / 2, dy = e.y + e.h / 2 - h / 2;
      e.x = C.x + dx * cos - dy * sin - e.w / 2;
      e.y = C.y + dx * sin + dy * cos - e.h / 2;
      e.rotation = e.rotation + (a * 180) / Math.PI;
      out.push(e);
    }
  };
  // How to prepare, and the barcode under it.
  const fs = clamp(bw * 0.075, 5.5, 8);
  const steps = ['Peel the lid back to the arrow.', 'Pour in boiling water up to the line inside.', 'Close the lid and wait 3 minutes.', 'Stir well and enjoy.'];
  const prep: Element[] = [txt('How to prepare', 0, 0, bw, fs * 1.6, { fontFamily: kit.fonts.headline, fontSize: fs * 1.25, leading: fs * 1.4, weight: 700, color: c.ink }, { name: 'Preparation title' })];
  let y = fs * 2;
  steps.forEach((s, i) => {
    prep.push(txt(String(i + 1), 0, y, fs * 1.4, fs * 1.3, { fontFamily: kit.fonts.headline, fontSize: fs, leading: fs * 1.25, weight: 700, color: c.ink }, { name: `Step ${i + 1} number` }));
    prep.push(txt(s, fs * 1.6, y, bw - fs * 1.6, fs * 2.6, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.25, color: c.ink }, { name: `Step ${i + 1}` }));
    y += fs * 2.9;
  });
  const bcW = Math.min(bw * 0.8, mm(30)), bcH = bcW * 0.7;
  if (y + fs + bcH <= bh) prep.push(makeBarcode({ x: 0, y: bh - bcH, w: bcW, h: bcH, background: '#ffffff' }));
  place(prep, free * 0.5 + 0.01, bh);
  // The nutrition panel, centred on the other side.
  const n = nutritionPanel(c, bw);
  const k = Math.min(1, bh / n.h);
  const nw = n.w * k, nh = n.h * k;
  place([{ ...n, x: (bw - nw) / 2, y: 0, w: nw, h: nh }], uEdge + free * 0.5 - 0.01, nh);
  return out;
}

function side(p: DielinePanel, c: Ctx): Element[] {
  if (Math.min(p.w, p.h) < mm(10)) return [];
  const tall = p.h > p.w * 1.3;
  if (tall) {
    const lw = p.h * 0.66, lh = p.w * 0.42;
    // A book's spine reads head to tail (turned clockwise); pack sides read upwards.
    const rotation = c.product.template === 'notebook' ? 90 : -90;
    return [
      makeLogo({ name: 'Side wordmark', variant: 'wordmark', x: p.w / 2 - lw / 2, y: p.h / 2 - lh / 2, w: lw, h: lh, rotation, color: c.ink, anchor: p.id }),
    ];
  }
  // A wall that reads sideways in the flat (mailer walls), laid out in its reading frame: the
  // wordmark runs along it.
  if ((p.read === 90 || p.read === 270) && p.w > p.h * 1.6 && p.h >= mm(14)) {
    const lw = p.w * 0.66, lh = Math.min(p.h * 0.42, lw * 0.3);
    return [makeLogo({ name: 'Side wordmark', variant: 'wordmark', x: p.w / 2 - lw / 2, y: p.h / 2 - lh / 2, w: lw, h: lh, color: c.ink, anchor: p.id })];
  }
  const m = margin(p);
  const fs = clamp(p.h * 0.12, 6, 16);
  return [txt(c.input.kit.tagline, m, p.h / 2 - fs, p.w - 2 * m, fs * 2.2, { fontFamily: c.input.kit.fonts.headline, fontSize: fs, leading: fs * 1.1, align: 'center', color: c.ink, weight: 600 }, { name: 'Tagline', anchor: p.id, autoFit: true, verticalAlign: 'middle' })];
}

function lid(p: DielinePanel, c: Ctx): Element[] {
  if (Math.min(p.w, p.h) < mm(12)) return [];
  const s = Math.min(p.w, p.h) * 0.62;
  const wide = p.w > p.h * 1.6;
  const w = wide ? Math.min(p.w * 0.7, s * 3.2) : s * 1.2, h = wide ? s * 0.6 : s;
  return [makeLogo({ name: 'Lid logo', variant: wide ? 'lockup' : 'stacked', x: p.w / 2 - w / 2, y: p.h / 2 - h / 2, w, h, color: c.ink, anchor: p.id, finish: c.input.look.foil ?? 'none' })];
}

function band(p: DielinePanel, c: Ctx): Element[] {
  const fs = clamp(p.h * 0.3, 4, 14);
  const t = `${c.input.kit.name}  ·  ${c.name}`;
  return [txt(t, mm(2), p.h / 2 - fs * 0.75, p.w - mm(4), fs * 1.5, { fontFamily: c.input.kit.fonts.body, fontSize: fs, leading: fs * 1.2, weight: 700, tracking: 160, textTransform: 'uppercase', align: 'center', color: c.ink }, { name: 'Neck band', anchor: p.id, autoFit: true, verticalAlign: 'middle' })];
}

function mark(p: DielinePanel, c: Ctx): Element[] {
  const s = Math.min(p.w, p.h) * 0.56;
  return [makeLogo({ name: 'Mark', variant: 'mark', x: p.w / 2 - s / 2, y: p.h / 2 - s / 2, w: s, h: s, color: c.ink, color2: c.pop, anchor: p.id, finish: c.input.look.foil ?? 'none' })];
}

/** Merchandise fronts (a notebook cover, a water bottle, a mug, a carrier bag): the stacked logo, calm, with the tagline under it. */
function coverLogo(p: DielinePanel, c: Ctx): Element[] {
  const kit = c.input.kit;
  // A bottle's front panel is half its round; only the middle third of that faces the eye.
  const round = c.product.template === 'water-bottle';
  const lw = p.w * (round ? 0.4 : 0.62), lh = Math.min(p.h * 0.34, lw * 0.86);
  const fs = clamp(p.w * 0.032, 5, 28); // in step with the logo, up to a carrier bag's
  return [
    makeLogo({ name: 'Logo', variant: 'stacked', x: p.w / 2 - lw / 2, y: p.h * 0.42 - lh / 2, w: lw, h: lh, color: c.ink, color2: c.pop, anchor: p.id, finish: c.input.look.foil ?? 'none' }),
    txt(kit.tagline, p.w * (round ? 0.24 : 0.1), p.h * 0.42 + lh / 2 + fs * 1.6, p.w * (round ? 0.52 : 0.8), fs * 2.6, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.25, weight: 600, tracking: 180, align: 'center', color: c.ink, textTransform: 'uppercase' }, { name: 'Tagline', anchor: p.id, autoFit: true }),
  ];
}

function tagline(p: DielinePanel, c: Ctx, text?: string, readable = 1): Element[] {
  const m = margin(p);
  // On a wrap only the middle of the front panel faces you: `readable` keeps the line there.
  const w = Math.min(p.w - 2 * m, p.w * readable);
  const fs = clamp(Math.min(p.h * 0.18, w * 0.08 / readable), 7, 48);
  return [txt(text ?? c.input.kit.tagline, (p.w - w) / 2, m, w, p.h - 2 * m, { fontFamily: c.input.kit.fonts.headline, fontSize: fs, leading: fs * 1.05, align: 'center', color: c.ink, weight: Math.max(500, c.input.kit.logo.weight), textTransform: c.input.look.caps ? 'uppercase' : 'none' }, { name: 'Tagline', anchor: p.id, autoFit: true, verticalAlign: 'middle' })];
}

/* -------------------------------------------------------------------------- */
/* Whole surfaces                                                              */
/* -------------------------------------------------------------------------- */

function garment(surface: DielineSurface, c: Ctx): Element[] {
  const W = surface.w, H = surface.h;
  const id = surface.id;
  const kit = c.input.kit;
  const ink = c.ink;
  if (id === 'sleeve' || id === 'side') {
    const s = Math.min(W, H) * 0.8;
    return [makeLogo({ name: 'Mark', variant: 'mark', x: W / 2 - s / 2, y: H / 2 - s / 2, w: s, h: s, color: ink, color2: c.pop })];
  }
  if (id === 'back' && c.product.template !== 'cap') {
    const s = Math.min(W, H) * 0.42;
    const fs = clamp(W * 0.06, 9, 36);
    return [
      makeLogo({ name: 'Mark', variant: 'mark', x: W / 2 - s / 2, y: H * 0.08, w: s, h: s, color: c.pop, color2: ink }),
      txt(kit.name, 0, H * 0.08 + s + fs * 0.6, W, fs * 2.6, { fontFamily: kit.fonts.headline, fontSize: fs * 1.6, leading: fs * 1.7, weight: Math.max(600, kit.logo.weight), align: 'center', color: ink, textTransform: c.input.look.caps ? 'uppercase' : 'none' }, { name: 'Name', autoFit: true, verticalAlign: 'middle' }),
      txt(kit.tagline, 0, H * 0.08 + s + fs * 3.6, W, fs * 1.6, { fontFamily: kit.fonts.body, fontSize: fs * 0.55, leading: fs * 0.7, weight: 600, tracking: 200, align: 'center', color: ink, textTransform: 'uppercase' }, { name: 'Tagline' }),
    ];
  }
  if (c.product.template === 'cap') {
    if (id === 'back') return [txt(c.input.copy.web, 0, 0, W, H, { fontFamily: kit.fonts.body, fontSize: H * 0.4, leading: H * 0.5, weight: 600, align: 'center', color: ink }, { name: 'Web', autoFit: true, verticalAlign: 'middle' })];
    return [makeLogo({ name: 'Logo', variant: 'lockup', x: W * 0.06, y: H * 0.18, w: W * 0.88, h: H * 0.64, color: ink })];
  }
  // Front of tees, hoodies, totes: a stacked logo with the tagline.
  const lw = W * (c.product.template === 'tote' ? 0.74 : 0.6);
  const lh = Math.min(H * 0.5, lw * 0.75);
  const top = c.product.template === 'tote' ? H * 0.16 : H * 0.04;
  const fs = clamp(W * 0.045, 7, 22);
  return [
    makeLogo({ name: 'Logo', variant: 'stacked', x: W / 2 - lw / 2, y: top, w: lw, h: lh, color: ink, color2: c.pop }),
    txt(kit.tagline, 0, top + lh + fs, W, fs * 1.8, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.2, weight: 600, tracking: 180, align: 'center', color: ink, textTransform: 'uppercase' }, { name: 'Tagline' }),
  ];
}

function businessCard(surface: DielineSurface, c: Ctx): Element[] {
  const { w: W, h: H } = surface;
  const kit = c.input.kit, ct = c.input.copy.contact;
  if (surface.id === 'front') {
    const lw = W * 0.62, lh = H * 0.5;
    return [makeLogo({ name: 'Logo', variant: 'stacked', x: W / 2 - lw / 2, y: H / 2 - lh / 2, w: lw, h: lh, color: c.ink, color2: c.pop, finish: c.input.look.foil ?? 'none' })];
  }
  const m = mm(6);
  const s = mm(7);
  return [
    makeLogo({ name: 'Mark', variant: 'mark', x: W - m - s, y: m, w: s, h: s, color: c.pop, color2: c.ink, finish: c.input.look.foil ?? 'none' }),
    txt(ct.name, m, m + mm(1), W * 0.7, 14, { fontFamily: kit.fonts.headline, fontSize: 10.5, leading: 12, weight: Math.max(500, kit.logo.weight - 100), color: c.ink }, { name: 'Name' }),
    txt(ct.title, m, m + mm(6), W * 0.7, 10, { fontFamily: kit.fonts.body, fontSize: 6.5, leading: 8, weight: 500, tracking: 80, textTransform: 'uppercase', color: c.pop }, { name: 'Title' }),
    txt(`${ct.phone}\n${ct.email}\n${c.input.copy.web}\n${ct.address}`, m, H - m - 36, W - 2 * m, 38, { fontFamily: kit.fonts.body, fontSize: 6.5, leading: 8.6, color: c.ink }, { name: 'Contact', verticalAlign: 'bottom' }),
  ];
}

function letterhead(surface: DielineSurface, c: Ctx): Element[] {
  const { w: W, h: H } = surface;
  const kit = c.input.kit, ct = c.input.copy.contact;
  const m = mm(20);
  return [
    makeLogo({ name: 'Logo', variant: 'lockup', x: m, y: mm(14), w: mm(52), h: mm(12), color: c.ink, finish: c.input.look.foil ?? 'none' }),
    makeRule({ name: 'Rule', x: m, y: mm(32), w: W - 2 * m, h: 4, stroke: c.pop, strokeWidth: 0.75 }),
    txt(`${kit.name}  ·  ${ct.address}  ·  ${ct.phone}  ·  ${c.input.copy.web}`, m, H - mm(16), W - 2 * m, 12, { fontFamily: kit.fonts.body, fontSize: 7, leading: 9, align: 'center', color: c.ink, tracking: 40 }, { name: 'Footer' }),
  ];
}

/** The letter on a presentation folder's letterhead (a welcome note from the brand's own words), so the sheet in the pocket reads as one. */
function folderLetter(surface: DielineSurface, c: Ctx, inFolder = true): Element[] {
  const { w: W, h: H } = surface;
  const kit = c.input.kit, copy = c.input.copy, ct = copy.contact;
  const story = c.input.story ?? suggestedCopy(kit);
  const m = mm(20);
  const body = 9.5, lead = body * 1.5, para = body * 0.9;
  const head = (copy.claim || kit.tagline || '').trim();
  const close = inFolder ? 'Everything you need is in this folder. We look forward to working with you.' : 'We look forward to hearing from you.';
  const paras = ['Hello,', copy.blurb.trim(), story.mission.trim(), close, 'With warm regards,'].filter(Boolean);
  const who = [ct.name, ct.title].filter((s) => s?.trim()).join('\n');
  const top = mm(70), frameW = W - 2 * m - mm(30), room = H - top - mm(62);
  // A letter on its own signs off under its last line (room for the pen), not at the foot of the sheet.
  const font = resolveFont({ family: kit.fonts.body, weight: 400 });
  const used = paras.reduce((h, t) => h + lineCount(t, (x) => measure(x, font, body), frameW) * lead, 0) + para * (paras.length - 1);
  const fits = used <= room;
  const letterH = inFolder || !fits ? room : used + lead * 0.5;
  const signY = inFolder || !fits ? H - mm(56) : top + used + lead * 2.6;
  return [
    txt(`A note from ${kit.name}`, m, mm(44), W - 2 * m, 12, { fontFamily: kit.fonts.body, fontSize: 7.5, leading: 9, weight: 700, tracking: 180, textTransform: 'uppercase', color: c.pop }, { name: 'Kicker' }),
    ...(head ? [txt(head, m, mm(51), W - 2 * m, 40, { fontFamily: kit.fonts.headline, fontSize: 18, leading: 21, weight: kit.logo.weight, color: c.ink }, { name: 'Headline' })] : []),
    txt(paras.join('\n'), m, top, frameW, letterH, { fontFamily: kit.fonts.body, fontSize: body, leading: lead, paragraphSpacing: para, color: c.ink }, { name: 'Letter', autoFit: true }),
    txt(who, m, signY, W - 2 * m, 30, { fontFamily: kit.fonts.body, fontSize: body, leading: body * 1.35, weight: 600, color: c.ink }, { name: 'Signature' }),
  ];
}

/** Lines a paragraph takes across a width, broken greedily at spaces. */
function lineCount(text: string, wide: (t: string) => number, width: number): number {
  let lines = 0, line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && wide(next) > width) { lines++; line = word; } else line = next;
  }
  return Math.max(1, lines + (line ? 1 : 0));
}

/**
 * A letterhead in use: the brand's welcome note set on it, for showing the sheet as it will be sent
 * (the brand book's stationery page). Nothing is added to the product itself.
 */
export function sampleLetter(product: Product, surface: DielineSurface, input: DesignInput): Element[] {
  const pal = new Palette(input.kit);
  const bg = /^#0{6}00$/i.test(surface.substrate) ? '#ffffff' : surface.substrate;
  const c: Ctx = { product, surface, input, pal, bg, ink: pal.ink(bg), pop: pal.pop(bg), name: '', size: '' };
  return folderLetter(surface, c, false);
}

/* -------------------------------------------------------------------------- */
/* Stationery: envelopes, compliments slips, stickers, swing tags, greeting cards */
/* -------------------------------------------------------------------------- */

const STATIONERY_TEMPLATES = new Set(['envelope', 'compliments', 'sticker', 'swing-tag', 'greeting-card']);

/** Turn items laid out in a panel's reading frame upside down into the flat (panels that fold over). */
function turn180(els: Element[], pw: number, ph: number): Element[] {
  for (const e of els) {
    e.x = pw - e.x - e.w;
    e.y = ph - e.y - e.h;
    e.rotation = ((e.rotation + 360) % 360) - 180;
  }
  return els;
}

/** The look's repeat pattern over a ground (null when the look has none). */
function lookPattern(c: Ctx, ground: string, x: number, y: number, w: number, h: number, anchor: string | null, scale = 1, opacity = 1): Element[] {
  const look = c.input.look;
  if (!look.pattern) return [];
  const ink = c.pal.ink(ground);
  const color = look.pattern === 'confetti' ? c.pal.accent : mix(ink, ground, 0.1);
  return [makePattern({
    name: 'Pattern', kind: look.pattern, x, y, w, h, color, color2: c.pal.secondary === ground ? c.pal.accent : c.pal.secondary,
    scale: look.patternScale * scale, density: 0.4, opacity: look.patternOpacity * opacity, seed: 11 + c.input.variant, locked: true, anchor,
  })];
}

function stationeryCtx(product: Product, surface: DielineSurface, input: DesignInput, bg: string): Ctx {
  const pal = new Palette(input.kit);
  const name = input.copy.variants[input.variant % input.copy.variants.length] ?? input.kit.name;
  return { product, surface, input, pal, bg, ink: pal.ink(bg), pop: pal.pop(bg), name, size: '' };
}

const caps = (c: Ctx) => (c.input.look.caps ? 'uppercase' as const : 'none' as const);
const headWeight = (c: Ctx) => Math.max(500, c.input.kit.logo.weight);
/** The pop colour for small type, when it reads on the ground (else the ink). */
const smallPop = (c: Ctx) => (contrast(c.pop, c.bg) >= 3 ? c.pop : c.ink);
/** The brand's name as the end of a sentence (no doubled full stop after "Co."). */
const sentenceName = (c: Ctx) => c.input.kit.name.replace(/\.+$/, '');

function envelopeOutside(c: Ctx, o: Opts, solid: boolean, hero: string): Element[] {
  const g = envelopeGeometry(o);
  const kit = c.input.kit, ct = c.input.copy.contact, web = c.input.copy.web;
  const foil = c.input.look.foil ?? 'none';
  const onFlap = o.returnAddress !== 'front';
  const { W, H, F, B } = g;
  const els: Element[] = [];
  const fs = clamp(H * 0.022, 6.5, 8.5);
  // Front: the logo top left, with the return address under it when it goes on the front.
  const m = mm(10), lh = clamp(H * 0.085, mm(7), mm(13));
  els.push(makeLogo({ name: 'Logo', variant: 'lockup', x: m, y: mm(9), w: lh * 4.2, h: lh, color: c.ink, color2: c.pop, anchor: 'front', finish: foil }));
  if (!onFlap) els.push(txt(`${kit.name}\n${ct.address}\n${web}`, m, mm(9) + lh + mm(3), Math.min(W * 0.42, mm(80)), fs * 1.3 * 3 + 2, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.3, color: c.ink }, { name: 'Return address', anchor: 'front' }));
  if (!g.window) {
    // The addressee: a placeholder block with a brand-colour rule, where postal guidelines put it.
    const afs = clamp(H * 0.03, 8.5, 11), ah = afs * 1.42 * 4;
    const ax = W * 0.47, ay = Math.min(H * 0.5, H - mm(17) - ah);
    els.push(makeShape({ name: 'Address rule', shape: 'rect', x: ax - mm(4), y: ay + afs * 0.2, w: 1.25, h: ah - afs * 0.55, fill: c.pop, anchor: 'front' }));
    els.push(txt('Recipient name\nStreet and number\nPostcode and town\nCountry', ax, ay, W * 0.42, ah, { fontFamily: kit.fonts.body, fontSize: afs, leading: afs * 1.42, color: c.ink }, { name: 'Address (placeholder)', anchor: 'front' }));
  }
  // Seal flap, laid out in its reading frame (hinge at the top) and turned into the flat: the brand
  // colour with the look's pattern, and the return address (or the claim) knocked out of it.
  const flap: Element[] = [];
  const flapInk = solid ? c.pal.ink(hero) : c.ink;
  if (solid) {
    flap.push(makeShape({ name: 'Flap colour', shape: 'rect', x: -mm(3), y: 0, w: W + mm(6), h: F + mm(3), fill: hero, anchor: 'flap', locked: true }));
    flap.push(...lookPattern(c, hero, -mm(3), 0, W + mm(6), F + mm(3), 'flap'));
  }
  const rb = envelopeReturnBox(g, 'flap');
  const bw = rb.w, bh = rb.h, bx = W - (rb.x - g.fx) - bw, by = F - rb.y - bh;
  if (onFlap) {
    const llh = Math.min(bh * 0.36, mm(10));
    const block = llh + mm(2.5) + fs * 1.35 * 2;
    const top = by + (bh - block) / 2;
    flap.push(makeLogo({ name: 'Flap logo', variant: 'lockup', x: bx + bw / 2 - llh * 2.1, y: top, w: llh * 4.2, h: llh, color: flapInk, color2: flapInk, anchor: 'flap', finish: foil }));
    flap.push(txt(`${ct.address}\n${web}`, bx, top + llh + mm(2.5), bw, fs * 1.35 * 2 + 2, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.35, align: 'center', color: flapInk, tracking: 30 }, { name: 'Return address', anchor: 'flap' }));
  } else {
    const cfs = clamp(bh * 0.2, 8, 18);
    flap.push(txt(c.input.copy.claim, bx, by + bh * 0.2, bw, bh * 0.6, { fontFamily: kit.fonts.headline, fontSize: cfs, leading: cfs * 1.1, align: 'center', color: flapInk, weight: headWeight(c), textTransform: caps(c), tracking: c.input.look.caps ? 60 : 0 }, { name: 'Claim', anchor: 'flap', autoFit: true, verticalAlign: 'middle' }));
  }
  els.push(...turn180(flap, W, F));
  // Back flap: the web address above the bottom fold.
  const back = [txt(web, 0, B - mm(9) - fs * 1.4, W, fs * 1.6, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.25, align: 'center', color: c.ink, tracking: 120, weight: 500 }, { name: 'Web', anchor: 'bottom' })];
  els.push(...turn180(back, W, B));
  return els;
}

function envelopeInside(c: Ctx, o: Opts, ground: string, surface: DielineSurface): Element[] {
  const g = envelopeGeometry(o);
  const b = surface.bleed;
  const els = lookPattern(c, ground, -b, -b, surface.w + 2 * b, surface.h + 2 * b, null);
  // The claim inside the flap, near the hinge where the flap is widest (clear of the seal gum).
  const pointed = g.flap === 'pointed';
  const bw = g.W * (pointed ? 0.4 : 0.56), bh = g.F * (pointed ? 0.24 : 0.34);
  const by = g.F - g.F * (pointed ? 0.3 : 0.42) - bh / 2;
  const cfs = clamp(bh * 0.3, 9, 22);
  els.push(txt(c.input.copy.claim, (g.W - bw) / 2, by, bw, bh, { fontFamily: c.input.kit.fonts.headline, fontSize: cfs, leading: cfs * 1.08, align: 'center', color: c.pal.ink(ground), weight: headWeight(c), textTransform: caps(c), tracking: c.input.look.caps ? 60 : -5 }, { name: 'Claim', anchor: 'flap-in', autoFit: true, verticalAlign: 'middle' }));
  return els;
}

function complimentsSlip(c: Ctx, surface: DielineSurface, hero: string, front: boolean): Element[] {
  const W = surface.w, H = surface.h, b = surface.bleed;
  const kit = c.input.kit, ct = c.input.copy.contact;
  const els: Element[] = [];
  if (!front) {
    els.push(...lookPattern(c, hero, -b, -b, W + 2 * b, H + 2 * b, 'slip'));
    const lw = Math.min(W * 0.5, H * 0.9), lh = H * 0.42;
    els.push(makeLogo({ name: 'Logo', variant: 'stacked', x: W / 2 - lw / 2, y: H * 0.18, w: lw, h: lh, color: c.pal.ink(hero), color2: c.pal.pop(hero), anchor: 'slip', finish: c.input.look.foil ?? 'none' }));
    const fs = clamp(H * 0.03, 6.5, 9);
    els.push(txt(c.input.copy.claim, W * 0.15, H * 0.7, W * 0.7, fs * 2, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.2, align: 'center', color: c.pal.ink(hero), weight: 600, tracking: 180, textTransform: 'uppercase' }, { name: 'Claim', anchor: 'slip', autoFit: true }));
    return els;
  }
  const m = W > mm(180) ? mm(12) : mm(9);
  const lh = clamp(H * 0.1, mm(7), mm(11));
  els.push(makeLogo({ name: 'Logo', variant: 'lockup', x: m, y: m, w: lh * 4.2, h: lh, color: c.ink, color2: c.pop, anchor: 'slip', finish: c.input.look.foil ?? 'none' }));
  // "With compliments" set large in the headline face, ranged right against the logo.
  const hfs = clamp(H * 0.075, 13, 24);
  els.push(txt('With compliments', W / 2 - mm(4), m - hfs * 0.1, W / 2 + mm(4) - m, lh + hfs * 0.2, { fontFamily: kit.fonts.headline, fontSize: hfs, leading: hfs * 1.05, align: 'right', color: c.pop, weight: headWeight(c), textTransform: caps(c), tracking: c.input.look.caps ? 40 : -10 }, { name: 'With compliments', anchor: 'slip', autoFit: true, verticalAlign: 'middle' }));
  els.push(makeRule({ name: 'Rule', x: m, y: m + lh + mm(4), w: W - 2 * m, h: 4, stroke: c.pop, strokeWidth: 0.6, anchor: 'slip' }));
  // Contact line above a brand-colour band at the foot.
  const fs = clamp(H * 0.024, 6, 7.5), band = mm(3.5);
  els.push(txt(`${kit.name}  ·  ${ct.address}  ·  ${ct.phone}  ·  ${ct.email}  ·  ${c.input.copy.web}`, m, H - band - mm(4) - fs * 1.3, W - 2 * m, fs * 1.6, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.25, color: c.ink, tracking: 30 }, { name: 'Contact', anchor: 'slip', autoFit: true }));
  els.push(makeShape({ name: 'Band', shape: 'rect', x: -b, y: H - band, w: W + 2 * b, h: band + b, fill: hero, anchor: 'slip' }));
  return els;
}

function stickerArt(c: Ctx, o: Opts, surface: DielineSurface, ground: string | null, hero: string): Element[] {
  const g = stickerGeometry(o);
  const W = surface.w, H = surface.h, b = surface.bleed;
  const kit = c.input.kit;
  const clear = g.finish.value === 'clear';
  // On clear vinyl every item gets a white underprint, so it prints opaque.
  const finish = clear ? 'white-base' as const : 'none' as const;
  const ink = c.ink, pop = c.pop;
  const els: Element[] = [];
  if (ground && g.shape !== 'rounded') els.push(...lookPattern(c, ground, -b, -b, W + 2 * b, H + 2 * b, 'sticker', 0.6));
  const claimStyle = (fs: number, color: string): Partial<TextStyle> => ({ fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.2, align: 'center', color, weight: 700, tracking: 180, textTransform: 'uppercase' });
  if (g.shape === 'circle') {
    // A seal: an inner ring, the mark, the wordmark and the claim.
    const d = W, inset = Math.max(mm(3.2), d * 0.07);
    els.push(makeShape({ name: 'Ring', shape: 'ellipse', x: inset, y: inset, w: d - 2 * inset, h: d - 2 * inset, fill: null, stroke: pop, strokeWidth: clamp(d * 0.007, 0.6, 1.4), anchor: 'sticker', finish }));
    const ms = d * 0.28;
    els.push(makeLogo({ name: 'Mark', variant: 'mark', x: d / 2 - ms / 2, y: d * 0.17, w: ms, h: ms, color: ink, color2: pop, anchor: 'sticker', finish }));
    els.push(makeLogo({ name: 'Wordmark', variant: 'wordmark', x: d * 0.17, y: d * 0.49, w: d * 0.66, h: d * 0.15, color: ink, anchor: 'sticker', finish }));
    const fs = clamp(d * 0.045, 4.5, 9);
    els.push(txt(c.input.copy.claim, d * 0.24, d * 0.68, d * 0.52, fs * 2.6, claimStyle(fs, ink), { name: 'Claim', anchor: 'sticker', autoFit: true, finish }));
  } else if (g.shape === 'square') {
    const s = W * 0.44;
    els.push(makeLogo({ name: 'Monogram', variant: 'monogram', x: W / 2 - s / 2, y: H * 0.13, w: s, h: s, color: ink, anchor: 'sticker', finish }));
    els.push(makeLogo({ name: 'Wordmark', variant: 'wordmark', x: W * 0.14, y: H * 0.62, w: W * 0.72, h: H * 0.13, color: ink, anchor: 'sticker', finish }));
    const fs = clamp(W * 0.04, 4.5, 8);
    els.push(txt(c.input.copy.claim, W * 0.12, H * 0.79, W * 0.76, fs * 1.6, claimStyle(fs, pop), { name: 'Claim', anchor: 'sticker', autoFit: true, finish }));
  } else if (g.shape === 'rounded') {
    // The lockup on the ground, a brand-colour band at the foot carrying the claim.
    const bandY = H * 0.68;
    const lw = W * 0.76, lh = H * 0.3;
    els.push(makeLogo({ name: 'Logo', variant: 'lockup', x: W / 2 - lw / 2, y: H * 0.2, w: lw, h: lh, color: ink, color2: pop, anchor: 'sticker', finish }));
    els.push(makeShape({ name: 'Band', shape: 'rect', x: -b, y: bandY, w: W + 2 * b, h: H - bandY + b, fill: hero, anchor: 'sticker', finish }));
    const fs = clamp(H * 0.075, 4.5, 9);
    els.push(txt(c.input.copy.claim, W * 0.14, bandY + (H - bandY) * 0.36 - fs * 0.6, W * 0.72, fs * 1.6, claimStyle(fs, c.pal.ink(hero)), { name: 'Claim', anchor: 'sticker', autoFit: true, finish }));
  } else {
    const inset = Math.max(mm(3), H * 0.07);
    els.push(makeShape({ name: 'Frame', shape: 'ellipse', x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset, fill: null, stroke: pop, strokeWidth: clamp(H * 0.008, 0.6, 1.3), anchor: 'sticker', finish }));
    const lw = W * 0.5, lh = H * 0.56;
    els.push(makeLogo({ name: 'Logo', variant: 'stacked', x: W / 2 - lw / 2, y: H * 0.2, w: lw, h: lh, color: ink, color2: pop, anchor: 'sticker', finish }));
  }
  return els;
}

function swingTagArt(c: Ctx, o: Opts, surface: DielineSurface, front: boolean, ground: string | null): Element[] {
  const g = swingTagGeometry(o);
  const W = surface.w, H = surface.h, b = surface.bleed;
  const kit = c.input.kit;
  const els: Element[] = [];
  const top = g.hole.y + (g.ring || g.hole.r) + mm(4);
  if (front) {
    if (ground) els.push(...lookPattern(c, ground, -b, -b, W + 2 * b, H + 2 * b, 'tag', 0.7));
    const avail = H - top - mm(12);
    const lw = W * 0.72, lh = Math.min(avail * 0.62, lw * 0.95);
    els.push(makeLogo({ name: 'Logo', variant: 'stacked', x: W / 2 - lw / 2, y: top + (avail - lh) * 0.42, w: lw, h: lh, color: c.ink, color2: c.pop, anchor: 'tag', finish: c.input.look.foil ?? 'none' }));
    const fs = clamp(W * 0.04, 4.5, 6.5);
    els.push(txt(c.input.copy.descriptor, mm(4), H - mm(9) - fs, W - mm(8), fs * 2.4, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.2, align: 'center', color: c.ink, weight: 600, tracking: 200, textTransform: 'uppercase' }, { name: 'Descriptor', anchor: 'tag', autoFit: true }));
    return els;
  }
  // Back: the product's name, what it is, the claim, a barcode and the website.
  const m = mm(4.5), w = W - 2 * m;
  const nfs = clamp(W * 0.1, 9, 17);
  let y = top + mm(1.5);
  els.push(txt(c.name, m, y, w, nfs * 2.3, { fontFamily: kit.fonts.headline, fontSize: nfs, leading: nfs * 1.05, align: 'center', color: c.ink, weight: headWeight(c), textTransform: caps(c), tracking: c.input.look.caps ? 40 : -10 }, { name: 'Product name', anchor: 'tag', autoFit: true, verticalAlign: 'bottom' }));
  y += nfs * 2.3 + mm(1.2);
  const dfs = clamp(W * 0.036, 4.5, 6);
  els.push(txt(c.input.copy.descriptor, m, y, w, dfs * 2.6, { fontFamily: kit.fonts.body, fontSize: dfs, leading: dfs * 1.25, align: 'center', color: smallPop(c), weight: 600, tracking: 160, textTransform: 'uppercase' }, { name: 'Descriptor', anchor: 'tag' }));
  y += dfs * 2.6 + mm(2);
  els.push(makeRule({ name: 'Rule', x: W / 2 - mm(6), y, w: mm(12), h: 4, stroke: c.pop, strokeWidth: 0.6, anchor: 'tag' }));
  y += mm(3.5);
  const cfs = clamp(W * 0.05, 6, 8.5);
  els.push(txt(c.input.copy.claim, m, y, w, cfs * 3.6, { fontFamily: kit.fonts.body, fontSize: cfs, leading: cfs * 1.3, align: 'center', color: c.ink, italic: true }, { name: 'Claim', anchor: 'tag' }));
  const wfs = clamp(W * 0.034, 4.5, 6);
  const webY = H - m - wfs * 1.3;
  els.push(txt(c.input.copy.web, m, webY, w, wfs * 1.5, { fontFamily: kit.fonts.body, fontSize: wfs, leading: wfs * 1.2, align: 'center', color: c.ink, weight: 600, tracking: 80 }, { name: 'Web', anchor: 'tag' }));
  if (H >= mm(80)) {
    const bcW = Math.min(W * 0.6, mm(30)), bcH = bcW * 0.62;
    els.push(makeBarcode({ x: W / 2 - bcW / 2, y: webY - mm(2) - bcH, w: bcW, h: bcH, background: '#ffffff', anchor: 'tag' }));
  }
  return els;
}

function greetingArt(c: Ctx, o: Opts, surface: DielineSurface, solid: boolean, hero: string): Element[] {
  const g = greetingGeometry(o);
  const pw = g.pw, ph = g.ph, b = surface.bleed;
  const kit = c.input.kit;
  const look = c.input.look;
  const els: Element[] = [];
  const onHero = solid ? c.pal.ink(hero) : c.ink;
  const popHero = solid ? c.pal.pop(hero) : c.pop;
  if (surface.id === 'outside') {
    // Front (right half): the brand colour to the bleed, the pattern, the logo and the claim.
    if (solid) els.push(makeShape({ name: 'Front colour', shape: 'rect', x: 0, y: -b, w: pw + b, h: ph + 2 * b, fill: hero, anchor: 'front', locked: true }));
    els.push(...lookPattern(c, solid ? hero : c.bg, 0, -b, pw + b, ph + 2 * b, 'front', 1, solid ? 1 : 0.6));
    const lw = pw * 0.62, lh = lw * 0.82, ly = ph * 0.36 - lh / 2;
    if (look.layout === 'circle') {
      const d = pw * 0.78;
      els.push(makeShape({ name: 'Disc', shape: 'ellipse', x: pw / 2 - d / 2, y: ly + lh / 2 - d / 2, w: d, h: d, fill: popHero, anchor: 'front' }));
    } else if (look.layout === 'frame') {
      const fm = mm(6);
      els.push(makeShape({ name: 'Frame', shape: 'rect', x: fm, y: fm, w: pw - 2 * fm, h: ph - 2 * fm, fill: null, stroke: popHero, strokeWidth: 0.8, anchor: 'front', finish: look.foil ?? 'none' }));
    }
    const logoInk = look.layout === 'circle' ? c.pal.ink(popHero) : onHero;
    els.push(makeLogo({ name: 'Logo', variant: 'stacked', x: pw / 2 - lw / 2, y: ly, w: lw, h: lh, color: logoInk, color2: look.layout === 'circle' ? logoInk : popHero, anchor: 'front', finish: look.foil ?? 'none' }));
    const cfs = clamp(pw * 0.05, 7, 12);
    els.push(txt(c.input.copy.claim, pw * 0.12, ph * 0.78, pw * 0.76, cfs * 2.6, { fontFamily: kit.fonts.headline, fontSize: cfs, leading: cfs * 1.15, align: 'center', color: onHero, weight: headWeight(c), textTransform: caps(c), tracking: look.caps ? 80 : 0 }, { name: 'Claim', anchor: 'front', autoFit: true, verticalAlign: 'middle' }));
    // Back (left half): a small mark and the website.
    const ms = clamp(pw * 0.1, mm(7), mm(12));
    els.push(makeLogo({ name: 'Mark', variant: 'mark', x: pw / 2 - ms / 2, y: ph * 0.74, w: ms, h: ms, color: c.ink, color2: c.pop, anchor: 'back' }));
    const fs = clamp(pw * 0.022, 6, 7.5);
    els.push(txt(`${kit.name}  ·  ${c.input.copy.web}`, mm(6), ph * 0.74 + ms + mm(3), pw - mm(12), fs * 1.6, { fontFamily: kit.fonts.body, fontSize: fs, leading: fs * 1.2, align: 'center', color: c.ink, tracking: 60 }, { name: 'Web', anchor: 'back' }));
    return els;
  }
  // Inside left: the brand colour and pattern again, like a liner.
  if (solid) els.push(makeShape({ name: 'Liner colour', shape: 'rect', x: -b, y: -b, w: pw + b, h: ph + 2 * b, fill: hero, anchor: 'inside-left', locked: true }));
  els.push(...lookPattern(c, solid ? hero : c.bg, -b, -b, pw + b, ph + 2 * b, 'inside-left', 1, solid ? 1 : 0.5));
  // Inside right: the message.
  const hfs = clamp(pw * 0.1, 16, 34);
  els.push(txt('Thank you', pw * 0.1, ph * 0.34, pw * 0.8, hfs * 1.3, { fontFamily: kit.fonts.headline, fontSize: hfs, leading: hfs * 1.1, align: 'center', color: c.ink, weight: headWeight(c), textTransform: caps(c), tracking: look.caps ? 60 : -15 }, { name: 'Message', anchor: 'inside-right', autoFit: true, verticalAlign: 'middle' }));
  els.push(makeRule({ name: 'Rule', x: pw / 2 - mm(7), y: ph * 0.34 + hfs * 1.3 + mm(3), w: mm(14), h: 4, stroke: c.pop, strokeWidth: 0.7, anchor: 'inside-right', finish: look.foil ?? 'none' }));
  const bfs = clamp(pw * 0.032, 8, 10.5);
  els.push(txt(`With warm wishes\nfrom all of us at ${sentenceName(c)}.`, pw * 0.16, ph * 0.34 + hfs * 1.3 + mm(8), pw * 0.68, bfs * 1.4 * 3, { fontFamily: kit.fonts.body, fontSize: bfs, leading: bfs * 1.4, align: 'center', color: c.ink }, { name: 'Wishes', anchor: 'inside-right' }));
  return els;
}

/** Starter designs of the stationery set beyond cards and letterheads. */
function designStationery(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const o = optionsOf(product);
  const pal = new Palette(input.kit);
  const look = input.look;
  const paper = surface.substrate;
  const clearStock = /^#[0-9a-f]{6}00$/i.test(paper);
  const krafty = KRAFTY.test(paper);
  const dark = !clearStock && luminance(paper) < 0.06;
  // A light paper takes printed grounds; kraft, black and clear stock show through instead.
  const solid = !clearStock && !krafty && !dark;
  // The brand's colour for solid areas: the look's ground when it is a colour, else the primary.
  const lookGround = pal.role(look.ground, pal.background);
  let hero = look.ground !== 'background' ? lookGround : pal.primary;
  if (luminance(hero) > 0.8) hero = pal.neutral;
  const base = clearStock ? '#ffffff' : paper;
  const tpl = product.template;
  let ground: string | null = null;
  let els: Element[] = [];
  if (tpl === 'envelope') {
    if (surface.id === 'inside') {
      ground = solid || krafty ? hero : null;
      const c = stationeryCtx(product, surface, input, ground ?? base);
      els = envelopeInside(c, o, ground ?? base, surface);
    } else els = envelopeOutside(stationeryCtx(product, surface, input, base), o, solid, hero);
  } else if (tpl === 'compliments') {
    const front = surface.id === 'front';
    ground = !front && solid ? hero : null;
    els = complimentsSlip(stationeryCtx(product, surface, input, ground ?? base), surface, front ? hero : ground ?? base, front);
  } else if (tpl === 'sticker') {
    const shape = String(o.shape ?? 'circle');
    if (solid) ground = shape === 'square' ? pal.secondary : shape === 'rounded' ? pal.background : hero;
    els = stickerArt(stationeryCtx(product, surface, input, ground ?? base), o, surface, ground, hero);
  } else if (tpl === 'swing-tag') {
    const front = surface.id === 'front';
    ground = front && solid ? hero : null;
    els = swingTagArt(stationeryCtx(product, surface, input, ground ?? base), o, surface, front, ground);
  } else if (tpl === 'greeting-card') {
    els = greetingArt(stationeryCtx(product, surface, input, base), o, surface, solid, hero);
  }
  return { elements: els, background: ground };
}

type Role = 'hero' | 'back' | 'side' | 'lid' | 'band' | 'mark' | 'tagline' | 'message' | 'cover' | 'skip';

function roleOf(templateId: string, surface: DielineSurface, p: DielinePanel): Role {
  if (p.role === 'tuck' || p.role === 'dust' || p.role === 'glue' || p.role === 'gusset') return 'skip';
  if (surface.id === 'neck') return 'band';
  if (templateId === 'tube' && surface.id === 'lid') return p.id === 'front' ? 'tagline' : 'skip';
  if (surface.id === 'top' || (templateId === 'jar' && surface.id === 'lid')) return 'mark';
  if (surface.id === 'back' && (templateId === 'bottle' || templateId === 'pouch' || templateId === 'perfume')) return 'back';
  if (templateId === 'mailer') {
    if (p.id === 'lid') return 'lid';
    if (p.id === 'front') return 'tagline';
    if (p.id === 'front-in') return 'message';
    if (p.id === 'base' || p.id === 'back' || p.id === 'lid-tuck') return 'skip';
    return p.role === 'side' ? 'side' : 'skip';
  }
  // Merchandise carries the brand, not one product's name: a mug's face and a carrier bag's two
  // sides take the stacked logo and the tagline (its gussets keep the side wordmark).
  if (templateId === 'mug') return p.id === 'right' ? 'cover' : 'tagline';
  if (templateId === 'paper-bag' && p.role === 'face') return 'cover';
  // A pint glass: the brand big on the front, the rest of the cone clear glass.
  if (templateId === 'pint') return p.id === 'front' ? 'cover' : 'skip';
  if (templateId === 'water-bottle') return p.id === 'front' ? 'cover' : 'tagline';
  if (templateId === 'notebook') return p.id === 'front' ? 'cover' : p.id === 'spine' ? 'side' : 'mark';
  if (templateId === 'pillow') return p.id === 'front' ? 'hero' : p.id === 'back' ? 'tagline' : 'skip';
  if (p.id === 'back-l') return 'side';
  if (p.id === 'back-r' || p.id === 'back' || p.id === 'bottom') return 'back';
  if (p.role === 'side') return 'side';
  if (p.role === 'lid') return p.id === 'lid-bottom' ? 'skip' : 'lid';
  if (p.role === 'face' || p.role === 'band') return 'hero';
  return 'skip';
}

const KRAFTY = /^#(b[0-9a-f]|a[0-9a-f]|c[0-9a-f])[0-9a-f]{4}$/i;

export function designSurface(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  // Social posts, posters, roll-ups and flyers: layouts of their own (promoDesigner).
  if (PROMO_TEMPLATES.has(product.template)) return designPromo(product, surface, input);
  // A pavement sign: a poster to the street, what is on today on the back.
  if (product.template === 'aboard') return surface.id === 'back' ? designBoardBack(surface, input) : designPromo(product, surface, input);
  // Shop signs and menus: layouts of their own (environmentDesigner).
  if (product.template === 'shop-sign') return designSign(product, surface, input);
  if (product.template === 'menu') return designMenu(product, surface, input);
  if (product.template === 'van') return designVan(product, surface, input);
  if (product.template === 'umbrella') return designUmbrella(product, surface, input);
  if (product.template === 'lanyard') return designLanyard(product, surface, input);
  if (product.template === 'gift-card') return designGiftCard(product, surface, input);
  if (product.template === 'booth') return designBooth(product, surface, input);
  if (product.template === 'brochure') return designBrochure(product, surface, input);
  if (product.template === 'reception') return designReception(product, surface, input);
  if (product.template === 'pin') return designPin(product, surface, input);
  // A presentation folder: its covers and pocket are its own; the letterhead and the card in it are
  // the letterhead's and the business card's (below).
  if (product.template === 'folder' && surface.id !== 'insert' && surface.id !== 'card') return designFolder(product, surface, input);
  if (STATIONERY_TEMPLATES.has(product.template)) return designStationery(product, surface, input);
  const pal = new Palette(input.kit);
  const groundRole = input.look.ground;
  const lookGround = pal.role(groundRole, pal.background);
  const substrate = /^#0{6}00$/i.test(surface.substrate) ? '#cfd8dc' : surface.substrate;
  const tpl = product.template === 'folder' ? (surface.id === 'insert' ? 'letterhead' : 'card') : product.template;
  const opts = optionsOf(product);
  // Grounds: substrates that are part of the look (kraft, fabric, glass, black board) stay unprinted.
  let ground: string | null = lookGround;
  if (surface.cutKind === 'none' || KRAFTY.test(substrate) || tpl === 'perfume' && opts.deco !== 'label') ground = null;
  if (tpl === 'card') ground = surface.id === 'front' ? (KRAFTY.test(substrate) || substrate === '#19181a' ? null : pal.primary) : (KRAFTY.test(substrate) || substrate === '#19181a' ? null : pal.background);
  if (tpl === 'letterhead') ground = null;
  if (tpl === 'bottle' && opts.stock === 'clear') ground = null;
  if ((tpl === 'tuck-straight' || tpl === 'tuck-reverse') && opts.board === 'black') ground = null;
  if (tpl === 'notebook' && opts.cover !== undefined && opts.cover !== 'printed') ground = null;
  if (tpl === 'can' && opts.base === 'bare') ground = null;
  const bg = ground ?? (tpl === 'perfume' && opts.deco !== 'label' ? (opts.glass === 'smoke' ? '#3a3a3d' : '#d6dde0') : substrate);
  const variant = input.copy.variants[input.variant % input.copy.variants.length] ?? input.kit.name;
  const ink = tpl === 'perfume' && opts.deco === 'screen' ? (luminance(bg) > 0.5 ? pal.primary : '#ffffff') : pal.ink(bg);
  const c: Ctx = { product, surface, input, pal, bg, ink, pop: pal.pop(bg), name: variant, size: sizeLabel(product) };
  const els: Element[] = [];
  // Repeat pattern over printed grounds.
  if (ground && input.look.pattern && surface.cutKind !== 'none' && tpl !== 'card' && tpl !== 'letterhead') {
    const b = surface.bleed;
    const pcol = input.look.pattern === 'confetti' ? pal.accent : mix(ink, ground, 0.1);
    els.push(makePattern({ name: 'Ground pattern', kind: input.look.pattern, x: -b, y: -b, w: surface.w + 2 * b, h: surface.h + 2 * b, color: pcol, color2: pal.secondary === ground ? pal.accent : pal.secondary, scale: input.look.patternScale, density: 0.4, opacity: input.look.patternOpacity, seed: 11 + input.variant, locked: true }));
  }
  if (tpl === 'card') els.push(...businessCard(surface, c));
  else if (tpl === 'letterhead') els.push(...letterhead(surface, c), ...(product.template === 'folder' ? folderLetter(surface, c) : []));
  else if (surface.cutKind === 'none' && tpl !== 'mug' && tpl !== 'perfume' && tpl !== 'water-bottle' && tpl !== 'pint') els.push(...garment(surface, c));
  else if (tpl === 'perfume') {
    const p = surface.panels[0];
    if (surface.id === 'back') els.push(...back(p, c, false));
    else if (opts.deco === 'label') els.push(...hero(p, c));
    else {
      // Printed straight on the glass, as a perfume house does: the house's wordmark, the
      // fragrance's name, what it is and its size, centred and small.
      const fs = clamp(p.h * 0.068, 4.5, 9);
      const finish = opts.deco === 'screen' ? input.look.foil ?? 'none' : 'none';
      const style = { fontFamily: input.kit.fonts.body, fontSize: fs, leading: fs * 1.2, tracking: 220, align: 'center' as const, textTransform: 'uppercase' as const, color: ink, weight: 500 };
      els.push(makeLogo({ name: 'Wordmark', variant: 'wordmark', x: p.w * 0.12, y: p.h * 0.06, w: p.w * 0.76, h: p.h * 0.2, color: ink, finish }));
      const nfs = clamp(Math.min(p.h * 0.2, p.w * 0.14), 7, 40);
      els.push(txt(c.name, p.w * 0.04, p.h * 0.33, p.w * 0.92, p.h * 0.26, { fontFamily: input.kit.fonts.headline, fontSize: nfs, leading: nfs, align: 'center', color: ink, weight: Math.max(400, input.kit.logo.weight), tracking: input.look.caps ? 60 : 0, textTransform: input.look.caps ? 'uppercase' : 'none' }, { name: 'Product name', autoFit: true, verticalAlign: 'middle' }));
      els.push(txt(withoutSize(input.copy.descriptor), 0, p.h * 0.63, p.w, fs * 2.5, style, { name: 'Descriptor', autoFit: true }));
      els.push(txt(c.size, 0, p.h - fs * 1.6, p.w, fs * 1.4, { ...style, fontSize: fs * 0.85, tracking: 120 }, { name: 'Size' }));
    }
  } else {
    for (const p0 of surface.panels) {
      const first = els.length;
      // Panels that read sideways on the product (mailer walls: 90° on one side, 270° on the
      // other) are laid out in their reading frame and turned into place afterwards.
      const turn = p0.read === 90 || p0.read === 270 ? p0.read : 0;
      const p: DielinePanel = turn ? { ...p0, w: p0.h, h: p0.w } : p0;
      // A coffee pouch's valve is sealed over the print near the top: the logo and the name start
      // below it, so they aren't hidden under the valve.
      const valve = !turn && tpl === 'pouch' ? surface.zones.find((z) => z.kind === 'nonprint' && /valve/i.test(z.label)) : undefined;
      const below = valve ? Math.max(...valve.poly.map((q) => q.y)) - p.y + mm(2) - margin(p) : 0;
      const top = below > 0 && below < p.h * 0.4 ? below : 0;
      // Its foot folds into the bottom gusset: nothing there shows on the shelf.
      const gusset = !turn && tpl === 'pouch' ? surface.zones.find((z) => z.kind === 'distortion' && /gusset/i.test(z.label)) : undefined;
      const foot = gusset ? p.y + p.h - Math.min(...gusset.poly.map((q) => q.y)) : 0;
      const bottom = foot > 0 && foot < p.h * 0.4 ? foot : 0;
      switch (roleOf(tpl, surface, p)) {
        // A standing squeeze tube's front is half the way round it, across the panel.
        case 'hero': els.push(...hero(p, c, tpl === 'squeeze-tube' && !turn ? 0.62 : wrapReadable(tpl, p, opts), top, bottom)); break;
        case 'back': els.push(...back(p, c)); break;
        case 'side': els.push(...(tpl === 'can' && p.id === 'back-l' && hasNutrition(c) ? canNutrition(p, c) : side(p, c))); break;
        case 'lid': els.push(...lid(p, c)); break;
        case 'band': els.push(...band(p, c)); break;
        case 'mark': els.push(...mark(p, c)); break;
        case 'cover': els.push(...coverLogo(p, c)); break;
        // A tube lid's front is half the way round: the readable middle is about the tube's width.
        case 'tagline': els.push(...tagline(p, c, undefined, tpl === 'tube' ? 0.56 : 1)); break;
        case 'message': els.push(...tagline(p, c, 'Hello, you. Thanks for wearing loud.')); break;
        default: break;
      }
      if (turn) {
        // Clockwise turn about the panel centre (y down); items rotate about their own centres.
        const sin = turn === 90 ? 1 : -1;
        for (let i = first; i < els.length; i++) {
          const e = els[i];
          const dx = e.x + e.w / 2 - p.w / 2, dy = e.y + e.h / 2 - p.h / 2;
          e.x = p0.w / 2 - dy * sin - e.w / 2;
          e.y = p0.h / 2 + dx * sin - e.h / 2;
          e.rotation = ((((e.rotation + turn) % 360) + 540) % 360) - 180;
        }
      }
      // Panels that fold over (lids, mailer fronts) carry their artwork upside down in the flat.
      if (p0.read === 180) for (let i = first; i < els.length; i++) {
        const e = els[i];
        e.x = p.w - e.x - e.w;
        e.y = p.h - e.y - e.h;
        e.rotation = ((e.rotation + 180 + 180) % 360) - 180;
      }
    }
    if (tpl === 'noodles' && surface.id === 'wrap' && hasNutrition(c)) els.push(...noodleBack(surface, c));
    // Jar labels wider than the front panel carry the small print on the right.
    if (tpl === 'jar' && surface.id === 'label') {
      const f = surface.panels[0];
      const rest = surface.w - (f.x + f.w);
      if (rest > mm(22)) {
        const fs = clamp(surface.h * 0.06, 5, 7);
        els.push(txt(input.copy.ingredients, f.x + f.w + mm(4), mm(4), rest - mm(8), surface.h - mm(8), { fontFamily: input.kit.fonts.body, fontSize: fs, leading: fs * 1.25, color: ink }, { name: 'Ingredients', verticalAlign: 'middle' }));
      }
    }
  }
  return { elements: els, background: ground };
}

/**
 * A pack says what it holds: a noodle cup added to a drinks brand read "Sparkling citrus water".
 * When the brand's descriptor names another kind of product, the pack takes its own.
 */
function packDescriptor(product: Product, desc: string): string {
  if (product.template === 'noodles' && !/noodle|ramen|udon|soba|pho|soup|broth|laksa|curry|miso/i.test(desc)) return 'Instant noodles';
  // A brief names the line by its container ("Instant ramen cups"), which every pack then printed,
  // the pouch included: each pack says what's in it, and its shape says the rest. Two words stay
  // ("Protein bars" is the product, not its wrapper).
  const bare = desc.replace(/\s+(?:cups|pots|cans|bottles|jars|tins|pouches|sachets|packs|bars|boxes)$/i, '');
  return bare !== desc && bare.trim().split(/\s+/).length >= 2 ? bare : desc;
}

/** Design every surface of a product (replaces its artwork). */
export function designProduct(product: Product, input1: DesignInput): Record<string, SurfaceArt> {
  const input0 = { ...input1, copy: { ...input1.copy, descriptor: packDescriptor(product, input1.copy.descriptor) } };
  // A product name can carry its own descriptor ("Pils — Czech-style lager"): this product's, on
  // a design that names the product (a pack, a post). One that doesn't (a roll-up, a letterhead)
  // speaks for the brand, so it keeps the brand's own line.
  const named0 = copyForVariant(input0.copy, input0.variant);
  const own = { ...named0, descriptor: packDescriptor(product, named0.descriptor) };
  const design = (copy: BrandCopy) => {
    const input = { ...input0, copy };
    const out: Record<string, SurfaceArt> = {};
    for (const s of dielineOf(product).surfaces) out[s.id] = designSurface(product, s, input);
    return out;
  };
  const out = design(own);
  if (own.descriptor === input0.copy.descriptor) return out;
  const name = (own.variants[input0.variant % Math.max(1, own.variants.length)] ?? '').toLowerCase();
  const named = !!name && Object.values(out).some((a) => a.elements.some((e) => e.type === 'text' && e.text.toLowerCase().includes(name)));
  return named ? out : design({ ...own, descriptor: input0.copy.descriptor });
}
