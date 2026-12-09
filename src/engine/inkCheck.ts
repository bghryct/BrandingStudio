/**
 * Ink that disappears into its ground: type, logos and rules printed in a colour that barely
 * differs from what is under them. It happens when the material changes after the artwork was
 * laid out (a dark wordmark on a tee switched to black fabric, white type on board switched to
 * kraft, a light logo on a can left bare).
 *
 * The ground under an item is the topmost solid shape beneath its centre, else the surface's
 * printed ground, else the substrate. Items over a photo, a gradient, a drawing or any other
 * artwork whose colour isn't known are left alone, as are deliberately faint ones (below half
 * opacity) and finishes that aren't ink (foils, emboss, deboss, spot gloss).
 */
import type { Element, Product, Project, SurfaceArt } from '../model/types';
import type { DielineSurface } from '../products/types';
import { dielineOf, panelOrigin } from '../products';
import { luminance } from '../lib/color';
import { Palette } from './designer';

/**
 * Faint: a contrast ratio under 1.5 (black on black is 1.0) and a colour difference (CIE76 ΔE)
 * under 40. Lightness alone would flag a teal mark on red fabric, which reads by its hue.
 */
export const FAINT = 1.5;
const FAINT_DE = 40;

const NOT_INK = new Set(['gold-foil', 'silver-foil', 'copper-foil', 'holo-foil', 'emboss', 'blind-deboss', 'spot-gloss']);
const SOLID = /^#[0-9a-f]{6}(ff)?$/i;

export interface FaintItem {
  surfaceId: string;
  surface: string;
  elementId: string;
  name: string;
  /** The colour that barely shows, and what it is printed on. */
  color: string;
  ground: string;
}

function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const hex6 = (c: string) => c.slice(0, 7).toLowerCase();

function lab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = lin(n >> 16), g = lin((n >> 8) & 255), b = lin(n & 255);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Ink that would vanish into a ground: too close in lightness and in colour. */
export function isFaint(ink: string, ground: string): boolean {
  if (contrast(ink, ground) >= FAINT) return false;
  const [l1, a1, b1] = lab(ink), [l2, a2, b2] = lab(ground);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) < FAINT_DE;
}

/** The ink colour an item prints in (null when it has none worth checking). */
function inkOf(el: Element, primary: string): string | null {
  switch (el.type) {
    case 'text': return el.text.trim() ? el.style.color : null;
    case 'logo': return el.color ?? primary;
    case 'rule': return el.stroke;
    default: return null;
  }
}

function box(el: Element, s: DielineSurface) {
  const o = el.anchor ? panelOrigin(s, el.anchor) : { x: 0, y: 0 };
  return { x: el.x + o.x, y: el.y + o.y, w: el.w, h: el.h };
}

/**
 * What lies under a point, looking down from item `below` (exclusive): a solid colour, or null
 * when it is artwork of unknown colour (a photo, a gradient, a drawing).
 */
function groundAt(art: SurfaceArt, s: DielineSurface, below: number, x: number, y: number, base: string): string | null {
  for (let i = below - 1; i >= 0; i--) {
    const el = art.elements[i];
    if (el.hidden || el.opacity < 0.5) continue;
    const b = box(el, s);
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    if (el.type === 'shape') {
      if (el.gradient) return null;
      if (el.fill && SOLID.test(el.fill) && el.opacity >= 0.85) return hex6(el.fill);
      continue; // an outline: look further down
    }
    if (el.type === 'text') {
      if (el.fill && SOLID.test(el.fill)) return hex6(el.fill);
      continue;
    }
    if (el.type === 'rule' || el.type === 'pattern') continue;
    // Logos, photos, gradients, drawings, paths, SVGs, barcodes, panels: not one known colour.
    return null;
  }
  return base;
}

/** The surface's own ground: its printed colour, else the substrate (null when see-through). */
function surfaceGround(art: SurfaceArt, s: DielineSurface): string | null {
  if (art.background && SOLID.test(art.background)) return hex6(art.background);
  if (art.background) return null;
  return SOLID.test(s.substrate) ? hex6(s.substrate) : null;
}

/** The colour at a point of a surface (surface coordinates), on top of everything; null when it isn't one known colour. */
export function colourAt(art: SurfaceArt | undefined, s: DielineSurface, x: number, y: number): string | null {
  const base = art ? surfaceGround(art, s) : (SOLID.test(s.substrate) ? hex6(s.substrate) : null);
  if (!art || !base) return base;
  return groundAt(art, s, art.elements.length, x, y, base);
}

/** Items on a product whose ink barely shows on what they are printed on. */
export function faintInk(project: Project, product: Product): FaintItem[] {
  const out: FaintItem[] = [];
  const primary = new Palette(project.brand).primary;
  let surfaces: DielineSurface[];
  try { surfaces = dielineOf(product).surfaces; } catch { return out; }
  for (const s of surfaces) {
    const art = product.surfaces[s.id];
    if (!art) continue;
    const base = surfaceGround(art, s);
    if (!base) continue;
    art.elements.forEach((el, i) => {
      if (el.hidden || el.opacity < 0.5 || (el.finish && NOT_INK.has(el.finish))) return;
      const ink = inkOf(el, primary);
      if (!ink || !SOLID.test(ink)) return;
      // A text frame's own fill is its ground.
      const b = box(el, s);
      const ground = el.type === 'text' && el.fill && SOLID.test(el.fill) ? hex6(el.fill) : groundAt(art, s, i, b.x + b.w / 2, b.y + b.h / 2, base);
      if (!ground) return;
      if (isFaint(ink, ground)) out.push({ surfaceId: s.id, surface: s.label, elementId: el.id, name: el.name || el.type, color: hex6(ink), ground });
    });
  }
  return out;
}

/**
 * Re-ink the faint items in the colour the designer would choose on that ground (the brand
 * colour that reads best on it). Returns how many items changed.
 */
export function fixFaintInk(project: Project, product: Product, items: FaintItem[]): number {
  const pal = new Palette(project.brand);
  let n = 0;
  for (const it of items) {
    const el = product.surfaces[it.surfaceId]?.elements.find((e) => e.id === it.elementId);
    if (!el) continue;
    const ink = pal.ink(it.ground);
    if (el.type === 'text') el.style.color = ink;
    else if (el.type === 'logo') {
      el.color = ink;
      // The mark's accent: keep it when it reads, else the brand's second colour for this ground.
      if (el.color2 && SOLID.test(el.color2) && isFaint(el.color2, it.ground)) el.color2 = pal.pop(it.ground);
    } else if (el.type === 'rule') el.stroke = ink;
    else continue;
    n++;
  }
  return n;
}
