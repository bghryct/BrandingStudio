/**
 * Accessory models.
 *
 * Umbrella: eight panels of pongee pulled taut between ribs that follow a sphere (a ridge at each
 * rib), their hems rising to a scallop between the tips, printed from the flat pattern (the same
 * map the dieline draws); under the canopy, the ribs, stretchers, runner and top notch; tip caps,
 * the closure strap hanging from the hem with its snap, a ferrule on top and the shaft down to a
 * grained wooden or black crook or a straight handle. The first panel faces the camera's resting
 * place.
 *
 * Lanyard: a flat-lay. The strap lies in a loop on the floor, printed side up, its two ends in a
 * crimp, then the swivel and trigger hook, a split ring, and the ID badge on its slot.
 *
 * Units are pt; y is up from the floor.
 */
import {
  CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FrontSide, BackSide, Group,
  MeshPhysicalMaterial, MeshStandardMaterial, Path, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import { BADGE, lanyardGeometry, umbrellaGeometry } from '../../products/accessories';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { tiledNormal } from '../assets';
import { Bag, type ModelInput, type ProductModel } from './common';
import { oakGrain } from './aboard';

type Entry = { id: string; m: MeshPhysicalMaterial; box: ReturnType<typeof bleedBox>; base: string; rough: number };

function finish(group: Group, bag: Bag, mats: Entry[], anisotropy: number, info: ProductModel['info'] = {}): ProductModel {
  return {
    group,
    info,
    pose: () => undefined,
    applyTextures(tex) {
      for (const e of mats) {
        const t = tex[e.id];
        const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: e.base, roughness: e.rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: e.box.w, anisotropy });
        bag.setComposite(e.id, c);
        applyComposite(e.m, c, 0.3);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Umbrella                                                                    */
/* -------------------------------------------------------------------------- */

export function buildUmbrella(input: ModelInput): ProductModel {
  const o = input.options;
  const g = umbrellaGeometry(o);
  const handleKind = str(o, 'handle', 'wood');
  const bag = new Bag();
  const group = new Group();
  const N = g.N, Lr = g.Lr, Rs = g.Rs;
  const dphi = (Math.PI * 2) / N;
  const handleH = mm(handleKind === 'straight' ? 125 : 140);
  const Y0 = handleH + mm(g.size.shaft);
  const centre = new Vector3(0, Y0 - Rs, 0);
  // Panel 0 faces the camera's resting place (front left); the panels run clockwise seen from above.
  const az0 = 2.07 + dphi / 2;
  const phiOf = (i: number, u: number) => az0 - (i + u) * dphi;
  const rib = (phi: number, s: number, k = 1) => new Vector3(Rs * Math.sin(s / Rs) * Math.cos(phi) * k, Y0 - Rs * (1 - Math.cos(s / Rs)), Rs * Math.sin(s / Rs) * Math.sin(phi) * k);

  const fabric = new MeshPhysicalMaterial({ color: new Color(g.fabric), roughness: 0.78, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new Color(g.fabric).lerp(new Color('#ffffff'), 0.4), side: DoubleSide });
  const under = new MeshPhysicalMaterial({ color: new Color(g.fabric).multiplyScalar(0.9), roughness: 0.85, sheen: 0.4, sheenRoughness: 0.6, side: BackSide });
  const steel = new MeshPhysicalMaterial({ color: new Color('#1f2023'), roughness: 0.32, metalness: 0.7, clearcoat: 0.5 });
  const chrome = new MeshPhysicalMaterial({ color: new Color('#d9dbdf'), roughness: 0.14, metalness: 1 });
  let grip: MeshPhysicalMaterial;
  if (handleKind === 'wood') {
    // Lacquered beech, stained a warm brown: the grain runs along the crook.
    const map = bag.texture(new CanvasTexture(oakGrain('#a8673a')));
    map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(1, 3);
    map.anisotropy = input.anisotropy;
    grip = new MeshPhysicalMaterial({ map, color: new Color('#c9a58a'), roughness: 0.46, clearcoat: 0.8, clearcoatRoughness: 0.14 });
  } else grip = new MeshPhysicalMaterial({ color: new Color('#1a1a1c'), roughness: 0.6, sheen: 0.3 });
  for (const m of [fabric, under, steel, chrome, grip]) bag.add(m);
  // Polyester pongee: a fine plain weave (about 5 mm a repeat at this scale), over the pattern's box.
  const pattern = bleedBox(input.dieline.surfaces[0]);
  const weave = (m: MeshPhysicalMaterial, k = 1) => {
    m.normalMap = bag.texture(tiledNormal('canvas', pattern.w / mm(5), pattern.h / mm(5)));
    m.normalScale = new Vector2(0.28 * k, 0.28 * k);
  };
  weave(fabric); weave(under, 0.7);

  const mats = new Map<string, Entry>();
  const printed = (id: string) => {
    let e = mats.get(id);
    if (!e) {
      const s = input.dieline.surfaces.find((x) => x.id === id);
      if (!s) return null;
      const m = printMaterial({ side: FrontSide, sheen: 0.18, sheenColor: '#ffffff', bumpScale: 0.3 });
      weave(m);
      bag.add(m);
      e = { id, m, box: bleedBox(s), base: g.fabric, rough: 0.72 };
      mats.set(id, e);
    }
    return e;
  };

  // The canopy, panel by panel.
  for (let i = 0; i < N; i++) {
    const id = g.layout === 'alternate' ? (i % 2 ? 'panel-b' : 'panel-a') : g.layout === 'same' ? 'panel-a' : i === 0 ? 'panel-a' : null;
    const e = id ? printed(id) : null;
    const box = e?.box ?? pattern;
    const geo = grid(1, 1, 18, 30, (u, v) => {
      const vv = v * g.edge(u);
      const s = vv * Lr;
      // Pulled taut across from rib to rib (flatter than the sphere, so each rib is a ridge),
      // with only a breath of billow up the middle of the panel.
      const p = rib(phiOf(i, 0), s).lerp(rib(phiOf(i, 1), s), u);
      const out = p.clone().sub(centre).normalize();
      p.addScaledVector(out, Lr * 0.006 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, vv)));
      const f = g.flat(u, vv);
      return { x: p.x, y: p.y, z: p.z, uv: surfaceUV(box, f.x, f.y) };
    });
    bag.mesh(geo, e ? e.m : fabric, group);
    if (e) bag.mesh(geo, under, group, false);
  }

  // Ribs and their tips, the stretchers, runner and top notch.
  const runnerY = Y0 - Lr * 0.62;
  for (let i = 0; i < N; i++) {
    const phi = phiOf(i, 0);
    const pts: Vector3[] = [];
    for (let k = 0; k <= 16; k++) pts.push(rib(phi, Lr * (0.04 + 0.96 * (k / 16)), 0.985).add(new Vector3(0, -mm(4), 0)));
    bag.mesh(new TubeGeometry(new CatmullRomCurve3(pts), 32, mm(1.7), 6, false), steel, group, false);
    // The tip cap, along the rib past the hem.
    const t = Lr / Rs;
    const dir = new Vector3(Math.cos(t) * Math.cos(phi), -Math.sin(t), Math.cos(t) * Math.sin(phi)).normalize();
    const tip = bag.mesh(new CapsuleGeometry(mm(2.6), mm(13), 4, 10), steel, group);
    tip.position.copy(rib(phi, Lr)).addScaledVector(dir, mm(3));
    tip.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir);
    const a = new Vector3(0, runnerY, 0), b = rib(phi, Lr * 0.45, 0.975).add(new Vector3(0, -mm(6), 0));
    const d = b.clone().sub(a);
    const st = bag.mesh(new CylinderGeometry(mm(1.4), mm(1.4), d.length(), 6), steel, group, false);
    st.position.copy(a).addScaledVector(d, 0.5);
    st.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  }
  // The closure strap, hanging from the hem by the front panel's right-hand rib, its snap near the end.
  {
    const phi = phiOf(1, 0) + 0.03;
    const top = rib(phi, Lr * 0.985, 0.995);
    const radial = new Vector3(Math.cos(phi), 0, Math.sin(phi));
    const across = new Vector3(-Math.sin(phi), 0, Math.cos(phi));
    const L = mm(185), w = mm(25);
    const at = (v: number) => top.clone().add(new Vector3(0, -L * v, 0)).addScaledVector(radial, mm(14) * Math.sin(Math.PI * v * 0.8) - mm(6) * v);
    const strapGeo = grid(1, 1, 2, 24, (u, v) => {
      // Rounded at the end.
      const end = v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1;
      const p = at(v).addScaledVector(across, (u - 0.5) * w * end);
      return { x: p.x, y: p.y, z: p.z, uv: [u, v] };
    });
    const strapMat = new MeshPhysicalMaterial({ color: new Color(g.fabric), roughness: 0.8, sheen: 0.3, sheenRoughness: 0.5, side: DoubleSide });
    weave(strapMat);
    bag.mesh(strapGeo, strapMat, group);
    const snap = bag.mesh(new CylinderGeometry(mm(6), mm(6.5), mm(3), 20), chrome, group);
    const sp = at(0.86).addScaledVector(radial, mm(1.8));
    snap.position.copy(sp);
    snap.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), radial);
  }

  const runner = bag.mesh(new CylinderGeometry(mm(8.5), mm(9.5), mm(48), 20), steel, group);
  runner.position.y = runnerY;
  const notch = bag.mesh(new CylinderGeometry(mm(11), mm(8), mm(26), 20), steel, group, false);
  notch.position.y = Y0 - mm(18);
  // The ferrule over the top, the shaft and the handle.
  const rosette = bag.mesh(new CylinderGeometry(mm(9), mm(12), mm(9), 24), steel, group);
  rosette.position.y = Y0 + mm(3);
  const ferrule = bag.mesh(new CapsuleGeometry(mm(5), mm(34), 6, 16), steel, group);
  ferrule.position.y = Y0 + mm(26);
  const shaft = bag.mesh(new CylinderGeometry(mm(5.5), mm(5.5), Y0 - handleH + mm(10), 16), chrome, group);
  shaft.position.y = (Y0 + handleH) / 2;
  const collar = bag.mesh(new CylinderGeometry(mm(8), mm(8), mm(12), 20), chrome, group);
  collar.position.y = handleH + mm(2);
  if (handleKind === 'straight') {
    const h = bag.mesh(new CapsuleGeometry(mm(15), handleH - mm(30), 8, 24), grip, group);
    h.position.y = handleH / 2;
  } else {
    // The crook: down from the collar, round a 42 mm bend, and up a little.
    const R = mm(42), t = mm(13), yc = t + R;
    const pts: Vector3[] = [new Vector3(0, handleH, 0), new Vector3(0, yc + mm(20), 0)];
    for (let k = 0; k <= 12; k++) { const a = -(k / 12) * Math.PI; pts.push(new Vector3(-R + Math.cos(a) * R, yc + Math.sin(a) * R, 0)); }
    pts.push(new Vector3(-2 * R, yc + mm(22), 0));
    const curve = new CatmullRomCurve3(pts, false, 'centripetal');
    const tube = new TubeGeometry(curve, 64, t, 20, false);
    // Round the tube across the grain's width, along it down its length.
    const uv = tube.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k));
    bag.mesh(tube, grip, group);
    const end = bag.mesh(new SphereGeometry(t, 20, 14), grip, group);
    end.position.copy(pts[pts.length - 1]);
  }
  return finish(group, bag, [...mats.values()], input.anisotropy);
}

/* -------------------------------------------------------------------------- */
/* Lanyard                                                                     */
/* -------------------------------------------------------------------------- */

/** The loop on the floor (mm, x across, z towards the camera), from the crimp round and back. */
const LOOP: [number, number][] = [[-3, 6], [-40, -70], [-105, -180], [-140, -285], [-130, -385], [-82, -447], [0, -470], [82, -447], [130, -385], [140, -285], [105, -180], [40, -70], [3, 6]];

export function buildLanyard(input: ModelInput): ProductModel {
  const g = lanyardGeometry(input.options);
  const bag = new Bag();
  const group = new Group();
  const mats: Entry[] = [];
  const chrome = new MeshPhysicalMaterial({ color: new Color('#dcdee2'), roughness: 0.3, metalness: 1 });
  const pvc = new MeshStandardMaterial({ color: new Color('#f7f7f5'), roughness: 0.4 });
  bag.add(chrome); bag.add(pvc);

  // The strap: the loop scaled to the strap's length, printed side up.
  let curve = new CatmullRomCurve3(LOOP.map(([x, z]) => new Vector3(mm(x), 0, mm(z))), false, 'centripetal');
  const k = g.L / curve.getLength();
  curve = new CatmullRomCurve3(LOOP.map(([x, z]) => new Vector3(mm(x) * k, 0, mm(z) * k)), false, 'centripetal');
  const crimpZ = mm(6) * k;
  const strapS = input.dieline.surfaces.find((s) => s.id === 'strap')!;
  const strapM = printMaterial({ side: FrontSide, sheen: 0.2, sheenColor: '#ffffff', bumpScale: 0.25 });
  bag.add(strapM);
  const strap: Entry = { id: 'strap', m: strapM, box: bleedBox(strapS), base: '#ffffff', rough: 0.5 };
  mats.push(strap);
  const T = mm(1.1);
  const geo = grid(1, 1, 360, 2, (u, v) => {
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const side = new Vector3(-t.z, 0, t.x).normalize();
    // The far end rides over the near one into the crimp.
    const lift = u > 0.93 ? ((u - 0.93) / 0.07) * mm(1.2) : 0;
    const q = p.addScaledVector(side, (v - 0.5) * g.W);
    return { x: q.x, y: T + lift, z: q.z, uv: surfaceUV(strap.box, u * g.L, v * g.W) };
  });
  bag.mesh(geo, strapM, group);

  // The crimp, swivel, trigger hook and split ring.
  const crimp = bag.mesh(new RoundedBoxGeometry(g.W + mm(4), mm(4.5), mm(15), 2, mm(1.5)), chrome, group);
  crimp.position.set(0, mm(2.6), crimpZ + mm(4));
  const swivel = bag.mesh(new CylinderGeometry(mm(3.2), mm(3.2), mm(10), 16), chrome, group);
  swivel.rotation.x = Math.PI / 2;
  swivel.position.set(0, mm(3.2), crimpZ + mm(16));
  const z0 = crimpZ + mm(21);
  const hookPts = [[0, 0], [7, 6], [9.5, 19], [6.5, 32], [0, 40], [-6.5, 32], [-9.5, 19], [-7, 6]].map(([x, z]) => new Vector3(mm(x), mm(1.8), z0 + mm(z)));
  bag.mesh(new TubeGeometry(new CatmullRomCurve3(hookPts, true, 'centripetal'), 64, mm(1.7), 10, true), chrome, group);
  const ring = bag.mesh(new TorusGeometry(mm(9), mm(1.05), 10, 48), chrome, group);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, mm(1.5), z0 + mm(45));

  // The badge, lying below the ring with its slot on it.
  const badgeS = input.dieline.surfaces.find((s) => s.id === 'badge');
  if (badgeS) {
    const Bw = mm(BADGE.w), Bh = mm(BADGE.h), r = mm(BADGE.r);
    const top = z0 + mm(45) + mm(9) - mm(BADGE.slotY + BADGE.slotH / 2);
    // The card in 2D: x across, y = −(z), so it lies face up once turned onto the floor.
    const sx = (x: number) => x - Bw / 2, sy = (y: number) => -(top + y);
    const card = new Shape();
    card.moveTo(sx(r), sy(0));
    card.lineTo(sx(Bw - r), sy(0)); card.quadraticCurveTo(sx(Bw), sy(0), sx(Bw), sy(r));
    card.lineTo(sx(Bw), sy(Bh - r)); card.quadraticCurveTo(sx(Bw), sy(Bh), sx(Bw - r), sy(Bh));
    card.lineTo(sx(r), sy(Bh)); card.quadraticCurveTo(sx(0), sy(Bh), sx(0), sy(Bh - r));
    card.lineTo(sx(0), sy(r)); card.quadraticCurveTo(sx(0), sy(0), sx(r), sy(0));
    const slot = new Path();
    const swd = mm(BADGE.slotW), sh = mm(BADGE.slotH), syy = mm(BADGE.slotY);
    slot.moveTo(sx((Bw - swd) / 2 + sh / 2), sy(syy));
    slot.absarc(sx((Bw - swd) / 2 + sh / 2), sy(syy + sh / 2), sh / 2, Math.PI / 2, Math.PI * 1.5, false);
    slot.lineTo(sx((Bw + swd) / 2 - sh / 2), sy(syy + sh));
    slot.absarc(sx((Bw + swd) / 2 - sh / 2), sy(syy + sh / 2), sh / 2, -Math.PI / 2, Math.PI / 2, false);
    slot.closePath();
    card.holes.push(slot);
    const body = bag.mesh(new ExtrudeGeometry(card, { depth: mm(0.76), bevelEnabled: false, curveSegments: 8 }), pvc, group);
    body.rotation.x = -Math.PI / 2;
    const faceGeo = new ShapeGeometry(card, 8);
    const pos = faceGeo.getAttribute('position');
    const badgeM = printMaterial({ side: FrontSide, bumpScale: 0.1 });
    bag.add(badgeM);
    const badge: Entry = { id: 'badge', m: badgeM, box: bleedBox(badgeS), base: '#ffffff', rough: 0.35 };
    mats.push(badge);
    const uv: number[] = [];
    for (let i = 0; i < pos.count; i++) uv.push(...surfaceUV(badge.box, pos.getX(i) + Bw / 2, -pos.getY(i) - top));
    faceGeo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    const face = bag.mesh(faceGeo, badgeM, group, false);
    face.rotation.x = -Math.PI / 2;
    face.position.y = mm(0.76) + mm(0.05);
  }
  // Centre the flat-lay on the origin.
  group.position.z = -(mm(-470) * k + (badgeS ? z0 + mm(150) : z0 + mm(45))) / 2;
  return finish(group, bag, mats, input.anisotropy, { lying: true });
}
