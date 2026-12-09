/**
 * Pillow box, paper tube, stand-up pouch and jar.
 */
import { CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide, FrontSide, Group, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, TubeGeometry, Vector2, Vector3, type BufferGeometry, type Texture } from 'three';
import { createCanvas, context2d, tileFbm } from '../texutil';
import { tiledNormal } from '../assets';
import { pillowGeometry, boardOf } from '../../products/cartons';
import { tubeGeometry, pouchGeometry, jarGeometry, POUCH_FILMS } from '../../products/packaging';
import { mm } from '../../products/geom';
import { num, str } from '../../products/types';
import { fbm, rng } from '../../lib/random';
import { grid, revolve, printMaterial, surfaceUV, bleedBox, glassMaterial, metalMaterial, CAP_COLORS } from '../build';
import { compose, applyComposite, installDetailBump, detailUniforms, type Composite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';
import { labelPatch, labelMeshes, stockLook } from './bottle';
import type { SurfaceTexture } from '../types';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function flipIfInward(g: BufferGeometry, wantY: number | null, wantZ: number | null) {
  const n = g.getAttribute('normal');
  const mid = Math.floor(n.count / 2);
  const dot = (wantY ?? 0) * n.getY(mid) + (wantZ ?? 0) * n.getZ(mid);
  if (dot < 0) {
    const idx = g.getIndex()!;
    const a = idx.array as Uint32Array | Uint16Array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    idx.needsUpdate = true;
    g.computeVertexNormals();
  }
}

function printed(bag: Bag, key: string, mat: MeshPhysicalMaterial, t: SurfaceTexture | undefined, box: { w: number }, base: string, rough: number, cc: number, anisotropy: number, mode: 'opaque' | 'metal' = 'opaque'): Composite {
  const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base, roughness: rough, metalness: mode === 'metal' ? 1 : 0, clearcoat: cc, mode, widthPt: box.w, anisotropy });
  bag.setComposite(key, c);
  applyComposite(mat, c);
  return c;
}

/* -------------------------------------------------------------------------- */
/* Pillow box                                                                   */
/* -------------------------------------------------------------------------- */

export function buildPillow(input: ModelInput): ProductModel {
  const o = input.options;
  const { L, W, T, e } = pillowGeometry(o);
  const board = boardOf(o);
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const pf = s.panels.find((p) => p.id === 'front')!, pb = s.panels.find((p) => p.id === 'back')!;
  const bag = new Bag();
  const group = new Group();
  const mat = printMaterial({ side: DoubleSide, bumpScale: 0.8 });
  mat.normalMap = bag.texture(tiledNormal(board.value === 'kraft' ? 'kraft' : 'paper', box.w / mm(22), box.h / mm(22)));
  mat.normalScale = new Vector2(0.3, 0.3);
  bag.add(mat);
  /**
   * Each face is a shallow vault across its width, flat along its length, between two curved
   * creases (arcs on the net, e deep). Beyond each crease a lens-shaped flap turns in towards the
   * middle plane: the top and bottom flaps meet there, closing the end in a rounded lip. Three
   * pieces per face (flap, face, flap) so the creases stay crisp.
   */
  type Piece = { geo: BufferGeometry; side: 1 | -1 };
  const build = (thick: number): Piece[] => {
    const h = (v: number) => (thick / 2) * Math.pow(Math.sin(Math.PI * v), 0.9);
    const depth = (v: number) => e * Math.sin(Math.PI * v);
    // The vault's chord is a touch narrower than the flat width it is made of.
    const zOf = (v: number) => (v - 0.5) * (W - 0.12 * thick);
    const out: Piece[] = [];
    for (const side of [1, -1] as const) {
      const panel = side === 1 ? pf : pb;
      const at = (x: number, v: number) => {
        // x along the net (0…L between the end lines); the creases are at depth(v) inside them.
        const d = depth(v), hv = h(v);
        let px = x, py = hv;
        const flap = x < d ? d - x : x > L - d ? x - (L - d) : 0;
        if (flap > 0) {
          const c = x < d ? d : L - d, dir = x < d ? -1 : 1;
          const reach = 2 * d;
          // The flap hinges down from the crease; its tip reaches the middle plane when it can.
          const drop = Math.min(hv, reach * 0.98);
          const k = flap / Math.max(reach, 1e-6);
          const run = Math.sqrt(Math.max(0, reach * reach - drop * drop));
          // A slight curl: the flap bows outward a little on its way in.
          const bow = Math.sin(Math.PI * k) * reach * 0.08;
          px = c + dir * (k * run + bow);
          py = hv - k * drop;
        }
        const z = side === 1 ? zOf(v) : -zOf(v);
        return { x: px - L / 2, y: T / 2 + side * py, z, uv: surfaceUV(box, panel.x + x, panel.y + v * W) as [number, number] };
      };
      const piece = (x0: (v: number) => number, x1: (v: number) => number, nx: number) => {
        const g = grid(1, 1, nx, 48, (a, v) => at(x0(v) + a * (x1(v) - x0(v)), v));
        flipIfInward(g, side, null);
        out.push({ geo: g, side });
      };
      piece((v) => -depth(v), (v) => depth(v), 12);
      piece((v) => depth(v), (v) => L - depth(v), 72);
      piece((v) => L - depth(v), (v) => L + depth(v), 12);
    }
    return out;
  };
  const meshes = build(T).map((p) => bag.mesh(p.geo, mat, group));
  let lastFold = 1;
  return {
    group,
    info: { lying: true, hasFold: true },
    pose({ fold }) {
      if (Math.abs(fold - lastFold) < 1e-4) return;
      lastFold = fold;
      const next = build(T * Math.max(0.001, fold));
      meshes.forEach((m, i) => { m.geometry.dispose(); m.geometry = next[i].geo; m.position.y = -(T / 2) * (1 - fold); });
    },
    applyTextures(tex) {
      const co = str(o, 'finish', 'matte');
      printed(bag, 'pillow', mat, tex[s.id], box, board.outside, co === 'gloss' ? 0.3 : 0.7, co === 'gloss' ? 1 : 0, input.anisotropy);
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Paper tube                                                                   */
/* -------------------------------------------------------------------------- */

export function buildTube(input: ModelInput): ProductModel {
  const o = input.options;
  const g = tubeGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const material = str(o, 'material', 'kraft');
  const paper = material === 'kraft' ? '#b48a5b' : material === 'black' ? '#1f1e20' : '#f7f5f0';
  const inner = new MeshStandardMaterial({ color: new Color(material === 'black' ? '#2a2826' : '#b08a62'), roughness: 0.95, side: DoubleSide });
  bag.add(inner);
  const bodyS = input.dieline.surfaces.find((s) => s.id === 'body')!;
  const lidS = input.dieline.surfaces.find((s) => s.id === 'lid')!;
  const topS = input.dieline.surfaces.find((s) => s.id === 'top');
  const R = g.D / 2, Rl = g.Dl / 2;
  const bodyMat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const bb = bleedBox(bodyS);
  const fibre = material === 'white' ? 'paper' : 'kraft';
  bodyMat.normalMap = bag.texture(tiledNormal(fibre, bb.w / mm(22), bb.h / mm(22)));
  bodyMat.normalScale = new Vector2(0.35, 0.35);
  const C = Math.PI * g.D;
  bag.mesh(revolve([[0, R], [g.Hb, R]], 120, (f, _j, y) => surfaceUV(bb, f * C, g.roll + (g.Hb - y))), bodyMat, group);
  bag.mesh(revolve([[0, R - g.wall], [g.Hb, R - g.wall]], 64, undefined, -Math.PI, Math.PI, true), inner, group);
  bag.mesh(new CircleGeometry(R, 64).rotateX(Math.PI / 2).translate(0, mm(0.3), 0), inner, group);
  // Neck tube that the lid slides over.
  const neck = new Group();
  bag.mesh(new CylinderGeometry(R - g.wall * 0.6, R - g.wall * 0.6, g.Hl - mm(4), 64, 1, true).translate(0, g.Hb + (g.Hl - mm(4)) / 2 - mm(2), 0), new MeshStandardMaterial({ color: new Color(paper), roughness: 0.9, side: DoubleSide }), neck);
  group.add(neck);
  // Lid.
  const lid = new Group();
  const lidMat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const lb = bleedBox(lidS);
  lidMat.normalMap = bag.texture(tiledNormal(fibre, lb.w / mm(22), lb.h / mm(22)));
  lidMat.normalScale = new Vector2(0.35, 0.35);
  const Cl = Math.PI * g.Dl;
  bag.mesh(revolve([[0, Rl], [g.Hl, Rl]], 120, (f, _j, y) => surfaceUV(lb, f * Cl, g.Hl - y)), lidMat, lid);
  bag.mesh(revolve([[0, Rl - g.wall], [g.Hl, Rl - g.wall]], 64, undefined, -Math.PI, Math.PI, true), inner, lid);
  bag.mesh(new CylinderGeometry(Rl, Rl - g.wall, mm(0.01), 64, 1, true).translate(0, 0, 0), inner, lid);
  const topMat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const topGeo = new CircleGeometry(Rl, 72);
  if (topS) {
    const tb = bleedBox(topS);
    const d = topS.w;
    const uv = topGeo.getAttribute('uv'), pos = topGeo.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = surfaceUV(tb, d / 2 + pos.getX(i) * (d / 2) / Rl, d / 2 - pos.getY(i) * (d / 2) / Rl);
      uv.setXY(i, u, v);
    }
  }
  topGeo.rotateX(-Math.PI / 2).translate(0, g.Hl, 0);
  bag.mesh(topGeo, topMat, lid);
  lid.position.y = g.Hb + mm(0.3);
  group.add(lid);
  return {
    group,
    info: { hasOpen: true, rollRadius: Rl },
    pose({ open }) {
      const k = sstep(0, 1, open);
      lid.position.set(k * R * 0.9, g.Hb + mm(0.3) + k * g.Hl * 1.25, 0);
      lid.rotation.z = -k * 0.42;
    },
    applyTextures(tex) {
      const co = str(o, 'finish', 'matte');
      const rough = co === 'gloss' ? 0.28 : co === 'soft-touch' ? 0.92 : 0.7;
      const cc = co === 'gloss' ? 1 : 0;
      printed(bag, 'body', bodyMat, tex.body, bb, paper, rough, cc, input.anisotropy);
      printed(bag, 'lid', lidMat, tex.lid, lb, paper, rough, cc, input.anisotropy);
      if (topS && tex.top) printed(bag, 'top', topMat, tex.top, bleedBox(topS), paper, rough, cc, input.anisotropy);
      else { topMat.map = null; topMat.color.set(paper); topMat.roughness = 0.8; topMat.metalness = 0; topMat.needsUpdate = true; }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Stand-up pouch                                                               */
/* -------------------------------------------------------------------------- */

export function buildPouch(input: ModelInput): ProductModel {
  const o = input.options;
  const g = pouchGeometry(o);
  const film = POUCH_FILMS.find((f) => f.value === str(o, 'film')) ?? POUCH_FILMS[0];
  const kraft = new Map<string, ReturnType<typeof detailUniforms>>();
  const bag = new Bag();
  const group = new Group();
  const Hv = g.H - g.G * 0.5;
  const visible = g.H - g.G;
  // Seal fins stay flat; the body between them puffs up like a filled pouch, fullest low down
  // where the gusset opens, with soft creases running into the seals.
  const sealU = g.side / g.W, sealV = g.top / Hv;
  const depth = (u: number, v: number) => {
    const ue = clamp01((u - sealU) / (1 - 2 * sealU));
    const ve = clamp01(v / (1 - sealV));
    const across = Math.pow(Math.sin(Math.PI * ue), 0.5);
    const body = g.G * 0.95 * Math.pow(1 - ve, 1.5) + g.W * 0.21 * Math.sin(Math.PI * Math.min(1, ve / 0.9)) * Math.pow(1 - ve * 0.85, 0.35);
    const shoulder = 1 - sstep(0.82, 1, ve);
    const crease = (fbm(u * 6, v * 8, 3, 4) - 0.5) * mm(2.6) * Math.sin(Math.PI * ue) * (0.4 + ve);
    return Math.max(0, (body * across + crease * across) * shoulder);
  };
  const xAt = (u: number, v: number) => (u - 0.5) * g.W * (1 - 0.06 * Math.sin(Math.PI * Math.min(1, v / 0.88)) * (1 - v));
  const surfaces = ['front', 'back'] as const;
  const mats: Record<string, MeshPhysicalMaterial> = {};
  const finish = new Map<string, { normal: Texture; cut: Texture | null }>();
  for (const sid of surfaces) {
    const s = input.dieline.surfaces.find((x) => x.id === sid)!;
    const box = bleedBox(s);
    const sign = sid === 'front' ? 1 : -1;
    const geo = grid(g.W, Hv, 64, 96, (u, v) => ({
      // The two webs' fins sit a hair apart, so the sealed fins never share a plane.
      x: sign * xAt(u, v), y: v * Hv, z: sign * (depth(u, v) / 2 + mm(0.12)),
      uv: surfaceUV(box, u * g.W, (1 - v) * visible),
    }));
    flipIfInward(geo, null, sign);
    const mat = printMaterial({ side: DoubleSide, bumpScale: 0.6 });
    mats[sid] = mat;
    bag.mesh(geo, mat, group);
    finish.set(sid, pouchFinish(bag, s, box, g));
  }
  // The degassing valve: a moulded disc on the front, its flange flat on the film, a raised ring and
  // a domed centre with the vent holes. Tilted to the puffed film's slope where it sits.
  if (g.valve) {
    // The print maps the dieline's top `visible` mm onto the face (v = 1 at the top seal).
    const v = 1 - g.valveY / visible, vy = v * Hv, dv = 0.004;
    const z = depth(0.5, v) / 2 + mm(0.12);
    const slope = (depth(0.5, v + dv) - depth(0.5, v - dv)) / 2 / (2 * dv * Hv);
    const R = g.valveR, k = R / mm(11);
    const prof: [number, number][] = [[0, R], [mm(0.3), R - mm(0.15)], [mm(0.45), R - mm(0.9) * k], [mm(0.5), mm(7) * k], [mm(1.1), mm(6.4) * k], [mm(1.5), mm(5.7) * k], [mm(1.6), mm(5.2) * k], [mm(1.75), mm(4.2) * k], [mm(2.15), mm(2.4) * k], [mm(2.3), 0]];
    // White on white and silver films, black on kraft and black.
    const light = new Color(film.color).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).l > 0.6;
    const plastic = new MeshPhysicalMaterial({ color: new Color(light ? '#f1f0ec' : '#1a1a1c'), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 });
    const valve = new Group();
    bag.mesh(revolve(prof, 64), plastic, valve);
    const holeMat = new MeshStandardMaterial({ color: new Color(light ? '#3a3a3c' : '#000000'), roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, r = mm(1.35) * k;
      const hole = new CircleGeometry(mm(0.32) * k, 12);
      hole.rotateX(-Math.PI / 2).translate(r * Math.sin(a), mm(2.22) + mm(0.02), r * Math.cos(a));
      bag.mesh(hole, holeMat, valve, false);
    }
    valve.rotation.x = Math.PI / 2 + Math.atan(slope);
    valve.position.set(0, vy, z);
    group.add(valve);
  }
  // Bottom gusset footprint.
  const foot = new CircleGeometry(1, 48);
  foot.scale(g.W * 0.47, g.G * 0.46, 1).rotateX(Math.PI / 2).translate(0, mm(0.2), 0);
  bag.mesh(foot, new MeshStandardMaterial({ color: new Color(film.color), roughness: 0.6, side: DoubleSide }), group);
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      for (const sid of surfaces) {
        const s = input.dieline.surfaces.find((x) => x.id === sid)!;
        const metal = film.value === 'metallised';
        printed(bag, sid, mats[sid], tex[sid], bleedBox(s), film.color, film.value === 'gloss' ? 0.22 : film.value === 'kraft' ? 0.88 : metal ? 0.22 : 0.55, film.value === 'gloss' ? 1 : 0, input.anisotropy, metal ? 'metal' : 'opaque');
        const f = finish.get(sid)!;
        // Crimped seals, the zipper bead and the tear notches.
        mats[sid].normalMap = f.normal;
        mats[sid].normalScale = new Vector2(0.9, 0.9);
        if (f.cut) { mats[sid].alphaMap = f.cut; mats[sid].alphaTest = 0.5; mats[sid].transparent = false; }
        if (metal) { mats[sid].anisotropy = 0.4; }
        if (film.value === 'kraft') {
          // The paper's tooth is the same on every texture pass: made once per surface.
          let u = kraft.get(sid);
          if (!u) {
            const owned: Texture[] = [];
            u = detailUniforms('tooth', 18, 26, 0.5, input.anisotropy, owned);
            bag.keep(`kraft:${sid}`, ...owned);
            kraft.set(sid, u);
          }
          installDetailBump(mats[sid], u, 'pouch-kraft');
        }
        mats[sid].needsUpdate = true;
      }
    },
    dispose: () => bag.dispose(),
  };
}

/**
 * The pouch web's own relief, in its texture box: a fine crimp pattern pressed into the side and
 * top seals, the zipper bead, and the tear notches cut out of the fins (alpha).
 */
function pouchFinish(bag: Bag, s: { w: number; h: number; holes?: { x: number; y: number }[][] }, box: { x: number; y: number; w: number; h: number }, g: ReturnType<typeof pouchGeometry>): { normal: Texture; cut: Texture | null } {
  const k = Math.min(6, 1600 / Math.max(box.w, box.h)); // px per pt
  const W = Math.round(box.w * k), H = Math.round(box.h * k);
  const c = createCanvas(W, H);
  const ctx = context2d(c);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const period = mm(0.9);
  for (let j = 0; j < H; j++) {
    const y = box.y + j / k;
    for (let i = 0; i < W; i++) {
      const x = box.x + i / k;
      let nx = 0, ny = 0;
      const inSide = (x < g.side || x > s.w - g.side) && y > 0;
      const inTop = y < g.top && y > -mm(1);
      if (inTop) nx = 0.55 * Math.cos((2 * Math.PI * x) / period);
      else if (inSide) ny = 0.55 * Math.cos((2 * Math.PI * y) / period);
      if (g.zip && Math.abs(y - g.zipY) < mm(1.4) && !inSide) { const t = (y - g.zipY) / mm(1.4); ny += 0.7 * t * Math.exp(-t * t * 1.5); }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const o = 4 * (j * W + i);
      d[o] = (nx * 0.5 + 0.5) * 255; d[o + 1] = (-ny * 0.5 + 0.5) * 255; d[o + 2] = (nz * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const normal = bag.texture(new CanvasTexture(c));
  normal.colorSpace = NoColorSpace;
  let cut: Texture | null = null;
  if (s.holes && s.holes.length) {
    const m = createCanvas(W, H);
    const mc = context2d(m);
    mc.fillStyle = '#fff'; mc.fillRect(0, 0, W, H);
    mc.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
    mc.fillStyle = '#000';
    for (const h of s.holes) { mc.beginPath(); h.forEach((p, i) => (i ? mc.lineTo(p.x, p.y) : mc.moveTo(p.x, p.y))); mc.closePath(); mc.fill(); }
    cut = bag.texture(new CanvasTexture(m));
    cut.colorSpace = NoColorSpace;
  }
  return { normal, cut };
}

/* -------------------------------------------------------------------------- */
/* Jar                                                                          */
/* -------------------------------------------------------------------------- */

type JarFill = 'honey' | 'jam' | 'beans' | 'granules' | 'cream' | 'wax';

/**
 * What a jar holds, as a surface: a colour map and a bump (both seamless tiles of `tile` scene units),
 * and the material's sheen. Honey and cream are plain colour; jam has fruit and seeds through it,
 * beans are drawn bean by bean (roasted, each with its crease), granules are fine grain.
 */
function jarFillTexture(kind: JarFill, colour: string): { map: Texture | null; bump: Texture | null; bumpScale: number; tile: number; look: Partial<MeshPhysicalMaterial> } {
  const plain = { map: null, bump: null, bumpScale: 0, tile: mm(40) };
  if (kind === 'honey') return { ...plain, look: { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 } };
  if (kind === 'cream') return { ...plain, look: { roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new Color('#ffffff') } };
  // Poured candle wax: soft satin with a waxy sheen (the wick is the model's).
  if (kind === 'wax') return { ...plain, look: { roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new Color('#fffaf0') } };
  const N = kind === 'granules' ? 256 : 512;
  const tile = kind === 'beans' ? mm(48) : kind === 'granules' ? mm(14) : mm(50);
  const cm = createCanvas(N, N), cb = createCanvas(N, N);
  const m = context2d(cm, kind === 'granules'), b = context2d(cb, kind === 'granules');
  const rand = rng(kind.length * 131 + 7);
  // Draw at the tile's wrapped copies too, so shapes crossing an edge continue on the other side.
  const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (x + dx > -reach && x + dx < N + reach && y + dy > -reach && y + dy < N + reach) draw(x + dx, y + dy);
  };
  if (kind === 'beans') {
    m.fillStyle = '#1c0f08'; m.fillRect(0, 0, N, N);
    b.fillStyle = '#000000'; b.fillRect(0, 0, N, N);
    const px = N / (tile / mm(1)); // pixels per mm
    for (let i = 0; i < 130; i++) {
      const x = rand() * N, y = rand() * N, rot = rand() * Math.PI;
      const a = (4.6 + rand() * 1.2) * px, w = a * (0.68 + rand() * 0.1);
      const L = 20 + rand() * 9, H = 46 + rand() * 12, hue = 22 + rand() * 6;
      wrapped(x, y, a * 1.1, (cx, cy) => {
        for (const [ctx, bump] of [[m, false], [b, true]] as const) {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
          const gr = ctx.createRadialGradient(-a * 0.25, -w * 0.3, 0, 0, 0, a * 1.05);
          if (bump) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#b0b0b0'); gr.addColorStop(1, '#303030'); }
          else { gr.addColorStop(0, `hsl(${hue}, ${H}%, ${L + 12}%)`); gr.addColorStop(0.55, `hsl(${hue}, ${H}%, ${L}%)`); gr.addColorStop(1, `hsl(${hue - 4}, ${H - 6}%, ${L - 9}%)`); }
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.ellipse(0, 0, a, w, 0, 0, Math.PI * 2); ctx.fill();
          // The crease: an S along the bean's length.
          ctx.beginPath(); ctx.moveTo(-a * 0.82, w * 0.08);
          ctx.bezierCurveTo(-a * 0.3, -w * 0.28, a * 0.3, w * 0.28, a * 0.82, -w * 0.08);
          ctx.strokeStyle = bump ? '#202020' : `hsl(${hue - 6}, 50%, 7%)`; ctx.lineWidth = Math.max(2, w * 0.13); ctx.lineCap = 'round'; ctx.stroke();
          if (!bump) { ctx.strokeStyle = `hsla(${hue}, 40%, ${L + 22}%, 0.35)`; ctx.lineWidth = Math.max(1, w * 0.05); ctx.translate(0, -w * 0.1); ctx.stroke(); }
          ctx.restore();
        }
      });
    }
  } else if (kind === 'granules') {
    const base = new Color(colour);
    const img = m.createImageData(N, N), bimg = b.createImageData(N, N);
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
      const k = 4 * (yy * N + xx);
      const clump = tileFbm((xx / N) * 6, (yy / N) * 6, 6, 6, 3, 11);
      const v = 0.62 + 0.55 * rand() * (0.55 + 0.45 * clump);
      img.data[k] = Math.min(255, base.r * 255 * v); img.data[k + 1] = Math.min(255, base.g * 255 * v); img.data[k + 2] = Math.min(255, base.b * 255 * v); img.data[k + 3] = 255;
      const h = Math.round(255 * Math.min(1, v * 0.85));
      bimg.data[k] = h; bimg.data[k + 1] = h; bimg.data[k + 2] = h; bimg.data[k + 3] = 255;
    }
    // The colour stays in sRGB terms: Color() holds linear values, so lift them back before writing.
    for (let k = 0; k < img.data.length; k += 4) for (let c = 0; c < 3; c++) img.data[k + c] = Math.round(255 * Math.pow(img.data[k + c] / 255, 1 / 2.2));
    m.putImageData(img, 0, 0); b.putImageData(bimg, 0, 0);
  } else {
    // Jam: the colour, deeper where fruit pieces sit, flecked with seeds.
    m.fillStyle = colour; m.fillRect(0, 0, N, N);
    b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
    for (let i = 0; i < 46; i++) {
      const x = rand() * N, y = rand() * N, r = 10 + rand() * 26, rot = rand() * Math.PI, dark = rand() < 0.88;
      wrapped(x, y, r * 1.6, (cx, cy) => {
        for (const [ctx, bump] of [[m, false], [b, true]] as const) {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(1.5, 1);
          // Soft-edged: fruit seen through set jam, not spots on its surface.
          const tint = bump ? '255,255,255' : dark ? '45,0,12' : '255,225,205';
          const peak = bump ? 0.3 : dark ? 0.32 : 0.1;
          const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
          gr.addColorStop(0, `rgba(${tint},${peak})`); gr.addColorStop(0.6, `rgba(${tint},${peak * 0.7})`); gr.addColorStop(1, `rgba(${tint},0)`);
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      });
    }
    for (let i = 0; i < 420; i++) {
      const x = rand() * N, y = rand() * N, rot = rand() * Math.PI;
      wrapped(x, y, 4, (cx, cy) => {
        m.save(); m.translate(cx, cy); m.rotate(rot); m.fillStyle = 'rgba(30,8,4,0.75)'; m.beginPath(); m.ellipse(0, 0, 2.2, 1.3, 0, 0, Math.PI * 2); m.fill(); m.restore();
        b.save(); b.translate(cx, cy); b.fillStyle = '#ffffff'; b.beginPath(); b.arc(0, 0, 1.8, 0, Math.PI * 2); b.fill(); b.restore();
      });
    }
  }
  const map = new CanvasTexture(cm), bump = new CanvasTexture(cb);
  map.colorSpace = SRGBColorSpace; bump.colorSpace = NoColorSpace;
  for (const t of [map, bump]) { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; }
  const look: Partial<MeshPhysicalMaterial> = kind === 'beans' ? { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }
    : kind === 'granules' ? { roughness: 0.88, clearcoat: 0 }
    : { roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.12 };
  return { map, bump, bumpScale: kind === 'beans' ? 6 : kind === 'granules' ? 1.5 : 1, tile, look };
}

export function buildJar(input: ModelInput): ProductModel {
  const o = input.options;
  const g = jarGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const R = g.D / 2, wall = mm(3.2);
  const neckR = g.lidD / 2 - mm(1.2);
  const prof: [number, number][] = [[mm(2), 0], [0, R - mm(5)]];
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); prof.push([mm(5) * (1 - Math.cos(a)), R - mm(5) + mm(5) * Math.sin(a)]); }
  prof.push([g.H - g.shoulder, R]);
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); prof.push([g.H - g.shoulder + (g.shoulder - mm(3)) * Math.sin(a), R - (R - neckR) * (1 - Math.cos(a))]); }
  prof.push([g.H, neckR], [g.H, neckR - wall]);
  bag.mesh(revolve(prof, 96), glassMaterial('flint', wall, input.scale), group);
  // Contents (opaque, refracted by the glass).
  const fillH = mm(4) + num(o, 'fill', 0.88) * (g.H - g.shoulder - mm(4));
  if (fillH > mm(6)) {
    const kind = str(o, 'fillKind', 'honey') as JarFill;
    const Rc = R - wall;
    // Liquids settle flat; beans and granules are poured, so they heap a little (kept below the shoulder).
    const heap = Math.max(0, Math.min(kind === 'beans' ? mm(6) : kind === 'granules' ? mm(3.5) : kind === 'cream' ? mm(2.5) : 0, g.H - g.shoulder - fillH + mm(1)));
    const cprof: [number, number][] = [[mm(4), 0], [mm(4), Rc - mm(3)], [mm(7), Rc], [fillH - mm(2), Rc]];
    if (heap > 0) for (let i = 0; i <= 10; i++) { const t = i / 10, r = (Rc - mm(1)) * (1 - t); cprof.push([fillH + heap * (1 - Math.pow(1 - t, 2)) * (kind === 'cream' ? 1 - 0.5 * Math.pow(t, 6) : 1), r]); }
    else cprof.push([fillH, Rc - mm(3)], [fillH + mm(0.5), 0]);
    const tex = jarFillTexture(kind, str(o, 'contents', '#d9921c'));
    // World-scale texture: a whole number of tiles round the jar (seamless), and down the side then in across the top.
    const reps = Math.max(1, Math.round((2 * Math.PI * Rc) / tex.tile));
    const geo = revolve(cprof, 96, (f, _j, y, r) => [f * reps, (y + (Rc - r)) / tex.tile]);
    const contents = new MeshPhysicalMaterial({ color: tex.map ? new Color('#ffffff') : new Color(str(o, 'contents', '#d9921c')), ...tex.look });
    if (tex.map) contents.map = bag.add(tex.map);
    if (tex.bump) { contents.bumpMap = bag.add(tex.bump); contents.bumpScale = tex.bumpScale; }
    bag.mesh(geo, contents, group);
    if (kind === 'wax') {
      // The wick: braided cotton standing from the wax, curling a little, its tip charred.
      const wy = fillH + mm(0.5), wl = mm(10);
      const wick = new CatmullRomCurve3([new Vector3(0, wy - mm(2), 0), new Vector3(0, wy + wl * 0.5, mm(0.3)), new Vector3(mm(0.8), wy + wl * 0.85, mm(0.9)), new Vector3(mm(1.6), wy + wl, mm(1.4))]);
      const cotton = new MeshPhysicalMaterial({ color: new Color('#e9e2d2'), roughness: 0.95 });
      bag.mesh(new TubeGeometry(wick, 24, mm(0.85), 8, false), cotton, group);
      const tip = new CatmullRomCurve3([new Vector3(mm(0.95), wy + wl * 0.88, mm(0.95)), new Vector3(mm(1.6), wy + wl, mm(1.4)), new Vector3(mm(2.1), wy + wl * 1.05, mm(1.6))]);
      bag.mesh(new TubeGeometry(tip, 12, mm(0.95), 8, false), new MeshPhysicalMaterial({ color: new Color('#161210'), roughness: 0.85 }), group);
    }
  }
  // Lid with a knurled skirt and a printed top.
  const lidKind = str(o, 'lid', 'gold');
  const lc = CAP_COLORS[lidKind] ?? CAP_COLORS.gold;
  const lidR = g.lidD / 2 + mm(0.8);
  const skirt = new CylinderGeometry(lidR, lidR, g.lidH, 160, 1, false);
  const pos = skirt.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    if (r > lidR * 0.9) { const k = 1 + 0.006 * Math.cos(Math.atan2(x, z) * 80); pos.setX(i, x * k); pos.setZ(i, z * k); }
  }
  skirt.computeVertexNormals();
  skirt.translate(0, g.H - g.lidH * 0.55 + g.lidH / 2, 0);
  const lidMat = lidKind === 'wood' ? new MeshPhysicalMaterial({ color: new Color(lc.color), roughness: 0.65, clearcoat: 0.3 }) : metalMaterial(lc.color, lc.rough + 0.08, lc.metal);
  // No lid: an open jar (a candle ready to light).
  const hasLid = lidKind !== 'none';
  if (hasLid) bag.mesh(skirt, lidMat, group);
  const lidS = input.dieline.surfaces.find((s) => s.id === 'lid');
  const topMat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const top = new CircleGeometry(lidR - mm(2.2), 72);
  if (lidS) {
    const tb = bleedBox(lidS);
    const d = lidS.w, r0 = lidR - mm(2.2);
    const uv = top.getAttribute('uv'), p = top.getAttribute('position');
    for (let i = 0; i < uv.count; i++) { const [u, v] = surfaceUV(tb, d / 2 + (p.getX(i) * d) / 2 / r0, d / 2 - (p.getY(i) * d) / 2 / r0); uv.setXY(i, u, v); }
  }
  top.rotateX(-Math.PI / 2).translate(0, g.H + g.lidH * 0.45 + mm(0.15), 0);
  if (hasLid) bag.mesh(top, topMat, group);
  // Label.
  const labelS = input.dieline.surfaces.find((s) => s.id === 'label')!;
  const { mat: labelMat } = labelMeshes(bag, labelPatch([[0, R], [g.H, R]], g.lw, g.ly, g.lh, 0, labelS, mm(0.3)), group, str(o, 'stock', 'white'), labelS);
  const stock = stockLook(str(o, 'stock', 'white'));
  return {
    group,
    info: { rollRadius: R },
    pose: () => undefined,
    applyTextures(tex) {
      const c = compose({ art: tex.label?.art ?? null, masks: tex.label?.masks ?? {}, base: stock.base, roughness: stock.rough, metalness: stock.metal, clearcoat: 0, mode: stock.mode, widthPt: bleedBox(labelS).w, anisotropy: input.anisotropy });
      bag.setComposite('label', c);
      applyComposite(labelMat, c);
      if (lidS && tex.lid) {
        const c2 = compose({ art: tex.lid.art, masks: tex.lid.masks, base: stock.mode === 'clear' ? lc.color : stock.base, roughness: stock.rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(lidS).w, anisotropy: input.anisotropy });
        bag.setComposite('lid', c2);
        applyComposite(topMat, c2);
      } else { topMat.map = null; topMat.color.set(lc.color); topMat.metalness = lc.metal; topMat.roughness = lc.rough; topMat.needsUpdate = true; }
    },
    dispose: () => bag.dispose(),
  };
}
