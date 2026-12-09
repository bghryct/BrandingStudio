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
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FrontSide, Group, LatheGeometry, Matrix4,
  MeshPhysicalMaterial, MeshStandardMaterial, Path, PlaneGeometry, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, type BufferGeometry, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mm } from '../../products/geom';
import { vanGeometry, vanNose, vanProfile, vanWindow } from '../../products/vehicle';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';
import { context2d, createCanvas } from '../texutil';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * What tinted glass shows in a studio: the sky above going dark towards the ground, crossed by
 * two soft streaks of light. Painted into the glass so it never reads as a flat black cut-out.
 */
function glassReflection(): HTMLCanvasElement {
  const S = 256;
  const cv = createCanvas(S, S);
  const c = context2d(cv);
  const sky = c.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, '#5d6873'); sky.addColorStop(0.45, '#232a31'); sky.addColorStop(1, '#090b0d');
  c.fillStyle = sky; c.fillRect(0, 0, S, S);
  c.save();
  c.translate(S / 2, S / 2); c.rotate(-0.55); c.translate(-S / 2, -S / 2);
  for (const [x, w, a] of [[0.34, 0.16, 0.22], [0.56, 0.05, 0.16]] as const) {
    const g = c.createLinearGradient(S * x - S * w, 0, S * x + S * w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(235,242,248,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(-S, -S, S * 3, S * 3);
  }
  c.restore();
  return cv;
}

/** UVs over a flat geometry's own bounds in its XY plane, 0–1 both ways (v up). */
function boundsUV(geo: BufferGeometry): BufferGeometry {
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = (pos.getX(i) - b.min.x) / Math.max(1e-6, b.max.x - b.min.x);
    uv[2 * i + 1] = (pos.getY(i) - b.min.y) / Math.max(1e-6, b.max.y - b.min.y);
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geo;
}

/** A number plate: the brand as a vanity registration in black on white. */
function plateCanvas(text: string): HTMLCanvasElement {
  const W = 1040, H = 220;
  const cv = createCanvas(W, H);
  const c = context2d(cv);
  c.fillStyle = '#f4f3ee'; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#1b1b1d'; c.lineWidth = 10; c.strokeRect(14, 14, W - 28, H - 28);
  c.fillStyle = '#141416';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  let size = 150;
  c.font = `700 ${size}px "DIN Alternate", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  while (c.measureText(text).width > W - 120 && size > 60) { size -= 6; c.font = `700 ${size}px "DIN Alternate", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; }
  c.fillText(text, W / 2, H / 2 + 6);
  return cv;
}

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
  const reflection = bag.texture(new CanvasTexture(glassReflection()));
  reflection.colorSpace = SRGBColorSpace;
  const glass = new MeshPhysicalMaterial({ color: new Color('#ffffff'), map: reflection, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1 });
  const housing = new MeshPhysicalMaterial({ color: new Color('#2b2e33'), roughness: 0.22, metalness: 0.7, clearcoat: 0.6 });
  const reflector = new MeshPhysicalMaterial({ color: new Color('#8d939b'), roughness: 0.12, metalness: 0.95, clearcoat: 1, clearcoatRoughness: 0.03 });
  const lens = new MeshPhysicalMaterial({ color: new Color('#f4f8fc'), roughness: 0.05, metalness: 0.1, clearcoat: 1, emissive: new Color('#eef6ff'), emissiveIntensity: 0.35 });
  bag.add(reflector); bag.add(lens);
  const amber = new MeshPhysicalMaterial({ color: new Color('#d9861c'), roughness: 0.15, clearcoat: 1, emissive: new Color('#ff9a1f'), emissiveIntensity: 0.2 });
  const brake = new MeshStandardMaterial({ color: new Color('#3b3d40'), roughness: 0.55, metalness: 0.7 });
  bag.add(housing); bag.add(amber); bag.add(brake);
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
    const pane = bag.mesh(boundsUV(new ShapeGeometry(new Shape(grow(winPts, 4)))), glass, group, false);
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
    // Wipers parked along the bottom of the screen, each arm on its spindle.
    for (const [zc, lenW] of [[-0.2, 0.4], [0.19, 0.36]] as const) {
      const at = a.clone().addScaledVector(d, mm(95)).addScaledVector(n, mm(9));
      at.z = zc * Wd;
      const blade = new BoxGeometry(Wd * lenW, mm(16), mm(12));
      blade.rotateZ(0.07);
      bag.mesh(place(blade, at, new Vector3(0, 0, 1), d, n), rubber, group);
      const spindle = new CylinderGeometry(mm(16), mm(20), mm(22), 16);
      spindle.rotateX(Math.PI / 2);
      bag.mesh(place(spindle, a.clone().addScaledVector(d, mm(60)).addScaledVector(n, mm(8)).setZ(zc * Wd + (zc < 0 ? -1 : 1) * Wd * lenW * 0.45), new Vector3(0, 0, 1), d, n), plastic, group);
    }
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
      bag.mesh(place(boundsUV(new ShapeGeometry(new Shape(pts))), c.clone().addScaledVector(n, mm(0.8)), ax, ay, n), glass, group, false);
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
    // Headlamp: a dark chrome housing under a clear lens, two projectors and an amber indicator.
    const lz = side * (Wd / 2 - mm(250)), ly = mm(s.bumper + 15);
    box(mm(64), mm(200), mm(420), mm(34), housing, X(20), ly, lz, false);
    box(mm(10), mm(170), mm(390), mm(4), reflector, X(-13), ly, lz, false);
    for (const dz of [-mm(95), mm(72)]) {
      const r = dz < 0 ? mm(60) : mm(48);
      // A chrome bowl, a ring round it and the lens in the middle.
      const bowl = bag.mesh(new SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), reflector, group, false);
      bowl.rotation.z = Math.PI / 2;
      bowl.scale.y = 0.35;
      bowl.position.set(X(-8), ly + mm(8), lz + side * dz);
      const ring = bag.mesh(new CylinderGeometry(r + mm(8), r + mm(8), mm(10), 40, 1, true), housing, group, false);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(X(-20), ly + mm(8), lz + side * dz);
      const core = bag.mesh(new SphereGeometry(r * 0.42, 24, 12), lens, group, false);
      core.scale.x = 0.5;
      core.position.set(X(-22), ly + mm(8), lz + side * dz);
    }
    box(mm(12), mm(40), mm(120), mm(8), amber, X(-19), ly - mm(60), lz + side * mm(140), false);
    // The side repeater on the front wing, over the wheel arch (clear of the door's artwork).
    box(mm(70), mm(26), mm(16), mm(8), amber, X(s.fx + 20), mm(2 * s.tyre + 55 + 130), side * (Wd / 2 + mm(4)), false);
    // Mirror on its arm, and the door handle.
    box(mm(110), mm(270), mm(180), mm(40), plastic, X(s.base[0] + 160), mm(s.belt + 150), side * (Wd / 2 + mm(170)));
    box(mm(60), mm(50), mm(170), mm(20), plastic, X(s.base[0] + 200), mm(s.belt + 40), side * (Wd / 2 + mm(70)));
    box(mm(190), mm(42), mm(26), mm(12), plastic, X(s.cab - 250), mm(s.belt - 80), side * (Wd / 2 + mm(8)));
  }

  // Number plates, front and rear: the brand as a vanity registration.
  {
    // Whole words where they fit a plate ("CITRUS CO"), else the first word.
    const words = (input.brand?.name ?? '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const reg = (words.join(' ').length <= 9 ? words.join(' ') : words[0]?.slice(0, 8)) || 'BRAND 1';
    const tex = bag.texture(new CanvasTexture(plateCanvas(reg)));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = input.anisotropy;
    const plateMat = new MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.1 });
    bag.add(plateMat);
    const pw = mm(520), ph = mm(110);
    for (const [xFace, nx, y] of [[X(-46), -1, mm(s.sill + 120)], [L / 2 + mm(41), 1, mm(s.sill + 95)]] as const) {
      const n = new Vector3(nx, 0, 0), ax = new Vector3(0, 0, -nx), ay = new Vector3(0, 1, 0);
      bag.mesh(place(new BoxGeometry(pw + mm(16), ph + mm(16), mm(6)), new Vector3(xFace, y, 0), ax, ay, n), rubber, group, false);
      bag.mesh(place(new PlaneGeometry(pw, ph), new Vector3(xFace + nx * mm(3.5), y, 0), ax, ay, n), plateMat, group, false);
    }
  }

  // Shut lines where the wrap is cut: the cab doors, the sliding door and its rail (right side),
  // and round the bonnet. Thin dark gaps laid on the flanks.
  {
    const gapMat = new MeshStandardMaterial({ color: new Color('#0d0d0f'), roughness: 0.8 });
    bag.add(gapMat);
    const line = (pts: [number, number][], side: number, w = mm(7)) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = new Vector3(X(pts[i][0]), mm(pts[i][1]), 0), b = new Vector3(X(pts[i + 1][0]), mm(pts[i + 1][1]), 0);
        const d = b.clone().sub(a);
        const seg = bag.mesh(new BoxGeometry(w, d.length() + w, mm(1.2)), gapMat, group, false);
        seg.position.copy(a).addScaledVector(d, 0.5).setZ(side * (Wd / 2 + mm(0.9)));
        seg.rotation.z = Math.atan2(d.y, d.x) - Math.PI / 2;
      }
    };
    const [bx, bz] = s.base, [sx, sz] = s.screen;
    const slope = (sx - bx) / (sz - bz);
    // The door's leading edge runs a little ahead of its window, parallel to the windscreen.
    const edge = (z: number) => bx + (z - bz) * slope + 130;
    const doorX = edge(s.belt);
    // Round the back of the front wheel arch (60 mm clear of it) until it meets that edge.
    const ar = s.tyre + 55 + 60;
    const aFrom = Math.asin(clamp((s.sill + 60 - s.tyre) / ar, -1, 1));
    const aTo = Math.acos(clamp((doorX - s.fx) / ar, -1, 1));
    const round: [number, number][] = [];
    for (let i = 0; i <= 8; i++) { const a = aFrom + ((aTo - aFrom) * i) / 8; round.push([s.fx + Math.cos(a) * ar, s.tyre + Math.sin(a) * ar]); }
    for (const side of [1, -1]) {
      // The cab door: its rear edge (where the wrap is cut), the front edge round the arch and up the A-pillar, the top.
      line([[s.cab, s.sill + 60], [s.cab, s.winTop + 40]], side);
      line([...round, [doorX, s.belt], [edge(s.winTop + 30), s.winTop + 30], [s.cab, s.winTop + 40]], side);
    }
    // The sliding door on the right side (−z), and the channel its rail runs in.
    line([[s.cab + 1350, s.sill + 60], [s.cab + 1350, s.roof - 140]], -1);
    line([[s.cab + 1350, s.belt - 60], [s.L - 180, s.belt - 60]], -1, mm(14));
    const slider = bag.mesh(new RoundedBoxGeometry(mm(190), mm(42), mm(26), 2, mm(12)), plastic, group);
    slider.position.set(X(s.cab + 1180), mm(s.belt - 80), -(Wd / 2 + mm(8)));
  }

  // Wheels: tyre, alloy rim with six windows over a brake disc, wheel nuts and a centre cap.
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
  // The alloy's face: a disc with six windows between spokes, a lip round it, dished to the hub.
  const rimFace = (() => {
    const sh = new Shape();
    sh.absarc(0, 0, ri * 0.95, 0, Math.PI * 2, false);
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2 + 0.2, a1 = ((k + 1) / 6) * Math.PI * 2 - 0.2;
      const r0 = ri * 0.46, r1 = ri * 0.82, pinch = 0.16;
      const hole = new Path();
      hole.absarc(0, 0, r1, a0, a1, false);
      hole.lineTo(Math.cos(a1 - pinch) * r0, Math.sin(a1 - pinch) * r0);
      hole.absarc(0, 0, r0, a1 - pinch, a0 + pinch, true);
      hole.closePath();
      sh.holes.push(hole);
    }
    const geo = new ExtrudeGeometry(sh, { depth: mm(10), bevelEnabled: true, bevelThickness: mm(7), bevelSize: mm(6), bevelSegments: 3, curveSegments: 40 });
    geo.translate(0, 0, -mm(10));
    return toCreasedNormals(geo, Math.PI / 4);
  })();
  const arch = (s.tyre + 55);
  const archA = Math.asin(Math.min(1, (s.sill - s.tyre) / arch));
  for (const ax of [s.fx, s.rx]) {
    for (const side of [1, -1]) {
      const wheel = new Group();
      wheel.position.set(X(ax), R0, side * (Wd / 2 - tw / 2 - mm(20)));
      group.add(wheel);
      const t = bag.mesh(tyreGeo.clone(), rubber, wheel);
      t.rotation.x = Math.PI / 2;
      const barrel = bag.mesh(new CylinderGeometry(ri * 0.98, ri * 0.98, tw * 0.7, 48, 1, true), rubber, wheel, false);
      barrel.rotation.x = Math.PI / 2;
      const disc = bag.mesh(new CylinderGeometry(ri * 0.78, ri * 0.78, mm(22), 48), brake, wheel, false);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = side * tw * 0.08;
      const face = bag.mesh(rimFace.clone(), rimMat, wheel);
      face.position.z = side * (tw * 0.3);
      if (side < 0) face.rotation.y = Math.PI;
      const cap = bag.mesh(new SphereGeometry(ri * 0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), rimMat, wheel);
      cap.rotation.x = side * Math.PI / 2;
      cap.scale.y = 0.45;
      cap.position.z = side * (tw * 0.3 + mm(16));
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const nut = bag.mesh(new CylinderGeometry(ri * 0.045, ri * 0.045, mm(14), 6), housing, wheel, false);
        nut.rotation.x = Math.PI / 2;
        nut.position.set(Math.cos(a) * ri * 0.32, Math.sin(a) * ri * 0.32, side * (tw * 0.3 + mm(14)));
      }
    }
    const liner = bag.mesh(new CylinderGeometry(mm(arch - 3), mm(arch - 3), Wd - mm(8), 40, 1, true, archA + Math.PI / 2, Math.PI - 2 * archA), rubber, group, false);
    liner.rotation.x = Math.PI / 2;
    liner.position.set(X(ax), R0, 0);
  }
  tyreGeo.dispose();
  rimFace.dispose();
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
