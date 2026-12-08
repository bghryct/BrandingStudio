import type { CMYK, Swatch } from '../model/types';

export interface RGB { r: number; g: number; b: number } // 0–255

const BLACK = { r: 0, g: 0, b: 0, a: 1 };
const fin = (v: number, d: number) => (Number.isFinite(v) ? v : d);
/** An rgb() channel: 0–255, or a percentage. */
const channel = (t: string) => fin(t.endsWith('%') ? (parseFloat(t) / 100) * 255 : parseFloat(t), 0);
/** An alpha value: 0–1, or a percentage. */
const alpha = (t: string | undefined) => (t == null ? 1 : Math.max(0, Math.min(1, fin(t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t), 1))));
const named = new Map<string, RGB & { a: number }>();

/**
 * Any CSS colour: hex, rgb()/rgba() (numbers or percentages), hsl()/hsla(), named colours and
 * transparent. Named and other forms are resolved by the browser once and remembered (an SVG from
 * Figma or Illustrator uses fill="white"; the PDF printed it as black).
 */
export function parseColor(input: string): RGB & { a: number } {
  let s = (typeof input === 'string' ? input : '#000').trim() || '#000';
  if (s.startsWith('#')) {
    s = s.slice(1);
    if (!/^[0-9a-f]{3,8}$/i.test(s)) return BLACK;
    if (s.length === 3 || s.length === 4) s = s.split('').map((c) => c + c).join('');
    const n = parseInt(s.slice(0, 6), 16);
    const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const [r, g, b, a] = m[1].split(/[\s,/]+/).filter(Boolean);
    return { r: channel(r ?? '0'), g: channel(g ?? '0'), b: channel(b ?? '0'), a: alpha(a) };
  }
  const h = s.match(/^hsla?\(([^)]+)\)$/i);
  if (h) {
    const [hh, ss, ll, a] = h[1].split(/[\s,/]+/).filter(Boolean);
    const H = ((fin(parseFloat(hh), 0) % 360) + 360) % 360, S = Math.max(0, Math.min(1, fin(parseFloat(ss), 0) / 100)), L = Math.max(0, Math.min(1, fin(parseFloat(ll), 0) / 100));
    const k = (n: number) => (n + H / 30) % 12;
    const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255, a: alpha(a) };
  }
  const key = s.toLowerCase();
  if (key === 'transparent' || key === 'none') return { r: 0, g: 0, b: 0, a: 0 };
  const hit = named.get(key);
  if (hit) return hit;
  let out = BLACK;
  if (/^[a-z]+$/.test(key) && typeof document !== 'undefined') {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#010203';
      ctx.fillStyle = key;
      const v = String(ctx.fillStyle);
      if (v !== '#010203' || key === 'black') out = parseColor(v);
    }
  }
  named.set(key, out);
  return out;
}

const h2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
export const toHex = ({ r, g, b }: RGB) => `#${h2(r)}${h2(g)}${h2(b)}`;

export function mix(a: string, b: string, t: number): string {
  const A = parseColor(a), B = parseColor(b);
  return toHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t });
}

export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseColor(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function luminance(hex: string): number {
  const { r, g, b } = parseColor(hex);
  const lin = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Naive device RGB → CMYK (GCR 100%). Swatches with an explicit build always win. */
export function rgbToCmyk(hex: string): CMYK {
  const { r, g, b } = parseColor(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const k = 1 - Math.max(R, G, B);
  if (k >= 0.9999) return { c: 0, m: 0, y: 0, k: 100 };
  const c = (1 - R - k) / (1 - k), m = (1 - G - k) / (1 - k), y = (1 - B - k) / (1 - k);
  const p = (v: number) => Math.round(v * 1000) / 10;
  return { c: p(c), m: p(m), y: p(y), k: p(k) };
}

export function cmykToHex({ c, m, y, k }: CMYK): string {
  const K = k / 100;
  return toHex({ r: 255 * (1 - c / 100) * (1 - K), g: 255 * (1 - m / 100) * (1 - K), b: 255 * (1 - y / 100) * (1 - K) });
}

export function findSwatchCmyk(hex: string, swatches: Swatch[]): CMYK | null {
  const h = hex.toLowerCase();
  const s = swatches.find((sw) => sw.hex.toLowerCase() === h && sw.cmyk);
  return s?.cmyk ?? null;
}
