/**
 * A trade show booth: a carpet (or wood floor) the size of the stand; the back wall, a tension
 * fabric graphic on an aluminium frame on two flat feet, straight or bowed back into an arc; a
 * stadium-shaped counter in front of it with its printed wrap round the front and a lacquered or
 * oak top; and arm lights leaning out over the wall.
 *
 * Units are pt; y is up from the floor, the wall's printed face looks along +z.
 */
import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, FrontSide, Group, MeshPhysicalMaterial, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace, Shape, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { boothGeometry } from '../../products/booth';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { context2d, createCanvas, tileFbm } from '../texutil';
import { rng } from '../../lib/random';
import { Bag, type ModelInput, type ProductModel } from './common';

/** The canvas side of the floor textures, and the floor they cover, mm. */
const FLOOR_PX = 512, FLOOR_MM = 1000;

const floorCache = new Map<string, { color: HTMLCanvasElement; bump: HTMLCanvasElement }>();

/** Loop-pile carpet (fine, even noise) or oak boards (planks with grain), tiling every metre. */
function floorCanvases(kind: 'carpet' | 'wood', base: string) {
  const key = `${kind}:${base}`;
  const hit = floorCache.get(key);
  if (hit) return hit;
  const S = FLOOR_PX;
  const color = createCanvas(S, S), bump = createCanvas(S, S);
  const cc = context2d(color, true), bc = context2d(bump, true);
  const ci = cc.createImageData(S, S), bi = bc.createImageData(S, S);
  const b = new Color(base);
  const r = rng(kind === 'wood' ? 17 : 5);
  // Wood: boards 125 mm wide, staggered lengths, each a shade of its own.
  const boards = 8, boardShade: number[] = [], joint: number[] = [];
  for (let i = 0; i < boards; i++) { boardShade.push(0.86 + r() * 0.24); joint.push(r()); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let k: number, h: number;
    if (kind === 'carpet') {
      const fine = tileFbm(x / 2, y / 2, S / 2, S / 2, 2, 3);
      const coarse = tileFbm(x / 24, y / 24, S / 24, S / 24, 3, 9);
      k = 0.9 + fine * 0.14 + coarse * 0.08;
      h = fine;
    } else {
      const row = Math.floor((x / S) * boards);
      const v = (y / S + joint[row]) % 1;
      const grain = tileFbm(x / 3, y / 40, S / 3, S / 40, 3, 21 + row);
      const edge = (x % (S / boards)) < 1.2 || v < 0.004;
      k = boardShade[row] * (0.9 + grain * 0.18) * (edge ? 0.55 : 1);
      h = edge ? 0 : 0.6 + grain * 0.3;
    }
    const i = 4 * (y * S + x);
    ci.data[i] = Math.min(255, b.r * 255 * k); ci.data[i + 1] = Math.min(255, b.g * 255 * k); ci.data[i + 2] = Math.min(255, b.b * 255 * k); ci.data[i + 3] = 255;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = Math.round(h * 255); bi.data[i + 3] = 255;
  }
  cc.putImageData(ci, 0, 0);
  bc.putImageData(bi, 0, 0);
  const out = { color, bump };
  floorCache.set(key, out);
  return out;
}

/** A band between two curves in the floor plan (x, z), stood up `height` from y = 0. */
function standUp(shape: Shape, height: number, curveSegments = 48): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments });
  // Shape (x, y) is plan (x, −z); extruded along +z, turned so it rises along +y.
  g.rotateX(-Math.PI / 2);
  return g;
}

export function buildBooth(input: ModelInput): ProductModel {
  const g = boothGeometry(input.options);
  const bag = new Bag();
  const group = new Group();
  const stage = new Group();
  group.add(stage);
  const mats: { id: string; m: MeshPhysicalMaterial; box: ReturnType<typeof bleedBox> }[] = [];
  const printed = (id: string) => {
    const srf = input.dieline.surfaces.find((x) => x.id === id);
    if (!srf) return null;
    const m = printMaterial({ side: FrontSide, bumpScale: 0.25 });
    bag.add(m);
    const entry = { id, m, box: bleedBox(srf) };
    mats.push(entry);
    return entry;
  };

  const alu = new MeshPhysicalMaterial({ color: new Color('#c9ccd0'), roughness: 0.32, metalness: 0.85, clearcoat: 0.2 });
  const blackMetal = new MeshPhysicalMaterial({ color: new Color('#16171a'), roughness: 0.4, metalness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  const fabricBack = new MeshStandardMaterial({ color: new Color('#d8d8d6'), roughness: 0.95 });
  bag.add(alu); bag.add(blackMetal); bag.add(fabricBack);

  /* Floor ------------------------------------------------------------------ */
  const wood = g.floor.value === 'wood' || g.floor.value === 'white';
  const fc = floorCanvases(wood ? 'wood' : 'carpet', g.floor.color);
  const map = bag.texture(new CanvasTexture(fc.color));
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = input.anisotropy;
  const bump = bag.texture(new CanvasTexture(fc.bump));
  bump.wrapS = bump.wrapT = RepeatWrapping;
  const floorW = g.W + mm(200), floorD = g.depth;
  const tile = mm(FLOOR_MM);
  map.repeat.set(floorW / tile, floorD / tile);
  bump.repeat.set(floorW / tile, floorD / tile);
  const floorMat = wood
    ? new MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.8, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 })
    : new MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, roughness: 1 });
  bag.add(floorMat);
  const floorT = mm(12);
  const floor = bag.mesh(new RoundedBoxGeometry(floorW, floorT, floorD, 2, mm(4)), floorMat, stage);
  const backZ = -g.sag - mm(150);
  floor.position.set(0, floorT / 2, backZ + floorD / 2);
  const y0 = floorT;

  /* Back wall -------------------------------------------------------------- */
  const frameT = mm(50), lift = mm(40);
  const top = y0 + lift + g.H;
  const W = printed('wall');
  if (g.curved) {
    // The arc: its centre in front of the wall, the ends at z = 0, the middle at z = −sag.
    const cz = g.R - g.sag;
    const at = (phi: number, r: number) => ({ x: r * Math.sin(phi), z: cz - r * Math.cos(phi) });
    const shell = new Shape();
    const n = 96;
    for (let i = 0; i <= n; i++) { const p = at(-g.theta / 2 + (g.theta * i) / n, g.R); if (i === 0) shell.moveTo(p.x, -p.z); else shell.lineTo(p.x, -p.z); }
    for (let i = n; i >= 0; i--) { const p = at(-g.theta / 2 + (g.theta * i) / n, g.R + frameT); shell.lineTo(p.x, -p.z); }
    const body = bag.mesh(standUp(shell, g.H), fabricBack, stage);
    body.position.y = y0 + lift;
    if (W) {
      const face = grid(1, 1, 96, 8, (u, v) => {
        const p = at(-g.theta / 2 + g.theta * u, g.R - mm(1));
        return { x: p.x, y: top - v * g.H, z: p.z, uv: surfaceUV(W.box, u * g.fabricW, v * g.H) };
      });
      bag.mesh(face, W.m, stage);
    }
  } else {
    const body = bag.mesh(new RoundedBoxGeometry(g.W, g.H, frameT, 2, mm(6)), fabricBack, stage);
    body.position.set(0, y0 + lift + g.H / 2, -frameT / 2);
    if (W) {
      const face = grid(g.W, g.H, 4, 4, (u, v) => ({ x: (u - 0.5) * g.W, y: top - v * g.H, z: mm(1), uv: surfaceUV(W.box, u * g.W, v * g.H) }));
      bag.mesh(face, W.m, stage);
    }
  }
  // Flat aluminium feet under each end, and one in the middle of a wide wall.
  const feetX = g.W > mm(4000) ? [-g.W / 2 + mm(120), 0, g.W / 2 - mm(120)] : [-g.W / 2 + mm(120), g.W / 2 - mm(120)];
  for (const fx of feetX) {
    const zMid = g.curved ? g.R - g.sag - Math.sqrt(Math.max(0, g.R * g.R - fx * fx)) : 0;
    const foot = bag.mesh(new RoundedBoxGeometry(mm(70), mm(14), mm(560), 2, mm(4)), alu, stage);
    foot.position.set(fx, y0 + mm(7), zMid - frameT / 2);
    if (g.curved) foot.rotation.y = -Math.asin(Math.max(-1, Math.min(1, fx / g.R)));
    const post = bag.mesh(new RoundedBoxGeometry(mm(40), lift + mm(20), mm(40), 2, mm(3)), alu, stage);
    post.position.set(fx, y0 + (lift + mm(20)) / 2, zMid - frameT / 2);
  }

  /* Arm lights ------------------------------------------------------------- */
  if (g.lights) {
    const lampMat = new MeshStandardMaterial({ color: new Color('#fffaf0'), emissive: new Color('#fff1d6'), emissiveIntensity: 2.4, roughness: 0.3 });
    bag.add(lampMat);
    const n = g.W > mm(4000) ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const x = -g.W / 2 + (g.W * (i + 0.5)) / n;
      const zw = g.curved ? g.R - g.sag - Math.sqrt(Math.max(0, g.R * g.R - x * x)) : 0;
      const curve = new CatmullRomCurve3([
        new Vector3(x, top - mm(30), zw - frameT / 2),
        new Vector3(x, top + mm(140), zw + mm(60)),
        new Vector3(x, top + mm(200), zw + mm(330)),
      ]);
      // No shadows from the arms: thin streaks across the graphic read as marks on it.
      bag.mesh(new TubeGeometry(curve, 20, mm(9), 8, false), blackMetal, stage, false);
      const head = new Group();
      head.position.set(x, top + mm(200), zw + mm(360));
      head.rotation.x = 0.93; // the lens (the head's −y end) looks down and back at the wall
      stage.add(head);
      bag.mesh(new CylinderGeometry(mm(40), mm(32), mm(130), 24), blackMetal, head, false);
      const lens = bag.mesh(new CircleGeometry(mm(34), 24), lampMat, head, false);
      lens.position.y = -mm(66);
      lens.rotation.x = Math.PI / 2;
    }
  }

  /* Counter ---------------------------------------------------------------- */
  const C = printed('counter');
  if (g.counter && C) {
    const cz = Math.min(g.depth * 0.55, mm(1700));
    const cg = new Group();
    cg.position.set(0, y0, cz);
    stage.add(cg);
    const half = (g.cw - g.cd) / 2, r = g.cd / 2;
    const stadium = (grow: number) => {
      const s = new Shape();
      const rr = r + grow;
      s.moveTo(-half, -rr);
      s.lineTo(half, -rr);
      s.absarc(half, 0, rr, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-half, rr);
      s.absarc(-half, 0, rr, Math.PI / 2, (3 * Math.PI) / 2, false);
      return s;
    };
    const topT = g.ch - g.wrapH, wrapH = g.wrapH;
    const shellMat = new MeshStandardMaterial({ color: new Color('#ecebe7'), roughness: 0.6 });
    bag.add(shellMat);
    bag.mesh(standUp(stadium(0), wrapH, 64), shellMat, cg);
    const topMat = g.top.value === 'wood'
      ? new MeshPhysicalMaterial({ color: new Color(g.top.color), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25 })
      : new MeshPhysicalMaterial({ color: new Color(g.top.color), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    bag.add(topMat);
    const slab = bag.mesh(standUp(stadium(mm(25)), topT, 64), topMat, cg);
    slab.position.y = wrapH;
    // The wrap: a quarter of the left end, the front, a quarter of the right end (s runs left to right).
    const quarter = (Math.PI * r) / 2;
    const along = (s: number, out: number) => {
      const rr = r + out;
      if (s < quarter) { const a = Math.PI - (s / quarter) * (Math.PI / 2); return { x: -half + rr * Math.cos(a), z: rr * Math.sin(a) }; }
      if (s > quarter + 2 * half) { const a = (Math.PI / 2) * (1 - (s - quarter - 2 * half) / quarter); return { x: half + rr * Math.cos(a), z: rr * Math.sin(a) }; }
      return { x: -half + (s - quarter), z: rr };
    };
    const face = grid(1, 1, 64, 2, (u, v) => {
      const p = along(u * g.wrapW, mm(1));
      return { x: p.x, y: wrapH - v * wrapH, z: p.z, uv: surfaceUV(C.box, u * g.wrapW, v * wrapH) };
    });
    bag.mesh(face, C.m, cg);
  }

  // Centre the stand on the origin so it turns about its middle.
  stage.position.z = -(backZ + floorD / 2);

  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      for (const e of mats) {
        const t = tex[e.id];
        // Dye-sublimated fabric: matte, a faint sheen.
        const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: 0.82, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: e.box.w, anisotropy: input.anisotropy });
        bag.setComposite(e.id, c);
        applyComposite(e.m, c, 0.1);
      }
    },
    dispose: () => bag.dispose(),
  };
}
