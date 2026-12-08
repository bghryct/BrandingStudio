/**
 * Type measurement for promo layouts: line wrapping, fitting a headline into a number of lines,
 * balanced line breaks and the natural width of the brand logo. Uses the real fonts (the same
 * shaping engine the text engine sets with) when they are loaded, and per-family estimates when
 * they are not, so a layout is always computed; text frames also auto-fit as a safety net.
 */
import type { BrandKit, LogoVariant } from '../../model/types';
import { fontMetrics, isFamilyReady, measure, resolveFont } from '../fonts';

export interface TypeSpec {
  family: string;
  weight: number;
  size: number;
  /** Thousandths of an em, per character (as the text engine applies it). */
  tracking?: number;
  caps?: boolean;
  italic?: boolean;
}

/** Average advance of a lowercase letter, in em, for families that are not loaded yet. */
const EM: Record<string, number> = {
  inter: 0.53, 'red-hat-display': 0.52, oswald: 0.4, 'space-grotesk': 0.55, syne: 0.6, bungee: 0.7,
  'madimi-one': 0.55, fraunces: 0.52, 'eb-garamond': 0.45, cinzel: 0.62, 'ibm-plex-mono': 0.6, unifraktur: 0.48,
};

function estimate(text: string, t: TypeSpec): number {
  let em = EM[t.family] ?? 0.54;
  // Wide display faces widen with weight.
  if (t.family === 'syne') em *= 0.85 + (t.weight - 400) / 1300;
  else em *= 0.94 + (t.weight - 400) / 2500;
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.27;
    else if (/[.,:;'’!|il1]/.test(ch)) w += 0.3;
    else if (/[A-Z]/.test(ch)) w += em * 1.28;
    else if (/[0-9]/.test(ch)) w += em * 1.08;
    else if (/[mwMW]/.test(ch)) w += em * 1.45;
    else w += em;
  }
  return w * t.size;
}

const ready = (family: string) => {
  try { return isFamilyReady(family); } catch { return false; }
};

/** Advance width of a single line of text. */
export function textWidth(text: string, t: TypeSpec): number {
  const s = t.caps ? text.toUpperCase() : text;
  const track = ((t.tracking ?? 0) / 1000) * t.size * s.length;
  if (!s) return 0;
  if (ready(t.family)) {
    try {
      const w = measure(s, resolveFont({ family: t.family, weight: t.weight, italic: !!t.italic }), t.size);
      if (Number.isFinite(w) && w > 0) return w + track;
    } catch { /* fall back to the estimate */ }
  }
  return estimate(s, t) + track;
}

/** Cap height of a face, in em. */
export function capHeight(t: Pick<TypeSpec, 'family' | 'weight' | 'italic'>): number {
  if (ready(t.family)) {
    try {
      const c = fontMetrics(resolveFont({ family: t.family, weight: t.weight, italic: !!t.italic })).capHeight;
      if (c > 0.3 && c < 1.2) return c;
    } catch { /* estimate */ }
  }
  return 0.7;
}

/**
 * Pieces a line can break between: words, and each Chinese or Japanese character on its own (the
 * text engine breaks between them). Spaces are kept as their own pieces.
 */
const PIECES = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\u3000-\u303f\uff01-\uff60]|[^\s\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\u3000-\u303f\uff01-\uff60]+|\s+/gu;
const pieces = (s: string) => s.match(PIECES) ?? [];

/** Greedy line wrap (explicit line breaks are kept). */
export function wrap(text: string, t: TypeSpec, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    let space = '';
    for (const p of pieces(para)) {
      if (/^\s+$/.test(p)) { space = line ? ' ' : ''; continue; }
      const next = line + space + p;
      if (line && textWidth(next, t) > width) { out.push(line); line = p; } else line = next;
      space = '';
    }
    out.push(line);
  }
  return out;
}

export const longestWord = (text: string, t: TypeSpec) => Math.max(0, ...pieces(text).filter((p) => !/^\s+$/.test(p)).map((w) => textWidth(w, t)));

/**
 * The largest size (≤ t.size, ≥ min) at which the text wraps into at most `maxLines` lines of
 * `width`, with no word wider than the line.
 */
export function fitSize(text: string, t: TypeSpec, width: number, maxLines: number, min: number): { size: number; lines: string[] } {
  const at = (size: number) => ({ ...t, size });
  const ok = (size: number) => longestWord(text, at(size)) <= width && wrap(text, at(size), width).length <= maxLines;
  if (ok(t.size)) return { size: t.size, lines: wrap(text, t, width) };
  let lo = Math.min(min, t.size), hi = t.size;
  if (!ok(lo)) return { size: lo, lines: wrap(text, at(lo), width) };
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid; else hi = mid;
  }
  const size = Math.floor(lo * 10) / 10;
  return { size, lines: wrap(text, at(size), width) };
}

/** The narrowest width at which the text still takes the same number of lines (balanced rag). */
export function balancedWidth(text: string, t: TypeSpec, width: number): number {
  const n = wrap(text, t, width).length;
  if (n <= 1) return width;
  let lo = longestWord(text, t), hi = width;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (wrap(text, t, mid).length <= n) hi = mid; else lo = mid;
  }
  return Math.min(width, hi * 1.025 + t.size * 0.05);
}

/** Height of a text block of n lines as the text engine sets it (cap top to descender). */
export const blockHeight = (n: number, size: number, leading: number, cap: number) => cap * size + Math.max(0, n - 1) * leading + 0.22 * size;

/**
 * Natural width of the generated logo at height h (the logo generator fits its parts into the box
 * and aligns a lockup left, so a box of exactly this width can be centred or right-aligned).
 */
export function logoWidth(kit: BrandKit, variant: LogoVariant, h: number): number {
  const word = (kit.logo.uppercase ? kit.name.toUpperCase() : kit.name).trim() || 'Brand';
  const t: TypeSpec = { family: kit.fonts.headline, weight: kit.logo.weight, size: 1, tracking: 0 };
  const cap = capHeight(t);
  const wordAt = (capPx: number) => {
    const size = capPx / cap;
    return textWidth(word, { ...t, size }) + (kit.logo.tracking / 1000) * size * Math.max(0, word.length - 1);
  };
  const hasMark = kit.logo.mark !== 'none';
  if (kit.logo.assetId) return variant === 'mark' || variant === 'monogram' || variant === 'badge' ? h : h * 3;
  switch (variant) {
    case 'mark': case 'monogram': case 'badge': return h;
    case 'wordmark': return wordAt(h * 0.76) * 1.02;
    case 'stacked': {
      const ms = hasMark ? h * 0.58 : 0;
      const textH = hasMark ? h - ms - h * 0.12 : h * 0.8;
      return Math.max(ms / 0.6, wordAt(textH) * 1.02);
    }
    default: {
      if (!hasMark) return wordAt(h * 0.76) * 1.02;
      const word = wordAt(h * 0.46) * 1.02;
      // The mark is as tall as the box while the box is at least 3⅓ times as wide; a short name
      // makes a narrower box with a slightly smaller mark.
      const full = h * 1.22 + word;
      return full >= h / 0.3 ? full : word / 0.634;
    }
  }
}
