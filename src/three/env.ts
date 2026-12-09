/**
 * Image-based lighting: studio HDRIs baked in Blender (tools/blender/studio_hdri.py → public/env)
 * — a soft studio with big softboxes and rim strips, a dramatic strip-light set and a daylight
 * room — plus procedural sets painted straight into an equirect (a dark stage with one spot
 * lamp, a backlit strip set, neon tubes, a sunset sky, a window with venetian blinds, a beauty
 * set of a big softbox and crisp strips), all prefiltered with PMREM, and the procedural
 * RoomEnvironment as a fallback. Loaded once per renderer and shared.
 */
import {
  DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, PMREMGenerator, RGBAFormat,
  type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type EnvPreset = 'studio-soft' | 'studio-strip' | 'daylight' | 'room' | 'stage' | 'backlit' | 'neon' | 'sunset' | 'blinds' | 'beauty';

export const ENV_PRESETS: { id: EnvPreset; label: string }[] = [
  { id: 'studio-soft', label: 'Soft studio' },
  { id: 'studio-strip', label: 'Strip lights' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'beauty', label: 'Beauty strips' },
  { id: 'stage', label: 'Dark stage' },
  { id: 'backlit', label: 'Backlit strips' },
  { id: 'neon', label: 'Neon tubes' },
  { id: 'sunset', label: 'Sunset sky' },
  { id: 'blinds', label: 'Venetian blinds' },
  { id: 'room', label: 'Plain room' },
];

/** Per environment: where its key light sits (azimuth / elevation, degrees, as the light rig counts them) and a level. */
export const ENV_INFO: Record<EnvPreset, { keyAz: number; keyEl: number; intensity: number }> = {
  // Key softbox / window at d = (-0.60, 0.56, 0.58): azimuth atan2(x, z) ≈ −46°, elevation ≈ 34°.
  'studio-soft': { keyAz: -46, keyEl: 34, intensity: 0.85 },
  'studio-strip': { keyAz: -115, keyEl: 13, intensity: 1.6 },
  daylight: { keyAz: -46, keyEl: 34, intensity: 0.7 },
  room: { keyAz: -46, keyEl: 34, intensity: 0.6 },
  // Procedural sets: each is laid out around the lighting preset it was made for, so at that
  // preset's own azimuth it needs no turn.
  stage: { keyAz: 40, keyEl: 42, intensity: 1 },
  backlit: { keyAz: 120, keyEl: 4, intensity: 1 },
  neon: { keyAz: -150, keyEl: 0, intensity: 1 },
  sunset: { keyAz: -105, keyEl: 4, intensity: 1 },
  blinds: { keyAz: -80, keyEl: 30, intensity: 1 },
  beauty: { keyAz: -35, keyEl: 55, intensity: 1 },
};

/** Which environment a lighting preset uses when the environment is left on "Auto". */
export function autoEnv(lighting: string): EnvPreset {
  switch (lighting) {
    case 'dramatic': case 'night': return 'studio-strip';
    case 'window': case 'golden-hour': case 'dappled': case 'caustics': case 'hard-sun': return 'daylight';
    case 'spotlight': return 'stage';
    case 'rim': return 'backlit';
    case 'neon': return 'neon';
    case 'sunset': return 'sunset';
    case 'noir': return 'blinds';
    case 'beauty': return 'beauty';
    default: return 'studio-soft';
  }
}

/* -------------------------------------------------------------------------- */
/* Procedural sets                                                             */
/* -------------------------------------------------------------------------- */

type RGB = [number, number, number];

/**
 * A flat light (softbox, strip, tube, window, lamp) seen from the product: centred at azimuth /
 * elevation (degrees), half-extents `w` × `h` on a plane at unit distance (tan of the half
 * angles), rolled about its axis. Radiance = colour × power, with soft edges, an optional hot
 * centre, round shape and horizontal slats (blinds).
 */
interface Emitter {
  az: number; el: number; w: number; h: number;
  color: RGB; power: number;
  roll?: number;
  /** Edge softness (fraction of the half-extent). */
  soft?: number;
  /** Extra radiance toward the centre (0 … 1). */
  hot?: number;
  round?: boolean;
  /** Number of slats across the height (venetian blinds) and their open fraction. */
  slats?: number;
  open?: number;
}

interface SetSpec {
  /** Radiance straight up, at the horizon and below it (the floor). */
  zenith: RGB; horizon: RGB; floor: RGB;
  /** Horizon glow toward an azimuth (sunsets): colour, strength, angular spread (deg) and height (deg). */
  glow?: { az: number; color: RGB; power: number; spread: number; height: number };
  emitters: Emitter[];
}

const W = (x: number): RGB => [x, x, x];

const SETS: Partial<Record<EnvPreset, SetSpec>> = {
  // A black stage: one hot round spot lamp up front-left with a little haze around it.
  stage: {
    zenith: [0.004, 0.004, 0.005], horizon: [0.006, 0.006, 0.007], floor: [0.012, 0.011, 0.01],
    emitters: [
      { az: 40, el: 42, w: 0.06, h: 0.06, round: true, color: [1, 0.96, 0.9], power: 60, soft: 0.3, hot: 0.6 },
      { az: 40, el: 42, w: 0.3, h: 0.3, round: true, color: [1, 0.95, 0.88], power: 0.3, soft: 1 },
      // A faint edge behind, so dark products keep their outline.
      { az: -150, el: 18, w: 0.04, h: 0.8, color: [0.9, 0.93, 1], power: 3, soft: 0.3 },
    ],
  },
  // Dark-field: two tall hard strips behind the product on either side, nothing in front.
  backlit: {
    zenith: [0.003, 0.003, 0.004], horizon: [0.004, 0.004, 0.005], floor: [0.006, 0.006, 0.006],
    emitters: [
      { az: 120, el: 4, w: 0.035, h: 0.5, color: [0.96, 0.98, 1], power: 55, soft: 0.15, hot: 0.2 },
      { az: -165, el: 4, w: 0.035, h: 0.5, color: [0.96, 0.98, 1], power: 55, soft: 0.15, hot: 0.2 },
      { az: 180, el: 48, w: 0.7, h: 0.04, color: W(1), power: 4, soft: 0.2 },
    ],
  },

  // Neon tubes in a dark violet room: magenta behind on the left, cyan to the right, thin accents.
  neon: {
    zenith: [0.006, 0.002, 0.012], horizon: [0.01, 0.004, 0.02], floor: [0.012, 0.005, 0.02],
    emitters: [
      { az: -150, el: 0, w: 0.04, h: 0.45, color: [1, 0.08, 0.6], power: 50, soft: 0.25, hot: 0.4 },
      { az: -150, el: 0, w: 0.2, h: 0.6, color: [1, 0.1, 0.6], power: 0.2, soft: 1 },
      { az: 100, el: 0, w: 0.04, h: 0.45, color: [0.05, 0.85, 1], power: 50, soft: 0.25, hot: 0.4 },
      { az: 100, el: 0, w: 0.2, h: 0.6, color: [0.05, 0.8, 1], power: 0.2, soft: 1 },
      // A magenta bar low in front-left and a cyan one high in front-right for highlights on the front.
      { az: -58, el: 4, w: 0.5, h: 0.018, color: [1, 0.12, 0.65], power: 9, soft: 0.3 },
      { az: 62, el: 52, w: 0.45, h: 0.018, color: [0.1, 0.85, 1], power: 7, soft: 0.3 },
      { az: 15, el: 20, w: 1.1, h: 0.7, color: [0.35, 0.2, 1], power: 0.03, soft: 1 },
    ],
  },

  // A clear evening sky: the sun on the horizon, an orange band, violet overhead, dusky ground.
  sunset: {
    zenith: [0.025, 0.03, 0.12], horizon: [0.14, 0.09, 0.24], floor: [0.02, 0.016, 0.03],
    glow: { az: -105, color: [1.4, 0.48, 0.12], power: 1.1, spread: 60, height: 12 },
    emitters: [
      { az: -105, el: 3.5, w: 0.04, h: 0.04, round: true, color: [1, 0.62, 0.28], power: 420, soft: 0.2 },
      { az: -105, el: 3.5, w: 0.22, h: 0.12, round: true, color: [1, 0.45, 0.15], power: 6, soft: 1 },
    ],
  },

  // Film noir: a cold window behind venetian blinds in a black room, a faint edge light behind.
  blinds: {
    zenith: [0.003, 0.003, 0.0035], horizon: [0.004, 0.004, 0.0045], floor: [0.006, 0.006, 0.007],
    emitters: [
      { az: -80, el: 30, w: 0.26, h: 0.32, color: [0.92, 0.95, 1], power: 30, soft: 0.04, slats: 8, open: 0.55 },
      { az: 140, el: 16, w: 0.03, h: 0.7, color: [0.92, 0.95, 1], power: 5, soft: 0.3 },
    ],
  },

  // Beauty: a big soft key above the lens, two crisp tall strips at the sides, a thin overhead
  // strip; the room is dark so glass keeps black edges between the highlights.
  beauty: {
    zenith: [0.02, 0.02, 0.021], horizon: [0.03, 0.03, 0.031], floor: [0.05, 0.05, 0.05],
    emitters: [
      { az: -35, el: 55, w: 0.5, h: 0.5, color: [1, 0.985, 0.965], power: 2.5, soft: 0.45, hot: 0.5 },
      { az: -104, el: 10, w: 0.03, h: 1.3, color: W(1), power: 14, soft: 0.08 },
      { az: 104, el: 10, w: 0.03, h: 1.3, color: W(1), power: 12, soft: 0.08 },
      { az: 158, el: 18, w: 0.04, h: 1.1, color: W(1), power: 6, soft: 0.1 },
      { az: 0, el: 74, w: 0.6, h: 0.04, color: W(1), power: 5, soft: 0.15 },
      { az: 40, el: 20, w: 0.6, h: 0.6, color: [0.97, 0.98, 1], power: 0.4, soft: 0.8 },
    ],
  },

};

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;

/** Radiance of a procedural set in a direction (x, y, z), into `out`. */
function radiance(spec: SetSpec, frames: { e: Emitter; c: number[]; r: number[]; u: number[] }[], x: number, y: number, z: number, out: number[]): void {
  // Sky and floor.
  const up = Math.max(0, y);
  const k = Math.pow(up, 0.55);
  let r = spec.horizon[0] + (spec.zenith[0] - spec.horizon[0]) * k;
  let g = spec.horizon[1] + (spec.zenith[1] - spec.horizon[1]) * k;
  let b = spec.horizon[2] + (spec.zenith[2] - spec.horizon[2]) * k;
  const below = smoothstep(0.02, -0.04, y);
  r += (spec.floor[0] - r) * below; g += (spec.floor[1] - g) * below; b += (spec.floor[2] - b) * below;
  if (spec.glow) {
    const gl = spec.glow;
    const az = Math.atan2(x, z) / RAD;
    let d = Math.abs(az - gl.az) % 360;
    if (d > 180) d = 360 - d;
    const el = Math.asin(Math.max(-1, Math.min(1, y))) / RAD;
    // Above the horizon the glow fades upward; below it a dimmer reflection (water, a polished floor).
    const fall = el >= 0 ? Math.exp(-el / gl.height) : 0.45 * Math.exp(el / (gl.height * 1.4));
    const f = Math.exp(-(d * d) / (2 * gl.spread * gl.spread)) * fall * gl.power;
    r += gl.color[0] * f; g += gl.color[1] * f; b += gl.color[2] * f;
  }
  for (const { e, c, r: rx, u } of frames) {
    const dot = x * c[0] + y * c[1] + z * c[2];
    if (dot <= 0.05) continue;
    let px = (x * rx[0] + y * rx[1] + z * rx[2]) / dot, py = (x * u[0] + y * u[1] + z * u[2]) / dot;
    if (e.roll) { const cs = Math.cos(e.roll * RAD), sn = Math.sin(e.roll * RAD); const t = px * cs - py * sn; py = px * sn + py * cs; px = t; }
    const ax = Math.abs(px) / e.w, ay = Math.abs(py) / e.h;
    const soft = Math.max(1e-3, e.soft ?? 0.1);
    let m: number;
    let rr: number;
    if (e.round) { rr = Math.hypot(ax, ay); m = 1 - smoothstep(1 - soft, 1, rr); }
    else { rr = Math.max(ax, ay); m = (1 - smoothstep(1 - soft, 1, ax)) * (1 - smoothstep(1 - soft, 1, ay)); }
    if (m <= 0) continue;
    if (e.hot) m *= 1 + e.hot * (1 - Math.min(1, rr * rr));
    if (e.slats) {
      // Slats across the height: light through the gaps, each edge a little soft.
      const v = ((py / e.h) * 0.5 + 0.5) * e.slats;
      const f = v - Math.floor(v);
      const open = e.open ?? 0.5;
      m *= smoothstep(0, 0.06, f) * (1 - smoothstep(open - 0.06, open, f));
    }
    const p = e.power * m;
    r += e.color[0] * p; g += e.color[1] * p; b += e.color[2] * p;
  }
  out[0] = r; out[1] = g; out[2] = b;
}

/** Paint a procedural set into an equirect (half float, rows top first like the HDR files). */
function paintSet(spec: SetSpec, width = 1024): DataTexture {
  const w = width, h = width / 2;
  const frames = spec.emitters.map((e) => {
    const a = e.az * RAD, el = e.el * RAD;
    const c = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)];
    const r = [Math.cos(a), 0, -Math.sin(a)];
    const u = [-Math.sin(el) * Math.sin(a), Math.cos(el), -Math.sin(el) * Math.cos(a)];
    return { e, c, r, u };
  });
  const data = new Uint16Array(w * h * 4);
  const px = [0, 0, 0];
  for (let j = 0; j < h; j++) {
    // Row 0 is the top (y = +1); three.js maps u = atan(z, x) / 2π + 0.5.
    const theta = (0.5 - (j + 0.5) / h) * Math.PI;
    const cy = Math.sin(theta), cr = Math.cos(theta);
    for (let i = 0; i < w; i++) {
      const phi = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
      radiance(spec, frames, Math.cos(phi) * cr, cy, Math.sin(phi) * cr, px);
      const o = 4 * (j * w + i);
      data[o] = DataUtils.toHalfFloat(px[0]);
      data[o + 1] = DataUtils.toHalfFloat(px[1]);
      data[o + 2] = DataUtils.toHalfFloat(px[2]);
      data[o + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const t = new DataTexture(data, w, h, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
}

/* -------------------------------------------------------------------------- */
/* Loading                                                                     */
/* -------------------------------------------------------------------------- */

const base = () => (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';

interface Cache { pmrem: PMREMGenerator; targets: Map<EnvPreset, Promise<WebGLRenderTarget | null>>; equirects: Map<EnvPreset, Texture> }
const caches = new WeakMap<WebGLRenderer, Cache>();

function cacheFor(r: WebGLRenderer): Cache {
  let c = caches.get(r);
  if (!c) { c = { pmrem: new PMREMGenerator(r), targets: new Map(), equirects: new Map() }; caches.set(r, c); }
  return c;
}

/** The prefiltered environment for a preset (null if the HDRI cannot be loaded: callers keep the room). */
export function loadEnvironment(renderer: WebGLRenderer, preset: EnvPreset): Promise<WebGLRenderTarget | null> {
  const c = cacheFor(renderer);
  let p = c.targets.get(preset);
  if (!p) {
    const set = SETS[preset];
    if (preset === 'room') {
      const room = new RoomEnvironment();
      const rt = c.pmrem.fromScene(room, 0.04);
      room.dispose();
      p = Promise.resolve(rt);
    } else if (set) {
      let rt: WebGLRenderTarget | null = null;
      try {
        const tex = paintSet(set);
        rt = c.pmrem.fromEquirectangular(tex);
        // Kept for the path tracer, which samples the equirect directly.
        c.equirects.set(preset, tex);
      } catch (e) { console.warn(`Environment ${preset} unavailable`, e); }
      p = Promise.resolve(rt);
    } else {
      p = new HDRLoader().loadAsync(`${base()}env/${preset}.hdr`).then((tex: Texture) => {
        tex.mapping = EquirectangularReflectionMapping;
        const rt = c.pmrem.fromEquirectangular(tex);
        // Kept for the path tracer, which samples the equirect directly.
        c.equirects.set(preset, tex);
        return rt;
      }).catch((e: unknown) => { console.warn(`Environment ${preset} unavailable`, e); return null; });
    }
    c.targets.set(preset, p);
  }
  return p;
}

/** The equirect HDR of an environment, for the path tracer ('room' has none: the soft studio stands in). */
export async function environmentEquirect(renderer: WebGLRenderer, preset: EnvPreset): Promise<Texture | null> {
  const p = preset === 'room' ? 'studio-soft' : preset;
  await loadEnvironment(renderer, p);
  return cacheFor(renderer).equirects.get(p) ?? null;
}

/**
 * The light an equirect environment casts on a surface facing up, per channel (linear, per unit of
 * environment intensity): a matte floor of albedo a under it shows a·E/π. From the texture's own
 * pixels; null for one without float data.
 */
export function floorIrradiance(tex: Texture): [number, number, number] | null {
  const img = tex.image as { data?: unknown; width?: number; height?: number } | undefined;
  const data = img?.data;
  const w = img?.width ?? 0, h = img?.height ?? 0;
  if (!w || !h || !(data instanceof Uint16Array || data instanceof Float32Array)) return null;
  const half = data instanceof Uint16Array;
  const ch = data.length >= w * h * 4 ? 4 : 3;
  const read = (i: number) => (half ? DataUtils.fromHalfFloat(data[i]) : data[i]);
  const e: [number, number, number] = [0, 0, 0];
  const sx = Math.max(1, Math.floor(w / 128)), sy = Math.max(1, Math.floor(h / 64));
  for (let y = 0; y < h; y += sy) {
    // Row 0 is the zenith when the texture is flipped on upload, the nadir otherwise.
    const v = (y + 0.5) / h, lat = (tex.flipY ? 0.5 - v : v - 0.5) * Math.PI;
    const up = Math.sin(lat);
    if (up <= 0) continue;
    const wt = up * Math.cos(lat) * (Math.PI / h) * sy * ((2 * Math.PI) / w) * sx;
    for (let x = 0; x < w; x += sx) {
      const i = (y * w + x) * ch;
      e[0] += read(i) * wt; e[1] += read(i + 1) * wt; e[2] += read(i + 2) * wt;
    }
  }
  return e;
}

/** Free a renderer's environments (when the scene is disposed). */
export async function disposeEnvironments(renderer: WebGLRenderer): Promise<void> {
  const c = caches.get(renderer);
  if (!c) return;
  caches.delete(renderer);
  for (const p of c.targets.values()) (await p)?.dispose();
  for (const t of c.equirects.values()) t.dispose();
  c.pmrem.dispose();
}
