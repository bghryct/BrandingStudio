/**
 * Procedural, tileable material textures for closures and caps: natural cork (mottled with dark
 * lenticels), wood grain (oak, walnut, ebony) and polished stone (Carrara marble, black onyx).
 * Canvases are made once per kind and shared; each model wraps them in its own textures.
 */
import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { rng } from '../../lib/random';
import { createCanvas, context2d, tileFbm, tileNoise } from '../texutil';

export type WoodKind = 'oak' | 'walnut' | 'ebony';
export type StoneKind = 'marble' | 'onyx';

const cache = new Map<string, { color: HTMLCanvasElement; bump: HTMLCanvasElement }>();
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function toCanvas(S: number, px: (i: number, out: [number, number, number, number]) => void): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const color = createCanvas(S, S), bump = createCanvas(S, S);
  const cc = context2d(color), bc = context2d(bump);
  const ci = cc.createImageData(S, S), bi = bc.createImageData(S, S);
  const o: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < S * S; i++) {
    px(i, o);
    ci.data[4 * i] = o[0]; ci.data[4 * i + 1] = o[1]; ci.data[4 * i + 2] = o[2]; ci.data[4 * i + 3] = 255;
    const h = clamp01(o[3]) * 255;
    bi.data[4 * i] = h; bi.data[4 * i + 1] = h; bi.data[4 * i + 2] = h; bi.data[4 * i + 3] = 255;
  }
  cc.putImageData(ci, 0, 0);
  bc.putImageData(bi, 0, 0);
  return { color, bump };
}

/** Natural cork: warm tan, mottled, with dark elongated lenticels (pores) that read as pits. */
function corkCanvases(fine: boolean) {
  const key = `cork${fine ? 'f' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 256;
  const pore = new Float32Array(S * S);
  const r = rng(fine ? 41 : 17);
  const n = fine ? 900 : 420;
  for (let k = 0; k < n; k++) {
    const cx = r() * S, cy = r() * S;
    const rx = fine ? 0.6 + Math.pow(r(), 2) * 1.6 : 0.8 + Math.pow(r(), 2.2) * 5.5;
    const ry = rx * (0.35 + r() * 0.35);
    const depth = 0.45 + r() * 0.55;
    for (let dy = -Math.ceil(ry) - 1; dy <= Math.ceil(ry) + 1; dy++) for (let dx = -Math.ceil(rx) - 1; dx <= Math.ceil(rx) + 1; dx++) {
      const d = Math.hypot(dx / rx, dy / ry);
      if (d >= 1) continue;
      const x = ((Math.floor(cx) + dx) % S + S) % S, y = ((Math.floor(cy) + dy) % S + S) % S;
      pore[y * S + x] = Math.max(pore[y * S + x], depth * (1 - d * d));
    }
  }
  const res = toCanvas(S, (i, o) => {
    const x = i % S, y = (i / S) | 0;
    const m = tileFbm(x / 16, y / 16, S / 16, S / 16, 4, 5);
    const g = tileNoise(x / 2, y / 2, S / 2, S / 2, 9);
    const p = pore[i];
    const t = clamp01(0.5 + (m - 0.5) * 1.6 + (g - 0.5) * 0.25);
    // Light honey to toasted tan, pores a deep brown.
    let cr = 176 + 44 * t, cg = 132 + 40 * t, cb = 88 + 34 * t;
    if (fine) { cr += 6; cg += 6; cb += 4; }
    cr += (92 - cr) * p; cg += (60 - cg) * p; cb += (36 - cb) * p;
    o[0] = cr; o[1] = cg; o[2] = cb;
    o[3] = 0.62 + (m - 0.5) * 0.2 + (g - 0.5) * 0.12 - p * 0.55;
  });
  cache.set(key, res);
  return res;
}

/** Wood with the grain along u: growth rings across v, warped, with fine pore streaks. */
function woodCanvases(kind: WoodKind) {
  const key = `wood-${kind}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 512;
  const pal: Record<WoodKind, { light: [number, number, number]; dark: [number, number, number]; rings: number }> = {
    oak: { light: [208, 170, 120], dark: [150, 104, 62], rings: 14 },
    walnut: { light: [140, 94, 62], dark: [62, 37, 24], rings: 16 },
    ebony: { light: [56, 45, 38], dark: [16, 12, 11], rings: 20 },
  };
  const P = pal[kind];
  const res = toCanvas(S, (i, o) => {
    const x = i % S, y = (i / S) | 0;
    // Long, gently wavering growth rings: latewood a crisp darker line, earlywood soft.
    const warp = tileFbm(x / 128, y / 64, S / 128, S / 64, 3, 11) - 0.5;
    const t = ((y / S) * P.rings + warp * 0.9 + 10) % 1;
    const late = smooth(0.62, 0.86, t) * (1 - smooth(0.9, 0.99, t));
    const streak = tileNoise(x / 32, y / 2, S / 32, S / 2, 21);
    const fleck = tileNoise(x / 8, y / 4, S / 8, S / 4, 33);
    const k = clamp01(late * 0.75 + (streak - 0.5) * 0.35 + (fleck - 0.5) * 0.12);
    o[0] = P.light[0] + (P.dark[0] - P.light[0]) * k;
    o[1] = P.light[1] + (P.dark[1] - P.light[1]) * k;
    o[2] = P.light[2] + (P.dark[2] - P.light[2]) * k;
    o[3] = 0.5 - late * 0.12 - (streak - 0.5) * 0.25;
  });
  cache.set(key, res);
  return res;
}

/** Polished stone: veined marble (turbulence through a sine), white Carrara or black onyx. */
function stoneCanvases(kind: StoneKind) {
  const key = `stone-${kind}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 512;
  const res = toCanvas(S, (i, o) => {
    const x = i % S, y = (i / S) | 0;
    const turb = tileFbm(x / 64, y / 64, S / 64, S / 64, 5, kind === 'marble' ? 3 : 8);
    const turb2 = tileFbm(x / 32, y / 32, S / 32, S / 32, 4, 13);
    const v1 = Math.abs(Math.sin(Math.PI * 2 * (x / S + 2 * y / S) + turb * 9));
    const v2 = Math.abs(Math.sin(Math.PI * 2 * (3 * x / S - y / S) + turb2 * 12));
    const vein = Math.pow(1 - v1, 10) * 0.9 + Math.pow(1 - v2, 22) * 0.45;
    const cloud = tileFbm(x / 128, y / 128, S / 128, S / 128, 3, 2);
    if (kind === 'marble') {
      const b = 236 - cloud * 14;
      const k = clamp01(vein);
      o[0] = b + (118 - b) * k; o[1] = b + 1 + (120 - b) * k; o[2] = b + 3 + (128 - b) * k;
    } else {
      const b = 18 + cloud * 14;
      const k = clamp01(vein * 0.85);
      o[0] = b + (196 - b) * k; o[1] = b + (188 - b) * k; o[2] = b + (176 - b) * k;
    }
    o[3] = 0.5;
  });
  cache.set(key, res);
  return res;
}

function wrap(c: HTMLCanvasElement, srgb: boolean, anisotropy = 8): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** Colour and bump textures of a kind (new textures over the shared canvases: dispose them). */
export function corkTextures(fine = false) { const c = corkCanvases(fine); return { map: wrap(c.color, true), bump: wrap(c.bump, false) }; }
export function woodTexture(kind: WoodKind) { return wrap(woodCanvases(kind).color, true); }
export function stoneTexture(kind: StoneKind) { return wrap(stoneCanvases(kind).color, true); }
