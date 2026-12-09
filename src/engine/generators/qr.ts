/**
 * QR codes (ISO/IEC 18004, model 2): byte mode in UTF-8, versions 1–40, error correction L, M, Q
 * or H (raised for free when the data still fits the same version), Reed–Solomon blocks
 * interleaved, and the mask with the lowest penalty.
 *
 * Drawn in vector in the brand's style: square, rounded (corners round off where a module stands
 * alone) or dots, the three corner squares in their own colour, and the brand's mark in the middle
 * (with H correction, which recovers the 30 % it covers). The four-module quiet zone is kept.
 */
import type { BrandKit, QrElement } from '../../model/types';
import type { Prim } from '../../render/primitives';
import { rectPath } from '../../render/primitives';
import { luminance } from '../../lib/color';
import type { GenContext } from './context';
import { brandColors } from './logo';

export type QrEcc = 'L' | 'M' | 'Q' | 'H';
const ORDER: QrEcc[] = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS: Record<QrEcc, number> = { L: 1, M: 0, Q: 3, H: 2 };

// Error-correction codewords per block, and the number of blocks, by version (index 0 unused).
const ECC_PER_BLOCK: Record<QrEcc, number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS: Record<QrEcc, number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** Modules available for data and error correction (everything but the function patterns). */
function rawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const na = Math.floor(ver / 7) + 2;
    r -= (25 * na - 10) * na - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const dataCodewords = (ver: number, ecc: QrEcc) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ecc][ver] * BLOCKS[ecc][ver];

/** Bits a byte-mode segment of n bytes takes in a version. */
const segmentBits = (ver: number, n: number) => 4 + (ver <= 9 ? 8 : 16) + n * 8;

/** The most bytes a code can hold at a level (version 40). */
export const qrCapacity = (ecc: QrEcc) => Math.floor((dataCodewords(40, ecc) * 8 - 4 - 16) / 8);

/* Reed–Solomon over GF(256), polynomial 0x11d. */

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree: number): number[] {
  const out = new Array<number>(degree - 1).fill(0);
  out.push(1);
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < out.length; j++) {
      out[j] = gfMul(out[j], root);
      if (j + 1 < out.length) out[j] ^= out[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return out;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const out = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ (out.shift() as number);
    out.push(0);
    divisor.forEach((c, i) => { out[i] ^= gfMul(c, factor); });
  }
  return out;
}

export interface QrCode {
  version: number;
  ecc: QrEcc;
  mask: number;
  /** Modules per side. */
  size: number;
  /** Row-major, 1 = dark. */
  modules: Uint8Array;
  /** Centres of the alignment patterns (x, y). */
  align: [number, number][];
}

/** Encode text (UTF-8, byte mode) at the lowest version that holds it; null when it is too long. */
export function encodeQr(text: string, minEcc: QrEcc = 'M'): QrCode | null {
  const bytes = new TextEncoder().encode(text);
  let ecc = minEcc;
  let ver = 0;
  for (let v = 1; v <= 40; v++) if (segmentBits(v, bytes.length) <= dataCodewords(v, ecc) * 8) { ver = v; break; }
  if (!ver) return null;
  for (const e of ORDER.slice(ORDER.indexOf(ecc) + 1)) if (segmentBits(ver, bytes.length) <= dataCodewords(ver, e) * 8) ecc = e;

  // The data codewords: mode, count, bytes, terminator, padding.
  const cap = dataCodewords(ver, ecc) * 8;
  const bits: number[] = [];
  const put = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4);
  put(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }

  // Split into blocks, add error correction, interleave.
  const nBlocks = BLOCKS[ecc][ver], eccLen = ECC_PER_BLOCK[ecc][ver];
  const raw = Math.floor(rawModules(ver) / 8);
  const nShort = nBlocks - (raw % nBlocks);
  const shortLen = Math.floor(raw / nBlocks);
  const div = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ec = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ec));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) codewords.push(b[i]); });
  }

  // The symbol.
  const n = ver * 4 + 17;
  const mod = new Uint8Array(n * n);
  const fn = new Uint8Array(n * n);
  const set = (x: number, y: number, dark: boolean) => { mod[y * n + x] = dark ? 1 : 0; fn[y * n + x] = 1; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  const align: [number, number][] = [];
  if (ver > 1) {
    const na = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    const pos = [6];
    for (let p = n - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
    for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      align.push([pos[i], pos[j]]);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const format = (mask: number) => {
    const d = (FORMAT_BITS[ecc] << 3) | mask;
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = ((d << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const b = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((b >>> i) & 1) === 1;
      const a = n - 11 + (i % 3), c = Math.floor(i / 3);
      set(a, c, dark); set(c, a, dark);
    }
  }

  // The codewords, in the zigzag.
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j;
      const up = ((right + 1) & 2) === 0;
      const y = up ? n - 1 - vert : vert;
      if (!fn[y * n + x] && i < codewords.length * 8) {
        mod[y * n + x] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }

  const MASKS: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0,
    (_x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  const apply = (m: number) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y * n + x] && MASKS[m](x, y)) mod[y * n + x] ^= 1;
  };
  let best = 0, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    apply(m);
    format(m);
    const score = penalty(mod, n);
    if (score < bestScore) { best = m; bestScore = score; }
    apply(m);
  }
  apply(best);
  format(best);
  return { version: ver, ecc, mask: best, size: n, modules: mod, align };
}

/** The standard mask penalty: runs, blocks, finder look-alikes and the dark balance. */
function penalty(mod: Uint8Array, n: number): number {
  let p = 0;
  for (let dir = 0; dir < 2; dir++) {
    for (let a = 0; a < n; a++) {
      const at = (b: number) => (b < 0 || b >= n ? 0 : dir ? mod[b * n + a] : mod[a * n + b]);
      let run = 1;
      for (let b = 1; b < n; b++) {
        if (at(b) === at(b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (let b = 0; b + 7 <= n; b++) {
        if (at(b) && !at(b + 1) && at(b + 2) && at(b + 3) && at(b + 4) && !at(b + 5) && at(b + 6)) {
          const before = !at(b - 1) && !at(b - 2) && !at(b - 3) && !at(b - 4);
          const after = !at(b + 7) && !at(b + 8) && !at(b + 9) && !at(b + 10);
          if (before || after) p += 40;
        }
      }
    }
  }
  let dark = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = mod[y * n + x];
    dark += c;
    if (x < n - 1 && y < n - 1 && c === mod[y * n + x + 1] && c === mod[(y + 1) * n + x] && c === mod[(y + 1) * n + x + 1]) p += 3;
  }
  const total = n * n;
  p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return p;
}

/* -------------------------------------------------------------------------- */
/* Drawing                                                                     */
/* -------------------------------------------------------------------------- */

const cache = new Map<string, QrCode | null>();

/** The code for an element's data (memoised: compiling redraws often). */
export function qrFor(data: string, ecc: QrEcc): QrCode | null {
  const key = `${ecc}|${data}`;
  if (cache.has(key)) return cache.get(key)!;
  const q = encodeQr(data || ' ', ecc);
  cache.set(key, q);
  if (cache.size > 64) cache.delete(cache.keys().next().value!);
  return q;
}

/** The level an element is encoded at (a logo in the middle needs H). */
export const qrEcc = (el: Pick<QrElement, 'ecc' | 'logo'>): QrEcc => (el.logo ? 'H' : el.ecc);

export const QUIET = 4;
/** From this version (77 modules a side), dots side by side are bridged. */
export const JOIN_DOTS = 15;

/** A web address as a link (the brand copy writes it without the scheme). */
export const qrWeb = (web: string) => {
  const w = web.trim();
  return !w ? 'https://example.com' : /^[a-z][a-z0-9+.-]*:/i.test(w) ? w : `https://${w}`;
};

/**
 * Colours for a code printed on a ground: the brand's darkest ink straight onto a light enough
 * ground, else a plate of the brand's paper colour (phones read dark on light).
 */
export function qrLook(kit: BrandKit, ground: string | null): { color: string; background: string | null } {
  const c = brandColors(kit);
  const ink = [c.neutral, c.primary, c.secondary, c.accent].filter((v) => luminance(v) < 0.06).sort((a, b) => luminance(a) - luminance(b))[0] ?? '#111111';
  const lg = ground ? luminance(ground) : 0;
  const direct = !!ground && lg > luminance(ink) && (lg + 0.05) / (luminance(ink) + 0.05) >= 5;
  return { color: ink, background: direct ? null : luminance(c.background) > 0.8 ? c.background : '#ffffff' };
}

/** The element box (quiet zone included) whose visible code fills a square at (x, y) of side s. */
export function qrBox(data: string, ecc: QrEcc, x: number, y: number, s: number): { x: number; y: number; w: number; h: number } {
  const n = qrFor(data, ecc)?.size ?? 25;
  const q = (s * QUIET) / n;
  return { x: x - q, y: y - q, w: s + 2 * q, h: s + 2 * q };
}

const f = (v: number) => +v.toFixed(3);

/** A square with each corner rounded by its own radius (top-left, top-right, bottom-right, bottom-left). */
function cornered(x: number, y: number, s: number, r: [number, number, number, number]): string {
  const [a, b, c, d] = r;
  const arc = (rr: number, ex: number, ey: number) => (rr ? `A${f(rr)} ${f(rr)} 0 0 1 ${f(ex)} ${f(ey)}` : '');
  return `M${f(x + a)} ${f(y)}L${f(x + s - b)} ${f(y)}${arc(b, x + s, y + b)}L${f(x + s)} ${f(y + s - c)}${arc(c, x + s - c, y + s)}`
    + `L${f(x + d)} ${f(y + s)}${arc(d, x, y + s - d)}L${f(x)} ${f(y + a)}${arc(a, x + a, y)}Z`;
}

const circle = (cx: number, cy: number, r: number) =>
  `M${f(cx - r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)}Z`;

/**
 * The code as vector art in the element's box (a square, centred). `center` draws the brand's
 * mark at a size, in a colour, knocked out of a ground colour.
 */
export function generateQr(el: QrElement, _ctx: GenContext, center?: (size: number, color: string, knock: string) => Prim[] | null): Prim[] {
  const side = Math.min(el.w, el.h);
  const ox = (el.w - side) / 2, oy = (el.h - side) / 2;
  const out: Prim[] = [];
  // The ground; its corners round off with the rounded and dot looks.
  if (el.background) out.push({ t: 'path', d: rectPath(ox, oy, side, side, el.style === 'square' ? 0 : side * 0.06), fill: el.background });
  const q = qrFor(el.data, qrEcc(el));
  if (!q) return out;
  const n = q.size, m = side / (n + 2 * QUIET);
  const X = (i: number) => ox + (QUIET + i) * m, Y = (j: number) => oy + (QUIET + j) * m;
  const eye = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);

  // The middle, cleared for the mark: about a fifth of the side (less on dense codes, where that is
  // a lot of modules), centred on the module grid.
  let hole: [number, number] | null = null;
  if (el.logo) {
    let k = Math.round(n * (q.version >= 15 ? 0.16 : 0.22));
    if ((n - k) % 2) k++;
    hole = [(n - k) / 2, (n + k) / 2];
  }
  const inHole = (x: number, y: number) => !!hole && x >= hole[0] && x < hole[1] && y >= hole[0] && y < hole[1];
  // In the rounded and dot styles the alignment patterns are drawn whole (a ring and a centre), so a
  // reader keeps its grid on dense codes; those under the mark are left out with the rest.
  const shaped = el.style !== 'square';
  const aligns = shaped ? q.align.filter(([ax, ay]) => !inHole(ax, ay) && !inHole(ax - 2, ay - 2) && !inHole(ax + 2, ay + 2) && !inHole(ax - 2, ay + 2) && !inHole(ax + 2, ay - 2)) : [];
  const inAlign = (x: number, y: number) => aligns.some(([ax, ay]) => Math.abs(x - ax) <= 2 && Math.abs(y - ay) <= 2);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && q.modules[y * n + x] === 1 && !eye(x, y) && !inHole(x, y) && !inAlign(x, y);

  // Dense codes get fuller dots, and dots side by side are bridged: a run reads as one bar, still
  // round at its ends, so a reader keeps the grid (isolated dots on a dense code lose it, and the
  // code stops scanning). The bridges are a path of their own, so overlaps never cancel.
  const dotR = m * (q.version >= JOIN_DOTS ? 0.49 : 0.43);
  const joined = el.style === 'dots' && q.version >= JOIN_DOTS;
  let d = '', bridges = '';
  for (let y = 0; y < n; y++) {
    if (el.style === 'square') {
      for (let x = 0; x < n; x++) {
        if (!dark(x, y)) continue;
        let e = x;
        while (dark(e + 1, y)) e++;
        d += rectPath(f(X(x)), f(Y(y)), f((e - x + 1) * m), f(m));
        x = e;
      }
      continue;
    }
    for (let x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      if (el.style === 'dots') {
        const cx = X(x) + m / 2, cy = Y(y) + m / 2;
        d += circle(cx, cy, dotR);
        if (joined && dark(x + 1, y)) bridges += rectPath(f(cx), f(cy - dotR), f(m), f(2 * dotR));
        if (joined && dark(x, y + 1)) bridges += rectPath(f(cx - dotR), f(cy), f(2 * dotR), f(m));
        continue;
      }
      // Rounded: a corner rounds off where neither neighbour beside it is dark.
      const r = m * 0.5;
      const up = dark(x, y - 1), down = dark(x, y + 1), left = dark(x - 1, y), right = dark(x + 1, y);
      d += cornered(X(x), Y(y), m, [!up && !left ? r : 0, !up && !right ? r : 0, !down && !right ? r : 0, !down && !left ? r : 0]);
    }
  }
  if (d) out.push({ t: 'path', d, fill: el.color });
  if (bridges) out.push({ t: 'path', d: bridges, fill: el.color });
  if (aligns.length) {
    let ring = '', dots = '';
    for (const [ax, ay] of aligns) {
      const x = X(ax - 2), y = Y(ay - 2);
      ring += rectPath(f(x), f(y), f(5 * m), f(5 * m), f(m * 1.4)) + rectPath(f(x + m), f(y + m), f(3 * m), f(3 * m), f(m * 0.6));
      dots += el.style === 'dots' ? circle(X(ax) + m / 2, Y(ay) + m / 2, m * 0.5) : rectPath(f(X(ax)), f(Y(ay)), f(m), f(m), f(m * 0.3));
    }
    out.push({ t: 'path', d: ring, fill: el.color, fillRule: 'evenodd' });
    out.push({ t: 'path', d: dots, fill: el.color });
  }

  // The corner squares.
  const eyeInk = el.eyeColor ?? el.color;
  for (const [ex, ey] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
    const x = X(ex), y = Y(ey);
    const ro = el.style === 'square' ? 0 : el.style === 'dots' ? m * 2.4 : m * 1.9;
    const ri = el.style === 'square' ? 0 : Math.max(0, ro - m);
    out.push({ t: 'path', d: rectPath(f(x), f(y), f(7 * m), f(7 * m), f(ro)) + rectPath(f(x + m), f(y + m), f(5 * m), f(5 * m), f(ri)), fill: eyeInk, fillRule: 'evenodd' });
    out.push({ t: 'path', d: el.style === 'dots' ? circle(x + 3.5 * m, y + 3.5 * m, 1.5 * m) : rectPath(f(x + 2 * m), f(y + 2 * m), f(3 * m), f(3 * m), f(el.style === 'square' ? 0 : m * 0.8)), fill: eyeInk });
  }

  // The mark, on a plate of the ground colour.
  if (hole && center) {
    const s = (hole[1] - hole[0]) * m;
    const px = X(hole[0]), py = Y(hole[0]);
    // Without a ground of its own the cleared middle shows whatever the code is printed on.
    const plate = el.background ?? '#ffffff';
    if (el.background) out.push({ t: 'path', d: rectPath(f(px + m * 0.25), f(py + m * 0.25), f(s - m * 0.5), f(s - m * 0.5), f(el.style === 'square' ? m * 0.3 : s * 0.22)), fill: plate });
    const ms = s * 0.84;
    const art = center(ms, eyeInk, plate);
    if (art?.length) out.push({ t: 'group', matrix: [1, 0, 0, 1, px + (s - ms) / 2, py + (s - ms) / 2], children: art });
  }
  return out;
}
