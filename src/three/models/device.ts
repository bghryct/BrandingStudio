/**
 * Device mockups for social and digital formats: a phone, a tablet, an open laptop and a monitor
 * on its stand, at their real sizes. The screen glows with the post as the platform shows it (see
 * screenUI.ts) under a glossy cover glass, set in a thin black border, in a graphite, silver,
 * white or gold body.
 */
import { CanvasTexture, Color, CylinderGeometry, Group, MeshPhysicalMaterial, SRGBColorSpace, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import { socialDevice, socialFormat } from '../../products/social';
import { Bag, type ModelInput, type ProductModel } from './common';
import { paintScreen, type ArtBox, type ScreenSpec } from './screenUI';
import { plate, roundedSlab } from './shapes';

interface Finish {
  /** Anodised / blasted aluminium (laptop, monitor, phone frame). */
  alu: string;
  aluRough: number;
  metal: number;
  /** The phone's and tablet's back. */
  back: string;
  backRough: number;
}

const FINISHES: Record<string, Finish> = {
  // Metals show only what they reflect: their colours sit well above the paint they read as.
  graphite: { alu: '#85878c', aluRough: 0.42, metal: 1, back: '#4a4b50', backRough: 0.5 },
  silver: { alu: '#e4e6e9', aluRough: 0.4, metal: 1, back: '#e8e8e6', backRough: 0.45 },
  white: { alu: '#efeeea', aluRough: 0.4, metal: 0.1, back: '#f6f5f1', backRough: 0.42 },
  gold: { alu: '#ecd7b4', aluRough: 0.4, metal: 1, back: '#f0e4cf', backRough: 0.45 },
};

interface Mats {
  alu: MeshPhysicalMaterial;
  back: MeshPhysicalMaterial;
  glass: MeshPhysicalMaterial;
  screen: MeshPhysicalMaterial;
  dark: MeshPhysicalMaterial;
  lens: MeshPhysicalMaterial;
  rubber: MeshPhysicalMaterial;
}

function materials(bag: Bag, f: Finish): Mats {
  const m: Mats = {
    alu: new MeshPhysicalMaterial({ color: new Color(f.alu), metalness: f.metal, roughness: f.aluRough, clearcoat: f.metal < 0.5 ? 0.4 : 0, clearcoatRoughness: 0.3 }),
    back: new MeshPhysicalMaterial({ color: new Color(f.back), metalness: 0, roughness: f.backRough, clearcoat: 0.5, clearcoatRoughness: 0.35 }),
    // The cover glass over the black border: a deep black with a crisp reflection.
    glass: new MeshPhysicalMaterial({ color: new Color('#050506'), metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 }),
    // The display: it emits its picture; the glass on top still reflects the room.
    screen: new MeshPhysicalMaterial({ color: new Color('#000000'), emissive: new Color('#ffffff'), emissiveIntensity: 1, metalness: 0, roughness: 0.05, specularIntensity: 0.6 }),
    dark: new MeshPhysicalMaterial({ color: new Color('#18181a'), metalness: 0.2, roughness: 0.55 }),
    lens: new MeshPhysicalMaterial({ color: new Color('#07080c'), metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.01, iridescence: 0.6, iridescenceIOR: 1.8, iridescenceThicknessRange: [250, 420] }),
    rubber: new MeshPhysicalMaterial({ color: new Color('#111112'), metalness: 0, roughness: 0.9 }),
  };
  for (const x of Object.values(m)) bag.add(x);
  return m;
}

const mmv = (v: number) => mm(v);

/** A screen of logical size lw × lh (pt), scaled so the canvas's long edge is ~2600 px. */
function spec(device: ScreenSpec['device'], lw: number, lh: number, dark: boolean, island = false): ScreenSpec {
  return { device, w: lw, h: lh, scale: Math.min(3, 2600 / Math.max(lw, lh)), dark, island };
}

/** The front of a slab device: the black glass and the display on top of it. */
function front(bag: Bag, m: Mats, parent: Object3D, glassW: number, glassH: number, glassR: number, sw: number, sh: number, sr: number, z: number, sx = 0, sy = 0, gy = 0): void {
  bag.mesh(plate(glassW, glassH, glassR, z + mmv(0.02), 0, gy), m.glass, parent);
  const s = bag.mesh(plate(sw, sh, sr, z + mmv(0.05), sx, sy, 24), m.screen, parent);
  s.castShadow = false;
}

/** A disc (cylinder along z) for lenses, rings and feet. */
function disc(r: number, h: number, seg = 40): BufferGeometry {
  return new CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2);
}

/* -------------------------------------------------------------------------- */
/* Phone                                                                       */
/* -------------------------------------------------------------------------- */

function buildPhone(bag: Bag, m: Mats, dark: boolean): { group: Group; spec: ScreenSpec } {
  const W = mmv(71.6), H = mmv(147.6), T = mmv(7.8), R = mmv(10.8), E = mmv(2.0);
  const g = new Group();
  const body = new Group();
  bag.mesh(roundedSlab(W, H, T, R, E, 20, 6), [m.back, m.alu], body);
  // Front: the cover glass fills the flat face; the display leaves a ~1.6 mm black border.
  const fw = W - 2 * E, fh = H - 2 * E;
  front(bag, m, body, fw, fh, R - E, mmv(64.9), mmv(140.7), mmv(8.9), T / 2);
  // Side buttons: the side button on the right, the action button and volume on the left.
  const button = (x: number, yTop: number, len: number) => {
    const geo = new RoundedBoxGeometry(mmv(1.6), mmv(len), mmv(2.6), 2, mmv(0.6));
    const b = bag.mesh(geo, m.alu, body);
    b.position.set(x, H / 2 - mmv(yTop) - mmv(len) / 2, 0);
  };
  button(W / 2 - mmv(0.15), 33, 17);
  button(-W / 2 + mmv(0.15), 26, 7);
  button(-W / 2 + mmv(0.15), 40, 10);
  button(-W / 2 + mmv(0.15), 54, 10);
  // The camera island on the back, top left as seen from behind (top right from the front).
  const s = mmv(29.5);
  const ix = W / 2 - mmv(4.6) - s / 2, iy = H / 2 - mmv(4.6) - s / 2;
  // A raised plate of polished glass in the body colour.
  const polished = new MeshPhysicalMaterial({ color: m.back.color.clone(), metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 });
  const island = bag.mesh(roundedSlab(s, s, mmv(1.2), mmv(8), mmv(0.5), 12, 3), [polished, polished], body);
  island.position.set(ix, iy, -T / 2 - mmv(0.5));
  const d = s * 0.23;
  for (const [lx, ly] of [[ix - d, iy + d], [ix + d, iy - d]]) {
    const ringM = bag.mesh(disc(mmv(5.9), mmv(1.4)), m.alu, body);
    ringM.position.set(lx, ly, -T / 2 - mmv(1.4));
    const lens = bag.mesh(disc(mmv(4.7), mmv(0.4)), m.lens, body);
    lens.position.set(lx, ly, -T / 2 - mmv(2.0));
    const pupil = bag.mesh(disc(mmv(1.7), mmv(0.2)), m.dark, body);
    pupil.position.set(lx, ly, -T / 2 - mmv(2.15));
  }
  const flash = bag.mesh(disc(mmv(1.9), mmv(0.3)), new MeshPhysicalMaterial({ color: new Color('#e9e2c9'), roughness: 0.3, clearcoat: 1 }), body);
  flash.position.set(ix + d, iy + d, -T / 2 - mmv(1.15));
  const mic = bag.mesh(disc(mmv(0.6), mmv(0.3)), m.dark, body);
  mic.position.set(ix - d, iy - d, -T / 2 - mmv(1.12));
  body.position.y = H / 2;
  g.add(body);
  return { group: g, spec: spec('phone', 393, 852, dark, true) };
}

/* -------------------------------------------------------------------------- */
/* Tablet                                                                      */
/* -------------------------------------------------------------------------- */

function buildTablet(bag: Bag, m: Mats, dark: boolean, landscape: boolean): { group: Group; spec: ScreenSpec } {
  const L = mmv(247.6), S = mmv(178.5), T = mmv(6.1), R = mmv(18), E = mmv(1.5);
  const W = landscape ? L : S, H = landscape ? S : L;
  const sw = landscape ? mmv(229.4) : mmv(159.4), sh = landscape ? mmv(159.4) : mmv(229.4);
  const g = new Group();
  const body = new Group();
  bag.mesh(roundedSlab(W, H, T, R, E, 20, 5), [m.alu, m.alu], body);
  front(bag, m, body, W - 2 * E - mmv(0.4), H - 2 * E - mmv(0.4), R - E - mmv(0.2), sw, sh, mmv(7), T / 2);
  // Front camera on the long edge (top in landscape), the back camera in a corner.
  const cam = bag.mesh(disc(mmv(1.4), mmv(0.1)), m.lens, body);
  if (landscape) cam.position.set(0, H / 2 - (H - sh) / 4, T / 2 + mmv(0.06));
  else cam.position.set(W / 2 - (W - sw) / 4, 0, T / 2 + mmv(0.06));
  const bx = W / 2 - mmv(13), by = H / 2 - mmv(13);
  const ring = bag.mesh(disc(mmv(5.2), mmv(1.6)), m.alu, body);
  ring.position.set(bx, by, -T / 2 - mmv(0.5));
  const lens = bag.mesh(disc(mmv(4.0), mmv(0.4)), m.lens, body);
  lens.position.set(bx, by, -T / 2 - mmv(1.2));
  // Top button.
  const btn = bag.mesh(new RoundedBoxGeometry(mmv(10), mmv(1.4), mmv(2.4), 2, mmv(0.5)), m.alu, body);
  btn.position.set(landscape ? -W / 2 + mmv(22) : W / 2 - mmv(22), H / 2, 0);
  if (landscape) { btn.rotation.z = Math.PI / 2; btn.position.set(-W / 2, H / 2 - mmv(22), 0); }
  body.position.y = H / 2;
  g.add(body);
  return { group: g, spec: landscape ? spec('tablet', 1180, 820, dark) : spec('tablet', 820, 1180, dark) };
}

/* -------------------------------------------------------------------------- */
/* Laptop                                                                      */
/* -------------------------------------------------------------------------- */

function keyboard(): BufferGeometry {
  // Unit widths per row (the function row is half height); 14.5 units across.
  const rows: { keys: number[]; h: number }[] = [
    { keys: [1.5, ...Array(12).fill(1), 1], h: 0.55 },
    { keys: [...Array(13).fill(1), 1.5], h: 1 },
    { keys: [1.5, ...Array(13).fill(1)], h: 1 },
    { keys: [1.8, ...Array(11).fill(1), 1.7], h: 1 },
    { keys: [2.3, ...Array(10).fill(1), 2.2], h: 1 },
    { keys: [1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1], h: 1 },
  ];
  const u = mmv(18.6), gap = mmv(2.4), keyH = mmv(0.9);
  const totalW = 14.5 * u;
  const parts: BufferGeometry[] = [];
  let z = 0;
  rows.forEach((row, ri) => {
    let x = -totalW / 2;
    const d = row.h * u;
    row.keys.forEach((kw, ki) => {
      const w = kw * u;
      // The arrow cluster: up and down share a slot, half height each.
      const arrows = ri === 5 && ki >= 7;
      if (arrows && ki === 8) {
        for (const dz of [-d / 4, d / 4]) {
          const k = new RoundedBoxGeometry(w - gap, keyH, d / 2 - gap * 0.6, 2, mmv(0.6));
          k.translate(x + w / 2, keyH / 2, z + d / 2 + dz);
          parts.push(k);
        }
      } else {
        const kd = arrows ? d / 2 - gap * 0.6 : d - gap;
        const k = new RoundedBoxGeometry(w - gap, keyH, kd, 2, mmv(0.7));
        k.translate(x + w / 2, keyH / 2, z + (arrows ? d * 0.75 : d / 2));
        parts.push(k);
      }
      x += w;
    });
    z += d;
  });
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

function buildLaptop(bag: Bag, m: Mats, dark: boolean): { group: Group; spec: ScreenSpec } {
  const W = mmv(304.1), D = mmv(215), Tb = mmv(7.4), Tl = mmv(4.1), R = mmv(12), E = mmv(1.6);
  const foot = mmv(0.9);
  const g = new Group();
  // Base, lying flat: the slab's front face becomes the deck.
  const base = bag.mesh(roundedSlab(W, D, Tb, R, E, 20, 5), [m.alu, m.alu], g);
  base.rotation.x = -Math.PI / 2;
  base.position.y = foot + Tb / 2;
  const deck = foot + Tb;
  // Rubber feet.
  for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const f = bag.mesh(new CylinderGeometry(mmv(4.5), mmv(4.5), foot, 24), m.rubber, g);
    f.position.set(fx * (W / 2 - mmv(22)), foot / 2, fz * (D / 2 - mmv(20)));
  }
  // Keyboard well and keys (plates are built in XY: x stays, y → −z once laid flat).
  const kbW = 14.5 * mmv(18.6), kbD = 5.55 * mmv(18.6);
  const kbZ = -D / 2 + mmv(11);
  const flat = (geo: BufferGeometry, mat: MeshPhysicalMaterial, y: number, shadow = false) => {
    geo.rotateX(-Math.PI / 2);
    const mesh = bag.mesh(geo, mat, g, shadow);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    return mesh;
  };
  flat(plate(kbW + mmv(3), kbD + mmv(3), mmv(4), 0, 0, -(kbZ + kbD / 2)), m.dark, deck + mmv(0.02));
  const keys = bag.mesh(keyboard(), new MeshPhysicalMaterial({ color: new Color('#1d1d20'), roughness: 0.5, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.5 }), g);
  keys.position.set(0, deck - mmv(0.25), kbZ);
  keys.castShadow = false;
  // Trackpad: a slightly glossier glass pad in a hairline gap.
  const tpW = mmv(134), tpD = mmv(82), tpZ = kbZ + kbD + mmv(10) + tpD / 2;
  flat(plate(tpW + mmv(0.9), tpD + mmv(0.9), mmv(7.4), 0, 0, -tpZ), m.dark, deck + mmv(0.02));
  const pad = new MeshPhysicalMaterial({ color: m.alu.color.clone().multiplyScalar(0.9), metalness: m.alu.metalness, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  bag.add(pad);
  flat(plate(tpW, tpD, mmv(7), 0, 0, -tpZ), pad, deck + mmv(0.05));
  // Hinge.
  const hinge = bag.mesh(new CylinderGeometry(mmv(3.6), mmv(3.6), W - mmv(56), 32).rotateZ(Math.PI / 2), m.dark, g);
  hinge.position.set(0, deck - mmv(2.2), -D / 2 + mmv(3.2));
  // Lid, open ~110°: built upright with the display facing +z and its bottom edge at y = 0.
  const L = mmv(212);
  const lid = new Group();
  const shell = bag.mesh(roundedSlab(W, L, Tl, R, mmv(1.2), 20, 4), [m.alu, m.alu], lid);
  shell.position.set(0, L / 2, -Tl / 2);
  const sw = mmv(289.5), sh = mmv(188.2), top = mmv(7.2);
  front(bag, m, lid, W - mmv(3.4), L - mmv(3.4), R - mmv(1.7), sw, sh, mmv(5), 0, 0, L - top - sh / 2, L / 2);
  const cam = bag.mesh(disc(mmv(1.1), mmv(0.1)), m.lens, lid);
  cam.position.set(0, L - top / 2, mmv(0.06));
  lid.position.set(0, deck - mmv(2.6), -D / 2 + mmv(2.4));
  lid.rotation.x = -(20 * Math.PI) / 180;
  g.add(lid);
  // Centre the footprint (the lid reaches back past the base).
  g.position.z = mmv(30);
  const out = new Group();
  out.add(g);
  return { group: out, spec: spec('laptop', 1470, 956, dark) };
}

/* -------------------------------------------------------------------------- */
/* Monitor                                                                     */
/* -------------------------------------------------------------------------- */

function buildMonitor(bag: Bag, m: Mats, dark: boolean): { group: Group; spec: ScreenSpec } {
  const W = mmv(623), H = mmv(362), T = mmv(15), R = mmv(9), E = mmv(3);
  const g = new Group();
  // Foot plate and the arm rising from its back, leaning back.
  const footD = mmv(176), footW = mmv(206), footT = mmv(7);
  const foot = bag.mesh(roundedSlab(footW, footD, footT, mmv(22), mmv(1.6), 20, 4), [m.alu, m.alu], g);
  foot.rotation.x = -Math.PI / 2;
  foot.position.set(0, footT / 2, 0);
  const armL = mmv(318), armT = mmv(9), lean = (8 * Math.PI) / 180;
  const arm = new Group();
  const armMesh = bag.mesh(roundedSlab(mmv(128), armL, armT, mmv(4), mmv(1.6), 12, 4), [m.alu, m.alu], arm);
  armMesh.position.y = armL / 2;
  arm.position.set(0, footT - mmv(1), -footD / 2 + mmv(14));
  arm.rotation.x = -lean;
  g.add(arm);
  // The panel hangs on the front of the arm's top, tilted back a little.
  const topY = arm.position.y + armL * Math.cos(lean), topZ = arm.position.z - armL * Math.sin(lean);
  const panel = new Group();
  bag.mesh(roundedSlab(W, H, T, R, E, 20, 5), [m.alu, m.alu], panel);
  front(bag, m, panel, W - 2 * E - mmv(0.6), H - 2 * E - mmv(0.6), R - E, mmv(597.7), mmv(336.2), mmv(1.5), T / 2);
  // Mount between the arm and the panel's back.
  const mount = bag.mesh(new RoundedBoxGeometry(mmv(96), mmv(46), mmv(14), 2, mmv(3)), m.alu, panel);
  mount.position.set(0, mmv(30), -T / 2 - mmv(5));
  // Parallel to the arm, a mount's depth in front of it, so the arm stays behind the panel.
  panel.rotation.x = -lean;
  const gap = armT / 2 + T / 2 + mmv(10);
  panel.position.set(0, topY - mmv(30) * Math.cos(lean) + gap * Math.sin(lean), topZ + mmv(30) * Math.sin(lean) + gap * Math.cos(lean));
  g.add(panel);
  g.position.z = -panel.position.z / 2;
  return { group: g, spec: spec('monitor', 2240, 1260, dark) };
}

/* -------------------------------------------------------------------------- */

export function buildDevice(input: ModelInput): ProductModel {
  const o = input.options;
  const fmt = socialFormat(o);
  const device = socialDevice(o);
  const finishKey = str(o, 'deviceColor', 'graphite');
  const finish = FINISHES[finishKey] ?? FINISHES.graphite;
  // Graphite devices show the dark interface, the lighter finishes the light one.
  const dark = finishKey === 'graphite' || !FINISHES[finishKey];
  const bag = new Bag();
  const m = materials(bag, finish);
  const landscape = fmt.w > fmt.h * 1.05;
  const built = device === 'phone' ? buildPhone(bag, m, dark)
    : device === 'tablet' ? buildTablet(bag, m, dark, landscape)
    : device === 'laptop' ? buildLaptop(bag, m, dark)
    : buildMonitor(bag, m, dark);
  const group = new Group();
  group.add(built.group);
  const post = { id: fmt.id, w: fmt.w, h: fmt.h };
  const paint = (art: HTMLCanvasElement | null, box: ArtBox | null) => {
    const tex = new CanvasTexture(paintScreen(built.spec, art, box, post));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = input.anisotropy;
    bag.keep('screen', tex);
    m.screen.emissiveMap = tex;
    m.screen.needsUpdate = true;
  };
  paint(null, null);
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex.post ?? Object.values(tex)[0];
      paint(t?.art ?? null, t?.box ?? null);
    },
    dispose: () => bag.dispose(),
  };
}
