/**
 * Lighting presets and the light rig: a shadow-casting key, a fill, a rim / back light and an
 * optional spot (gallery pools, a theatre spot, a gobo through venetian blinds), plus
 * environment (bounce) light and exposure.
 */
import { CanvasTexture, Color, DirectionalLight, SRGBColorSpace, SpotLight, Vector3, type Object3D, type Texture } from 'three';
import type { LightingOptions, LightingPreset } from './types';
import { context2d, createCanvas } from './texutil';
import { rng } from '../lib/random';

export type Gobo = 'blinds' | 'leaves' | 'caustics';

export interface ResolvedLighting {
  preset: LightingPreset;
  intensity: number;
  azimuth: number;
  elevation: number;
  warmth: number;
  exposure: number;
  shadowSoftness: number;
  ambient: number;
  /** Look-specific extras the preset carries (not user fields). */
  fill: number;
  rim: number;
  rimColor: string;
  spot: number;
  /** Multiplier on unlit backdrops (solid / gradient colours): night and dramatic darken the set. */
  backdrop: number;
  /** Key level (× the standard key; the spot looks keep only a trace of it for the cast shadow). */
  key?: number;
  /** Fixed key / fill colours (coloured gels); the warmth control still shifts the key. */
  keyColor?: string;
  fillColor?: string;
  /** Rim placement: azimuth offset from the key (default 180° = opposite) and elevation (default 35°). */
  rimAz?: number;
  rimEl?: number;
  /** The spot hangs where the key is (a theatre spot) rather than overhead (gallery pools). */
  spotAtKey?: boolean;
  /** Spot cone half-angle (rad), penumbra (0 hard … 1 soft), distance (× product span), colour, gobo. */
  spotAngle?: number;
  spotPenumbra?: number;
  spotDist?: number;
  spotColor?: string;
  gobo?: Gobo;
  /** How far the warmth control has been moved from the preset's own (shifts gelled colours). */
  warmthShift?: number;
}

type Look = Omit<ResolvedLighting, 'preset' | 'warmthShift'>;

const LOOKS: Record<LightingPreset, Look> = {
  // Large key at 3/4, gentle fill and rim: the neutral catalogue look.
  'studio': { intensity: 1, azimuth: -55, elevation: 50, warmth: 0.04, exposure: 1, shadowSoftness: 0.6, ambient: 1, fill: 0.32, rim: 0.55, rimColor: '#ffffff', spot: 0, backdrop: 1 },
  // Huge diffused source almost overhead: shadowless wrap-around light.
  'soft-box': { intensity: 1, azimuth: -25, elevation: 62, warmth: 0.04, exposure: 1.06, shadowSoftness: 1, ambient: 1.25, fill: 0.5, rim: 0.3, rimColor: '#ffffff', spot: 0, backdrop: 1 },
  // Cool daylight raking in from one side, little fill.
  'window': { intensity: 1.1, azimuth: -95, elevation: 24, warmth: -0.65, exposure: 1, shadowSoftness: 0.7, ambient: 0.65, fill: 0.12, rim: 0.2, rimColor: '#dfe8ff', spot: 0, backdrop: 0.97 },
  // Low, warm sun from the side-back: long shadows and a glowing edge.
  'golden-hour': { intensity: 1.15, azimuth: 70, elevation: 9, warmth: 1, exposure: 1.08, shadowSoftness: 0.35, ambient: 0.5, fill: 0.14, rim: 0.7, rimColor: '#ffb066', spot: 0, backdrop: 0.95 },
  // Hard key from the side, almost no fill, strong cool rim from behind.
  'dramatic': { intensity: 1.2, azimuth: -112, elevation: 32, warmth: 0.1, exposure: 0.92, shadowSoftness: 0.05, ambient: 0.18, fill: 0.03, rim: 1.7, rimColor: '#e6efff', spot: 0, backdrop: 0.55 },
  // Overhead copy-stand light.
  'top-down': { intensity: 1, azimuth: 0, elevation: 85, warmth: 0, exposure: 1, shadowSoftness: 0.5, ambient: 0.9, fill: 0.22, rim: 0, rimColor: '#ffffff', spot: 0, backdrop: 1 },
  // Bright, flat sky: weak key, lots of bounce, faint shadow.
  'overcast': { intensity: 0.65, azimuth: 10, elevation: 70, warmth: -0.22, exposure: 1.12, shadowSoftness: 1, ambient: 1.65, fill: 0.55, rim: 0.15, rimColor: '#eef3ff', spot: 0, backdrop: 0.98 },
  // Warm ceiling spots: a pool of light on the product, the room falling off around it.
  'gallery': { intensity: 1, azimuth: -18, elevation: 78, warmth: 0.38, exposure: 1, shadowSoftness: 0.3, ambient: 0.4, fill: 0.08, rim: 0.3, rimColor: '#fff2dd', spot: 1.4, backdrop: 0.8 },
  // Dark set: a warm lamp as key, a cold moonlit rim.
  'night': { intensity: 0.9, azimuth: 60, elevation: 22, warmth: 0.85, exposure: 0.85, shadowSoftness: 0.4, ambient: 0.1, fill: 0.02, rim: 1.3, rimColor: '#6f8dff', spot: 0, backdrop: 0.22 },
  // One hard theatre spot from high front-left: a pool of light, the set falling to black, a long crisp shadow.
  'spotlight': { intensity: 1, azimuth: 40, elevation: 42, warmth: 0.12, exposure: 1.05, shadowSoftness: 0.02, ambient: 0.12, fill: 0.01, rim: 0.2, rimColor: '#fff4e6', spot: 1.15, backdrop: 0.16, key: 0.05, rimEl: 16, spotAtKey: true, spotAngle: 0.3, spotPenumbra: 0.45, spotDist: 2.6 },
  // Backlit: hard sources behind on both sides draw a bright outline, the front stays dark.
  // A trace of front fill (a white card below the lens) keeps the label legible inside the silhouette.
  'rim': { intensity: 1, azimuth: 120, elevation: 6, warmth: -0.05, exposure: 1.08, shadowSoftness: 0.1, ambient: 0.5, fill: 0.11, rim: 1.8, rimColor: '#f2f6ff', spot: 0, backdrop: 0.18, rimAz: 75, rimEl: 6 },
  // Coloured gels: magenta from behind-left, cyan from behind-right, a violet wash in front.
  'neon': { intensity: 1.2, azimuth: -150, elevation: 5, warmth: 0, exposure: 1.1, shadowSoftness: 0.2, ambient: 0.3, fill: 0.04, rim: 2.6, rimColor: '#14d9ff', spot: 0, backdrop: 0.2, keyColor: '#ff1f9d', fillColor: '#6a4dff', rimAz: 250, rimEl: 3 },
  // The sun on the horizon: a deep orange key raking in low, a violet sky fill, a pink edge, very long shadows.
  'sunset': { intensity: 1.45, azimuth: -105, elevation: 6, warmth: 0, exposure: 1.02, shadowSoftness: 0.2, ambient: 0.36, fill: 0.22, rim: 0.5, rimColor: '#ff9ec0', spot: 1.1, backdrop: 0.5, key: 0.3, keyColor: '#ff9b45', fillColor: '#4a5cff', rimAz: 215, rimEl: 14, spotAtKey: true, spotAngle: 0.55, spotPenumbra: 1, spotDist: 3 },
  // Film noir: hard cold light through venetian blinds, stripes across product and wall, black shadows.
  // Low warm sun through foliage: the spot stands in for the sun with a leaf gobo, leaving dappled
  // light and leaf shadows over the product and the set; a trace of key keeps its cast shadow.
  'dappled': { intensity: 1.1, azimuth: -60, elevation: 34, warmth: 0.7, exposure: 1.05, shadowSoftness: 0.15, ambient: 0.32, fill: 0.06, rim: 0.3, rimColor: '#ffd9a8', spot: 1.7, backdrop: 0.95, key: 0.18, spotAtKey: true, spotAngle: 0.55, spotPenumbra: 0.4, spotDist: 3.2, spotColor: '#ffd49a', gobo: 'leaves' },
  // Hard midday sun low across the set: crisp, long shadows on a colour, as in editorial still life.
  'hard-sun': { intensity: 1.35, azimuth: -128, elevation: 24, warmth: 0.25, exposure: 1.02, shadowSoftness: 0, ambient: 0.42, fill: 0.04, rim: 0.25, rimColor: '#fff1dc', spot: 0, backdrop: 1 },
  // Sun through rippling water: a cool spot from above with a caustic gobo throws the bright
  // net of a pool's floor over the product and the set, dim between its lines.
  'caustics': { intensity: 1.05, azimuth: -40, elevation: 52, warmth: -0.35, exposure: 1.05, shadowSoftness: 0.12, ambient: 0.3, fill: 0.08, rim: 0.35, rimColor: '#d8f4ff', spot: 2.4, backdrop: 0.9, key: 0.14, spotAtKey: true, spotAngle: 0.6, spotPenumbra: 0.3, spotDist: 3.2, spotColor: '#e6fbff', gobo: 'caustics' },
  'noir': { intensity: 1.1, azimuth: -80, elevation: 30, warmth: -0.15, exposure: 1.06, shadowSoftness: 0, ambient: 0.08, fill: 0, rim: 0.4, rimColor: '#e9eef7', spot: 1.1, backdrop: 0.1, key: 0.04, rimEl: 14, spotAtKey: true, spotAngle: 0.42, spotPenumbra: 0.06, spotDist: 3, spotColor: '#e4ebf5', gobo: 'blinds' },
  // Beauty light for glass and perfume: a big soft key above the lens, crisp strip highlights, a clean rim.
  'beauty': { intensity: 0.95, azimuth: -35, elevation: 55, warmth: 0.02, exposure: 1, shadowSoftness: 1, ambient: 0.6, fill: 0.25, rim: 0.85, rimColor: '#ffffff', spot: 0, backdrop: 0.6 },
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A preset supplies every field; explicit fields override it. */
export function resolveLighting(o: LightingOptions): ResolvedLighting {
  const preset = o.preset && LOOKS[o.preset] ? o.preset : 'studio';
  const look = LOOKS[preset];
  const warmth = clamp(o.warmth ?? look.warmth, -1, 1);
  return {
    ...look,
    preset,
    intensity: clamp(o.intensity ?? look.intensity, 0, 3),
    azimuth: o.azimuth ?? look.azimuth,
    elevation: clamp(o.elevation ?? look.elevation, 5, 85),
    warmth,
    warmthShift: warmth - look.warmth,
    exposure: clamp(o.exposure ?? look.exposure, 0.3, 3),
    shadowSoftness: clamp(o.shadowSoftness ?? look.shadowSoftness, 0, 1),
    ambient: clamp(o.ambient ?? look.ambient, 0, 2),
  };
}

const COOL = new Color('#c9dcff');
const NEUTRAL = new Color('#fff5ea');
const WARM = new Color('#ffbe7a');

/** Light colour for a warmth in −1 … +1 (in linear working space). */
export function warmthColor(w: number): Color {
  const c = NEUTRAL.clone();
  return w >= 0 ? c.lerp(WARM, clamp(w, 0, 1)) : c.lerp(COOL, clamp(-w, 0, 1));
}

/** A gel colour, shifted as the warmth control moves away from the preset's own warmth. */
function gel(hex: string, shift: number): Color {
  const c = new Color(hex);
  if (Math.abs(shift) < 1e-3) return c;
  const t = warmthColor(shift), n = warmthColor(0);
  return new Color(c.r * (t.r / n.r), c.g * (t.g / n.g), c.b * (t.b / n.b));
}

/** Unit vector toward a light at azimuth/elevation degrees (0° = +z/front, 90° = +x/right). */
export function lightDirection(azimuthDeg: number, elevationDeg: number): Vector3 {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

let blindsTexture: Texture | null = null;

/**
 * Venetian blinds as a spot light gobo: a window of horizontal slats with a soft edge to each
 * (the slats are out of focus at the throw), a cross bar, and a dark surround. Shared by every rig.
 */
function blinds(): Texture {
  if (blindsTexture) return blindsTexture;
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = context2d(c);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  const x0 = S * 0.16, x1 = S * 0.84, y0 = S * 0.14, y1 = S * 0.86;
  const slats = 8;
  const pitch = (y1 - y0) / slats;
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = '#fff';
  for (let i = 0; i < slats; i++) ctx.fillRect(x0, y0 + i * pitch + pitch * 0.42, x1 - x0, pitch * 0.58);
  // The window's cross bar.
  ctx.fillStyle = '#000';
  ctx.fillRect(S * 0.495, y0 - 4, S * 0.03, y1 - y0 + 8);
  ctx.filter = 'none';
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  blindsTexture = t;
  return t;
}

let leavesTexture: Texture | null = null;

/**
 * Foliage as a spot light gobo: sunlight with out-of-focus leaf shadows
 * (sprays of leaves over the whole throw, with open sun between).
 */
function leaves(): Texture {
  if (leavesTexture) return leavesTexture;
  const S = 512;
  const c = createCanvas(S, S);
  const ctx = context2d(c);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, S, S);
  const r = rng(4021);
  ctx.filter = 'blur(5px)';
  ctx.fillStyle = '#000';
  const leaf = (x: number, y: number, len: number, a: number) => {
    const w = len * (0.32 + 0.12 * r());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.quadraticCurveTo(0, -w, len / 2, 0);
    ctx.quadraticCurveTo(0, w, -len / 2, 0);
    ctx.fill();
    ctx.restore();
  };
  // Sprays of leaves: each a few leaves fanning from a twig, spread over the whole throw.
  for (let i = 0; i < 26; i++) {
    const x = S * r(), y = S * r(), dir = r() * Math.PI * 2;
    for (let k = 0; k < 5; k++) {
      const a = dir + (k - 2) * 0.5 + (r() - 0.5) * 0.3, len = S * (0.06 + 0.05 * r());
      leaf(x + Math.cos(a) * len * 0.55, y + Math.sin(a) * len * 0.55, len, a);
    }
  }
  ctx.filter = 'none';
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  leavesTexture = t;
  return t;
}

let causticsTexture: Texture | null = null;

/**
 * Water caustics as a spot light gobo: the bright, wavering net that sun through a rippled
 * surface draws on a pool's floor. Two warped cell patterns, their borders lit (a finer, fainter
 * net inside the large one), dim but not dark between the lines.
 */
function caustics(): Texture {
  if (causticsTexture) return causticsTexture;
  const S = 512;
  const r = rng(7313);
  const net = (n: number) => {
    // One jittered point per cell of an n × n grid: each pixel finds its nearest two.
    const pts = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.15 + 0.7 * r()) / n, (Math.floor(i / n) + 0.15 + 0.7 * r()) / n]);
    return (x: number, y: number): number => {
      const cx = Math.floor(x * n), cy = Math.floor(y * n);
      let d1 = 9, d2 = 9;
      for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const p = pts[j * n + i], d = Math.hypot(p[0] - x, p[1] - y);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      return (d2 - d1) * n;
    };
  };
  const big = net(11), fine = net(23);
  const c = createCanvas(S, S);
  const ctx = context2d(c);
  const img = ctx.createImageData(S, S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S, v = py / S;
    // The ripples bend the net: a slow wobble of the coordinates before the cells are found.
    const wu = u + 0.018 * Math.sin(v * 23 + 1.3) + 0.01 * Math.sin((u + v) * 41);
    const wv = v + 0.018 * Math.sin(u * 19 + 0.4) + 0.01 * Math.sin((u - v) * 37);
    const a = Math.exp(-Math.pow(big(wu, wv) / 0.07, 2)), b = Math.exp(-Math.pow(fine(wu, wv) / 0.08, 2));
    const val = Math.min(1, 0.2 + 0.8 * a + 0.32 * b);
    const k = (py * S + px) * 4, g = Math.round(255 * val);
    img.data[k] = g; img.data[k + 1] = g; img.data[k + 2] = g; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Soften the lines a touch, as light through water never draws a hard edge.
  const out = createCanvas(S, S);
  const octx = context2d(out);
  octx.filter = 'blur(1.5px)';
  octx.drawImage(c as CanvasImageSource, 0, 0);
  const t = new CanvasTexture(out);
  t.colorSpace = SRGBColorSpace;
  causticsTexture = t;
  return t;
}

function goboTexture(g: Gobo): Texture {
  return g === 'blinds' ? blinds() : g === 'leaves' ? leaves() : caustics();
}

const cards = new Map<Gobo, Texture>();

/**
 * A gobo as a flag for the path tracer, which has no projected spot textures: the pattern
 * inverted for an alpha map, so the card is solid where the gobo blocks the light.
 */
export function goboCard(g: Gobo): Texture {
  const hit = cards.get(g);
  if (hit) return hit;
  const src = goboTexture(g).image as HTMLCanvasElement;
  const c = createCanvas(src.width, src.height);
  const ctx = context2d(c);
  ctx.filter = 'invert(1)';
  ctx.drawImage(src, 0, 0);
  const t = new CanvasTexture(c);
  cards.set(g, t);
  return t;
}

export class LightRig {
  readonly key = new DirectionalLight(0xffffff, 2.6);
  readonly fill = new DirectionalLight(0xffffff, 0.4);
  readonly rim = new DirectionalLight(0xffffff, 0.8);
  readonly spot = new SpotLight(0xffffff, 0, 0, 0.42, 0.75, 0);

  constructor() {
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0003;
    this.key.shadow.blurSamples = 24;
    this.spot.castShadow = false;
  }

  /**
   * Roughly how much light from the rig falls on a surface facing `n` (world space): each lamp's
   * intensity, its colour's brightness and the cosine to it. The spot has no fall-off, so it counts
   * like the others (the product sits in its pool).
   */
  irradiance(n: Vector3): number {
    let e = 0;
    for (const l of [this.key, this.fill, this.rim, this.spot]) {
      if (!l.visible || l.intensity <= 0) continue;
      const d = l.position.clone().sub(l.target.position).normalize();
      e += l.intensity * ((l.color.r + l.color.g + l.color.b) / 3) * Math.max(0, d.dot(n));
    }
    return e;
  }

  get objects(): Object3D[] {
    return [this.key, this.key.target, this.fill, this.fill.target, this.rim, this.rim.target, this.spot, this.spot.target];
  }

  /**
   * Place and colour the lights around `center` for a product of size `span` (scene units).
   * `mirror` flips azimuths for a mirrored set-up.
   */
  apply(l: ResolvedLighting, center: Vector3, span: number, mirror: boolean, shadows: boolean): void {
    const dist = span * 3;
    const sign = mirror ? -1 : 1;
    const place = (light: DirectionalLight | SpotLight, az: number, el: number, d = dist) => {
      light.position.copy(center).addScaledVector(lightDirection(sign * az, el), d);
      light.target.position.copy(center);
      light.target.updateMatrixWorld();
    };
    const shift = l.warmthShift ?? 0;
    const keyColor = l.keyColor ? gel(l.keyColor, shift) : warmthColor(l.warmth);
    const i = l.intensity;
    this.key.color.copy(keyColor);
    this.key.intensity = 2.6 * i * (l.key ?? 1);
    place(this.key, l.azimuth, l.elevation);
    // Fill from the other side, low, a touch cooler / warmer than the key.
    this.fill.color.copy(l.fillColor ? gel(l.fillColor, shift * 0.5) : warmthColor(-0.4 * l.warmth));
    this.fill.intensity = 2.6 * i * l.fill;
    place(this.fill, l.azimuth + 140, Math.min(35, l.elevation * 0.6 + 8));
    // Rim / back light, opposite the key unless the look places it.
    this.rim.color.set(l.rimColor);
    this.rim.intensity = 1.6 * i * l.rim;
    place(this.rim, l.azimuth + (l.rimAz ?? 180), l.rimEl ?? 35);
    // Spot: an overhead pool (gallery), or a theatre spot standing in for the key.
    this.spot.color.copy(l.spotColor ? gel(l.spotColor, shift) : keyColor);
    this.spot.intensity = l.spot > 0 ? 4 * i * l.spot : 0;
    this.spot.visible = l.spot > 0;
    this.spot.angle = l.spotAngle ?? 0.42;
    this.spot.penumbra = l.spotPenumbra ?? 0.75;
    this.spot.distance = 0;
    this.spot.map = l.gobo ? goboTexture(l.gobo) : null;
    if (l.spotAtKey) place(this.spot, l.azimuth, l.elevation, span * (l.spotDist ?? 2.4));
    else place(this.spot, l.azimuth * 0.3, 82, span * (l.spotDist ?? 2.4));
    this.spot.shadow.camera.near = span * 0.2;
    this.spot.shadow.camera.far = span * 12;

    this.key.castShadow = shadows;
    // Softness → VSM blur: from a crisp ~1 mm penumbra to a broad ~2 cm one.
    const reach = this.key.shadow.camera.right;
    const texel = (2 * reach) / this.key.shadow.mapSize.x;
    const penumbra = 0.08 + 1.9 * l.shadowSoftness;
    this.key.shadow.radius = clamp(penumbra / Math.max(1e-6, texel), 1, 30);
  }
}
