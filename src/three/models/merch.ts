/**
 * Merchandise models: an insulated steel water bottle (powder-coated, gloss or brushed steel,
 * printed all the way round its straight wall, with a carry-loop, bamboo or steel cap) and a
 * hardcover notebook (boards wrapped in the printed case, a rounded spine, the text block with
 * its page edges and first ruled page, an elastic closure and a ribbon marker; the front cover
 * opens).
 */
import {
  BoxGeometry, BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, FrontSide, Group, MeshPhysicalMaterial, MeshStandardMaterial,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { notebookGeometry, waterBottleGeometry } from '../../products/merch';
import { mm } from '../../products/geom';
import { bool, str } from '../../products/types';
import { bleedBox, grid, plasticMaterial, printMaterial, profileBetween, revolve, surfaceUV } from '../build';
import { applyComposite, compose } from '../finishing';
import { tiledNormal } from '../assets';
import { Bag, type ModelInput, type ProductModel } from './common';

/* -------------------------------------------------------------------------- */
/* Water bottle                                                                */
/* -------------------------------------------------------------------------- */

export function buildWaterBottle(input: ModelInput): ProductModel {
  const o = input.options;
  const g = waterBottleGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const coat = str(o, 'coat', 'powder');
  const steel = coat === 'steel';
  const color = steel ? '#c4c7ca' : str(o, 'color', '#f2f0eb');
  const rough = steel ? 0.3 : coat === 'gloss' ? 0.16 : 0.6;
  const body = new MeshPhysicalMaterial({
    color: new Color(color), roughness: rough, metalness: steel ? 1 : 0, clearcoat: coat === 'gloss' ? 1 : 0, clearcoatRoughness: 0.05,
  });
  if (steel) { body.anisotropy = 0.6; body.anisotropyRotation = Math.PI / 2; }
  else if (coat === 'powder') { body.normalMap = bag.texture(tiledNormal('paper', 6, 10)); body.normalScale = new Vector2(0.08, 0.08); }
  bag.add(body);
  const { R, H, foot, wallTop, neckR, shoulderH, capH, y0, ph } = g;
  // Foot: a rounded base to the wall, up to the print.
  const base: [number, number][] = [[0, 0], [0, R - foot * 1.2]];
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); base.push([foot * (1 - Math.cos(a)), R - foot + foot * Math.sin(a)]); }
  base.push([y0, R]);
  // Brushed steel needs real vertex tangents: the frame three.js derives per pixel flares white
  // on the plain walls and leaves a seam where they meet the print.
  const wallUV = (f: number, _j: number, y: number): [number, number] => surfaceUV(box, f * g.C, y0 + ph - y);
  const wall = (geo: BufferGeometry) => { if (steel) geo.computeTangents(); return geo; };
  bag.mesh(wall(revolve(base, 128, wallUV)), body, group);
  // The printed band of the wall: the whole circumference, seam at the back.
  const printMat = printMaterial({ side: FrontSide, bumpScale: 0.15 });
  bag.mesh(wall(revolve(profileBetween(() => R, y0, y0 + ph, 6), 192, wallUV)), printMat, group);
  // Wall above the print, the shoulder (a smooth S into the neck) and the neck under the cap.
  bag.mesh(wall(revolve([[y0 + ph, R], [wallTop, R]], 128, wallUV)), body, group);
  // The shoulder and neck turn too fast for a brushed grain to read: the same steel, unbrushed.
  const shoulderMat = body.clone();
  shoulderMat.anisotropy = 0;
  bag.add(shoulderMat);
  const upper: [number, number][] = [[wallTop, R]];
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const e = t * t * (3 - 2 * t);
    upper.push([wallTop + shoulderH * t, R - (R - neckR) * e]);
  }
  const neckTop = H - capH + mm(6);
  upper.push([neckTop, neckR]);
  upper.push([neckTop, neckR * 0.8]);
  bag.mesh(revolve(upper, 128), shoulderMat, group);
  // The cap.
  const capKind = str(o, 'cap', 'loop');
  const capR = neckR + mm(1.8);
  const capY0 = H - capH;
  const capMat = capKind === 'steel'
    ? new MeshPhysicalMaterial({ color: new Color('#c9cccf'), metalness: 1, roughness: 0.28 })
    : capKind === 'bamboo'
      ? new MeshPhysicalMaterial({ color: new Color('#c49a66'), roughness: 0.62 })
      : plasticMaterial(str(o, 'capColor', '#1c1c1f'), 0.4);
  if (capKind === 'bamboo') { capMat.normalMap = bag.texture(tiledNormal('kraft', 2, 2)); capMat.normalScale = new Vector2(0.3, 0.3); }
  bag.add(capMat);
  const rc = mm(3.5);
  const capH0 = capKind === 'loop' ? capH - mm(8) : capH;
  const capProf: [number, number][] = [[capY0, capR - mm(0.6)], [capY0 + mm(1), capR]];
  const top = capY0 + capH0;
  capProf.push([top - rc, capR]);
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); capProf.push([top - rc + rc * Math.sin(a), capR - rc + rc * Math.cos(a)]); }
  capProf.push([top, 0]);
  if (capKind === 'bamboo') {
    // A steel collar with a bamboo top.
    const collar = new MeshPhysicalMaterial({ color: new Color('#cfd2d5'), metalness: 1, roughness: 0.25 });
    bag.add(collar);
    bag.mesh(revolve(profileBetween(() => capR, capY0, capY0 + mm(8), 2), 96), collar, group);
    bag.mesh(revolve(capProf.filter(([y]) => y >= capY0 + mm(8)).length ? [[capY0 + mm(8), capR], ...capProf.filter(([y]) => y > capY0 + mm(8))] : capProf, 96), capMat, group);
  } else {
    bag.mesh(revolve(capProf, 96), capMat, group);
    // Grip ribs on the cap.
    if (capKind === 'steel') {
      for (let i = 0; i < 3; i++) {
        const ring = new TorusGeometry(capR + mm(0.15), mm(0.35), 6, 96);
        ring.rotateX(Math.PI / 2);
        ring.translate(0, capY0 + mm(5) + i * mm(2.2), 0);
        bag.mesh(ring, capMat, group);
      }
    }
  }
  if (capKind === 'loop') {
    // The carry loop: an arch over the cap.
    const lr = capR * 0.62, lh = mm(13);
    const pts: Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI * (i / 24); pts.push(new Vector3(-Math.cos(a) * lr, top - mm(1) + Math.sin(a) * lh, 0)); }
    const loop = new TubeGeometry(new CatmullRomCurve3(pts), 48, mm(2.6), 14, false);
    loop.scale(1, 1, 1.5);
    bag.mesh(loop, capMat, group);
  }
  const dewProfile = profileBetween(() => R, foot, wallTop, 12);
  return {
    group,
    info: { rollRadius: R, dew: { profile: dewProfile, y0: foot, y1: wallTop, materials: [body, printMat] } },
    pose: () => undefined,
    applyTextures(tex) {
      const c = compose({
        art: tex[s.id]?.art ?? null, masks: tex[s.id]?.masks ?? {}, base: color, roughness: rough, metalness: steel ? 1 : 0,
        clearcoat: coat === 'gloss' ? 1 : 0, mode: steel ? 'metal' : 'opaque', widthPt: box.w, anisotropy: input.anisotropy,
      });
      bag.setComposite('wrap', c);
      applyComposite(printMat, c, 0.05);
      printMat.anisotropy = steel ? 0.6 : 0;
      printMat.anisotropyRotation = Math.PI / 2;
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Notebook                                                                    */
/* -------------------------------------------------------------------------- */

type Box2 = { x: number; y: number; w: number; h: number };

/**
 * A cover board lying flat (x across, z down the page, y up), its outer face printed from
 * `panel` of the case wrap and the wrap carried on round its edges. `mirror`: the outer face is
 * underneath (the back board), so the art reads from below.
 */
function coverBoard(w: number, h: number, t: number, panelBox: Box2, box: ReturnType<typeof bleedBox>, mirror: boolean): BufferGeometry {
  const g = new BoxGeometry(w, t, h).toNonIndexed();
  g.translate(w / 2, t / 2, 0);
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    // Depth into the wrap from the outer face (0 on the outer face, t on the inner).
    const outerY = mirror ? 0 : t;
    const d = Math.abs(outerY - y);
    let sx = mirror ? panelBox.x + w - x : panelBox.x + x;
    let sy = panelBox.y + z + h / 2;
    if (Math.abs(nx) > 0.5) sx = nx > 0 ? (mirror ? panelBox.x - d : panelBox.x + w + d) : (mirror ? panelBox.x + w + d : panelBox.x - d);
    if (Math.abs(nz) > 0.5) sy = nz > 0 ? panelBox.y + h + d : panelBox.y - d;
    void ny;
    const [u, v] = surfaceUV(box, sx, sy);
    uv[2 * i] = u; uv[2 * i + 1] = v;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  // Material groups: the inner face (endpaper) apart from the rest.
  g.clearGroups();
  const faces = pos.count / 3;
  let start = 0, cur = -1;
  for (let f = 0; f < faces; f++) {
    const ny = nrm.getY(3 * f);
    const inner = mirror ? ny > 0.5 : ny < -0.5;
    const m = inner ? 1 : 0;
    if (m !== cur) { if (cur >= 0) g.addGroup(start * 3, (f - start) * 3, cur); start = f; cur = m; }
  }
  g.addGroup(start * 3, (faces - start) * 3, cur);
  return g;
}

/** Ruled paper for the first page (lines, dots or squares on the paper colour). */
function pageCanvas(paper: string, ruling: string, wPt: number, hPt: number): HTMLCanvasElement {
  // Rules much heavier than print: a real 0.2 mm line averages away in the mipmaps at mockup
  // scale, while 1 mm reads as fine, faint ruling.
  const k = 6;
  const c = document.createElement('canvas');
  c.width = Math.round((wPt / mm(1)) * k);
  c.height = Math.round((hPt / mm(1)) * k);
  const x = c.getContext('2d')!;
  x.fillStyle = paper;
  x.fillRect(0, 0, c.width, c.height);
  const top = 18 * k, side = 10 * k, foot = 8 * k;
  if (ruling === 'lined') {
    x.strokeStyle = 'rgba(64, 86, 124, 0.6)'; x.lineWidth = 1 * k;
    for (let y = top; y < c.height - foot; y += 6 * k) { x.beginPath(); x.moveTo(side, y); x.lineTo(c.width - side * 0.6, y); x.stroke(); }
  } else if (ruling === 'grid') {
    x.strokeStyle = 'rgba(64, 86, 124, 0.45)'; x.lineWidth = 0.8 * k;
    for (let y = top; y < c.height - foot; y += 5 * k) { x.beginPath(); x.moveTo(side, y); x.lineTo(c.width - side * 0.6, y); x.stroke(); }
    for (let xx = side; xx < c.width - side * 0.5; xx += 5 * k) { x.beginPath(); x.moveTo(xx, top); x.lineTo(xx, c.height - foot); x.stroke(); }
  } else if (ruling === 'dotted') {
    x.fillStyle = 'rgba(64, 86, 124, 0.7)';
    for (let y = top; y < c.height - foot; y += 5 * k) for (let xx = side; xx < c.width - side * 0.5; xx += 5 * k) { x.beginPath(); x.arc(xx, y, 0.7 * k, 0, 7); x.fill(); }
  }
  return c;
}

/** The page edges: fine, slightly uneven lines along the block. */
function edgeCanvas(paper: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = paper;
  x.fillRect(0, 0, 8, 512);
  for (let y = 0; y < 512; y += 2) {
    const a = 0.05 + ((Math.sin(y * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.1;
    x.fillStyle = `rgba(80, 70, 55, ${a})`;
    x.fillRect(0, y, 8, 1);
  }
  return c;
}

export function buildNotebook(input: ModelInput): ProductModel {
  const o = input.options;
  const g = notebookGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const cover = str(o, 'cover', 'printed');
  const lam = str(o, 'lamination', 'matte');
  const substrate = cover === 'kraft' ? '#b48a5c' : cover === 'cloth' ? str(o, 'cloth', '#27384a') : '#ffffff';
  const coverRough = cover === 'printed' ? (lam === 'gloss' ? 0.22 : lam === 'soft-touch' ? 0.88 : 0.62) : cover === 'cloth' ? 0.9 : 0.8;
  const paper = str(o, 'paper', '#f6f1e6');
  const endpaper = str(o, 'endpaper', '#e8e1d2');

  const outer = printMaterial({ side: FrontSide, sheen: cover === 'cloth' || lam === 'soft-touch' ? 0.35 : 0, bumpScale: cover === 'cloth' ? 1.2 : 0.4 });
  outer.normalMap = bag.texture(tiledNormal(cover === 'cloth' ? 'canvas' : cover === 'kraft' ? 'kraft' : 'paper', box.w / mm(cover === 'cloth' ? 8 : 20), box.h / mm(cover === 'cloth' ? 8 : 20)));
  outer.normalScale = new Vector2(cover === 'cloth' ? 0.5 : 0.18, cover === 'cloth' ? 0.5 : 0.18);
  const inner = new MeshStandardMaterial({ color: new Color(endpaper), roughness: 0.9 });
  bag.add(outer); bag.add(inner);

  const { board: t, blockT, W, H, Wc, Hc } = g;
  // Lying flat, spine on the left (x = 0), head away from the camera (−z).
  const back = coverBoard(Wc, Hc, t, g.back, box, true);
  bag.mesh(back, [outer, inner], group);

  // Text block: page edges round three sides, the first page on top.
  const pageTex = new CanvasTexture(pageCanvas(paper, str(o, 'ruling', 'lined'), W, H));
  pageTex.colorSpace = SRGBColorSpace;
  pageTex.anisotropy = input.anisotropy;
  const edgeTex = new CanvasTexture(edgeCanvas(paper));
  edgeTex.colorSpace = SRGBColorSpace;
  bag.texture(pageTex); bag.texture(edgeTex);
  const pageMat = new MeshStandardMaterial({ map: pageTex, roughness: 0.92 });
  const edgeMat = new MeshStandardMaterial({ map: edgeTex, roughness: 0.95 });
  bag.add(pageMat); bag.add(edgeMat);
  const blockGeo = new BoxGeometry(W - mm(1.5), blockT, H);
  // BoxGeometry face order: +x, −x, +y, −y, +z, −z.
  blockGeo.translate(mm(1.5) + (W - mm(1.5)) / 2, t + blockT / 2, 0);
  bag.mesh(blockGeo, [edgeMat, edgeMat, pageMat, edgeMat, edgeMat, edgeMat], group);

  // Spine: a rounded back from the back board up to the front board, printed from the spine
  // and the joints either side of it.
  const T = 2 * t + blockT;
  const bulge = Math.min(T * 0.28, mm(3.5));
  const sx0 = g.back.x + g.back.w, sx1 = g.front.x;
  const spine = grid(1, 1, 24, 8, (u, v) => {
    const a = Math.PI * u;
    return { x: -bulge * Math.sin(a) + mm(0.6) * (1 - Math.sin(a)), y: (T * (1 - Math.cos(a))) / 2, z: -Hc / 2 + v * Hc, uv: surfaceUV(box, sx0 + (sx1 - sx0) * u, g.spineBox.y + v * Hc) };
  });
  // grid() winds its faces for a sheet seen from +y; the spine faces −x, so turn it round.
  const idx = spine.getIndex()!;
  for (let i = 0; i < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
  spine.computeVertexNormals();
  bag.mesh(spine, outer, group);

  // Front board on a hinge at the spine; it opens towards the left.
  const hinge = new Group();
  hinge.position.set(0, t + blockT, 0);
  const frontGeo = coverBoard(Wc, Hc, t, g.front, box, false);
  bag.mesh(frontGeo, [outer, inner], hinge);
  group.add(hinge);

  // Elastic closure, round the whole book near the fore-edge.
  const elastic = new Group();
  if (bool(o, 'elastic', true)) {
    const em = new MeshStandardMaterial({ color: new Color(str(o, 'elasticColor', '#1d1d20')), roughness: 0.7 });
    bag.add(em);
    const ew = mm(6), ex = Wc - mm(16), lift = mm(0.6);
    const strip = (y: number, z0: number, z1: number) => { const b = new BoxGeometry(ew, mm(0.7), z1 - z0); b.translate(ex, y, (z0 + z1) / 2); return b; };
    bag.mesh(strip(T + lift, -Hc / 2 - lift, Hc / 2 + lift), em, elastic);
    bag.mesh(strip(-lift, -Hc / 2 - lift, Hc / 2 + lift), em, elastic);
    for (const z of [-Hc / 2 - lift, Hc / 2 + lift]) {
      const b = new BoxGeometry(ew, T + 2 * lift, mm(0.7));
      b.translate(ex, T / 2, z);
      bag.mesh(b, em, elastic);
    }
    group.add(elastic);
  }

  // Ribbon marker: out of the tail of the block, down onto the table and lying there.
  if (bool(o, 'ribbon', true)) {
    const rm = new MeshStandardMaterial({ color: new Color(str(o, 'ribbonColor', '#c0392b')), roughness: 0.45, side: DoubleSide });
    bag.add(rm);
    const rx = mm(22), rw = mm(5.5);
    const yMid = t + blockT * 0.55;
    const path = new CatmullRomCurve3([
      new Vector3(rx, yMid, H / 2 - mm(4)), new Vector3(rx, yMid, H / 2 + mm(1)), new Vector3(rx + mm(1), yMid * 0.5, H / 2 + mm(5)),
      new Vector3(rx + mm(3), mm(1.2), H / 2 + mm(12)), new Vector3(rx + mm(8), mm(1), H / 2 + mm(34)), new Vector3(rx + mm(12), mm(1), H / 2 + mm(52)),
    ]);
    const n = 40;
    const ribbon = grid(1, 1, 1, n, (u, v) => {
      const p = path.getPoint(v);
      const tan = path.getTangent(v);
      const side = new Vector3(0, 1, 0).cross(tan).normalize();
      if (side.lengthSq() < 0.5) side.set(1, 0, 0);
      // A swallow-tail cut at the end.
      const notch = v > 0.97 ? (1 - Math.abs(u - 0.5) * 2) * mm(4) * ((v - 0.97) / 0.03) : 0;
      const q = p.clone().addScaledVector(side, (u - 0.5) * rw).addScaledVector(tan, -notch);
      return { x: q.x, y: q.y, z: q.z, uv: [u, v] };
    });
    bag.mesh(ribbon, rm, group);
  }

  // The whole book centred on the origin (inside a root the studio is free to move).
  const root = new Group();
  group.position.x = -Wc / 2;
  root.add(group);

  return {
    group: root,
    info: { lying: true, hasOpen: true },
    pose({ open }) {
      const a = Math.max(0, Math.min(1, open));
      // Ease the cover open to ~160°, past upright so the first page shows.
      const e = a * a * (3 - 2 * a);
      hinge.rotation.z = e * Math.PI * 0.89;
      elastic.visible = a < 0.02;
    },
    applyTextures(tex) {
      const c = compose({
        art: tex[s.id]?.art ?? null, masks: tex[s.id]?.masks ?? {}, base: substrate, roughness: coverRough, metalness: 0,
        clearcoat: cover === 'printed' && lam === 'gloss' ? 1 : 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy,
      });
      bag.setComposite('cover', c);
      applyComposite(outer, c, 0.06);
    },
    dispose: () => bag.dispose(),
  };
}
