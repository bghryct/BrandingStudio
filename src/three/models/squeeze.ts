/**
 * Cosmetic squeeze tube, standing on its cap. The body is round at the shoulder and flattens
 * toward the far end into a crimped seal with fine ridges; the print maps the way the material
 * does (round section: around the circumference; flat end: evenly across the seal, front and
 * back meeting at the folded sides). Caps: a flip-top with a parting line and a thumb notch, a
 * ribbed screw cap, or a tall nozzle cap. Gloss, satin, matte or soft-touch; white, milky,
 * paper-based or aluminium laminate.
 */
import { Color, Group, MeshPhysicalMaterial, FrontSide, Quaternion, Vector3, type BufferGeometry } from 'three';
import { squeezeGeometry, SQUEEZE_MATERIALS } from '../../products/squeeze';
import { mm } from '../../products/geom';
import { str } from '../../products/types';
import { revolve, printMaterial, surfaceUV, bleedBox, grid, CAP_COLORS } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';

const FINISH: Record<string, { rough: number; coat: number; sheen: number }> = {
  gloss: { rough: 0.22, coat: 1, sheen: 0 },
  satin: { rough: 0.42, coat: 0.35, sheen: 0 },
  matte: { rough: 0.62, coat: 0, sheen: 0 },
  soft: { rough: 0.78, coat: 0, sheen: 0.35 },
};

const smoothstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Turn the grid's triangles to face outward (around +φ and up the profile they wind inward) and
 * make the seam column's normals match (the grid duplicates it, which shows as a crease).
 */
function weldSeam(geo: BufferGeometry, cols: number, rows: number) {
  const idx = geo.getIndex()!;
  for (let i = 0; i < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
  idx.needsUpdate = true;
  geo.computeVertexNormals();
  const n = geo.getAttribute('normal');
  for (let j = 0; j < rows; j++) {
    const a = j * cols, b = j * cols + cols - 1;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  n.needsUpdate = true;
}

/** A revolved cap from a [y, r] profile, with the side wall's radius shaped by `dent(φ, y)`. */
function capGeometry(profile: [number, number][], segs: number, dent: (phi: number, y: number, r: number) => number): BufferGeometry {
  const rows = profile.length;
  const geo = grid(1, 1, segs, rows - 1, (u, v) => {
    const j = Math.round(v * (rows - 1));
    const [y, r0] = profile[j];
    const phi = -Math.PI + 2 * Math.PI * u;
    const r = Math.max(0, r0 - dent(phi, y, r0));
    return { x: r * Math.sin(phi), y, z: r * Math.cos(phi), uv: [u, v] };
  });
  weldSeam(geo, segs + 1, rows);
  return geo;
}

export function buildSqueezeTube(input: ModelInput): ProductModel {
  const o = input.options;
  const g = squeezeGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const inner = new Group();
  group.add(inner);
  const surface = input.dieline.surfaces[0];
  const box = bleedBox(surface);
  const matKey = str(o, 'material', 'white');
  const base = (SQUEEZE_MATERIALS[matKey] ?? SQUEEZE_MATERIALS.white).substrate;
  const metal = matKey === 'silver';
  const fin = FINISH[str(o, 'finish', 'satin')] ?? FINISH.satin;
  const { R, L, C, capH, capR, neckR } = g;

  /* ---------------------------------------------------------------- body */
  const yb0 = capH + g.shoulder;
  const vSeal = 1 - g.seal / L;
  const halfSeal = g.sealW / 2;
  // Rows: even along the tube, dense in the seal so its ridges resolve.
  const vs: number[] = [];
  for (let i = 0; i <= 110; i++) vs.push((i / 110) * vSeal);
  for (let i = 1; i <= 44; i++) vs.push(vSeal + (i / 44) * (1 - vSeal));
  const segs = 144;
  const ridge = mm(0.9);
  const section = (u: number, v: number) => {
    // t: 0 round … 1 flat (from just above the shoulder to the start of the seal).
    const t = Math.pow(smoothstep(0.1, vSeal, v), 0.92);
    const a = R + (halfSeal - R) * Math.pow(t, 1.55);
    let b = R * Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), 0.55);
    // The crimp: pressed flat with fine ridges across it, a hair thicker at the cut edge.
    const inSeal = v > vSeal;
    if (inSeal) {
      const s = (v - vSeal) * L;
      b = mm(0.22) + mm(0.1) * (0.5 + 0.5 * Math.cos((2 * Math.PI * s) / ridge));
    }
    b = Math.max(b, mm(0.22));
    const phi = -Math.PI / 2 + 2 * Math.PI * u;
    // Fold the angle onto the front face (−π/2 … π/2): the flat end lays material out evenly.
    const folded = Math.asin(Math.sin(phi));
    const w = Math.pow(t, 1.4);
    const x = a * ((1 - w) * Math.sin(phi) + w * (2 / Math.PI) * folded);
    const z = b * Math.cos(phi);
    return { x, z };
  };
  const bodyGeo = grid(1, 1, segs, vs.length - 1, (u, vi) => {
    const j = Math.round(vi * (vs.length - 1));
    const v = vs[j];
    const { x, z } = section(u, v);
    const y = yb0 + v * L;
    return { x, y, z, uv: surfaceUV(box, C * u, (1 - v) * L) };
  });
  weldSeam(bodyGeo, segs + 1, vs.length);
  const body = printMaterial({ side: FrontSide, bumpScale: 0.8, sheen: fin.sheen, sheenColor: '#ffffff' });
  bag.mesh(bodyGeo, body, inner);

  // Shoulder: a short dome from the neck out to the tube, in the tube's own colour.
  const shoulder: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2);
    shoulder.push([capH + g.shoulder * (1 - Math.cos(a)) * 0.98, neckR + (R - neckR) * Math.sin(a)]);
  }
  shoulder.push([yb0 + mm(0.05), R]);
  const shoulderMat = new MeshPhysicalMaterial({
    color: new Color(base), roughness: metal ? 0.3 : fin.rough, metalness: metal ? 1 : 0,
    clearcoat: fin.coat, clearcoatRoughness: 0.12, sheen: fin.sheen, sheenColor: new Color('#ffffff'), sheenRoughness: 0.6,
  });
  bag.mesh(revolve(shoulder, 96), shoulderMat, inner);

  /* ----------------------------------------------------------------- cap */
  const capKey = str(o, 'capColor', 'white');
  const cc = capKey === 'custom' ? { color: str(o, 'capCustom', '#e9b8a8'), metal: 0, rough: 0.3 } : CAP_COLORS[capKey] ?? CAP_COLORS.white;
  const capMat = new MeshPhysicalMaterial({
    color: new Color(cc.color), metalness: cc.metal, roughness: cc.metal ? Math.max(0.14, cc.rough) : 0.32,
    clearcoat: cc.metal ? 0 : 0.5, clearcoatRoughness: 0.25,
  });
  const edge = (r: number, e: number) => { const out: [number, number][] = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); out.push([e * (1 - Math.cos(a)), r - e + e * Math.sin(a)]); } return out; };
  let capGeo: BufferGeometry;
  if (g.cap === 'flip') {
    // Lid (on the ground) and base meet at a parting line; a thumb notch at the front lifts the lid.
    const e = Math.min(mm(1.6), capR * 0.12);
    const lidH = capH * 0.34;
    const prof: [number, number][] = [[0, 0], ...edge(capR, e)];
    prof.push([lidH - mm(0.4), capR], [lidH - mm(0.2), capR - mm(0.4)], [lidH + mm(0.2), capR - mm(0.4)], [lidH + mm(0.4), capR]);
    for (let i = 1; i <= 8; i++) prof.push([lidH + mm(0.4) + ((capH - e - lidH - mm(0.4)) * i) / 8, capR]);
    for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); prof.push([capH - e + e * Math.sin(a), capR - e + e * Math.cos(a)]); }
    prof.push([capH, neckR]);
    const notchW = 0.32, notchH = mm(3.2);
    capGeo = capGeometry(prof, 160, (phi, y, r) => {
      if (r < capR - mm(0.5)) return 0;
      const dy = (y - lidH) / notchH;
      return mm(1.1) * Math.exp(-((phi / notchW) ** 2)) * Math.exp(-(dy * dy) * 2.2) * (y < lidH ? 1 : 0.35);
    });
  } else if (g.cap === 'screw') {
    const e = Math.min(mm(1.2), capR * 0.14);
    const prof: [number, number][] = [[0, 0], ...edge(capR, e)];
    for (let i = 1; i <= 10; i++) prof.push([e + ((capH - e * 1.5) * i) / 10, capR]);
    prof.push([capH - e * 0.3, capR - e * 0.6], [capH, capR - e * 1.4], [capH, neckR]);
    const ribs = Math.round((2 * Math.PI * capR) / mm(1.15));
    capGeo = capGeometry(prof, Math.max(160, ribs * 4), (phi, y, r) => (r > capR - mm(0.05) && y > e * 1.2 && y < capH - e ? mm(0.32) * Math.pow(0.5 + 0.5 * Math.cos(phi * ribs), 3) : 0));
  } else {
    // Tall nozzle cap: slightly tapered to a rounded tip, with a fine band where it meets the tube.
    const tip = capR * 0.86, e = Math.min(mm(2), tip * 0.3);
    const prof: [number, number][] = [[0, 0], ...edge(tip, e)];
    for (let i = 1; i <= 12; i++) { const t = i / 12; prof.push([e + (capH - mm(2.4) - e) * t, tip + (capR - tip) * t]); }
    prof.push([capH - mm(2.2), capR - mm(0.3)], [capH - mm(2.0), capR + mm(0.25)], [capH - mm(0.3), capR + mm(0.25)], [capH, capR - mm(0.2)], [capH, neckR]);
    capGeo = capGeometry(prof, 128, () => 0);
  }
  bag.mesh(capGeo, capMat, inner);

  /* ---------------------------------------------------------------- pose */
  const total = yb0 + L;
  const lying = str(o, 'pose', 'stand') === 'lie';
  if (lying) {
    // On its back, front up, the cap to the left. It rests on the cap (or the round of the tube)
    // and on the edge of the flat seal, so it tips down toward the seal.
    const qz = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2);
    const qx = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    inner.quaternion.multiplyQuaternions(qx, qz);
    const rest = Math.max(R, capR), x1 = capH * 0.5;
    const tilt = Math.atan2(rest, total - x1);
    const lay = new Group();
    group.remove(inner);
    lay.add(inner);
    group.add(lay);
    lay.rotation.z = -tilt;
    lay.position.set(-(total * Math.cos(tilt)) / 2, total * Math.sin(tilt), 0);
  }

  return {
    group,
    info: { lying, round: !lying },
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[surface.id];
      const c = compose({
        art: t?.art ?? null, masks: t?.masks ?? {}, base,
        roughness: metal ? 0.3 : fin.rough, metalness: metal ? 1 : 0, clearcoat: fin.coat,
        mode: metal ? 'metal' : 'opaque', widthPt: box.w, anisotropy: input.anisotropy,
      });
      bag.setComposite('body', c);
      applyComposite(body, c, fin.coat > 0.5 ? 0.06 : 0.2);
      body.sheen = fin.sheen;
    },
    dispose: () => bag.dispose(),
  };
}
