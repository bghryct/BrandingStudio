/**
 * A reception sign: dimensional letters on a section of wall. The letters are the artwork's own
 * shapes: the letter-set surface is traced (marching squares over its coverage, simplified) into
 * outlines with their counters as holes, and extruded to the chosen depth in steel, brass, black,
 * white acrylic, printed acrylic (the artwork on each face, the returns in its colour) or oak.
 * They sit flush, on stand-off pins, or halo-lit with warm light thrown on the wall behind.
 *
 * Units are pt; y is up from the floor, the wall's face is the plane z = 0 and the letters stand
 * out along +z.
 */
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, Group, MeshBasicMaterial, MeshPhysicalMaterial,
  Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Shape, ShapeUtils, Vector2, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mm } from '../../products/geom';
import { receptionGeometry } from '../../products/reception';
import { printMaterial } from '../build';
import { compose, applyComposite } from '../finishing';
import { tiledNormal } from '../assets';
import { context2d, createCanvas, tileFbm } from '../texutil';
import { rng } from '../../lib/random';
import { Bag, type ModelInput, type ProductModel } from './common';
import { oakGrain } from './aboard';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* -------------------------------------------------------------------------- */
/* Tracing                                                                     */
/* -------------------------------------------------------------------------- */

interface Traced { loops: Vector2[][]; colour: string | null }

/**
 * The outlines of what is painted on a canvas (alpha ≥ ½), in the surface's pt with y up from its
 * bottom edge, and the average colour of the paint. `cells` is the grid's long side.
 */
function traceArt(art: HTMLCanvasElement, W: number, H: number, cells: number): Traced {
  const cols = W >= H ? cells : Math.max(8, Math.round((cells * W) / H));
  const rows = W >= H ? Math.max(8, Math.round((cells * H) / W)) : cells;
  const cv = createCanvas(cols, rows);
  const ctx = context2d(cv, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art, 0, 0, cols, rows);
  const px = ctx.getImageData(0, 0, cols, rows).data;
  const a = new Float32Array(cols * rows);
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < cols * rows; i++) {
    a[i] = px[4 * i + 3] / 255;
    if (a[i] > 0.5) { r += px[4 * i]; g += px[4 * i + 1]; b += px[4 * i + 2]; n++; }
  }
  const colour = n ? `#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}` : null;
  const at = (c: number, rr: number) => (c < 0 || rr < 0 || c >= cols || rr >= rows ? 0 : a[rr * cols + c]);
  const iso = 0.5;
  // Edge ids: horizontal (c,r)–(c+1,r) and vertical (c,r)–(c,r+1), over a grid padded by one.
  const stride = cols + 2;
  const hId = (c: number, rr: number) => ((rr + 1) * stride + (c + 1)) * 2;
  const vId = (c: number, rr: number) => ((rr + 1) * stride + (c + 1)) * 2 + 1;
  const point = (id: number): Vector2 => {
    const k = id >> 1, c = (k % stride) - 1, rr = Math.floor(k / stride) - 1;
    if (id & 1) { const v0 = at(c, rr), v1 = at(c, rr + 1); return new Vector2(c, rr + (iso - v0) / (v1 - v0 || 1e-6)); }
    const v0 = at(c, rr), v1 = at(c + 1, rr);
    return new Vector2(c + (iso - v0) / (v1 - v0 || 1e-6), rr);
  };
  const nb = new Map<number, number[]>();
  const link = (p: number, q: number) => {
    (nb.get(p) ?? nb.set(p, []).get(p)!).push(q);
    (nb.get(q) ?? nb.set(q, []).get(q)!).push(p);
  };
  for (let rr = -1; rr < rows; rr++) for (let c = -1; c < cols; c++) {
    const tl = at(c, rr), tr = at(c + 1, rr), br = at(c + 1, rr + 1), bl = at(c, rr + 1);
    const k = (tl >= iso ? 8 : 0) | (tr >= iso ? 4 : 0) | (br >= iso ? 2 : 0) | (bl >= iso ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const T = hId(c, rr), R = vId(c + 1, rr), B = hId(c, rr + 1), L = vId(c, rr);
    const mid = (tl + tr + br + bl) / 4 >= iso;
    switch (k) {
      case 1: case 14: link(L, B); break;
      case 2: case 13: link(B, R); break;
      case 3: case 12: link(L, R); break;
      case 4: case 11: link(T, R); break;
      case 6: case 9: link(T, B); break;
      case 7: case 8: link(L, T); break;
      case 5: if (mid) { link(L, T); link(B, R); } else { link(T, R); link(L, B); } break;
      case 10: if (mid) { link(T, R); link(L, B); } else { link(L, T); link(B, R); } break;
    }
  }
  const seen = new Set<number>();
  const loops: Vector2[][] = [];
  const sx = W / cols, sy = H / rows;
  for (const start of nb.keys()) {
    if (seen.has(start)) continue;
    const ids: number[] = [];
    let prev = -1, cur = start;
    for (;;) {
      seen.add(cur);
      ids.push(cur);
      const ns = nb.get(cur)!;
      const next = ns[0] !== prev ? ns[0] : ns[1];
      if (next === undefined || next === start || seen.has(next)) break;
      prev = cur; cur = next;
    }
    if (ids.length < 4) continue;
    // Grid points sample pixel centres; y turns up from the surface's bottom edge.
    const pts = simplify(ids.map(point), 0.28).map((p) => new Vector2((p.x + 0.5) * sx, H - (p.y + 0.5) * sy));
    if (pts.length >= 3 && Math.abs(ShapeUtils.area(pts)) > sx * sy * 2) loops.push(pts);
  }
  return { loops, colour };
}

/** Ramer–Douglas–Peucker on a closed loop (`eps` in the loop's units). */
function simplify(pts: Vector2[], eps: number): Vector2[] {
  if (pts.length < 8) return pts;
  // Split the loop at its first point and the point farthest from it.
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceToSquared(pts[0]); if (d > fd) { fd = d; far = i; } }
  const run = (a: number, b: number): Vector2[] => {
    const keep = new Uint8Array(b - a + 1);
    keep[0] = keep[b - a] = 1;
    const stack: [number, number][] = [[a, b]];
    while (stack.length) {
      const [i, j] = stack.pop()!;
      const p = pts[i], q = pts[j % pts.length];
      const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1e-9;
      let best = -1, bd = eps;
      for (let k = i + 1; k < j; k++) {
        const d = Math.abs((pts[k].x - p.x) * dy - (pts[k].y - p.y) * dx) / len;
        if (d > bd) { bd = d; best = k; }
      }
      if (best >= 0) { keep[best - a] = 1; stack.push([i, best], [best, j]); }
    }
    const out: Vector2[] = [];
    for (let k = a; k < b; k++) if (keep[k - a]) out.push(pts[k % pts.length]);
    return out;
  };
  return [...run(0, far), ...run(far, pts.length)];
}

/** Point in polygon (even–odd). */
function inside(p: Vector2, poly: Vector2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Outlines into shapes: each loop at an even depth of nesting is a shape, the loops just inside it its holes. */
function shapesOf(loops: Vector2[][]): { shape: Shape; outer: Vector2[]; holes: Vector2[][] }[] {
  const area = loops.map((l) => Math.abs(ShapeUtils.area(l)));
  const depth = loops.map((l, i) => loops.reduce((d, o, j) => (j !== i && area[j] > area[i] && inside(l[0], o) ? d + 1 : d), 0));
  const out = new Map<number, { shape: Shape; outer: Vector2[]; holes: Vector2[][] }>();
  loops.forEach((l, i) => { if (depth[i] % 2 === 0) out.set(i, { shape: new Shape(l), outer: l, holes: [] }); });
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 0) return;
    // Its parent: the smallest loop one level out that contains it.
    let parent = -1;
    loops.forEach((o, j) => { if (depth[j] === depth[i] - 1 && inside(l[0], o) && (parent < 0 || area[j] < area[parent])) parent = j; });
    const s = out.get(parent);
    if (s) { s.shape.holes.push(new Shape(l)); s.holes.push(l); }
  });
  return [...out.values()];
}

/* -------------------------------------------------------------------------- */
/* Walls                                                                       */
/* -------------------------------------------------------------------------- */

let plasterCache: HTMLCanvasElement | null = null;

/** A fine, even plaster texture (a bump map). */
function plaster(): HTMLCanvasElement {
  if (plasterCache) return plasterCache;
  const S = 512, cv = createCanvas(S, S), ctx = context2d(cv), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = clamp((tileFbm((x / S) * 16, (y / S) * 16, 16, 16, 4, 5) * 0.6 + tileFbm((x / S) * 80, (y / S) * 80, 80, 80, 2, 9) * 0.4) * 255, 0, 255);
    const i = 4 * (y * S + x);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  plasterCache = cv;
  return cv;
}

let concreteCache: { color: HTMLCanvasElement; bump: HTMLCanvasElement } | null = null;

/** Architectural concrete, a 1200 mm formwork panel: cloudy greys, pinholes, four tie holes and the panel joint. */
function concrete() {
  if (concreteCache) return concreteCache;
  const S = 1024, k = S / 1200;
  const color = createCanvas(S, S), bump = createCanvas(S, S);
  const c = context2d(color), b = context2d(bump);
  const ci = c.createImageData(S, S), bi = b.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cloud = tileFbm((x / S) * 5, (y / S) * 5, 5, 5, 5, 13);
    const fine = tileFbm((x / S) * 60, (y / S) * 60, 60, 60, 2, 17);
    const v = 150 + (cloud - 0.5) * 46 + (fine - 0.5) * 14;
    const i = 4 * (y * S + x);
    ci.data[i] = v + 2; ci.data[i + 1] = v + 1; ci.data[i + 2] = v - 2; ci.data[i + 3] = 255;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = 150 + (fine - 0.5) * 50; bi.data[i + 3] = 255;
  }
  c.putImageData(ci, 0, 0); b.putImageData(bi, 0, 0);
  const r = rng(7);
  for (let n = 0; n < 900; n++) {
    const x = r() * S, y = r() * S, s = 0.6 + r() * 1.6;
    c.fillStyle = 'rgba(60,58,55,0.55)'; c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.fill();
    b.fillStyle = '#303030'; b.beginPath(); b.arc(x, y, s, 0, Math.PI * 2); b.fill();
  }
  for (const [x, y] of [[300, 300], [900, 300], [300, 900], [900, 900]]) {
    const g = c.createRadialGradient(x * k, y * k, 0, x * k, y * k, 16 * k);
    g.addColorStop(0, 'rgb(70,68,66)'); g.addColorStop(0.75, 'rgb(112,110,107)'); g.addColorStop(1, 'rgba(140,138,135,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x * k, y * k, 16 * k, 0, Math.PI * 2); c.fill();
    b.fillStyle = '#000'; b.beginPath(); b.arc(x * k, y * k, 12 * k, 0, Math.PI * 2); b.fill();
  }
  c.fillStyle = 'rgba(90,88,85,0.5)'; c.fillRect(0, 0, S, 2); c.fillRect(0, 0, 2, S);
  b.fillStyle = '#404040'; b.fillRect(0, 0, S, 2); b.fillRect(0, 0, 2, S);
  concreteCache = { color, bump };
  return concreteCache;
}

/* -------------------------------------------------------------------------- */
/* The sign                                                                    */
/* -------------------------------------------------------------------------- */

export function buildReception(input: ModelInput): ProductModel {
  const g = receptionGeometry(input.options);
  const s = input.dieline.surfaces[0];
  const { W, H } = g;
  const bag = new Bag();
  const group = new Group();

  // The wall: well past the letters each side, a room's height. It fills the view behind the
  // letters without setting the frame (`surround`), and takes their shadows without casting any.
  const wallW = Math.max(W * 2.8, mm(4200)), wallH = mm(2700), wallD = mm(120);
  const surround = (o: Mesh) => { o.userData.surround = true; o.castShadow = false; return o; };
  const cy = clamp(mm(1600), H / 2 + mm(1000), wallH - H / 2 - mm(380));
  const tile = (pt: number) => mm(pt);
  let face = 0;
  if (g.wall.value === 'slats') {
    // Oak slats, 42 mm wide on 60 mm centres, over dark acoustic felt.
    const felt = new MeshStandardMaterial({ color: new Color('#262628'), roughness: 1 });
    bag.add(felt);
    const back = surround(bag.mesh(new BoxGeometry(wallW, wallH, wallD), felt, group));
    back.position.set(0, wallH / 2, -wallD / 2);
    const oak = bag.texture(new CanvasTexture(oakGrain('#b6895a')));
    oak.colorSpace = SRGBColorSpace;
    oak.wrapS = oak.wrapT = RepeatWrapping;
    oak.anisotropy = input.anisotropy;
    const slatMat = new MeshStandardMaterial({ map: oak, roughness: 0.62 });
    bag.add(slatMat);
    const pitch = mm(60), sw = mm(42), sd = mm(22);
    const n = Math.floor(wallW / pitch);
    const parts: BufferGeometry[] = [];
    const r = rng(3);
    for (let i = 0; i < n; i++) {
      const box = new BoxGeometry(sw, wallH, sd);
      // Each slat its own stretch of grain.
      const uv = box.getAttribute('uv');
      const off = r(), len = wallH / tile(500);
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.12 + off, uv.getY(k) * len + off * 3);
      box.translate(-wallW / 2 + pitch * (i + 0.5), wallH / 2, sd / 2);
      parts.push(box);
    }
    const merged = mergeGeometries(parts)!;
    for (const p of parts) p.dispose();
    surround(bag.mesh(merged, slatMat, group));
    face = sd;
  } else {
    let mat: MeshStandardMaterial;
    if (g.wall.value === 'concrete') {
      const t = concrete();
      const map = bag.texture(new CanvasTexture(t.color));
      map.colorSpace = SRGBColorSpace;
      const bump = bag.texture(new CanvasTexture(t.bump));
      for (const x of [map, bump]) { x.wrapS = x.wrapT = RepeatWrapping; x.repeat.set(wallW / tile(1200), wallH / tile(1200)); x.anisotropy = input.anisotropy; }
      mat = new MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.4, roughness: 0.58 });
    } else {
      const bump = bag.texture(new CanvasTexture(plaster()));
      bump.wrapS = bump.wrapT = RepeatWrapping;
      bump.repeat.set(wallW / tile(900), wallH / tile(900));
      mat = new MeshStandardMaterial({ color: new Color(g.wallColour), roughness: 0.94, bumpMap: bump, bumpScale: 0.7 });
    }
    bag.add(mat);
    const wall = surround(bag.mesh(new BoxGeometry(wallW, wallH, wallD), mat, group));
    wall.position.set(0, wallH / 2, -wallD / 2);
    if (g.wall.value === 'paint') {
      // A painted skirting board.
      const skirt = new MeshStandardMaterial({ color: new Color(g.wallColour).multiplyScalar(0.93), roughness: 0.5 });
      bag.add(skirt);
      const sk = surround(bag.mesh(new BoxGeometry(wallW, mm(110), mm(16)), skirt, group));
      sk.position.set(0, mm(55), mm(8));
    }
  }

  // Letter materials. Faces take UVs over the letter set (0–1), returns along their run.
  const m = g.material.value;
  const brushed = (color: string, rough: number) => {
    const mat = new MeshPhysicalMaterial({ color: new Color(color), metalness: 1, roughness: rough, clearcoat: 0.15, clearcoatRoughness: 0.3 });
    mat.normalMap = bag.texture(tiledNormal('brushed', W / mm(160), H / mm(160)));
    mat.normalScale = new Vector2(0.22, 0.22);
    return mat;
  };
  let faceMat: MeshPhysicalMaterial | MeshStandardMaterial;
  let sideMat: MeshPhysicalMaterial | MeshStandardMaterial;
  let printed: MeshPhysicalMaterial | null = null;
  if (m === 'brushed') faceMat = sideMat = brushed('#e2e5e8', 0.36);
  else if (m === 'brass') faceMat = sideMat = brushed('#caa35a', 0.28);
  else if (m === 'black') faceMat = sideMat = new MeshPhysicalMaterial({ color: new Color('#19191b'), roughness: 0.62, metalness: 0.15 });
  else if (m === 'white') faceMat = sideMat = new MeshPhysicalMaterial({ color: new Color('#f4f3ef'), roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  else if (m === 'oak') {
    const oak = bag.texture(new CanvasTexture(oakGrain('#b98c5c')));
    oak.colorSpace = SRGBColorSpace;
    oak.wrapS = oak.wrapT = RepeatWrapping;
    oak.repeat.set(W / mm(300), H / mm(300));
    oak.rotation = Math.PI / 2;
    faceMat = sideMat = new MeshStandardMaterial({ map: oak, roughness: 0.55 });
  } else {
    printed = printMaterial({ bumpScale: 0.1 });
    faceMat = printed;
    sideMat = new MeshPhysicalMaterial({ color: new Color('#f2f1ed'), roughness: 0.3, clearcoat: 0.4 });
  }
  bag.add(faceMat); bag.add(sideMat);
  const pinMat = new MeshPhysicalMaterial({ color: new Color('#b9bdc2'), metalness: 1, roughness: 0.25 });
  bag.add(pinMat);

  const letters = new Group();
  letters.position.set(-W / 2, cy - H / 2, face + g.standoff);
  group.add(letters);
  // The letter set's box, hidden: the view frames it before the artwork (and the letters) arrive.
  const frameBox = bag.mesh(new BoxGeometry(W, H, g.depth), new MeshBasicMaterial(), group, false);
  frameBox.visible = false;
  frameBox.userData.frame = true;
  frameBox.position.set(0, cy, face + g.standoff + g.depth / 2);
  const pins = new Group();
  group.add(pins);
  let halo: Group | null = null;

  /** Meshes made on each rebuild: their geometry and materials are kept under 'letters' (disposed on the next one), not in the bag. */
  const mk = (geo: BufferGeometry, mat: Material | Material[], parent: Object3D, shadow = true) => {
    const mesh = new Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };

  /** Rebuild the letters from the artwork. */
  const build = (art: HTMLCanvasElement | null) => {
    letters.clear(); pins.clear();
    if (halo) { group.remove(halo); halo = null; }
    if (!art) { bag.keep('letters'); return; }
    const traced = traceArt(art, W, H, 960);
    if (printed && traced.colour) sideMat.color.set(traced.colour);
    const shapes = shapesOf(traced.loops);
    if (!shapes.length) { bag.keep('letters'); return; }
    const bev = Math.min(mm(0.6), g.depth / 6);
    const uvGen = {
      generateTopUV: (_g: unknown, v: number[], a: number, b: number, c: number) => [a, b, c].map((i) => new Vector2(v[i * 3] / W, v[i * 3 + 1] / H)),
      generateSideWallUV: (_g: unknown, v: number[], a: number, b: number, c: number, d: number) => {
        // Along the return (x + y) and across it (z), in letter-set units.
        const u = (i: number) => (v[i * 3] + v[i * 3 + 1]) / W, z = (i: number) => v[i * 3 + 2] / H;
        return [a, b, c, d].map((i) => new Vector2(u(i), z(i)));
      },
    };
    const geo = new ExtrudeGeometry(shapes.map((x) => x.shape), {
      depth: Math.max(mm(1), g.depth - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, curveSegments: 1, steps: 1,
      UVGenerator: uvGen as unknown as never,
    });
    geo.translate(0, 0, bev);
    const made: { dispose(): void }[] = [geo];
    mk(geo, [faceMat, sideMat], letters);
    // Stand-off pins behind every shape big enough to need one (one per ~250 mm of width).
    if (g.standoff > 0) {
      const pinGeo = new CylinderGeometry(mm(6), mm(6), g.standoff + mm(2), 12);
      pinGeo.rotateX(Math.PI / 2);
      made.push(pinGeo);
      for (const sh of shapes) {
        const tris = ShapeUtils.triangulateShape(sh.outer, sh.holes);
        const all = [...sh.outer, ...sh.holes.flat()];
        const cands = tris.map(([a, b, c]) => {
          const p = all[a].clone().add(all[b]).add(all[c]).divideScalar(3);
          const area = Math.abs((all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[c].x - all[a].x) * (all[b].y - all[a].y)) / 2;
          return { p, area };
        }).sort((x, y) => y.area - x.area);
        const box = new Vector2(Infinity, -Infinity);
        for (const p of sh.outer) { box.x = Math.min(box.x, p.x); box.y = Math.max(box.y, p.x); }
        const want = clamp(Math.round((box.y - box.x) / mm(250)) + 1, 1, 4);
        const placed: Vector2[] = [];
        for (const c of cands) {
          if (placed.length >= want) break;
          if (placed.some((q) => q.distanceTo(c.p) < (box.y - box.x) / (want + 0.5))) continue;
          placed.push(c.p);
          const pin = mk(pinGeo, pinMat, pins, false);
          pin.position.set(c.p.x - W / 2, cy - H / 2 + c.p.y, face + g.standoff / 2);
        }
      }
    }
    // Halo: warm light washed onto the wall round the letters from LEDs behind them.
    if (g.mount.value === 'halo') {
      const pad = Math.min(W, H) * 0.25;
      const scale = 900 / (W + 2 * pad);
      const cw = Math.round((W + 2 * pad) * scale), ch = Math.round((H + 2 * pad) * scale);
      const cv = createCanvas(cw, ch), ctx = context2d(cv);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
      const mask = createCanvas(cw, ch), mx = context2d(mask);
      mx.drawImage(art, pad * scale, pad * scale, W * scale, H * scale);
      mx.globalCompositeOperation = 'source-in';
      mx.fillStyle = '#fff'; mx.fillRect(0, 0, cw, ch);
      ctx.filter = `blur(${Math.max(2, Math.round(mm(40) * scale))}px)`;
      ctx.drawImage(mask, 0, 0);
      ctx.drawImage(mask, 0, 0);
      ctx.filter = `blur(${Math.max(1, Math.round(mm(12) * scale))}px)`;
      ctx.drawImage(mask, 0, 0);
      const tex = new CanvasTexture(cv);
      tex.colorSpace = SRGBColorSpace;
      const glowMat = new MeshBasicMaterial({ color: new Color('#ffcf8a'), map: tex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      const plane = new PlaneGeometry(W + 2 * pad, H + 2 * pad);
      made.push(tex, glowMat, plane);
      halo = new Group();
      const glow = mk(plane, glowMat, halo, false);
      glow.position.set(0, cy, face + mm(0.8));
      group.add(halo);
    }
    bag.keep('letters', ...made);
  };

  return {
    group,
    info: { mounted: true },
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[s.id];
      build(t?.art ?? null);
      if (printed && t) {
        const c = compose({ art: t.art, masks: t.masks, base: '#ffffff', roughness: 0.3, metalness: 0, clearcoat: 0.5, mode: 'opaque', widthPt: W, anisotropy: input.anisotropy });
        bag.setComposite(s.id, c);
        applyComposite(printed, c, 0.08);
      }
    },
    dispose: () => bag.dispose(),
  };
}

