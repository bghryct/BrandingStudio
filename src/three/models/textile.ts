/**
 * Textiles: tote bag, t-shirt, hoodie and cap. Each garment side is a canvas the size of the
 * panel with its prints placed where the dieline's print areas sit, composed for the print
 * method (screen ink on top, DTG soaked into the fibres, raised embroidery), and draped on an
 * inflated silhouette (an SDF of the garment outline) with a woven / knitted micro-relief.
 */
import {
  Box3, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, BackSide, FrontSide, SRGBColorSpace, ExtrudeGeometry, Group, MeshBasicMaterial, MeshPhysicalMaterial, Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3, type Texture,
} from 'three';
import { toteGeometry, garmentShape, garmentPrints, sleeveFrame, fabricColor, capPrints, type Garment } from '../../products/apparel';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import type { P2 } from '../../products/types';
import { fbm } from '../../lib/random';
import { luminance, mix } from '../../lib/color';
import { grid, printMaterial } from '../build';
import { compose, applyComposite, installDetailBump, detailUniforms, dataTexture, type DetailKind } from '../finishing';
import { createCanvas, context2d } from '../texutil';
import { Bag, type ModelInput, type ProductModel } from './common';
import { assetMeshes, tiledNormal, type DetailMap } from '../assets';
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Vector2, type Mesh, type WebGLProgramParametersWithUniforms } from 'three';
import type { FinishKey, SurfaceTexture, SurfaceTextures } from '../types';

type Method = 'screen' | 'dtg' | 'embroidery';

interface Placement { id: string; x: number; y: number; w: number; h: number; /** Optional frame: x axis, y axis (unit vectors), centre — for rotated sleeve prints. */ frame?: { vx: P2; vy: P2; c: P2 } }

/** Draw the prints into a panel-sized art canvas and finish masks (panel units = mm, k px per mm). */
function panelArt(tex: SurfaceTextures, places: Placement[], W: number, H: number, x0: number, y0: number, k: number, mirror = false) {
  const art = createCanvas(W * k, H * k);
  const masks: Partial<Record<FinishKey, HTMLCanvasElement>> = {};
  const draw = (ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, p: Placement, box: SurfaceTexture['box']) => {
    ctx.save();
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.translate(-x0, -y0);
    // Back prints are laid out as seen from behind: mirror them into front-view coordinates.
    if (mirror) ctx.scale(-1, 1);
    if (p.frame) {
      const { vx, vy, c } = p.frame;
      ctx.transform(vx.x, vx.y, vy.x, vy.y, c.x, c.y);
      ctx.translate(-p.w / 2, -p.h / 2);
    } else ctx.translate(p.x, p.y);
    // Surface pt → mm; the texture covers the surface's bleed box.
    const u = mm(1);
    ctx.drawImage(src, box.x / u, box.y / u, box.w / u, box.h / u);
    ctx.restore();
  };
  const actx = context2d(art);
  for (const p of places) {
    const t = tex[p.id];
    if (!t) continue;
    draw(actx, t.art, p, t.box);
    for (const [key, m] of Object.entries(t.masks) as [FinishKey, HTMLCanvasElement][]) {
      if (!masks[key]) masks[key] = createCanvas(W * k, H * k);
      draw(context2d(masks[key]!), m, p, t.box);
    }
  }
  return { art, masks };
}

function fabricMaterial(color: string, sheen: number): MeshPhysicalMaterial {
  const m = printMaterial({ side: FrontSide, sheen, sheenColor: mix(color, '#ffffff', 0.5), bumpScale: 1.2 });
  // Cloth is a single opaque sheet. Under VSM a front-sided material casts from its front faces
  // only, so light that came in through a neck, a cuff or a bag's mouth met the inside of the far
  // wall (a back face), went through it and left a bright hole in the floor shadow.
  m.shadowSide = DoubleSide;
  return m;
}

function detail(bag: Bag, mat: MeshPhysicalMaterial, kind: DetailKind, rx: number, ry: number, scale: number, anisotropy: number, key: string) {
  const owned: Texture[] = [];
  installDetailBump(mat, detailUniforms(kind, rx, ry, scale, anisotropy, owned), key);
  owned.forEach((t) => bag.texture(t));
}

/** Woven / knitted relief from a Blender-baked tileable normal map, `tile` mm per repeat over a W × H mm UV square. */
function weaveNormal(bag: Bag, mat: MeshPhysicalMaterial, map: DetailMap, Wmm: number, Hmm: number, tile: number, strength: number) {
  const t = bag.texture(tiledNormal(map, Wmm / tile, Hmm / tile));
  mat.normalMap = t;
  mat.normalScale = new Vector2(strength, strength);
  // three.js takes a normal map instead of a bump map, never both, so the print's relief (raised
  // embroidery thread, the body of a screen-print ink) vanished on woven and knitted fabric and
  // embroidery looked printed. The print's bump is laid over the weave instead.
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if defined( USE_BUMPMAP ) && defined( USE_NORMALMAP_TANGENTSPACE )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`);
  };
  mat.customProgramCacheKey = () => 'brs-weave-bump';
  mat.needsUpdate = true;
}

/**
 * The cloth-simulated asset's layers (tools/blender/cloth.py), re-mapped for this size: positions
 * in mm scaled by (kx, ky) and converted to pt; UVs, which hold the rest pattern position in the
 * size-M panel box, mapped into this size's panel box (y flipped for the canvas textures).
 */
function clothLayers(asset: 'tee' | 'hoodie' | 'tote', box: { X0: number; Y0: number; W: number; H: number }, to: { x0: number; y0: number; W: number; H: number }, kx: number, ky: number): { front: BufferGeometry; back: BufferGeometry; hood: BufferGeometry | null; cords: BufferGeometry | null } | null {
  const meshes = assetMeshes(asset, 'garment');
  const find = (name: string) => meshes.find((m) => (Array.isArray(m.material) ? m.material[0] : m.material).name === name);
  const f = find('front'), b = find('back');
  if (!f || !b) return null;
  // The hoodie's hood (sewn round the neckline and draped) and its drawcords, when present.
  const hood = assetMeshes(asset, 'hood')[0] ?? null, cords = assetMeshes(asset, 'cords')[0] ?? null;
  const remap = (m: Mesh) => {
    const g = m.geometry.clone();
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
    const kz = (kx + ky) / 2;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, mm(pos.getX(i) * kx), mm(pos.getY(i) * ky), mm(pos.getZ(i) * kz));
    for (let i = 0; i < uv.count; i++) {
      const gx = (box.X0 + uv.getX(i) * box.W) * kx, gy = (box.Y0 + uv.getY(i) * box.H) * ky;
      uv.setXY(i, (gx - to.x0) / to.W, 1 - (gy - to.y0) / to.H);
    }
    g.computeVertexNormals();
    return g;
  };
  return { front: remap(f), back: remap(b), hood: hood ? remap(hood) : null, cords: cords ? remap(cords) : null };
}

/**
 * The garment's open edges (hem, cuffs, neckline) as closed loops of points: edges that bound one
 * triangle in all the layers together. The layers are separate meshes sewn along shared
 * positions, so a seam is a boundary edge of two layers and is left out.
 */
function openEdgeLoops(geos: BufferGeometry[]): Vector3[][] {
  const q = (v: number) => Math.round(v * 100);
  const key = (x: number, y: number, z: number) => `${q(x)},${q(y)},${q(z)}`;
  const pos = new Map<string, Vector3>();
  const count = new Map<string, number>();
  const ekey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const g of geos) {
    const p = g.getAttribute('position');
    const idx = g.getIndex();
    const n = idx ? idx.count : p.count;
    const at = (i: number) => (idx ? idx.getX(i) : i);
    const local = new Map<string, number>();
    for (let t = 0; t < n; t += 3) {
      const ks = [at(t), at(t + 1), at(t + 2)].map((i) => {
        const k = key(p.getX(i), p.getY(i), p.getZ(i));
        if (!pos.has(k)) pos.set(k, new Vector3(p.getX(i), p.getY(i), p.getZ(i)));
        return k;
      });
      for (const [a, b] of [[ks[0], ks[1]], [ks[1], ks[2]], [ks[2], ks[0]]]) {
        if (a === b) continue;
        const e = ekey(a, b);
        local.set(e, (local.get(e) ?? 0) + 1);
      }
    }
    // Per layer, an edge with one triangle is its boundary (an opening or a seam).
    for (const [e, c] of local) if (c === 1) count.set(e, (count.get(e) ?? 0) + 1);
  }
  // Seams bound both layers; openings bound one.
  const adj = new Map<string, string[]>();
  for (const [e, c] of count) {
    if (c !== 1) continue;
    const [a, b] = e.split('|');
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  }
  const loops: Vector3[][] = [];
  const seen = new Set<string>();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: string[] = [start];
    seen.add(start);
    let prev = '', cur = start;
    for (;;) {
      const next = (adj.get(cur) ?? []).find((x) => x !== prev && !seen.has(x));
      if (!next) break;
      loop.push(next); seen.add(next); prev = cur; cur = next;
    }
    if (loop.length >= 8) loops.push(loop.map((k) => pos.get(k)!));
  }
  return loops;
}

/**
 * A rolled, stitched edge along an opening: a slim tube following the loop, so cuffs, the hem and
 * the neckline read as hemmed fabric with a little thickness instead of a paper-thin cut.
 */
function edgeBinding(loop: Vector3[], radius: number): BufferGeometry {
  // Resample evenly (the boundary is the cloth's ~8 mm triangle edges) before the spline.
  let len = 0;
  for (let i = 0; i < loop.length; i++) len += loop[i].distanceTo(loop[(i + 1) % loop.length]);
  const curve = new CatmullRomCurve3(loop, true, 'centripetal');
  const segs = Math.max(24, Math.min(600, Math.round(len / mm(2.5))));
  return new TubeGeometry(curve, segs, radius, 8, true);
}

/**
 * A ghost-mannequin garment is an open tube: the key light and the contact shadow fall straight
 * through its hem and leave a bright hole in the floor shadow. A cap across the hem that only casts
 * shadows (it draws nothing, and the path tracer skips it) closes the shadow like a body would.
 */
function hemShadowCap(res: Bag, parent: Group, geos: BufferGeometry[], floorY: number): void {
  const pts: [number, number][] = [];
  for (const g of geos) {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < floorY + mm(30)) pts.push([pos.getX(i), pos.getZ(i)]);
  }
  if (pts.length < 3) return;
  // Convex hull (monotone chain) of the hem in plan.
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
    h.pop();
    return h;
  };
  const hull = [...half(pts), ...half([...pts].reverse())];
  if (hull.length < 3) return;
  // Slightly inside the hem so its edge never peeks out of the shadow.
  const cx = hull.reduce((t, p) => t + p[0], 0) / hull.length, cz = hull.reduce((t, p) => t + p[1], 0) / hull.length;
  const shape = new Shape(hull.map(([x, z]) => new Vector2(cx + (x - cx) * 0.94, cz + (z - cz) * 0.94)));
  const geo = new ShapeGeometry(shape).rotateX(Math.PI / 2);
  const mat = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide });
  const cap = res.mesh(geo, mat, parent);
  cap.position.y = floorY + mm(20);
  cap.castShadow = true;
  cap.receiveShadow = false;
  cap.userData.shadowOnly = true;
}

/**
 * What a real tee or hoodie shows of its making, drawn onto each panel in front-view pattern mm
 * (the cloth's UVs are the rest pattern, for both layers): set-in sleeve seams round the armholes,
 * hems and cuffs coverstitched in two rows, a ribbed crew-neck band (tee), ribbed cuffs and
 * waistband (hoodie). Without them the sleeves flowed out of the body like one moulded piece.
 * (The fabric's weave is a normal map, which three.js lets override a bump map, so the relief is
 * painted: a groove, its shadow and the light catching the edge beside it.)
 */
function tailoring(ctx: CanvasRenderingContext2D, gs: Garment, fabric: string, side: 'front' | 'back'): void {
  const deep = luminance(fabric) < 0.05;
  const dark = mix(fabric, '#000000', deep ? 0.55 : 0.26), light = mix(fabric, '#ffffff', deep ? 0.18 : 0.4);
  const stroke = (pts: P2[], color: string, width: number, alpha: number, dash: number[] = []) => {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
    ctx.restore();
  };
  // A polyline moved sideways by d (to its left, walking it in the canvas's y-down frame).
  const shift = (pts: P2[], d: number): P2[] => pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    return { x: q.x + (dy / L) * d, y: q.y - (dx / L) * d };
  });
  // A sewn seam: the groove, a soft shadow on one side and the fabric rolling into light on the other.
  const seam = (pts: P2[], shadowSide: 1 | -1) => {
    stroke(shift(pts, 2.2 * shadowSide), dark, 4.2, 0.11);
    stroke(pts, dark, 1.1, 0.5);
    stroke(shift(pts, -1.4 * shadowSide), light, 1.0, 0.32);
  };
  // Coverstitch: two rows of short stitches.
  const stitches = (pts: P2[], at: number[]) => { for (const d of at) stroke(shift(pts, d), dark, 0.55, 0.55, [2.3, 1.1]); };
  const line = (a: P2, b: P2, n = 2): P2[] => Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / (n - 1), y: a.y + ((b.y - a.y) * i) / (n - 1) }));
  const [sh, outer, inner, under] = gs.sleevePoly;
  for (const m of [1, -1]) {
    const S = { x: m * sh.x, y: sh.y }, U = { x: m * under.x, y: under.y }, O = { x: m * outer.x, y: outer.y }, I = { x: m * inner.x, y: inner.y };
    // Set-in sleeve: the armhole seam bows in towards the body between shoulder point and underarm.
    const c = { x: (S.x + U.x) / 2 - m * 13, y: (S.y + U.y) / 2 };
    const arm = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { x: (1 - t) ** 2 * S.x + 2 * t * (1 - t) * c.x + t * t * U.x, y: (1 - t) ** 2 * S.y + 2 * t * (1 - t) * c.y + t * t * U.y }; });
    // shift() moves a path to its left as drawn (y down): walking down the right armhole that is the
    // sleeve, so the shadow side (the body) is -1 there and +1 on the left armhole.
    seam(arm, m === 1 ? -1 : 1);
    // The cuff, walked from its outer to its inner corner: the sleeve lies to the right of it on the
    // right sleeve, to the left on the left one.
    const cuff = line(O, I);
    const into: 1 | -1 = m === 1 ? -1 : 1;
    if (gs.rib) {
      // Ribbed cuff, 60 mm: wales along the sleeve, the seam where it joins.
      const band = 60, len = Math.hypot(I.x - O.x, I.y - O.y);
      const top = shift(cuff, band * into);
      const up = { x: top[0].x - O.x, y: top[0].y - O.y };
      for (let t = 1.8; t < len; t += 1.8) {
        const p = { x: O.x + ((I.x - O.x) * t) / len, y: O.y + ((I.y - O.y) * t) / len };
        stroke([p, { x: p.x + up.x, y: p.y + up.y }], dark, 0.5, 0.1);
      }
      seam(top, into === 1 ? -1 : 1);
    } else {
      stitches(cuff, [14 * into, 20 * into]);
    }
  }
  const L = gs.length, W = gs.chest + 20;
  if (gs.rib) {
    // Ribbed waistband: vertical wales and the seam above them.
    for (let x = -W; x <= W; x += 1.8) stroke([{ x, y: L - gs.rib + 2 }, { x, y: L + 6 }], dark, 0.5, 0.1);
    // Lit from above: the groove's upper wall is in shadow.
    seam(line({ x: -W, y: L - gs.rib }, { x: W, y: L - gs.rib }), 1);
  } else {
    stitches(line({ x: -W, y: L }, { x: W, y: L }), [15, 21]);
  }
  if (gs.kind === 'tee') {
    // Crew neck: an 18 mm rib band round the neckline (deep at the front, shallow at the back).
    const rx = gs.neckW, ry = side === 'front' ? gs.neckFront : gs.neckBack, band = 18;
    const at = (a: number, d: number) => {
      const p = { x: -rx * Math.cos(a), y: ry * Math.sin(a) };
      const nx = p.x / (rx * rx), ny = p.y / (ry * ry), l = Math.hypot(nx, ny) || 1;
      return { x: p.x + (nx / l) * d, y: p.y + (ny / l) * d };
    };
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps;
      stroke([at(a, 0.5), at(a, band - 1)], dark, 0.45, 0.11);
    }
    const edge = Array.from({ length: 81 }, (_, i) => at((Math.PI * i) / 80, band));
    // The band's seam, walked from the left shoulder round to the right: the body lies outside it.
    seam(edge, 1);
  }
}

/** Panel box of the size-M patterns the cloth assets were simulated from (tools/blender/data/*.uvbox.json). */
const CLOTH_BOX = {
  tee: { X0: -409.3498597120673, Y0: -6, W: 818.6997194241346, H: 746 },
  hoodie: { X0: -497.5419858454801, Y0: -241, W: 995.0839716909602, H: 941 },
  tote: { X0: -190, Y0: 0, W: 380, H: 420 },
};

/** Art density of the incoming textures, px per mm (the panel canvas follows it, within a budget). */
function artDensity(tex: SurfaceTextures, ids: string[]): number {
  let k = 0;
  for (const id of ids) { const t = tex[id]; if (t) k = Math.max(k, t.art.width / (t.box.w / mm(1))); }
  return k;
}

/* -------------------------------------------------------------------------- */
/* Signed distance to a polygon (mm)                                           */
/* -------------------------------------------------------------------------- */

function inside(poly: P2[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function edgeDist(poly: P2[], x: number, y: number): number {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
  }
  return d;
}

function maskCanvas(polys: P2[][], x0: number, y0: number, W: number, H: number, k: number, holes: P2[][] = []) {
  const c = createCanvas(W * k, H * k);
  const ctx = context2d(c);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  ctx.fillStyle = '#fff';
  for (const p of polys) { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#000';
  for (const p of holes) { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); }
  return c;
}

/* -------------------------------------------------------------------------- */
/* Tote bag                                                                     */
/* -------------------------------------------------------------------------- */

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * A strap under load: straight from one end up to a round bar (centre `c`, radius `r`, its axis
 * along z), over the top of it and straight down to the other end, in the XY plane.
 */
function strapPath(a: Vector2, b: Vector2, c: Vector2, r: number): Vector2[] {
  // Where a line from a point outside the circle touches it, on the upper side.
  const touch = (p: Vector2) => {
    const d = p.clone().sub(c), len = d.length();
    const phi = Math.atan2(d.y, d.x), off = Math.acos(Math.min(1, r / len));
    const t1 = phi + off, t2 = phi - off;
    return Math.sin(t1) > Math.sin(t2) ? t1 : t2;
  };
  const ta = touch(a), tb = touch(b);
  const at = (th: number) => new Vector2(c.x + Math.cos(th) * r, c.y + Math.sin(th) * r);
  const out: Vector2[] = [];
  const N = 36, M = 18;
  for (let i = 0; i < N; i++) out.push(a.clone().lerp(at(ta), i / N));
  // Over the top, from the left touch point (angle > π/2) round to the right one (angle < π/2).
  const ta2 = ta < 0 ? ta + Math.PI * 2 : ta, tb2 = tb > ta2 ? tb - Math.PI * 2 : tb;
  for (let i = 0; i <= M; i++) out.push(at(ta2 + ((tb2 - ta2) * i) / M));
  for (let i = 1; i <= N; i++) out.push(at(tb).lerp(b, i / N));
  return out;
}

/**
 * A flat strap along `path` (XY, z from `zAt(t)`), `hw` half wide and `ht` half thick. Its width
 * lies across the path in the XY plane at the ends (flat against the bag) and turns to run along
 * z where it rests over the bar (t = ½). UVs: u across, v along.
 */
function strapRibbon(path: Vector2[], zAt: (t: number) => number, hw: number, ht: number): BufferGeometry {
  const n = path.length;
  const P = path.map((p, i) => new Vector3(p.x, p.y, zAt(i / (n - 1))));
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const Z = new Vector3(0, 0, 1);
  const frames = P.map((p, i) => {
    const T = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const N = new Vector3(-T.y, T.x, 0).normalize();
    const k = smooth(Math.max(0, 1 - Math.abs(i / (n - 1) - 0.5) / 0.22));
    const W = N.clone().multiplyScalar(Math.cos((k * Math.PI) / 2)).addScaledVector(Z, Math.sin((k * Math.PI) / 2)).normalize();
    const Th = new Vector3().crossVectors(T, W).normalize();
    return { p, W, Th };
  });
  // Four faces round the section, each its own strip (crisp edges).
  for (const [sw, st, nW, nT] of [[1, 1, 0, 1], [-1, -1, 0, -1], [1, -1, 1, 0], [-1, 1, -1, 0]] as const) {
    const start = pos.length / 3;
    frames.forEach((f, i) => {
      const e = (s1: number, s2: number) => f.p.clone().addScaledVector(f.W, s1 * hw).addScaledVector(f.Th, s2 * ht);
      const nrm = f.W.clone().multiplyScalar(nW).addScaledVector(f.Th, nT).normalize();
      const [a, b] = nT !== 0 ? [e(-1, st), e(1, st)] : [e(sw, -1), e(sw, 1)];
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      nor.push(nrm.x, nrm.y, nrm.z, nrm.x, nrm.y, nrm.z);
      uv.push(0, i / (n - 1), 1, i / (n - 1));
    });
    for (let i = 0; i < n - 1; i++) {
      const v = start + i * 2;
      if (sw * st > 0) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      else idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

export function buildTote(input: ModelInput): ProductModel {
  const o = input.options;
  const g = toteGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const fabric = fabricColor(o);
  const weave = str(o, 'weave', 'cotton');
  const method = str(o, 'method', 'screen') as Method;
  const Wm = g.W / mm(1), Hm = g.H / mm(1);
  const fs = input.dieline.surfaces.find((s) => s.id === 'front')!;
  const pw = fs.w / mm(1), ph = fs.h / mm(1);
  const top = Math.min(60, Hm - ph - 20);
  const px = (Wm - pw) / 2;
  const depth = g.G > 0 ? g.G / 2 : mm(16);
  const drape = (u: number, v: number) => depth * Math.pow(Math.sin(Math.PI * u), 0.6) * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * v)), 0.75)
    + mm(3.5) * Math.sin(u * Math.PI * 4 + fbm(u * 3, v * 2, 2, 9) * 3) * Math.pow(v, 1.6) * Math.sin(Math.PI * u)
    + (fbm(u * 6, v * 6, 3, 21) - 0.5) * mm(4) * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  const mats: Record<string, MeshPhysicalMaterial> = {};
  // Cloth-simulated bag (hangs from its handles with drape folds), or the procedural drape.
  const cloth = clothLayers('tote', CLOTH_BOX.tote, { x0: 0, y0: 0, W: Wm, H: Hm }, Wm / 380, Hm / 420);
  if (cloth) {
    // Its UVs run across the bag in front-view coordinates (x0 = −W/2): shift to the canvas.
    for (const geo of [cloth.front, cloth.back]) {
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 0.5);
    }
  }
  for (const side of ['front', 'back'] as const) {
    const sign = side === 'front' ? 1 : -1;
    let geo: BufferGeometry;
    if (cloth) geo = cloth[side];
    else {
      geo = grid(g.W, g.H, 64, 72, (u, v) => ({ x: sign * (u - 0.5) * g.W, y: (1 - v) * g.H, z: (sign * drape(u, v)), uv: [u, 1 - v] }));
      if (side === 'back') { const idx = geo.getIndex()!.array as Uint16Array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.computeVertexNormals(); }
    }
    const mat = fabricMaterial(fabric, weave === 'cotton' ? 0.6 : 0.3);
    mat.side = DoubleSide;
    if (weave === 'jute') detail(bag, mat, 'jute', Wm / 6, Hm / 6, 1.1, input.anisotropy, `tote-${weave}`);
    else weaveNormal(bag, mat, 'canvas', Wm, Hm, weave === 'canvas' ? 9 : 6, weave === 'canvas' ? 0.9 : 0.6);
    mats[side] = mat;
    bag.mesh(geo, mat, group);
  }
  // Handles: webbing straps sewn inside the top hem. The bag hangs from them on a display stand's
  // hook, so each strap pulls straight from its stitching up to the hook, turning a quarter twist
  // as it goes to lie flat over the hook's arm beside the other one.
  const strapMat = fabricMaterial(fabric, 0.5);
  strapMat.color.set(mix(fabric, '#000000', 0.04));
  strapMat.roughness = 0.9; strapMat.metalness = 0;
  strapMat.side = DoubleSide;
  detail(bag, strapMat, 'canvas', 2, 40, 0.8, input.anisotropy, 'tote-strap');
  const body = new Box3().setFromObject(group);
  const half = Math.max(mm(20), Math.abs(body.min.z), Math.abs(body.max.z));
  const sewn = mm(40);
  const ax = g.W * 0.25, ay = g.H - mm(35);
  const reach = Math.max(mm(90), (g.handleL - 2 * sewn) / 2);
  const apexY = ay + Math.sqrt(Math.max(mm(70) ** 2, reach * reach - ax * ax));
  const hookR = mm(9), thick = mm(1.6);
  const hung = new Group();
  for (const sign of [1, -1]) {
    const path = strapPath(new Vector2(-ax, ay - sewn * 0.5), new Vector2(ax, ay - sewn * 0.5), new Vector2(0, apexY), hookR + thick / 2 + mm(1.2));
    const zAt = (t: number) => { const k = smooth(Math.min(1, Math.abs(t - 0.5) / 0.5)); return sign * (mm(3) * k + g.handleW * 0.52 * (1 - k)); };
    bag.mesh(strapRibbon(path, zAt, g.handleW / 2, thick / 2), strapMat, hung);
  }
  // Lift the bag (and its straps) clear of the floor, hanging.
  const lift = mm(110) - body.min.y;
  for (const m of [...group.children]) hung.add(m);
  hung.position.y = lift;
  group.add(hung);
  // The stand: a weighted round base, a slim upright behind the bag and an arm out over it.
  const steel = new MeshPhysicalMaterial({ color: new Color('#1d1e20'), roughness: 0.48, metalness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  bag.add(steel);
  const poleZ = -(half + mm(80)), topY = apexY + lift;
  const base = bag.mesh(new LatheGeometry([new Vector2(0, 0), new Vector2(mm(168), 0), new Vector2(mm(172), mm(3)), new Vector2(mm(172), mm(9)), new Vector2(mm(166), mm(13)), new Vector2(0, mm(13))], 72), steel, group);
  base.position.set(0, 0, poleZ);
  const pole = bag.mesh(new CylinderGeometry(mm(11), mm(11), topY - mm(13), 24), steel, group);
  pole.position.set(0, mm(13) + (topY - mm(13)) / 2, poleZ);
  const armLen = -poleZ + mm(70);
  const arm = bag.mesh(new CylinderGeometry(hookR, hookR, armLen, 20), steel, group);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, topY, poleZ + armLen / 2);
  const elbow = bag.mesh(new SphereGeometry(mm(13), 20, 12), steel, group);
  elbow.position.set(0, topY, poleZ);
  // The arm's end turns up so the straps can't slide off, finished with a ball.
  const up = bag.mesh(new CylinderGeometry(hookR, hookR, mm(34), 16), steel, group);
  up.position.set(0, topY + mm(17), poleZ + armLen);
  const knob = bag.mesh(new SphereGeometry(hookR * 1.35, 20, 12), steel, group);
  knob.position.set(0, topY + mm(36), poleZ + armLen);
  const bend = bag.mesh(new SphereGeometry(hookR, 16, 10), steel, group);
  bend.position.set(0, topY, poleZ + armLen);
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      // As sharp as the art that came in, within ~16 MP per side.
      const k = Math.max(1, Math.min(artDensity(tex, ['front', 'back']) || 4, Math.sqrt(16e6 / (Wm * Hm))));
      for (const side of ['front', 'back'] as const) {
        // The cloth asset maps the back in front-view coordinates: mirror its artwork.
        const { art, masks } = panelArt(tex, [{ id: side, x: px, y: top, w: pw, h: ph }], Wm, Hm, 0, 0, k, !!cloth && side === 'back');
        const c = compose({ art, masks, base: fabric, roughness: 0.92, metalness: 0, clearcoat: 0, mode: method, widthPt: g.W, anisotropy: input.anisotropy });
        bag.setComposite(side, c);
        applyComposite(mats[side], c);
        mats[side].transparent = false; mats[side].alphaMap = null;
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* T-shirt & hoodie                                                             */
/* -------------------------------------------------------------------------- */

export function buildGarment(input: ModelInput, kind: 'tee' | 'hoodie'): ProductModel {
  const o = input.options;
  const gs = garmentShape(kind, str(o, 'size', 'M'));
  const prints = garmentPrints(kind, o);
  const fabric = fabricColor(o);
  const method = str(o, 'method', 'screen') as Method;
  const bag = new Group();
  const res = new Bag();
  // Panel bounds (mm, garment coordinates).
  const all = [...gs.front, ...(gs.hood ?? [])];
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, y0 = Math.min(...ys) - 6, y1 = Math.max(...ys) + 6;
  const W = x1 - x0, H = y1 - y0;
  const lift = 70; // hem above the ground, mm
  const baseY = mm(gs.length + lift);
  const depth = gs.chest * 0.24;
  const sdfDepth = (poly: P2[][], x: number, y: number) => {
    let inAny = false, d = Infinity;
    for (const p of poly) { if (inside(p, x, y)) inAny = true; d = Math.min(d, edgeDist(p, x, y)); }
    return inAny ? d : -d;
  };
  const sides: { id: 'front' | 'back'; polys: P2[][]; holes: P2[][]; mat: MeshPhysicalMaterial }[] = [];
  const knit = kind === 'hoodie' ? 'weave' : 'knit';
  // Cloth-simulated garment (ghost mannequin with drape folds), scaled from size M.
  const gm = garmentShape(kind, 'M');
  const cloth = clothLayers(kind, CLOTH_BOX[kind], { x0, y0, W, H }, gs.chest / gm.chest, gs.length / gm.length);
  if (cloth) {
    // Hem a little above the floor, like the procedural garment.
    let minY = Infinity;
    for (const geo of [cloth.front, cloth.back]) { geo.computeBoundingBox(); minY = Math.min(minY, geo.boundingBox!.min.y); }
    for (const side of ['front', 'back'] as const) {
      const geo = cloth[side];
      geo.translate(0, mm(lift) - minY, 0);
      const mat = fabricMaterial(fabric, kind === 'hoodie' ? 0.85 : 0.7);
      weaveNormal(res, mat, kind === 'hoodie' ? 'fleece' : 'jersey', W, H, kind === 'hoodie' ? 14 : 8, kind === 'hoodie' ? 0.7 : 0.55);
      res.mesh(geo, mat, bag);
      // Inside of the garment (through the neck, hem and cuffs).
      const innerMat = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.25)), roughness: 0.95, side: BackSide, sheen: 0.4 });
      res.mesh(geo, innerMat, bag, false);
      sides.push({ id: side, polys: [], holes: [], mat });
      // The hood is the back's fabric (its UVs sit in a plain corner of the back panel), with the
      // same darker inside showing through its opening.
      if (side === 'back' && cloth.hood) {
        cloth.hood.translate(0, mm(lift) - minY, 0);
        res.mesh(cloth.hood, mat, bag);
        res.mesh(cloth.hood, innerMat, bag, false);
      }
    }
    if (cloth.cords) {
      cloth.cords.translate(0, mm(lift) - minY, 0);
      const cordMat = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#ffffff', 0.35)), roughness: 0.85, sheen: 0.5, sheenColor: new Color('#ffffff') });
      res.mesh(cloth.cords, cordMat, bag);
    }
    // Hemmed cuffs and hem, a ribbed neckband: the openings get a rolled edge. (Under a hood
    // the neckline is sewn to it and hidden: skipped.)
    const edgeMat = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.03)), roughness: 0.92, sheen: 0.6, sheenColor: new Color(mix(fabric, '#ffffff', 0.5)) });
    let topY = -Infinity;
    for (const geo of [cloth.front, cloth.back]) { geo.computeBoundingBox(); topY = Math.max(topY, geo.boundingBox!.max.y); }
    for (const loop of openEdgeLoops([cloth.front, cloth.back])) {
      const cy = loop.reduce((a, v) => a + v.y, 0) / loop.length;
      const neck = cy > topY - mm(140);
      if (neck && cloth.hood) continue;
      const r = neck ? mm(kind === 'hoodie' ? 3.4 : 2.9) : mm(kind === 'hoodie' ? 3.2 : 1.9);
      res.mesh(edgeBinding(loop, r), edgeMat, bag);
    }
    hemShadowCap(res, bag, [cloth.front, cloth.back], mm(lift));
  }
  for (const side of (cloth ? [] : ['front', 'back']) as ('front' | 'back')[]) {
    const sign = side === 'front' ? 1 : -1;
    const polys = side === 'front' ? [gs.front] : [gs.back, ...(gs.hood ? [gs.hood] : [])];
    const keep: boolean[] = [];
    const geo = grid(mm(W), mm(H), 120, 140, (u, v) => {
      const gx = x0 + u * W, gy = y0 + v * H;
      const d = sdfDepth(polys, gx, gy);
      keep.push(d > -6);
      const inflate = d > 0 ? Math.pow(Math.min(1, d / 95), 0.45) : 0;
      const wr = (fbm(u * 4, v * 5, 3, side === 'front' ? 3 : 8) - 0.5) * 9 * inflate + Math.sin(gy / 38 + Math.sin(gx / 60) * 1.5) * 2.2 * inflate;
      const hoodPuff = kind === 'hoodie' && side === 'back' && gy < 0 ? 0.42 : 1;
      return { x: mm(gx), y: baseY - mm(gy), z: sign * mm(depth * inflate * hoodPuff + wr), uv: [u, 1 - v] };
    });
    // Drop the triangles outside the silhouette (no rectangular shadows), and face the back outward.
    const src = Array.from(geo.getIndex()!.array);
    const kept: number[] = [];
    for (let i = 0; i < src.length; i += 3) {
      const [a, b, c] = [src[i], src[i + 1], src[i + 2]];
      if (!(keep[a] || keep[b] || keep[c])) continue;
      if (side === 'back') kept.push(a, c, b); else kept.push(a, b, c);
    }
    geo.setIndex(kept);
    geo.computeVertexNormals();
    const mat = fabricMaterial(fabric, 0.7);
    detail(res, mat, knit, W / 8, H / 8, 1.0, input.anisotropy, `garment-${knit}`);
    const alpha = res.texture(dataTexture(maskCanvas(polys, x0, y0, W, H, 2), input.anisotropy));
    mat.alphaMap = alpha;
    mat.alphaTest = 0.5;
    res.mesh(geo, mat, bag);
    // Inside of the garment (seen through the neck opening).
    const innerMat = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.25)), roughness: 0.95, side: BackSide, alphaMap: alpha, alphaTest: 0.5, sheen: 0.4 });
    res.mesh(geo, innerMat, bag, false);
    sides.push({ id: side, polys, holes: [], mat });
  }
  return {
    group: bag,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      const k = Math.max(1, Math.min(artDensity(tex, prints.map((p) => p.id)) || 3, Math.sqrt(16e6 / (W * H))));
      for (const s of sides) {
        const places: Placement[] = [];
        for (const p of prints) {
          if (p.view === s.id) places.push({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h });
          if (p.view === 'sleeve' && s.id === 'front') {
            const f = sleeveFrame(gs, p.h);
            places.push({ id: p.id, x: 0, y: 0, w: p.w, h: p.h, frame: { vx: f.v, vy: f.u, c: f.centre } });
          }
        }
        // Back prints are laid out as seen from behind: mirror into front-view coordinates.
        const { art, masks } = panelArt(tex, places, W, H, x0, y0, k, s.id === 'back');
        // Ribbing, pocket and hood details drawn onto the art.
        const ctx = context2d(art);
        ctx.save();
        ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
        tailoring(ctx, gs, fabric, s.id);
        ctx.strokeStyle = mix(fabric, '#000000', 0.22);
        ctx.lineWidth = 1.4;
        if (s.id === 'front' && gs.pocket) {
          ctx.globalAlpha = 0.7;
          ctx.beginPath(); gs.pocket.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.stroke();
        }
        ctx.restore();
        const c = compose({ art, masks, base: fabric, roughness: 0.95, metalness: 0, clearcoat: 0, mode: method, widthPt: mm(W), anisotropy: input.anisotropy });
        res.setComposite(s.id, c);
        const alpha = s.mat.alphaMap;
        applyComposite(s.mat, c);
        s.mat.alphaMap = alpha; s.mat.alphaTest = alpha ? 0.5 : 0; s.mat.transparent = false;
        s.mat.needsUpdate = true;
      }
    },
    dispose: () => res.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Cap                                                                          */
/* -------------------------------------------------------------------------- */

/**
 * A six-panel structured cap. The crown rises from an oval head opening (longer front to back) to
 * a button a little behind the centre, its panels filling out between the seams; the back has an
 * arched opening over an adjustable strap with a slide buckle. The visor is pre-curved: it pitches
 * down more towards its sides, so seen from the front it arches, with rows of stitching following
 * its edge. UVs: u is distance round the band (0 at the back, 0.5 at the front), v is distance up
 * the crown from the band, both in mm of the print canvas.
 */
export function buildCap(input: ModelInput): ProductModel {
  const o = input.options;
  const bag = new Bag();
  const group = new Group();
  const cap = new Group();
  group.add(cap);
  const fabric = fabricColor(o);
  const brimColor = str(o, 'brim', fabric);
  const method = str(o, 'method', 'embroidery') as Method;

  const A = mm(84), B = mm(99);          // head opening: half-width (x), half-depth (z)
  const Htop = mm(102);                  // the crown's height at the button
  const apexZ = -mm(12);                 // the button sits a little behind the centre
  const archW = mm(36), archH = mm(54);  // the back opening: half-width round the band, height

  // The band by arc length: u ∈ [0, 1], 0 = back (φ = −π), 0.5 = front (φ = 0).
  const NB = 1440;
  const acc = new Float64Array(NB + 1);
  const phiOf = (i: number) => -Math.PI + (2 * Math.PI * i) / NB;
  for (let i = 1; i <= NB; i++) {
    const p0 = phiOf(i - 1), p1 = phiOf(i);
    acc[i] = acc[i - 1] + Math.hypot(A * (Math.sin(p1) - Math.sin(p0)), B * (Math.cos(p1) - Math.cos(p0)));
  }
  const perim = acc[NB];
  const phiAt = (u: number) => {
    const target = Math.max(0, Math.min(1, u)) * perim;
    let lo = 0, hi = NB;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (acc[mid] < target) lo = mid; else hi = mid; }
    const f = (target - acc[lo]) / Math.max(1e-9, acc[hi] - acc[lo]);
    return phiOf(lo) + f * (phiOf(hi) - phiOf(lo));
  };

  // A profile from the band up to the button, per φ: a superellipse that leaves the band upright
  // (fuller and more upright at the front), sampled by arc length.
  const NP = 160;
  const profile = (phi: number) => {
    const bx = A * Math.sin(phi), bz = B * Math.cos(phi);
    const dx = bx, dz = bz - apexZ, D = Math.hypot(dx, dz);
    const n = 2.3 + 0.45 * Math.cos(phi);
    const pts: { r: number; y: number; s: number }[] = [];
    let s = 0;
    for (let k = 0; k <= NP; k++) {
      const a = (k / NP) * (Math.PI / 2);
      const r = D * Math.pow(Math.cos(a), 2 / n), y = Htop * Math.pow(Math.sin(a), 2 / n);
      if (k) s += Math.hypot(r - pts[k - 1].r, y - pts[k - 1].y);
      pts.push({ r, y, s });
    }
    return { ex: dx / D, ez: dz / D, pts, L: s };
  };
  const at = (pr: ReturnType<typeof profile>, s: number) => {
    const p = pr.pts;
    if (s <= 0) return { r: p[0].r, y: p[0].y, k: 0 };
    let i = 1;
    while (i < p.length - 1 && p[i].s < s) i++;
    const f = Math.max(0, Math.min(1, (s - p[i - 1].s) / Math.max(1e-9, p[i].s - p[i - 1].s)));
    return { r: p[i - 1].r + f * (p[i].r - p[i - 1].r), y: p[i - 1].y + f * (p[i].y - p[i - 1].y), k: (i - 1 + f) / (p.length - 1) };
  };
  const Hm = profile(0).L / mm(1);       // canvas height (mm): the front profile, the longest
  const Wm = perim / mm(1);              // canvas width (mm): round the band
  const archU = archW / perim;
  const archAt = (u: number) => {
    const du = Math.min(u, 1 - u) / archU;
    return du >= 1 ? 0 : archH * Math.sqrt(1 - du * du);
  };

  // Crown.
  const NU = 288, NV = 72;
  const crownGeo = grid(1, 1, NU, NV, (u, t) => {
    const phi = phiAt(u);
    const pr = profile(phi);
    const s0 = Math.min(archAt(u), pr.L * 0.8);
    const s = s0 + t * (pr.L - s0);
    const p = at(pr, s);
    // Each panel fills out a little between its seams, most halfway up.
    const panel = Math.sin(Math.PI * ((u * 6) % 1));
    const r = p.r + mm(1.6) * Math.pow(panel, 0.7) * Math.sin(Math.PI * Math.min(1, p.k * 1.25));
    return { x: pr.ex * r, y: p.y, z: apexZ + pr.ez * r, uv: [u, s / mm(1) / Hm] };
  });
  // The grid winds inward for this parameterisation: turn it outward.
  const ix = crownGeo.getIndex()!;
  for (let i = 0; i < ix.count; i += 3) { const b = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, b); }
  crownGeo.computeVertexNormals();
  const crownMat = fabricMaterial(fabric, 0.5);
  weaveNormal(bag, crownMat, 'canvas', Wm, Hm, 5, 0.65);
  bag.mesh(crownGeo, crownMat, cap);
  // The lining, seen through the back opening and from below.
  const lining = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.22)), roughness: 0.95, sheen: 0.3, sheenColor: new Color(mix(fabric, '#ffffff', 0.4)), side: BackSide });
  bag.mesh(crownGeo, lining, cap);

  // The button on top, and the binding round the back opening.
  const trim = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.08)), roughness: 0.88, sheen: 0.45, sheenColor: new Color(mix(fabric, '#ffffff', 0.5)) });
  bag.mesh(new SphereGeometry(mm(7.5), 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, Htop - mm(0.8), apexZ), trim, cap);
  const archPts: Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const u = (((i / 48) * 2 - 1) * archU * 0.999 + 1) % 1;
    const pr = profile(phiAt(u));
    const p = at(pr, archAt(u));
    archPts.push(new Vector3(pr.ex * (p.r + mm(0.4)), p.y, apexZ + pr.ez * (p.r + mm(0.4))));
  }
  bag.mesh(new TubeGeometry(new CatmullRomCurve3(archPts), 96, mm(1.7), 8, false), trim, cap);

  // The strap across the bottom of the opening, a second end lapped over it, and a slide buckle.
  const band = (u0: number, u1: number, off: number, h: number) => grid(1, 1, 40, 2, (s, t) => {
    const u = ((u0 + s * (u1 - u0)) % 1 + 1) % 1;
    const phi = phiAt(u);
    const nx = Math.sin(phi) / A, nz = Math.cos(phi) / B, nl = Math.hypot(nx, nz);
    return { x: A * Math.sin(phi) + (nx / nl) * off, y: mm(1.5) + t * h, z: B * Math.cos(phi) + (nz / nl) * off, uv: [s, t] };
  });
  const strapMat = new MeshPhysicalMaterial({ color: new Color(mix(fabric, '#000000', 0.12)), roughness: 0.9, sheen: 0.4, sheenColor: new Color(mix(fabric, '#ffffff', 0.45)), side: DoubleSide });
  weaveNormal(bag, strapMat, 'canvas', 80, 16, 3, 0.5);
  // Both ends run inside the crown, where they are sewn.
  bag.mesh(band(-archU * 1.25, archU * 1.25, -mm(1.4), mm(15)), strapMat, cap);
  const lapU0 = -archU * 0.35, lapU1 = archU * 1.2;
  bag.mesh(band(lapU0, lapU1, -mm(0.4), mm(15)), strapMat, cap);
  {
    const phi = phiAt((lapU0 + 1) % 1);
    const nx = Math.sin(phi) / A, nz = Math.cos(phi) / B, nl = Math.hypot(nx, nz);
    const c = new Vector3(A * Math.sin(phi) + (nx / nl) * mm(0.6), mm(1.5) + mm(7.5), B * Math.cos(phi) + (nz / nl) * mm(0.6));
    const tan = new Vector3(A * Math.cos(phi), 0, -B * Math.sin(phi)).normalize();
    const w = mm(9), h = mm(10.5), rr = mm(2.2);
    const loop: Vector3[] = [];
    for (let i = 0; i < 40; i++) {
      // A rounded rectangle in the strap's plane (tangent × up).
      const a = (i / 40) * Math.PI * 2;
      const sx = Math.sign(Math.cos(a)) * Math.min(w - rr, Math.abs(Math.cos(a)) * 1e9) + Math.cos(a) * rr;
      const sy = Math.sign(Math.sin(a)) * Math.min(h - rr, Math.abs(Math.sin(a)) * 1e9) + Math.sin(a) * rr;
      loop.push(c.clone().addScaledVector(tan, sx * 0.5).add(new Vector3(0, sy * 0.5, 0)));
    }
    const metal = new MeshPhysicalMaterial({ color: new Color('#b9b4a8'), metalness: 1, roughness: 0.32 });
    bag.mesh(new TubeGeometry(new CatmullRomCurve3(loop, true), 80, mm(0.9), 8, true), metal, cap);
  }

  // Visor: from the band (up to just short of the sides) out to an edge that bulges forward.
  const phiMax = 1.48, Lv = mm(74), flare = mm(9), yv = mm(1.2), thick = mm(3);
  const visor = (s: number, t: number) => {
    const phi = (s - 0.5) * 2 * phiMax;
    const ix = A * Math.sin(phi), iz = B * Math.cos(phi);
    const ox = (A + flare) * Math.sin(phi), oz = (B + Lv) * Math.cos(phi);
    const x = ix + t * (ox - ix), z = iz + t * (oz - iz);
    const len = Math.hypot(ox - ix, oz - iz);
    // Pitched down, more so towards the sides: the curve of a broken-in visor.
    const q = phi / phiMax;
    const pitch = 0.12 + 0.95 * q * q;
    const y = yv - Math.tan(pitch) * len * Math.pow(t, 1.15);
    return { x, y, z, len };
  };
  const visorGeo = grid(1, 1, 96, 24, (s, t) => { const p = visor(s, t); return { x: p.x, y: p.y, z: p.z, uv: [s, t] }; });
  const underGeo = grid(1, 1, 96, 24, (s, t) => { const p = visor(1 - s, t); return { x: p.x, y: p.y - thick, z: p.z, uv: [1 - s, t] }; });
  // The stitched top: rows of stitching following the edge, drawn on a canvas in (s, t).
  const VW = 2048, VH = 512;
  const vc = createCanvas(VW, VH);
  const vx = context2d(vc);
  vx.fillStyle = brimColor;
  vx.fillRect(0, 0, VW, VH);
  const groove = mix(brimColor, '#000000', 0.38), thread = mix(brimColor, luminance(brimColor) > 0.5 ? '#000000' : '#ffffff', 0.3);
  for (let row = 0; row < 9; row++) {
    const d = mm(4.5 + row * 6.5);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 200; i++) {
      const s = i / 200, len = visor(s, 1).len;
      if (len < d + mm(4)) continue;
      pts.push([s * VW, (1 - (1 - d / len)) * VH]);
    }
    if (pts.length < 2) continue;
    for (const [style, width, dash] of [[groove, 6, [] as number[]], [thread, 3.4, [11, 6]]] as const) {
      vx.strokeStyle = style;
      vx.lineWidth = width;
      vx.setLineDash(dash as number[]);
      vx.beginPath();
      pts.forEach(([x, y], i) => (i ? vx.lineTo(x, y) : vx.moveTo(x, y)));
      vx.stroke();
    }
  }
  vx.setLineDash([]);
  const vtex = bag.texture(new CanvasTexture(vc));
  vtex.colorSpace = SRGBColorSpace;
  vtex.anisotropy = input.anisotropy;
  const brimMat = new MeshPhysicalMaterial({ map: vtex, roughness: 0.82, sheen: 0.45, sheenColor: new Color(mix(brimColor, '#ffffff', 0.5)) });
  weaveNormal(bag, brimMat, 'canvas', 180, 80, 4, 0.55);
  const underMat = new MeshPhysicalMaterial({ color: new Color(mix(brimColor, '#000000', 0.1)), roughness: 0.9, sheen: 0.35, sheenColor: new Color(mix(brimColor, '#ffffff', 0.4)) });
  weaveNormal(bag, underMat, 'canvas', 180, 80, 4, 0.5);
  bag.mesh(visorGeo, brimMat, cap);
  bag.mesh(underGeo, underMat, cap);
  // The rolled edge between the two skins.
  const edgePts: Vector3[] = [];
  for (let i = 0; i <= 96; i++) { const p = visor(i / 96, 1); edgePts.push(new Vector3(p.x, p.y - thick / 2, p.z)); }
  bag.mesh(new TubeGeometry(new CatmullRomCurve3(edgePts), 160, thick / 2 + mm(0.25), 10, false), brimMat, cap);

  // Rest it as a cap lies on a table: on the back of the band and the low point of the visor.
  let low = { y: 0, z: 0 };
  for (let i = 0; i <= 48; i++) for (let j = 0; j <= 8; j++) { const p = visor(i / 48, j / 8); if (p.y - thick < low.y) low = { y: p.y - thick, z: p.z }; }
  cap.rotation.x = -Math.atan2(-low.y, low.z + B);
  cap.updateMatrixWorld(true);
  cap.position.y = -new Box3().setFromObject(cap).min.y;
  // The inside of a cap is in its own shadow: seen through the back opening it reads dark.
  const shade = new Shape();
  shade.absellipse(0, 0, A - mm(1.5), B - mm(1.5), 0, Math.PI * 2, false, 0);
  const shadeGeo = new ShapeGeometry(shade, 48).rotateX(-Math.PI / 2).translate(0, mm(0.6), 0);
  const shadeMesh = bag.mesh(shadeGeo, new MeshBasicMaterial({ color: new Color(mix(fabric, '#000000', 0.82)) }), cap, false);
  shadeMesh.userData.noContactShadow = true;

  const prints = capPrints(o);
  // How much narrower the crown is at a height (v, 0–1) than at the band: prints there are
  // drawn wider on the canvas so they come out true.
  const front = profile(0);
  const narrow = (vmm: number) => Math.max(0.35, at(front, mm(vmm)).r / front.pts[0].r);
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      const k = Math.min(4, 2400 / Wm);
      const place = (id: string, uc: number, bottom: number, w: number, h: number): Placement => {
        const f = narrow(bottom + h / 2);
        return { id, x: uc * Wm - w / f / 2, y: Hm - bottom - h, w: w / f, h };
      };
      const fw = prints.front.w / mm(1), fh = prints.front.h / mm(1);
      const sw = prints.side.w / mm(1), sh = prints.side.h / mm(1);
      const bw = prints.back.w / mm(1), bh = prints.back.h / mm(1);
      const places: Placement[] = [
        place('front', 0.5, 16, fw, fh),
        place('side', 0.75, 22, sw, sh),
        place('back', 0, archH / mm(1) + 7, bw, bh),
      ];
      // The back print straddles the seam at the back (u = 0 and 1): draw it at both ends.
      places.push({ ...places[2], x: places[2].x + Wm });
      const { art, masks } = panelArt(tex, places, Wm, Hm, 0, 0, k);
      // Seams with a row of topstitching either side, and an embroidered eyelet in each panel.
      const ctx = context2d(art);
      ctx.save();
      ctx.setTransform(k, 0, 0, k, 0, 0);
      const dark = mix(fabric, '#000000', 0.34), light = mix(fabric, luminance(fabric) > 0.5 ? '#000000' : '#ffffff', 0.14);
      for (let sIdx = 0; sIdx < 6; sIdx++) {
        const x = (sIdx / 6) * Wm;
        ctx.strokeStyle = dark; ctx.lineWidth = 1.1; ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, Hm); ctx.stroke();
        ctx.strokeStyle = light; ctx.lineWidth = 0.45; ctx.setLineDash([1.6, 1.1]);
        for (const dxs of [-2.4, 2.4]) {
          ctx.beginPath();
          for (let v = 0; v <= Hm; v += 2) { const f = narrow(Hm - v); const xx = x + dxs / f; if (v) ctx.lineTo(xx, v); else ctx.moveTo(xx, v); }
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      for (let sIdx = 0; sIdx < 6; sIdx++) {
        const up = Hm * 0.7;
        const f = narrow(up);
        const cx = ((sIdx + 0.5) / 6) * Wm, cy = Hm - up;
        ctx.fillStyle = mix(fabric, '#000000', 0.12);
        ctx.beginPath(); ctx.ellipse(cx, cy, 3.4 / f, 3.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = light; ctx.lineWidth = 0.5;
        for (let r = 2.1; r <= 3.3; r += 0.4) { ctx.beginPath(); ctx.ellipse(cx, cy, r / f, r, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = '#0b0a0c';
        ctx.beginPath(); ctx.ellipse(cx, cy, 1.5 / f, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      }
      // The band's stitch line just above the visor and round the back.
      ctx.strokeStyle = light; ctx.lineWidth = 0.45; ctx.setLineDash([1.6, 1.1]);
      ctx.beginPath(); ctx.moveTo(0, Hm - 6); ctx.lineTo(Wm, Hm - 6); ctx.stroke();
      ctx.restore();
      const c = compose({ art, masks, base: fabric, roughness: 0.9, metalness: 0, clearcoat: 0, mode: method, widthPt: mm(Wm), anisotropy: input.anisotropy });
      bag.setComposite('crown', c);
      applyComposite(crownMat, c);
      crownMat.transparent = false; crownMat.alphaMap = null;
    },
    dispose: () => bag.dispose(),
  };
}
