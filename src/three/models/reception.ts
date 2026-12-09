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
import { shapesOf, traceArt } from '../trace';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
  const brushed = (color: string, rough: number, shine: number) => {
    // Brushed along the letters' run: the grain's ridges tilt the surface up and down, so a
    // highlight spreads across the grain (anisotropy turned a quarter), as on real brushed metal.
    // A face square to the camera mirrors what is in front of the wall, which a studio leaves dim
    // (brass read as mustard): the letters mirror a lit room instead (see roomReflections).
    const mat = new MeshPhysicalMaterial({ color: new Color(color), metalness: 1, roughness: rough, anisotropy: 0.65, anisotropyRotation: Math.PI / 2, clearcoat: 0.15, clearcoatRoughness: 0.3 });
    mat.userData.roomReflections = shine;
    mat.normalMap = bag.texture(tiledNormal('brushed', W / mm(160), H / mm(160)));
    mat.normalScale = new Vector2(0.22, 0.22);
    return mat;
  };
  let faceMat: MeshPhysicalMaterial | MeshStandardMaterial;
  let sideMat: MeshPhysicalMaterial | MeshStandardMaterial;
  let printed: MeshPhysicalMaterial | null = null;
  if (m === 'brushed') faceMat = sideMat = brushed('#c8ccd1', 0.36, 1.1);
  else if (m === 'brass') faceMat = sideMat = brushed('#efcd79', 0.3, 1.6);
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

