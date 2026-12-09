/**
 * Environment: the brand out in the street. A roadside billboard on its monopole or legs, with
 * its frame, catwalk and lamp arms (or a 6-sheet street panel in its lit case); a hanging shop
 * sign on a wrought-iron bracket against a section of wall; and a fascia over a shopfront window.
 *
 * Units are pt (mm() converts); y is up from the ground, the printed faces look along +z, and the
 * camera rests at the front left (azimuth −0.5), so walls stand to the right.
 */
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, FrontSide, Group,
  MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import { billboardGeometry, shopSignGeometry } from '../../products/signage';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { tiledNormal } from '../assets';
import { context2d, createCanvas, tileFbm } from '../texutil';
import { rng } from '../../lib/random';
import { Bag, type ModelInput, type ProductModel } from './common';
import { rrShape, roundedSlab } from './shapes';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* -------------------------------------------------------------------------- */
/* Walls                                                                       */
/* -------------------------------------------------------------------------- */

/** Tile of the textures below, in mm (four stretchers by twelve courses of brick). */
const WALL_TILE = 900;

let brickCache: { color: HTMLCanvasElement; bump: HTMLCanvasElement } | null = null;

/**
 * Stretcher-bond brick, 215 × 65 mm with 10 mm joints, tiling every 900 mm both ways. Each brick
 * has its own firing (mostly soft reds, some darker clinkers, a few buff), mottled, with slightly
 * irregular arrises; the joints are recessed sandy mortar (the bump map), the bricks' faces pitted.
 */
function brickCanvases() {
  if (brickCache) return brickCache;
  const S = 1024, k = S / WALL_TILE;
  const color = createCanvas(S, S), bump = createCanvas(S, S);
  const c = context2d(color), b = context2d(bump);
  // Mortar: sand and lime, speckled.
  c.fillStyle = '#b4aa9b'; c.fillRect(0, 0, S, S);
  b.fillStyle = '#262626'; b.fillRect(0, 0, S, S);
  const r = rng(41);
  for (let n = 0; n < 9000; n++) {
    const x = r() * S, y = r() * S;
    c.fillStyle = r() < 0.5 ? 'rgba(80,70,58,0.35)' : 'rgba(235,228,214,0.35)';
    c.fillRect(x, y, 1.2, 1.2);
  }
  const shape = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, jag: number[]) => {
    // A brick outline with softly chipped corners and edges that are not quite straight.
    const rr = 2.2 * k;
    ctx.beginPath();
    ctx.moveTo(x + rr + jag[0], y + jag[1]);
    ctx.lineTo(x + w * 0.5, y + jag[2]);
    ctx.lineTo(x + w - rr - jag[3], y + jag[4]);
    ctx.quadraticCurveTo(x + w, y, x + w - jag[5], y + rr);
    ctx.lineTo(x + w - jag[6], y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h - jag[7]);
    ctx.lineTo(x + w * 0.45, y + h - jag[8]);
    ctx.lineTo(x + rr, y + h - jag[9]);
    ctx.quadraticCurveTo(x, y + h, x + jag[10], y + h - rr);
    ctx.lineTo(x + jag[11], y + rr);
    ctx.quadraticCurveTo(x, y, x + rr + jag[0], y + jag[1]);
    ctx.closePath();
  };
  for (let row = 0; row < 12; row++) {
    const y0 = row * 75 * k;
    for (let i = -1; i < 5; i++) {
      const x0 = (i * 225 + (row % 2) * 112.5) * k;
      const x = x0 + 5 * k, y = y0 + 5 * k, w = 215 * k, h = 65 * k;
      const pick = r();
      // Soft red stock, the odd dark clinker and the odd buff: never a flat orange.
      const [hue, sat, lig] = pick < 0.07 ? [10 + r() * 6, 20 + r() * 8, 26 + r() * 5]
        : pick < 0.1 ? [22 + r() * 6, 26 + r() * 8, 42 + r() * 6]
        : [11 + r() * 9, 30 + r() * 12, 33 + r() * 9];
      const jag = Array.from({ length: 12 }, () => r() * 1.4 * k);
      for (const dx of [0, S, -S]) {
        c.save();
        shape(c, x + dx, y, w, h, jag);
        c.fillStyle = `hsl(${hue}, ${sat}%, ${lig}%)`;
        c.fill();
        c.clip();
        // Mottling: a few soft blotches lighter and darker, and a firing flash along one end.
        for (let m = 0; m < 5; m++) {
          const mx = x + dx + r() * w, my = y + r() * h, mr = (14 + r() * 40) * k;
          const gr = c.createRadialGradient(mx, my, 0, mx, my, mr);
          const tone = r() < 0.5 ? `hsla(${hue - 4}, ${sat + 4}%, ${lig - 7}%, 0.4)` : `hsla(${hue + 5}, ${sat - 4}%, ${lig + 7}%, 0.3)`;
          gr.addColorStop(0, tone); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(x + dx, y, w, h);
        }
        if (r() < 0.35) {
          const end = r() < 0.5 ? x + dx : x + dx + w;
          const fl = c.createLinearGradient(end, 0, end + (end === x + dx ? 1 : -1) * w * 0.4, 0);
          fl.addColorStop(0, `hsla(${hue - 6}, ${sat}%, ${Math.max(10, lig - 16)}%, 0.6)`); fl.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = fl; c.fillRect(x + dx, y, w, h);
        }
        c.restore();
        // Relief: the joint falls away from a softly rounded arris to a flat face.
        b.save();
        shape(b, x + dx, y, w, h, jag);
        b.fillStyle = '#9a9a9a'; b.fill();
        b.clip();
        for (const [inset, v] of [[1.2, 175], [2.6, 205], [4.2, 220]] as const) {
          b.fillStyle = `rgb(${v},${v},${v})`;
          b.fillRect(x + dx + inset * k, y + inset * k, w - 2 * inset * k, h - 2 * inset * k);
        }
        b.restore();
      }
    }
  }
  // Fired texture: fine speckle on the colour, pits and grit on the relief.
  for (let n = 0; n < 30000; n++) {
    const x = r() * S, y = r() * S, sz = 0.6 + r() * 1.5;
    c.fillStyle = r() < 0.55 ? 'rgba(28,12,6,0.16)' : 'rgba(255,232,205,0.1)';
    c.fillRect(x, y, sz, sz);
    b.fillStyle = r() < 0.6 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.14)';
    b.fillRect(x, y, sz, sz);
  }
  brickCache = { color, bump };
  return brickCache;
}

let renderCache: HTMLCanvasElement | null = null;

/** Painted render: a fine, even trowel texture (as a bump map). */
function renderCanvas() {
  if (renderCache) return renderCache;
  const S = 512;
  const cv = createCanvas(S, S);
  const ctx = context2d(cv);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = tileFbm(x / S * 24, y / S * 24, 24, 24, 4, 3) * 0.7 + tileFbm(x / S * 96, y / S * 96, 96, 96, 2, 8) * 0.3;
    const v = clamp(n * 255, 0, 255);
    const i = 4 * (y * S + x);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  renderCache = cv;
  return cv;
}

/** The wall's face material; its UVs are in mm divided by the tile. */
function wallMaterial(bag: Bag, kind: string, anisotropy: number): MeshStandardMaterial {
  if (kind === 'render') {
    const bump = bag.texture(new CanvasTexture(renderCanvas()));
    bump.wrapS = bump.wrapT = RepeatWrapping;
    bump.repeat.set(3, 3);
    const m = new MeshStandardMaterial({ color: new Color('#ebe6dc'), roughness: 0.94, bumpMap: bump, bumpScale: 0.9 });
    bag.add(m);
    return m;
  }
  const { color, bump } = brickCanvases();
  const map = bag.texture(new CanvasTexture(color));
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = anisotropy;
  const bm = bag.texture(new CanvasTexture(bump));
  bm.wrapS = bm.wrapT = RepeatWrapping;
  const m = new MeshStandardMaterial({ map, bumpMap: bm, bumpScale: 2.6, roughness: 0.93, envMapIntensity: 0.6 });
  bag.add(m);
  return m;
}

/**
 * Wall UVs from the geometry's own coordinates (pt, y up from the ground), so the courses run on
 * round the ends and into reveals: each face takes the two axes it lies along.
 */
function wallUV(source: BufferGeometry, xOffset = 0): BufferGeometry {
  const t = mm(WALL_TILE);
  // Flat faces: each corner keeps its own normal.
  const geo = source.index ? source.toNonIndexed() : source;
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i) + xOffset, y = pos.getY(i), z = pos.getZ(i);
    // Ends continue from the face's corner: courses and bond carry on round it.
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [x - z * Math.sign(nor.getX(i)), y] : [x, y];
    uv[2 * i] = u / t; uv[2 * i + 1] = v / t;
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * A section of wall standing on the ground, its face (`width` × `height` pt) looking along +z at
 * z = 0, `depth` deep behind it, the brick or render running on round its ends, a coping on top.
 */
function wall(bag: Bag, mat: MeshStandardMaterial, width: number, height: number, depth: number, coping: Material): Group {
  const g = new Group();
  const t = mm(WALL_TILE);
  const face = grid(width, height, 1, 1, (u, v) => ({ x: (u - 0.5) * width, y: (1 - v) * height, z: 0, uv: [(u * width) / t, ((1 - v) * height) / t] }));
  bag.mesh(face, mat, g);
  const body = new BoxGeometry(width, height, depth);
  body.translate(0, height / 2, -depth / 2 - mm(0.5));
  bag.mesh(wallUV(body, width / 2), mat, g);
  const cap = bag.mesh(new RoundedBoxGeometry(width + mm(50), mm(70), depth + mm(50), 2, mm(8)), coping, g);
  cap.position.set(0, height + mm(35), -depth / 2);
  return g;
}

/** A wall with a rectangular opening (a window), `hole` centred at x, its bottom at y. */
function wallWithOpening(bag: Bag, mat: MeshStandardMaterial, width: number, height: number, depth: number, side: MeshStandardMaterial, hole: { x: number; y: number; w: number; h: number }): Group {
  const g = new Group();
  const t = mm(WALL_TILE);
  const shape = rrShape(width, height, 0, 0, height / 2);
  shape.holes.push(rrShape(hole.w, hole.h, 0, hole.x, hole.y + hole.h / 2));
  const face = new ShapeGeometry(shape);
  const pos = face.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) + width / 2) / t, pos.getY(i) / t);
  face.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  bag.mesh(face, mat, g);
  // The body, its ends and the window's reveals in the same brick or render.
  const body = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  body.translate(0, 0, -depth - mm(0.5));
  bag.mesh(wallUV(body, width / 2), side, g);
  return g;
}

/* -------------------------------------------------------------------------- */
/* Shared                                                                      */
/* -------------------------------------------------------------------------- */

/** A face of print in the XY plane (+z), `w` × `h` of trim, UVs over the trim box. */
function printFace(w: number, h: number, box: ReturnType<typeof bleedBox>, mirror = false, n = 8): BufferGeometry {
  return grid(w, h, n, n, (u, v) => ({ x: (u - 0.5) * w, y: (0.5 - v) * h, z: 0, uv: surfaceUV(box, (mirror ? 1 - u : u) * w, v * h) }));
}

/** Lit faces glow with their own artwork (backlit film or a lightbox). */
function glow(m: MeshPhysicalMaterial, on: boolean, strength: number) {
  m.emissive = new Color(on ? '#ffffff' : '#000000');
  m.emissiveMap = on ? m.map : null;
  m.emissiveIntensity = on ? strength : 0;
  m.needsUpdate = true;
}

/** A bar of square or round section between two points. */
function bar(bag: Bag, mat: Material, a: Vector3, b: Vector3, r: number, parent: Group, round = true) {
  const d = new Vector3().subVectors(b, a);
  const len = d.length();
  const geo = round ? new CylinderGeometry(r, r, len, 16) : new BoxGeometry(2 * r, len, 2 * r);
  const m = bag.mesh(geo, mat, parent);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  return m;
}

/* -------------------------------------------------------------------------- */
/* Billboard                                                                   */
/* -------------------------------------------------------------------------- */

export function buildBillboard(input: ModelInput): ProductModel {
  const o = input.options;
  const bg = billboardGeometry(o);
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const W = bg.w, H = bg.h;
  const lit = str(o, 'lit', 'on') === 'on';
  const bag = new Bag();
  const group = new Group();
  const art = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  bag.add(art);
  art.normalMap = bag.texture(tiledNormal('paper', W / mm(bg.street ? 60 : 500), H / mm(bg.street ? 60 : 500)));
  art.normalScale = new Vector2(0.16, 0.16);
  const steel = new MeshPhysicalMaterial({ color: new Color('#2a2d31'), roughness: 0.52, metalness: 0.35, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const galv = new MeshPhysicalMaterial({ color: new Color('#a4a9ae'), roughness: 0.48, metalness: 0.75 });
  const concrete = new MeshStandardMaterial({ color: new Color('#b9b6b0'), roughness: 0.95 });
  bag.add(steel); bag.add(galv); bag.add(concrete);
  const lamp = new MeshStandardMaterial({ color: new Color(lit ? '#fff8ea' : '#3a3c40'), emissive: new Color(lit ? '#fff3d6' : '#000000'), emissiveIntensity: lit ? 2.4 : 0, roughness: 0.3 });
  bag.add(lamp);

  if (bg.street) {
    // A 6-sheet street panel: the poster behind glass in a slim aluminium case on two posts.
    const fw = mm(70), fd = mm(150), lift = mm(520);
    const Wc = W + 2 * fw, Hc = H + 2 * fw;
    const caseMat = new MeshPhysicalMaterial({ color: new Color('#3b3e43'), roughness: 0.34, metalness: 0.8, clearcoat: 0.4, clearcoatRoughness: 0.25 });
    bag.add(caseMat);
    const panelG = new Group();
    panelG.position.y = lift + Hc / 2;
    group.add(panelG);
    // The case: a frame with a rounded outer edge, its back closed.
    const frame = rrShape(Wc, Hc, mm(36));
    frame.holes.push(rrShape(W, H, mm(4)));
    bag.mesh(roundedSlab(Wc, Hc, fd, mm(36), mm(10)), caseMat, panelG).position.z = -fd / 2 - mm(9);
    const bezel = bag.mesh(new ShapeGeometry(frame, 24), caseMat, panelG);
    bezel.position.z = mm(1);
    const face = bag.mesh(printFace(W, H, box), art, panelG);
    face.position.z = -mm(6);
    // Glass: its reflection only over the poster (as the framed poster does).
    const glass = new MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.03, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 1.2 });
    bag.add(glass);
    const gl = bag.mesh(new ShapeGeometry(rrShape(W, H, mm(4))), glass, panelG, false);
    gl.position.z = -mm(1);
    // Posts each side, from the ground up the case's edges.
    for (const sgn of [-1, 1]) {
      const post = bag.mesh(new RoundedBoxGeometry(mm(90), lift + Hc * 0.9, mm(110), 2, mm(8)), caseMat, group);
      post.position.set(sgn * (Wc / 2 + mm(45)), (lift + Hc * 0.9) / 2, -fd / 2);
      const foot = bag.mesh(new RoundedBoxGeometry(mm(220), mm(30), mm(260), 2, mm(6)), caseMat, group);
      foot.position.set(post.position.x, mm(15), -fd / 2);
    }
    return finish(0.55);
  }

  // Roadside board: the face in a deep steel frame, the back clad, a head frame on the structure.
  const fw = clamp(H * 0.035, mm(90), mm(170)), fd = mm(260);
  const monopole = str(o, 'mount', 'monopole') !== 'legs';
  const bottom = monopole ? Math.max(mm(2800), H * 0.95) : Math.max(mm(1300), H * 0.42);
  const board = new Group();
  board.position.y = bottom + H / 2;
  group.add(board);
  bag.mesh(printFace(W, H, box, false, 16), art, board);
  for (const [w, h, x, y] of [[W + 2 * fw, fw, 0, H / 2 + fw / 2], [W + 2 * fw, fw, 0, -H / 2 - fw / 2], [fw, H, -W / 2 - fw / 2, 0], [fw, H, W / 2 + fw / 2, 0]] as const) {
    const m = bag.mesh(new RoundedBoxGeometry(w, h, fd, 2, mm(14)), steel, board);
    m.position.set(x, y, -fd / 2 + mm(40));
  }
  const back = bag.mesh(new BoxGeometry(W + 2 * fw, H + 2 * fw, mm(60)), galv, board);
  back.position.z = -fd + mm(10);
  // Stiffeners across the back.
  const zBack = -fd - mm(80);
  for (const k of [-0.36, 0, 0.36]) {
    const rail = bag.mesh(new BoxGeometry(W + fw, mm(160), mm(120)), galv, board);
    rail.position.set(0, k * H, zBack);
  }
  // Structure: one column (with a head frame), or two legs.
  const zCol = zBack - mm(monopole ? 260 : 180);
  const top = bottom + H * 0.62;
  if (monopole) {
    const R = clamp(W * 0.04, mm(260), mm(560));
    const col = bag.mesh(new CylinderGeometry(R * 0.92, R, top, 48), steel, group);
    col.position.set(0, top / 2, zCol - R);
    const head = bag.mesh(new BoxGeometry(W * 0.72, mm(300), mm(380)), steel, board);
    head.position.set(0, top - bottom - H / 2, zCol + mm(60));
    const plate = bag.mesh(new CylinderGeometry(R * 1.9, R * 2.1, mm(260), 48), concrete, group);
    plate.position.set(0, mm(130), zCol - R);
  } else {
    for (const sgn of [-1, 1]) {
      const x = sgn * W * 0.3;
      const leg = bag.mesh(new BoxGeometry(mm(240), top, mm(240)), steel, group);
      leg.position.set(x, top / 2, zCol);
      const pad = bag.mesh(new BoxGeometry(mm(700), mm(200), mm(700)), concrete, group);
      pad.position.set(x, mm(100), zCol);
      // A brace from the leg back down to the ground.
      bar(bag, steel, new Vector3(x, bottom * 0.9, zCol), new Vector3(x, 0, zCol - bottom * 0.75), mm(55), group, false);
    }
  }
  if (monopole) {
    // Catwalk below the face, its railing reaching just under the frame.
    const cw = mm(820), yWalk = bottom - fw - mm(1100);
    const walk = bag.mesh(new BoxGeometry(W + 2 * fw, mm(40), cw), galv, group);
    walk.position.set(0, yWalk, cw / 2 - fd + mm(100));
    const zRail = cw - fd + mm(80), railTop = yWalk + mm(1000);
    const posts = Math.max(3, Math.round(W / mm(1800)) + 1);
    for (let i = 0; i < posts; i++) {
      const x = -W / 2 - fw + ((W + 2 * fw) * i) / (posts - 1);
      bar(bag, galv, new Vector3(x, yWalk, zRail), new Vector3(x, railTop, zRail), mm(22), group);
      // Brackets under the walk, back to the structure.
      bar(bag, galv, new Vector3(x, yWalk - mm(20), zRail), new Vector3(x, yWalk - mm(700), -fd), mm(18), group);
    }
    for (const y of [railTop, yWalk + mm(520)]) {
      const rail = bar(bag, galv, new Vector3(-W / 2 - fw, y, zRail), new Vector3(W / 2 + fw, y, zRail), mm(22), group);
      rail.castShadow = true;
    }
  }
  // Lamp arms over the top edge, their heads tilted back at the face.
  const lamps = Math.max(2, Math.round(W / mm(2400)));
  for (let i = 0; i < lamps; i++) {
    const x = -W / 2 + (W * (i + 0.5)) / lamps;
    const yTop = H / 2 + fw;
    const reach = clamp(H * 0.32, mm(800), mm(1400));
    // They cast no shadow (the lamps are on; their shadows would cross the artwork). With VSM
    // shadows a receiver is drawn into the shadow map too, so they receive none either.
    const arm = bar(bag, steel, new Vector3(x, yTop - mm(40), -mm(60)), new Vector3(x, yTop + mm(260), reach), mm(30), board);
    const headG = new Group();
    headG.position.set(x, yTop + mm(280), reach + mm(60));
    headG.rotation.x = 0.9;
    board.add(headG);
    const head = bag.mesh(new RoundedBoxGeometry(mm(520), mm(110), mm(300), 2, mm(18)), steel, headG, false);
    const lens = bag.mesh(new BoxGeometry(mm(460), mm(8), mm(240)), lamp, headG, false);
    lens.position.y = -mm(56);
    for (const m of [arm, head, lens]) { m.castShadow = false; m.receiveShadow = false; }
  }
  return finish(lit ? 0.05 : 0);

  function finish(glowStrength: number): ProductModel {
    return {
      group,
      info: {},
      pose: () => undefined,
      applyTextures(tex) {
        const t = tex[s.id];
        const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: 0.82, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
        bag.setComposite('face', c);
        applyComposite(art, c, 0.1);
        glow(art, glowStrength > 0 && (bg.street ? lit : true), glowStrength);
      },
      dispose: () => bag.dispose(),
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Shop sign                                                                   */
/* -------------------------------------------------------------------------- */

export function buildShopSign(input: ModelInput): ProductModel {
  const o = input.options;
  const g = shopSignGeometry(o);
  const lit = str(o, 'finish', 'painted') === 'lit';
  const bag = new Bag();
  const group = new Group();
  const iron = new MeshPhysicalMaterial({ color: new Color('#17181a'), roughness: 0.42, metalness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const trim = new MeshPhysicalMaterial({ color: new Color('#1d1e21'), roughness: 0.3, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.12 });
  bag.add(iron); bag.add(trim);
  const wallKind = str(o, 'wall', 'brick');
  const face = wallMaterial(bag, wallKind, input.anisotropy);
  const sideMat = face;
  // A cast-stone coping (on brick) or a painted one (on render).
  const coping = new MeshStandardMaterial({ color: new Color(wallKind === 'render' ? '#d9d3c7' : '#bdb6aa'), roughness: 0.88 });
  bag.add(coping);
  const mats: { id: string; m: MeshPhysicalMaterial; box: ReturnType<typeof bleedBox> }[] = [];
  const printed = (id: string) => {
    const srf = input.dieline.surfaces.find((x) => x.id === id)!;
    const m = printMaterial({ side: FrontSide, bumpScale: 0.3 });
    bag.add(m);
    const entry = { id, m, box: bleedBox(srf) };
    mats.push(entry);
    return entry;
  };
  const W = g.w, H = g.h;

  if (g.kind === 'fascia') {
    // A shopfront: the fascia over a window, in a wall a little wider than the sign.
    const ww = W + mm(900), wh = mm(1950) + H + mm(420);
    const fasciaY = mm(1950) + H / 2;
    const winW = W - mm(200), winTop = fasciaY - H / 2 - mm(120), winBot = mm(480);
    const winH = winTop - winBot;
    const wallD = mm(300);
    const facade = wallWithOpening(bag, face, ww, wh, wallD, sideMat, { x: 0, y: winBot, w: winW, h: winH });
    group.add(facade);
    // The shop inside, behind the glass: a dim room closed on every side, shelves along the back
    // wall lit warm from under each board.
    const room = new MeshStandardMaterial({ color: new Color('#1c1915'), roughness: 0.95 });
    const shelfMat = new MeshStandardMaterial({ color: new Color('#6b5038'), roughness: 0.7 });
    const strip = new MeshStandardMaterial({ color: new Color('#fff1d6'), emissive: new Color('#ffdca8'), emissiveIntensity: 1.6, roughness: 0.4 });
    bag.add(room); bag.add(shelfMat); bag.add(strip);
    // As wide as the window and not deep, so the box never shows past the ends of the facade.
    const RD = mm(620), RW = winW + mm(40), RH = winH + mm(40), rz = -wallD - RD / 2;
    const ry = winBot + winH / 2;
    for (const [w, h, d, x, y, z] of [
      [RW, RH, mm(20), 0, ry, -wallD - RD],
      [RW, mm(20), RD, 0, ry - RH / 2, rz], [RW, mm(20), RD, 0, ry + RH / 2, rz],
      [mm(20), RH, RD, -RW / 2, ry, rz], [mm(20), RH, RD, RW / 2, ry, rz],
    ] as const) {
      const m = bag.mesh(new BoxGeometry(w, h, d), room, group, false);
      m.position.set(x, y, z);
    }
    for (let i = 0; i < 3; i++) {
      const y = winBot + winH * (0.3 + i * 0.24);
      const shelf = bag.mesh(new BoxGeometry(RW - mm(60), mm(30), mm(260)), shelfMat, group, false);
      shelf.position.set(0, y, -wallD - RD + mm(140));
      const light = bag.mesh(new BoxGeometry(RW - mm(120), mm(8), mm(24)), strip, group, false);
      light.position.set(0, y - mm(19), -wallD - RD + mm(250));
    }
    const F = printed('fascia');
    const depth = lit ? mm(140) : mm(45);
    const signG = new Group();
    signG.position.set(0, fasciaY, depth);
    group.add(signG);
    const body = bag.mesh(roundedSlab(W + mm(30), H + mm(30), depth, mm(6), mm(4)), trim, signG);
    body.position.z = -depth / 2;
    const f = bag.mesh(printFace(W, H, F.box, false, 4), F.m, signG);
    f.position.z = mm(0.6);
    // A cornice over it and the window below: a dark frame, glass and a stall riser.
    const cornice = bag.mesh(new RoundedBoxGeometry(W + mm(300), mm(90), mm(160), 2, mm(12)), trim, group);
    cornice.position.set(0, fasciaY + H / 2 + mm(110), mm(80));
    const frame = rrShape(winW + mm(120), winH + mm(120), 0);
    frame.holes.push(rrShape(winW, winH, 0));
    const fr = bag.mesh(new ShapeGeometry(frame), trim, group);
    fr.position.set(0, winBot + winH / 2, mm(30));
    const glass = new MeshPhysicalMaterial({ color: new Color('#1b2126'), roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
    bag.add(glass);
    glass.transparent = true;
    glass.opacity = 0.55;
    const pane = bag.mesh(new BoxGeometry(winW, winH, mm(12)), glass, group, false);
    pane.position.set(0, winBot + winH / 2, -mm(110));
    // Mullions split the window in three.
    for (const k of [-1 / 6, 1 / 6]) {
      const mul = bag.mesh(new BoxGeometry(mm(60), winH, mm(80)), trim, group);
      mul.position.set(k * winW * 2, winBot + winH / 2, -mm(70));
    }
    const sill = bag.mesh(new RoundedBoxGeometry(winW + mm(220), mm(60), mm(140), 2, mm(10)), trim, group);
    sill.position.set(0, winBot - mm(30), mm(60));
    const riser = bag.mesh(new BoxGeometry(winW + mm(120), winBot - mm(60), mm(40)), trim, group);
    riser.position.set(0, (winBot - mm(60)) / 2, mm(10));
    // Gooseneck lamps over a painted fascia.
    if (!lit) {
      const lampMat = new MeshStandardMaterial({ color: new Color('#fff6e4'), emissive: new Color('#ffeccc'), emissiveIntensity: 2, roughness: 0.3 });
      bag.add(lampMat);
      const n = Math.max(2, Math.round(W / mm(1400)));
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + (W * (i + 0.5)) / n;
        const y0 = fasciaY + H / 2 + mm(170);
        const curve = new CatmullRomCurve3([new Vector3(x, y0, mm(40)), new Vector3(x, y0 + mm(180), mm(160)), new Vector3(x, y0 + mm(160), mm(360)), new Vector3(x, y0 + mm(60), mm(440))]);
        bag.mesh(new TubeGeometry(curve, 24, mm(11), 10, false), iron, group);
        const shade = bag.mesh(new CylinderGeometry(mm(40), mm(85), mm(90), 32, 1, true), iron, group);
        shade.position.set(x, y0 + mm(30), mm(450));
        shade.rotation.x = 0.5;
        const bulb = bag.mesh(new CircleGeometry(mm(70), 32), lampMat, group, false);
        bulb.position.set(x, y0 - mm(14), mm(470));
        bulb.rotation.x = Math.PI / 2 + 0.5;
      }
    }
    group.position.z = -mm(150);
    return finish();
  }

  // A hanging sign: a wall to the right, an iron bracket reaching out to the left.
  const T = mm(lit ? 110 : 38);
  const gap = mm(170);
  const armY = mm(2050);
  const signTop = armY - mm(110);
  const wallX = W / 2 + gap;
  const wallW = mm(1500), wallH = mm(2450);
  const w = wall(bag, face, wallW, wallH, mm(260), coping);
  w.rotation.y = -Math.PI / 2;
  w.position.x = wallX;
  group.add(w);
  const signG = new Group();
  signG.position.y = signTop - H / 2;
  group.add(signG);
  const A = printed('side-a'), B = printed('side-b');
  if (g.round) {
    const R = W / 2;
    const disc = (entry: typeof A, mirror: boolean) => {
      const geo = new CircleGeometry(R, 128);
      const pos = geo.getAttribute('position');
      const uv: number[] = [];
      for (let i = 0; i < pos.count; i++) uv.push(...surfaceUV(entry.box, (mirror ? R - pos.getX(i) : pos.getX(i) + R), R - pos.getY(i)));
      geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      return geo;
    };
    const fa = bag.mesh(disc(A, false), A.m, signG);
    fa.position.z = T / 2 + mm(0.3);
    const fb = bag.mesh(disc(B, true), B.m, signG);
    fb.rotation.y = Math.PI;
    fb.position.z = -T / 2 - mm(0.3);
    const rim = bag.mesh(new CylinderGeometry(R, R, T, 128, 1, true), trim, signG);
    rim.rotation.x = Math.PI / 2;
    for (const z of [T / 2, -T / 2]) {
      const ring = bag.mesh(new TorusGeometry(R - mm(6), mm(13), 14, 160), trim, signG);
      ring.position.z = z;
    }
  } else {
    bag.mesh(roundedSlab(W, H, T, mm(6), mm(4)), trim, signG);
    const fa = bag.mesh(printFace(W, H, A.box), A.m, signG);
    fa.position.z = T / 2 + mm(0.3);
    const fb = bag.mesh(printFace(W, H, B.box, true), B.m, signG);
    fb.rotation.y = Math.PI;
    fb.position.z = -T / 2 - mm(0.3);
    // A moulded frame round each face.
    for (const z of [T / 2, -T / 2]) for (const [bw, bh, x, y] of [[W + mm(22), mm(26), 0, H / 2], [W + mm(22), mm(26), 0, -H / 2], [mm(26), H, -W / 2, 0], [mm(26), H, W / 2, 0]] as const) {
      const m = bag.mesh(new RoundedBoxGeometry(bw, bh, mm(26), 2, mm(9)), trim, signG);
      m.position.set(x, y, z);
    }
  }
  // The bracket: a wall plate, the arm, a scrolled brace and two short chains.
  const plate = bag.mesh(new RoundedBoxGeometry(mm(14), mm(480), mm(80), 2, mm(5)), iron, group);
  plate.position.set(wallX - mm(7), armY - mm(200), 0);
  const tip = -W / 2 - mm(90);
  bar(bag, iron, new Vector3(wallX - mm(10), armY, 0), new Vector3(tip, armY, 0), mm(14), group, false);
  const finial = bag.mesh(new SphereGeometry(mm(26), 24, 16), iron, group);
  finial.position.set(tip - mm(18), armY, 0);
  const brace = new CatmullRomCurve3([
    new Vector3(wallX - mm(10), armY - mm(420), 0),
    new Vector3(wallX - mm(140), armY - mm(330), 0),
    new Vector3(wallX - mm(330), armY - mm(150), 0),
    new Vector3(wallX - gap - W * 0.55, armY - mm(14), 0),
  ]);
  bag.mesh(new TubeGeometry(brace, 48, mm(10), 10, false), iron, group);
  // A scroll inside the corner.
  const scroll: Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 3.2, r = mm(110) * (1 - i / 48);
    scroll.push(new Vector3(wallX - mm(150) - Math.cos(a) * r * 0.9, armY - mm(150) + Math.sin(a) * r * 0.9, 0));
  }
  bag.mesh(new TubeGeometry(new CatmullRomCurve3(scroll), 120, mm(7), 8, false), iron, group);
  for (const k of [-0.32, 0.32]) {
    const x = k * W;
    for (let i = 0; i < 3; i++) {
      const link = bag.mesh(new TorusGeometry(mm(16), mm(4), 8, 24), iron, group);
      link.position.set(x, armY - mm(24) - i * mm(26), 0);
      link.rotation.y = i % 2 ? Math.PI / 2 : 0;
      link.scale.y = 1.35;
    }
  }
  return finish();

  function finish(): ProductModel {
    return {
      group,
      info: {},
      pose: () => undefined,
      applyTextures(tex) {
        for (const e of mats) {
          const t = tex[e.id];
          const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: lit ? 0.3 : 0.45, metalness: 0, clearcoat: lit ? 0.6 : 0.3, mode: 'opaque', widthPt: e.box.w, anisotropy: input.anisotropy });
          bag.setComposite(e.id, c);
          applyComposite(e.m, c, 0.12);
          glow(e.m, lit, 0.5);
        }
      },
      dispose: () => bag.dispose(),
    };
  }
}
