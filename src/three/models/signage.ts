/**
 * Signage and print promotion: a framed poster (mitred frame, bevel-cut mat, glass) standing on
 * the floor, or an unframed sheet with a slight curl held by two clips; a roll-up banner on its
 * aluminium cassette with swivel feet, pole and clamp rail at its true 2 m height; and a flyer as
 * two sheets on the table showing its front and back.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, FrontSide, BackSide, Group, MeshPhysicalMaterial,
  MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, TubeGeometry, Vector2, Vector3, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import { flyerGeometry, menuGeometry, posterGeometry, rollupGeometry } from '../../products/signage';
import { buildGreetingCard } from './stationery';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite, installDetailBump, detailUniforms } from '../finishing';
import { tiledNormal } from '../assets';
import { context2d, createCanvas, tileFbm } from '../texutil';
import { Bag, type ModelInput, type ProductModel } from './common';
import { rrShape, roundedSlab } from './shapes';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const PAPER: Record<string, { rough: number; cc: number }> = {
  matte: { rough: 0.86, cc: 0 }, satin: { rough: 0.5, cc: 0.3 }, gloss: { rough: 0.28, cc: 1 },
  silk: { rough: 0.55, cc: 0.2 }, uncoated: { rough: 0.9, cc: 0 },
};

/* -------------------------------------------------------------------------- */
/* Wood                                                                        */
/* -------------------------------------------------------------------------- */

let oakCanvas: HTMLCanvasElement | null = null;

/** Tileable light oak, the grain running along u. */
function oak(): HTMLCanvasElement {
  if (oakCanvas) return oakCanvas;
  const W = 1024, H = 256;
  const c = createCanvas(W, H);
  const ctx = context2d(c);
  const img = ctx.createImageData(W, H);
  const light = [214, 178, 128], dark = [166, 122, 74];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    const warp = tileFbm(u * 3, v * 4, 3, 4, 3, 11);
    const n = tileFbm(u * 6, v * 48, 6, 48, 4, 5);
    // Growth rings: an integer number of bands across v, warped along the board.
    const ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 14 + warp * 1.6));
    const fleck = tileFbm(u * 64, v * 12, 64, 12, 2, 9);
    let k = 0.35 * Math.pow(ring, 3) + 0.35 * (n - 0.3) + 0.25 * Math.max(0, fleck - 0.62) * 3;
    k = clamp(k, 0, 1);
    const i = 4 * (y * W + x);
    for (let ch = 0; ch < 3; ch++) img.data[i + ch] = light[ch] + (dark[ch] - light[ch]) * k;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  oakCanvas = c;
  return c;
}

/* -------------------------------------------------------------------------- */
/* Poster                                                                      */
/* -------------------------------------------------------------------------- */

/** One mitred frame bar, lying along x with its outer edge at +y; UVs in pt (grain along x). */
function frameBar(len: number, fw: number, depth: number, b: number): BufferGeometry {
  const r2 = Math.SQRT2;
  const yo = fw / 2 - b, yi = -fw / 2 + b;
  const xo = len / 2 - b - b * r2, xi = len / 2 - fw + b - b * r2;
  const s = new Shape();
  s.moveTo(-xo, yo); s.lineTo(xo, yo); s.lineTo(xi, yi); s.lineTo(-xi, yi); s.closePath();
  const g = new ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3 });
  g.translate(0, 0, -(depth - 2 * b) / 2);
  return g;
}

/** The mat: a board with a window, its window edges cut at 45° (the white core shows). */
function matGeometry(ow: number, oh: number, ww: number, wh: number, t: number): { face: BufferGeometry; bevel: BufferGeometry } {
  const outer = rrShape(ow, oh, 0);
  const b = t; // 45°: the bevel is as wide as the board is thick
  const hole = rrShape(ww + 2 * b, wh + 2 * b, 0);
  outer.holes.push(hole);
  const face = new ShapeGeometry(outer);
  // Four sloping quads from the front opening down to the window at the back.
  const fx = ww / 2 + b, fy = wh / 2 + b, bx = ww / 2, by = wh / 2;
  const quads: number[][] = [
    [-fx, fy, 0, fx, fy, 0, bx, by, -t, -bx, by, -t], // top
    [fx, -fy, 0, -fx, -fy, 0, -bx, -by, -t, bx, -by, -t], // bottom
    [-fx, -fy, 0, -fx, fy, 0, -bx, by, -t, -bx, -by, -t], // left
    [fx, fy, 0, fx, -fy, 0, bx, -by, -t, bx, by, -t], // right
  ];
  const pos: number[] = [];
  for (const q of quads) {
    const [a, c, d, e] = [0, 1, 2, 3].map((i) => q.slice(3 * i, 3 * i + 3));
    pos.push(...a, ...e, ...d, ...a, ...d, ...c);
  }
  const bevel = new BufferGeometry();
  bevel.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  bevel.computeVertexNormals();
  return { face, bevel };
}

/** A bulldog clip: a black steel body and a folded wire handle (clip mouth at y = 0). */
function bulldogClip(bag: Bag, steel: MeshPhysicalMaterial, wire: MeshPhysicalMaterial, width: number): Group {
  const g = new Group();
  const depth = mm(13), h = mm(24);
  // Side profile: two jaws meeting at the mouth, rolled over at the top.
  const s = new Shape();
  s.moveTo(-mm(1), 0); s.lineTo(mm(1), 0);
  s.quadraticCurveTo(depth / 2 + mm(1), h * 0.6, depth / 2, h * 0.9);
  s.quadraticCurveTo(0, h * 1.08, -depth / 2, h * 0.9);
  s.quadraticCurveTo(-depth / 2 - mm(1), h * 0.6, -mm(1), 0);
  const body = new ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: mm(0.4), bevelSize: mm(0.4), bevelSegments: 2, curveSegments: 12 });
  body.translate(0, 0, -width / 2);
  body.rotateY(Math.PI / 2);
  bag.mesh(body, steel, g);
  // Wire handles folded up over the front.
  for (const side of [-1, 1]) {
    const pts = [
      new Vector3(side * width * 0.36, h * 0.8, depth * 0.48),
      new Vector3(side * width * 0.36, h * 1.35, depth * 0.62),
      new Vector3(side * width * 0.2, h * 1.75, depth * 0.66),
      new Vector3(0, h * 1.82, depth * 0.66),
    ];
    const curve = new CatmullRomCurve3(side < 0 ? pts : pts.map((p) => p.clone()));
    bag.mesh(new TubeGeometry(curve, 24, mm(0.8), 8, false), wire, g);
  }
  return g;
}

export function buildPoster(input: ModelInput): ProductModel {
  const o = input.options;
  const pg = posterGeometry(o);
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const W = pg.w, H = pg.h;
  const frame = str(o, 'frame', 'black');
  const paper = PAPER[str(o, 'paper', 'matte')] ?? PAPER.matte;
  const bag = new Bag();
  const group = new Group();
  const art = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  art.normalMap = bag.texture(tiledNormal('paper', W / mm(30), H / mm(30)));
  art.normalScale = new Vector2(0.2, 0.2);
  bag.add(art);
  const short = Math.min(W, H);
  const lean = new Group();
  group.add(lean);
  if (frame === 'none') {
    // An unframed sheet, a slight curl at its lower corners, held at the top by two clips.
    const geo = grid(W, H, 48, 64, (u, v) => {
      const corner = Math.pow(Math.max(0, Math.abs(u - 0.5) * 2 - 0.55) / 0.45, 2) * Math.pow(Math.max(0, v - 0.6) / 0.4, 2);
      const z = corner * mm(22) + Math.sin(u * Math.PI) * mm(3) * v;
      return { x: (u - 0.5) * W, y: (1 - v) * H, z, uv: surfaceUV(box, u * W, v * H) };
    });
    bag.mesh(geo, art, lean);
    const backM = new MeshStandardMaterial({ color: new Color('#f3f2ee'), roughness: 0.9, side: BackSide });
    bag.mesh(geo, backM, lean);
    const steel = new MeshPhysicalMaterial({ color: new Color('#141416'), metalness: 0.6, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    const wire = new MeshPhysicalMaterial({ color: new Color('#d9dbde'), metalness: 1, roughness: 0.2 });
    bag.add(steel); bag.add(wire);
    const cw = clamp(short * 0.08, mm(32), mm(51));
    for (const side of [-1, 1]) {
      const clip = bulldogClip(bag, steel, wire, cw);
      // The jaws grip the top edge; the rolled spine stands just above it.
      clip.position.set(side * (W / 2 - cw * 1.1), H - mm(13), 0);
      lean.add(clip);
    }
    lean.rotation.x = -0.05;
    return finish();
  }
  // Framed: mitred bars, a mat with a bevelled window, glass, the print and a backing board.
  const fw = clamp(short * 0.05, mm(18), mm(30)) * (frame === 'oak' ? 1.12 : 1);
  const fd = mm(frame === 'oak' ? 30 : 24);
  const mb = clamp(short * 0.12, mm(40), mm(80));
  const Wf = W + 2 * mb + 2 * fw, Hf = H + 2 * mb + 2 * fw;
  const frameMat = frame === 'oak'
    ? (() => {
      const t = new CanvasTexture(oak());
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(1 / mm(420), 1 / mm(60));
      t.anisotropy = input.anisotropy;
      bag.texture(t);
      const bump = new CanvasTexture(oak());
      bump.wrapS = bump.wrapT = RepeatWrapping;
      bump.repeat.copy(t.repeat);
      bag.texture(bump);
      return new MeshPhysicalMaterial({ map: t, bumpMap: bump, bumpScale: 0.6, roughness: 0.58, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5 });
    })()
    : new MeshPhysicalMaterial({ color: new Color(frame === 'white' ? '#f2f1ed' : '#161618'), roughness: frame === 'white' ? 0.42 : 0.4, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35 });
  bag.add(frameMat);
  const b = mm(1.1);
  const frameG = new Group();
  frameG.position.set(0, Hf / 2, 0);
  lean.add(frameG);
  const bars: [number, number, number, number][] = [
    [Wf, 0, Hf / 2 - fw / 2, 0], [Wf, 0, -Hf / 2 + fw / 2, Math.PI], [Hf, Wf / 2 - fw / 2, 0, -Math.PI / 2], [Hf, -Wf / 2 + fw / 2, 0, Math.PI / 2],
  ];
  for (const [len, x, y, rot] of bars) {
    const m = bag.mesh(frameBar(len, fw, fd, b), frameMat, frameG);
    m.position.set(x, y, 0);
    m.rotation.z = rot;
  }
  const ow = Wf - 2 * fw - mm(0.3), oh = Hf - 2 * fw - mm(0.3);
  const zGlass = fd / 2 - mm(4.5), matT = mm(1.5), zMat = zGlass - mm(0.4);
  const matColor = '#fcfbf7';
  const mat = new MeshStandardMaterial({ color: new Color(matColor), roughness: 0.92 });
  const core = new MeshStandardMaterial({ color: new Color('#fbfaf7'), roughness: 0.85, side: DoubleSide });
  const { face, bevel } = matGeometry(ow, oh, W, H, matT);
  const matMesh = bag.mesh(face, mat, frameG);
  matMesh.position.z = zMat;
  const bevelMesh = bag.mesh(bevel, core, frameG);
  bevelMesh.position.z = zMat;
  // The print behind the mat's window (its bleed tucks under the mat).
  const printGeo = grid(W + 2 * s.bleed, H + 2 * s.bleed, 2, 2, (u, v) => ({ x: (u - 0.5) * box.w, y: (0.5 - v) * box.h, z: 0, uv: surfaceUV(box, box.x + u * box.w, box.y + v * box.h) }));
  const print = bag.mesh(printGeo, art, frameG);
  print.position.z = zMat - matT - mm(0.15);
  // Glass: in the live view only its reflection, added over the print (a transmission pass
  // softened the print behind it); path-traced photos get real thin glass. No shadow of its own.
  const glass = new MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.03, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 1.3 });
  const thinGlass = new MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0, ior: 1.5 });
  bag.add(thinGlass);
  const glassMesh = bag.mesh(new ShapeGeometry(rrShape(ow, oh, 0)), glass, frameG, false);
  glassMesh.position.z = zGlass;
  glassMesh.userData.photoMaterial = thinGlass;
  // Backing board.
  const backing = new MeshStandardMaterial({ color: new Color('#8c7a62'), roughness: 0.95 });
  const board = bag.mesh(roundedSlab(Wf - 2 * fw + mm(8), Hf - 2 * fw + mm(8), mm(3), 0, 0, 2, 1), backing, frameG);
  board.position.z = -fd / 2 + mm(3);
  // A slight lean back, as if resting against a wall.
  lean.rotation.x = -0.045;
  lean.position.z = mm(10);
  return finish();

  function finish(): ProductModel {
    return {
      group,
      info: {},
      pose: () => undefined,
      applyTextures(tex) {
        const t = tex[s.id];
        const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: paper.rough, metalness: 0, clearcoat: paper.cc, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
        bag.setComposite('poster', c);
        applyComposite(art, c, 0.1);
      },
      dispose: () => bag.dispose(),
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Roll-up banner                                                              */
/* -------------------------------------------------------------------------- */

/** A polygon with rounded corners (radii per corner), as a Shape. */
function roundedPoly(pts: [number, number][], radii: number[]): Shape {
  const s = new Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const l0 = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const r = Math.min(radii[i], l0 / 2, l2 / 2);
    const a: [number, number] = [p1[0] + ((p0[0] - p1[0]) * r) / l0, p1[1] + ((p0[1] - p1[1]) * r) / l0];
    const c: [number, number] = [p1[0] + ((p2[0] - p1[0]) * r) / l2, p1[1] + ((p2[1] - p1[1]) * r) / l2];
    if (i === 0) s.moveTo(a[0], a[1]); else s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(p1[0], p1[1], c[0], c[1]);
  }
  s.closePath();
  return s;
}

/** Extrude a profile drawn in (depth z, height y) along x, centred on x = 0. */
function alongX(shape: Shape, length: number, bevel = 0): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: Math.max(1e-3, length - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -(length - 2 * bevel) / 2);
  // Shape x is the depth (toward the viewer = +z), the extrusion runs along x.
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

export function buildRollup(input: ModelInput): ProductModel {
  const o = input.options;
  const rg = rollupGeometry(o);
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const fabric = str(o, 'material', 'pvc') === 'fabric';
  const bag = new Bag();
  const group = new Group();
  const W = rg.w, visible = rg.h - rg.hidden;
  const alu = new MeshPhysicalMaterial({ color: new Color('#d4d7db'), metalness: 1, roughness: 0.3 });
  const plastic = new MeshPhysicalMaterial({ color: new Color('#2b2c2f'), metalness: 0, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  const rubber = new MeshPhysicalMaterial({ color: new Color('#3a3b3e'), metalness: 0.4, roughness: 0.4 });
  bag.add(alu); bag.add(plastic); bag.add(rubber);
  // Swivel feet under the cassette's ends, turned out front and back.
  const feetT = mm(6);
  const Lc = W + mm(46);
  for (const side of [-1, 1]) {
    const foot = bag.mesh(new RoundedBoxGeometry(mm(42), feetT, mm(330), 2, mm(2.5)), rubber, group);
    foot.position.set(side * (Lc / 2 - mm(70)), feetT / 2, mm(10));
  }
  // The cassette: an aluminium extrusion with a curved front, dark end caps.
  const prof: [number, number][] = [[-mm(42), 0], [mm(46), 0], [mm(47), mm(24)], [mm(6), mm(70)], [-mm(42), mm(64)]];
  const radii = [mm(5), mm(6), mm(34), mm(18), mm(10)];
  const cassette = bag.mesh(alongX(roundedPoly(prof, radii), Lc - mm(24), mm(1)), alu, group);
  cassette.position.y = feetT;
  for (const side of [-1, 1]) {
    const cap = bag.mesh(alongX(roundedPoly(prof.map(([z, y]) => [z * 1.04, y * 1.04 - mm(0.6)]), radii), mm(12), mm(1.5)), plastic, group);
    cap.position.set(side * (Lc / 2 - mm(6)), feetT, 0);
  }
  // The banner leaves the cassette through a slot near the top, toward the back.
  const zb = -mm(10), ySlot = feetT + mm(62);
  const top = ySlot + visible; // the visible print's top edge (trim)
  const nx = 24, ny = 80;
  const geo = grid(W, visible + s.bleed + mm(12), nx, ny, (u, v) => {
    // v = 0 at the top (inside the clamp rail) … 1 inside the cassette.
    const sy = -s.bleed + v * (visible + s.bleed + mm(12));
    const e = (u - 0.5) * 2;
    const z = -mm(5) * e * e * (0.4 + 0.6 * Math.min(1, v * 1.5)) + Math.sin(v * Math.PI * 3 + u * 2) * mm(0.6);
    return { x: (u - 0.5) * W, y: top - sy, z, uv: surfaceUV(box, u * W, Math.min(sy, s.h + s.bleed)) };
  });
  const print = printMaterial({ side: FrontSide, bumpScale: 0.4, sheen: fabric ? 0.35 : 0 });
  const owned: Texture[] = [];
  if (fabric) installDetailBump(print, detailUniforms('weave', W / mm(5), visible / mm(5), 0.6, input.anisotropy, owned), 'rollup-weave');
  owned.forEach((t) => bag.texture(t));
  const banner = bag.mesh(geo, print, group);
  banner.position.z = zb;
  const backM = new MeshStandardMaterial({ color: new Color(fabric ? '#eeeeec' : '#d9dadb'), roughness: 0.75, side: BackSide });
  const back = bag.mesh(geo, backM, group);
  back.position.z = zb;
  // Pole behind the banner, in three sections.
  const zPole = zb - mm(26);
  const poleTop = top + mm(4);
  const pole = bag.mesh(new CylinderGeometry(mm(8), mm(8), poleTop - (ySlot - mm(20)), 24), alu, group);
  pole.position.set(0, (poleTop + ySlot - mm(20)) / 2, zPole);
  for (const k of [1 / 3, 2 / 3]) {
    const joint = bag.mesh(new CylinderGeometry(mm(9.6), mm(9.6), mm(36), 24), alu, group);
    joint.position.set(0, ySlot + (poleTop - ySlot) * k, zPole);
  }
  const hook = bag.mesh(new RoundedBoxGeometry(mm(18), mm(26), mm(30), 2, mm(3)), plastic, group);
  hook.position.set(0, top + mm(16), zb - mm(14));
  // Clamp rail over the top edge (it covers the bleed only).
  const railH = mm(30), railD = mm(15);
  const rail = bag.mesh(new RoundedBoxGeometry(W + mm(4), railH, railD, 3, mm(5)), alu, group);
  rail.position.set(0, top + s.bleed / 2 + railH / 2 - mm(2), zb);
  for (const side of [-1, 1]) {
    const cap = bag.mesh(new RoundedBoxGeometry(mm(8), railH + mm(1), railD + mm(1), 2, mm(3)), plastic, group);
    cap.position.set(side * (W / 2 + mm(5)), rail.position.y, zb);
  }
  group.position.z = mm(8);
  const out = new Group();
  out.add(group);
  return {
    group: out,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[s.id];
      const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: fabric ? 0.85 : 0.62, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('banner', c);
      applyComposite(print, c);
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Flyer                                                                       */
/* -------------------------------------------------------------------------- */

/** Two sheets on the table, front up and back up; `sheet` stands in for the flyer's size and paper. */
export function buildFlyer(input: ModelInput, stock?: { w: number; h: number; paper: string; base: string }): ProductModel {
  const o = input.options;
  const fg = stock ?? flyerGeometry(o);
  const base = stock?.base ?? '#ffffff';
  const front = input.dieline.surfaces.find((x) => x.id === 'front')!;
  const back = input.dieline.surfaces.find((x) => x.id === 'back')!;
  const paperKey = stock?.paper ?? str(o, 'paper', 'silk');
  const paper = PAPER[paperKey] ?? PAPER.silk;
  const W = fg.w, H = fg.h, T = mm(0.17);
  const bag = new Bag();
  const group = new Group();
  const fm = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  const bm = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  bag.add(fm); bag.add(bm);
  for (const m of [fm, bm]) { m.normalMap = bag.texture(tiledNormal('paper', W / mm(18), H / mm(18))); m.normalScale = new Vector2(0.22, 0.22); }
  if (paperKey === 'uncoated') {
    const owned: Texture[] = [];
    installDetailBump(fm, detailUniforms('tooth', W / mm(7), H / mm(7), 0.4, input.anisotropy, owned), 'flyer-tooth');
    installDetailBump(bm, detailUniforms('tooth', W / mm(7), H / mm(7), 0.4, input.anisotropy, owned), 'flyer-tooth');
    owned.forEach((t) => bag.texture(t));
  }
  const fb = bleedBox(front), bb = bleedBox(back);
  /** A sheet in the XY plane, front (+z) printed with `top`, the back with `under`; `lift` curls it. */
  const sheet = (lift: (u: number, v: number) => number, topMat: MeshPhysicalMaterial, underMat: MeshPhysicalMaterial, topBox: typeof fb, underBox: typeof fb) => {
    const g = new Group();
    const topGeo = grid(W, H, 30, 40, (u, v) => ({ x: (u - 0.5) * W, y: (0.5 - v) * H, z: T / 2 + lift(u, v), uv: surfaceUV(topBox, u * W, v * H) }));
    // The other side, seen from below: mirrored left to right.
    const underGeo = grid(W, H, 30, 40, (u, v) => ({ x: (u - 0.5) * W, y: (0.5 - v) * H, z: -T / 2 + lift(u, v), uv: surfaceUV(underBox, (1 - u) * W, v * H) }));
    flipWinding(underGeo);
    bag.mesh(topGeo, topMat, g);
    const um = bag.mesh(underGeo, underMat, g);
    um.castShadow = false;
    return g;
  };
  // The front-up sheet rests across the other one, which lies turned over to show the back.
  const a = new Group(), bG = new Group();
  const sa = sheet((u, v) => Math.pow(Math.max(0, u + v - 1.3) / 0.7, 2) * mm(10) + Math.sin(u * Math.PI) * mm(0.8), fm, bm, fb, bb);
  sa.rotation.x = -Math.PI / 2;
  a.add(sa);
  // Its curl lifts the far right corner, clear of the sheet over it: a curl under that sheet would
  // push up through it.
  const sbInner = sheet((u, v) => Math.pow(Math.max(0, u - v - 0.5) / 0.5, 2) * mm(4), bm, fm, bb, fb);
  sbInner.rotation.x = -Math.PI / 2;
  bG.add(sbInner);
  // Both clear of the contact shadow's plane a hair above the floor.
  const bY = mm(0.45), aY = bY + T + mm(0.4);
  a.position.set(-W * 0.22, aY, H * 0.08);
  a.rotation.y = 0.16;
  bG.position.set(W * 0.36, bY, -H * 0.18);
  bG.rotation.y = -0.2;
  group.add(a, bG);
  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      for (const [key, srf, m] of [['front', front, fm], ['back', back, bm]] as const) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base, roughness: paper.rough, metalness: 0, clearcoat: paper.cc, mode: 'opaque', widthPt: bleedBox(srf).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c, 0.12);
      }
    },
    dispose: () => bag.dispose(),
  };
}

function flipWinding(g: BufferGeometry): void {
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  g.computeVertexNormals();
}

/* -------------------------------------------------------------------------- */
/* Menu                                                                        */
/* -------------------------------------------------------------------------- */

/** A folded menu stands on the table like a folded card; a single card lies like a flyer. */
export function buildMenu(input: ModelInput): ProductModel {
  const g = menuGeometry(input.options);
  if (g.folded) return buildGreetingCard(input, { pw: g.pw, ph: g.ph, thickness: g.thickness, stock: g.stock });
  return buildFlyer(input, { w: g.pw, h: g.ph, paper: g.stock.value === 'white' ? 'silk' : 'uncoated', base: g.stock.color });
}
