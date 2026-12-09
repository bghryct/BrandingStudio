/**
 * A panel van in its livery. The body is the side profile from the dieline extruded across the
 * van's width with rounded edges; the wrap prints on its two flat flanks (the extrusion's caps),
 * so the artwork follows the silhouette exactly, and the rear doors and the bonnet carry sheets of
 * their own. Glass, wheels in their arches, bumpers, grille, lamps and mirrors finish it.
 *
 * Units are pt; y is up from the ground; the front points along −x, so the camera's resting
 * place at the front left sees the left flank (+z) and the nose.
 */
import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FrontSide, Group, LatheGeometry, Matrix4,
  MeshPhysicalMaterial, MeshStandardMaterial, Shape, ShapeGeometry, Vector2, Vector3, type BufferGeometry, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mm } from '../../products/geom';
import { vanGeometry, vanNose, vanProfile, vanWindow } from '../../products/vehicle';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';

export function buildVan(input: ModelInput): ProductModel {
  const g = vanGeometry(input.options);
  const s = g.size;
  const L = g.L, Wd = mm(s.W);
  const bag = new Bag();
  const group = new Group();
  const X = (x: number) => mm(x) - L / 2;
  const top = mm(s.roof);

  const metal = g.paint.value === 'silver' ? 0.6 : g.paint.value === 'grey' ? 0.45 : 0.05;
  const paint = new MeshPhysicalMaterial({ color: new Color(g.paint.color), roughness: 0.3, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.05 });
  const plastic = new MeshStandardMaterial({ color: new Color('#26282c'), roughness: 0.62, metalness: 0 });
  const rubber = new MeshStandardMaterial({ color: new Color('#141416'), roughness: 0.88, metalness: 0, side: DoubleSide });
  const glass = new MeshPhysicalMaterial({ color: new Color('#0c1013'), roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 });
  const rimMat = new MeshPhysicalMaterial({ color: new Color('#a9aeb4'), roughness: 0.32, metalness: 0.85, clearcoat: 0.4 });
  const lamp = new MeshPhysicalMaterial({ color: new Color('#e9eef2'), roughness: 0.08, metalness: 0.3, clearcoat: 1, emissive: new Color('#ffffff'), emissiveIntensity: 0.12 });
  const tail = new MeshPhysicalMaterial({ color: new Color('#8e1414'), roughness: 0.15, clearcoat: 1, emissive: new Color('#ff2a1a'), emissiveIntensity: 0.25 });
  for (const m of [paint, plastic, rubber, glass, rimMat, lamp, tail]) bag.add(m);

  const surf = (id: string) => input.dieline.surfaces.find((x) => x.id === id)!;
  const mats: { id: string; m: MeshPhysicalMaterial; box: ReturnType<typeof bleedBox> }[] = [];
  const printed = (id: string) => {
    const m = printMaterial({ side: FrontSide, bumpScale: 0.15 });
    bag.add(m);
    const e = { id, m, box: bleedBox(surf(id)) };
    mats.push(e);
    return e;
  };
  const left = printed('left'), right = printed('right'), rear = printed('rear'), bonnet = printed('bonnet');

  // The body: the profile extruded across the width, its edges rounded; the flanks are the caps.
  const prof = vanProfile(s).map(([x, z]) => new Vector2(X(x), mm(z)));
  const bev = mm(24);
  let body: BufferGeometry = new ExtrudeGeometry(new Shape(prof), { depth: Wd - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 6, curveSegments: 12, steps: 1 });
  body.translate(0, 0, -(Wd / 2 - bev));
  body = toCreasedNormals(body, Math.PI / 5);
  {
    // The caps come first in the geometry (the −z one, then the +z one); give each the UVs of its
    // flank's artwork and a material of its own.
    const caps = body.groups[0];
    const half = caps.count / 2;
    const pos = body.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = caps.start; i < caps.start + caps.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const sx = z > 0 ? x + L / 2 : L / 2 - x;
      const [u, v] = surfaceUV(left.box, sx, top - y);
      uv[2 * i] = u; uv[2 * i + 1] = v;
    }
    body.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    const firstPositive = pos.getZ(caps.start) > 0;
    const rest = body.groups[1];
    body.clearGroups();
    body.addGroup(caps.start, half, firstPositive ? 1 : 2);
    body.addGroup(caps.start + half, half, firstPositive ? 2 : 1);
    body.addGroup(rest.start, pos.count - rest.start, 0);
  }
  bag.mesh(body, [paint, left.m, right.m], group);

  // Glass in the cab doors, over a rubber surround.
  const winPts = vanWindow(s).map(([x, z]) => new Vector2(X(x), mm(z)));
  const centroid = winPts.reduce((a, p) => a.add(p.clone().divideScalar(winPts.length)), new Vector2());
  const grow = (pts: Vector2[], d: number) => pts.map((p) => p.clone().sub(centroid).multiplyScalar(1 + d / 400).add(centroid));
  for (const side of [1, -1]) {
    const seal = bag.mesh(new ShapeGeometry(new Shape(grow(winPts, 30))), rubber, group, false);
    const pane = bag.mesh(new ShapeGeometry(new Shape(grow(winPts, 4))), glass, group, false);
    seal.position.z = side * (Wd / 2 + mm(0.6));
    pane.position.z = side * (Wd / 2 + mm(1.2));
    if (side < 0) { seal.rotation.y = Math.PI; pane.rotation.y = Math.PI; seal.scale.x = -1; pane.scale.x = -1; }
  }

  // A flat sheet laid on a slope or face: local x → `ax`, local y → `ay`, facing `n`.
  const place = (geo: BufferGeometry, centre: Vector3, ax: Vector3, ay: Vector3, n: Vector3) => {
    geo.applyMatrix4(new Matrix4().makeBasis(ax, ay, n).setPosition(centre));
    return geo;
  };

  // The windscreen on the slope from the bonnet to the roof.
  {
    const [bx, bz] = s.base, [sx, sz] = s.screen;
    const a = new Vector3(X(bx), mm(bz), 0), b = new Vector3(X(sx - 40), mm(sz - 60), 0);
    const d = b.clone().sub(a);
    const len = d.length();
    d.normalize();
    const n = new Vector3(-d.y, d.x, 0);
    const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, mm(1.5));
    bag.mesh(place(new BoxGeometry(Wd - mm(150), len - mm(70), mm(4)), c, new Vector3(0, 0, 1), d, n), glass, group, false);
    bag.mesh(place(new BoxGeometry(Wd - mm(110), len - mm(30), mm(2)), c.clone().addScaledVector(n, -mm(1.5)), new Vector3(0, 0, 1), d, n), rubber, group, false);
  }

  // The bonnet's sheet on its slope, the top towards the windscreen.
  {
    const nose = vanNose(s);
    const a = new Vector3(X(nose[0]), mm(nose[1]), 0), b = new Vector3(X(s.base[0]), mm(s.base[1]), 0);
    const d = b.clone().sub(a).normalize();
    const n = new Vector3(-d.y, d.x, 0);
    const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, mm(1));
    const B = g.bonnet;
    bag.mesh(place(grid(B.w, B.h, 6, 6, (u, v) => ({ x: (u - 0.5) * B.w, y: (0.5 - v) * B.h, z: 0, uv: surfaceUV(bonnet.box, u * B.w, v * B.h) })), c, new Vector3(0, 0, 1), d, n), bonnet.m, group, false);
  }

  // The rear doors' sheet and their windows, facing +x (the sheet's right is the van's −z).
  {
    const R = g.rear;
    const c = new Vector3(L / 2 + mm(1), R.bottom + R.h / 2, 0);
    const ax = new Vector3(0, 0, -1), ay = new Vector3(0, 1, 0), n = new Vector3(1, 0, 0);
    bag.mesh(place(grid(R.w, R.h, 6, 6, (u, v) => ({ x: (u - 0.5) * R.w, y: (0.5 - v) * R.h, z: 0, uv: surfaceUV(rear.box, u * R.w, v * R.h) })), c, ax, ay, n), rear.m, group, false);
    for (const hole of surf('rear').holes ?? []) {
      const pts = hole.map((p) => new Vector2(p.x - R.w / 2, R.h / 2 - p.y));
      bag.mesh(place(new ShapeGeometry(new Shape(pts)), c.clone().addScaledVector(n, mm(0.8)), ax, ay, n), glass, group, false);
    }
    // The gap between the two doors, the handle and the tail lamps.
    bag.mesh(place(new BoxGeometry(mm(8), R.h, mm(1)), c.clone().addScaledVector(n, mm(0.9)), ax, ay, n), rubber, group, false);
    const handle = bag.mesh(new RoundedBoxGeometry(mm(30), mm(55), mm(210), 2, mm(12)), plastic, group);
    handle.position.set(L / 2 + mm(12), R.bottom + R.h * 0.42, -mm(150));
    for (const side of [1, -1]) {
      const t = bag.mesh(new RoundedBoxGeometry(mm(45), mm(640), mm(90), 3, mm(16)), tail, group);
      t.position.set(L / 2 + mm(6), mm(s.sill + 640), side * (Wd / 2 - mm(52)));
    }
  }

  // Bumpers, grille, headlamps.
  const box = (w: number, h: number, d: number, r: number, mat: Material, x: number, y: number, z: number, shadow = true) => {
    const m = bag.mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, group, shadow);
    m.position.set(x, y, z);
    return m;
  };
  box(mm(200), mm(300), Wd + mm(24), mm(60), plastic, X(55), mm(s.sill + 110), 0);
  box(mm(190), mm(250), Wd + mm(24), mm(60), plastic, L / 2 - mm(55), mm(s.sill + 85), 0);
  const grilleTop = s.bumper + 50, grilleBot = s.sill + 270;
  box(mm(50), mm(grilleTop - grilleBot), Wd - mm(940), mm(18), plastic, X(6), mm((grilleTop + grilleBot) / 2), 0);
  for (let i = 1; i < 4; i++) box(mm(14), mm(14), Wd - mm(980), mm(6), rubber, X(-16), mm(grilleBot + ((grilleTop - grilleBot) * i) / 4), 0, false);
  for (const side of [1, -1]) {
    box(mm(70), mm(150), mm(340), mm(30), lamp, X(18), mm(s.bumper + 15), side * (Wd / 2 - mm(250)), false);
    // Mirror on its arm, and the door handle.
    box(mm(110), mm(270), mm(180), mm(40), plastic, X(s.base[0] + 160), mm(s.belt + 150), side * (Wd / 2 + mm(170)));
    box(mm(60), mm(50), mm(170), mm(20), plastic, X(s.base[0] + 200), mm(s.belt + 40), side * (Wd / 2 + mm(70)));
    box(mm(190), mm(42), mm(26), mm(12), plastic, X(s.cab - 250), mm(s.belt - 80), side * (Wd / 2 + mm(8)));
  }

  // Wheels: tyre, rim and hub, in dark arches over an underbody.
  const tw = mm(Math.round(s.tyre * 0.62)), R0 = mm(s.tyre), ri = R0 * 0.62;
  const tyreProfile: Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    // A squarish section: flat tread, rounded shoulders, sidewalls down to the rim.
    const ex = 6;
    const cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 2 / ex), cy = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 2 / ex);
    tyreProfile.push(new Vector2(ri + (R0 - ri) * (0.5 + 0.5 * cx), (tw / 2) * cy));
  }
  const tyreGeo = new LatheGeometry(tyreProfile.reverse(), 72);
  const arch = (s.tyre + 55);
  const archA = Math.asin(Math.min(1, (s.sill - s.tyre) / arch));
  for (const ax of [s.fx, s.rx]) {
    for (const side of [1, -1]) {
      const wheel = new Group();
      wheel.position.set(X(ax), R0, side * (Wd / 2 - tw / 2 - mm(20)));
      group.add(wheel);
      const t = bag.mesh(tyreGeo.clone(), rubber, wheel);
      t.rotation.x = Math.PI / 2;
      const rim = bag.mesh(new CylinderGeometry(ri * 0.99, ri * 0.99, tw * 0.7, 48), rimMat, wheel);
      rim.rotation.x = Math.PI / 2;
      const hub = bag.mesh(new CylinderGeometry(ri * 0.34, ri * 0.4, tw * 0.76, 32), plastic, wheel);
      hub.rotation.x = Math.PI / 2;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const hole = bag.mesh(new CylinderGeometry(ri * 0.13, ri * 0.13, tw * 0.71, 16), plastic, wheel, false);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(Math.cos(a) * ri * 0.66, Math.sin(a) * ri * 0.66, 0);
      }
    }
    const liner = bag.mesh(new CylinderGeometry(mm(arch - 3), mm(arch - 3), Wd - mm(8), 40, 1, true, archA + Math.PI / 2, Math.PI - 2 * archA), rubber, group, false);
    liner.rotation.x = Math.PI / 2;
    liner.position.set(X(ax), R0, 0);
  }
  tyreGeo.dispose();
  const under = bag.mesh(new BoxGeometry(L - mm(500), mm(s.sill - 180), Wd - 2 * (tw + mm(70))), rubber, group, false);
  under.position.set(0, mm((s.sill + 180) / 2), 0);

  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      for (const e of mats) {
        const t = tex[e.id];
        const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: g.paint.color, roughness: 0.28, metalness: 0, clearcoat: 0.9, mode: 'opaque', widthPt: e.box.w, anisotropy: input.anisotropy });
        bag.setComposite(e.id, c);
        applyComposite(e.m, c, 0.05);
      }
    },
    dispose: () => bag.dispose(),
  };
}
