/**
 * Glass bottles: one revolved shell of polished glass (a punt pushed up into the base, a heavy
 * glass bottom, the body, shoulder and lip) with the drink inside as its own volume, inset by the
 * wall, standing on the glass floor, with a meniscus at its level. Raster touches (glass/shader)
 * give the wall its dark refracted band above the drink, the edges their dark refraction and the
 * base its weight; the path tracer sees the same shell and drink. Front and back labels wrap the
 * body, the neck label follows the taper (its flat shape is the dieline's arc); the closures are
 * modelled parts (glass/closures).
 */
import { Group, MeshPhysicalMaterial, MeshStandardMaterial, Color, DoubleSide, FrontSide, BackSide, Vector2, type BufferGeometry, type Mesh } from 'three';
import { bottleClosure, bottleLabels, labelStock, radiusAt } from '../../products/bottles';
import { makeWrap, mm, wrapToFlat } from '../../products/geom';
import { bool, num, str } from '../../products/types';
import type { DielineSurface } from '../../products/types';
import { revolve, profileBetween, printMaterial, surfaceUV, bleedBox, type GlassKind } from '../build';
import { compose, applyComposite, dataTexture, type Composite } from '../finishing';
import { createCanvas, context2d } from '../texutil';
import { Bag, type ModelInput, type ProductModel } from './common';
import type { SurfaceTexture } from '../types';
import { tiledNormal } from '../assets';
import { Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { liquidMaterial, liquidSurfaceMaterial, polishedGlass } from '../glass/materials';
import { buildClosure } from '../glass/closures';

/** Colour of a label stock's unprinted back (what shows through clear glass). */
const BACKING: Record<string, string> = { white: '#ece9e1', cream: '#e6dcc4', kraft: '#a98153', black: '#2a2928', metallic: '#d8dadc' };

/**
 * A paper label: printed face outward, the plain paper back inward (seen through the glass, the
 * back of a label is blank paper, not mirrored artwork). Clear film stays one double-sided sheet.
 */
export function labelMeshes(bag: Bag, geo: BufferGeometry, parent: Group, stock: string, s: DielineSurface): { mat: MeshPhysicalMaterial; back: MeshStandardMaterial | null } {
  const clear = stock === 'clear';
  const mat = printMaterial({ side: clear ? DoubleSide : FrontSide, bumpScale: 0.8 });
  // The printed face is drawn with the glass rather than into the set the glass looks through:
  // the glass behind a label cannot see the label in front of it (it showed as a refracted ghost
  // of the artwork beside the label). Seen through the bottle from behind, the paper back shows.
  if (!clear) outOfGlass(mat);
  // Paper tooth at ~16 mm per tile of the fibre map.
  const n = bag.texture(tiledNormal('paper', s.w / mm(16), s.h / mm(16)));
  mat.normalMap = n;
  mat.normalScale = new Vector2(0.22, 0.22);
  bag.mesh(geo, mat, parent);
  if (clear) return { mat, back: null };
  const back = new MeshStandardMaterial({ color: new Color(BACKING[stock] ?? BACKING.white), roughness: 0.92, side: BackSide });
  const m = bag.mesh(geo, back, parent);
  m.castShadow = false;
  return { mat, back };
}

/**
 * Keep a front-facing print out of the transmission buffer (what glass and liquids look through):
 * a trace of transmission puts it in the transmissive pass, drawn like any opaque surface.
 */
export function outOfGlass(m: MeshPhysicalMaterial): void {
  m.transmission = 1e-4;
  m.thickness = 0;
}

/** White-inside-the-cut alpha mask for a die-cut label (texture box layout). */
export function cutMaskCanvas(s: DielineSurface, px = 512): HTMLCanvasElement {
  const box = bleedBox(s);
  const k = px / Math.max(box.w, box.h);
  const c = createCanvas(box.w * k, box.h * k);
  const ctx = context2d(c);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff';
  ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  for (const poly of s.cut) {
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

/** Label mode and base colour from the stock. */
export function stockLook(stock: string): { mode: 'opaque' | 'clear'; base: string; rough: number; metal: number } {
  switch (stock) {
    case 'clear': return { mode: 'clear', base: '#ffffff', rough: 0.25, metal: 0 };
    case 'metallic': return { mode: 'opaque', base: '#c9cdd2', rough: 0.3, metal: 0.9 };
    case 'kraft': return { mode: 'opaque', base: '#b48a5a', rough: 0.9, metal: 0 };
    case 'black': return { mode: 'opaque', base: '#1d1c1c', rough: 0.8, metal: 0 };
    case 'cream': return { mode: 'opaque', base: '#eee4cc', rough: 0.88, metal: 0 };
    default: return { mode: 'opaque', base: '#f6f4ef', rough: 0.82, metal: 0 };
  }
}

/** Apply a label texture (with its die shape as alpha) to a material. */
export function applyLabel(bag: Bag, key: string, mat: MeshPhysicalMaterial, t: SurfaceTexture | undefined, s: DielineSurface, stock: ReturnType<typeof stockLook>, anisotropy: number, die: boolean) {
  const box = bleedBox(s);
  const c: Composite = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: stock.base, roughness: stock.rough, metalness: stock.metal, clearcoat: 0, mode: stock.mode, widthPt: box.w, anisotropy });
  bag.setComposite(key, c);
  applyComposite(mat, c);
  if (die && stock.mode !== 'clear') {
    // The die shape doesn't change within a model: made once, not on every texture pass.
    const tex = bag.once(`${key}:cut`, () => dataTexture(cutMaskCanvas(s), anisotropy));
    mat.alphaMap = tex;
    mat.alphaTest = 0.5;
    mat.transparent = false;
  }
  mat.needsUpdate = true;
}

/** A label wrapped on a revolved body: centred on angle `center`, from height y0 (bottom) up. */
export function labelPatch(prof: [number, number][], w: number, y0: number, h: number, center: number, s: DielineSurface, offset = mm(0.25)): BufferGeometry {
  const box = bleedBox(s);
  const r0 = radiusAt(prof, y0 + h / 2) + offset;
  const span = w / r0;
  const pts = profileBetween((y) => radiusAt(prof, y) + offset, y0, y0 + h, Math.max(6, Math.round(h / mm(3))));
  return revolve(pts, Math.max(24, Math.round(span * 40)), (f, _j, y) => surfaceUV(box, f * w, y0 + h - y), center - span / 2, center + span / 2);
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function buildBottle(input: ModelInput): ProductModel {
  const o = input.options;
  const L = bottleLabels(o);
  const { def, prof } = L;
  const bag = new Bag();
  const group = new Group();
  const H = prof[prof.length - 1][0];
  const glassKind = str(o, 'glass', 'green') as GlassKind;
  const closure = bottleClosure(o);
  const R = L.R;
  const wall = mm(def.glass.wall), base = mm(def.glass.base), punt = mm(def.glass.punt);
  const wine = def.id === 'bordeaux' || def.id === 'burgundy' || def.id === 'champagne';

  // The neck: its narrowest radius above the body, the bore at the lip and the wall there.
  const lipR = radiusAt(prof, H - mm(3));
  const bore = Math.max(mm(6.5), lipR * 0.62);
  let rNeck = R;
  for (const [y, r] of prof) if (y > mm(def.body[1])) rNeck = Math.min(rNeck, r);
  const wallNeck = Math.max(wall, lipR - bore);
  const wallAt = (r: number) => wall + (wallNeck - wall) * clamp01((R - r) / Math.max(1e-6, R - rNeck));
  const rIn = (y: number) => { const r = radiusAt(prof, y); return Math.max(mm(1.2), r - wallAt(r)); };

  // Closure (lifted off for a pour); how far it reaches into the neck caps the drink.
  const cl = buildClosure(bag, {
    kind: closure, prof, H, bore,
    color: str(o, 'closureColor', '#2b2b2e'), finish: str(o, 'closureFinish', 'metallic'),
    stopper: str(o, 'stopper', 'walnut'), hardware: str(o, 'hardware', 'gold'), bulb: str(o, 'bulbColor', '#1d1d1f'),
    wax: closure === 'cork' && bool(o, 'wax', false) ? str(o, 'waxColor', '#7d1a22') : null,
    capsuleLen: mm(def.closureLen), foilFrom: mm(def.foil ?? Math.max(def.neck[1] + 12, 0.7 * (H / mm(1)))), wine, scale: input.scale,
  });
  group.add(cl.group);

  // Outer glass: the punt pushed up into the base (deep for wine), the body and shoulder, a closed lip.
  const heelR = prof[0][1];
  const puntProf: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // A rounded cone from the punt's top down to the resting ring.
    puntProf.push([punt * (1 - Math.pow(t, 1.6)) + mm(1.2) * Math.pow(t, 3), heelR * (0.08 + 0.78 * Math.sin((t * Math.PI) / 2))]);
  }
  const puntAt = (r: number) => {
    if (r <= puntProf[0][1]) return puntProf[0][0];
    for (let i = 0; i < puntProf.length - 1; i++) if (r >= puntProf[i][1] && r <= puntProf[i + 1][1]) return puntProf[i][0] + ((puntProf[i + 1][0] - puntProf[i][0]) * (r - puntProf[i][1])) / Math.max(1e-6, puntProf[i + 1][1] - puntProf[i][1]);
    return 0;
  };
  const full: [number, number][] = [...puntProf, ...prof, [H, 0]];
  const liquid = bool(o, 'liquid', true);
  // The drink's floor: the glass bottom, or over a deep punt the punt's dome a wall higher.
  const floorAt = (r: number) => Math.max(base, puntAt(r) + wall);
  const neckTop = H - Math.max(cl.insert, mm(4)) - mm(7);
  const yL = Math.min(neckTop, Math.max(floorAt(0) + mm(4), base + mm(4) + num(o, 'fill', 0.82) * (neckTop - base - mm(4))));

  const glass = polishedGlass(glassKind, wall * 2, input.scale, {
    hollow: { wall, from: liquid ? yL : base, neck: { wall: wallNeck, r0: rNeck, r1: rNeck + (R - rNeck) * 0.5 } },
    base: { y: base, thickness: R * 1.6 },
  });
  const outer = revolve(full, 128);
  const glassMesh = bag.mesh(outer, glass, group);
  const wet: MeshPhysicalMaterial[] = [glass];
  {
    // The path tracer's twin: the outer surface plus the inside of the wall above the drink (from
    // where the meniscus meets the glass up to the closure), its normals into the air, so the
    // headspace (or an empty bottle) is air rather than solid glass. The live view keeps the single
    // shell and its shader.
    const top = H - Math.max(cl.insert, mm(4));
    const cav: [number, number][] = [];
    if (liquid) {
      const y0 = yL + mm(1.4);
      cav.push([y0, rIn(y0)]);
    } else {
      const rF = rIn(base + mm(1));
      for (let k = 0; k <= 14; k++) { const r = (rF - mm(1.6)) * (k / 14); cav.push([floorAt(r), r]); }
      cav.push([base + mm(1.6), rIn(base + mm(1.6))]);
    }
    const from = cav[cav.length - 1][0];
    if (top > from + mm(2)) {
      for (const [y] of prof) if (y > from + mm(0.2) && y < top - mm(0.2)) cav.push([y, rIn(y)]);
      cav.push([top, rIn(top)], [top, 0]);
      const inner = revolve(cav, 128, undefined, -Math.PI, Math.PI, true);
      const twin = mergeGeometries([outer, inner]);
      inner.dispose();
      if (twin) glassMesh.userData.photoGeometry = bag.add(twin);
    }
  }

  let drink: Mesh | null = null, surface: Mesh | null = null;
  if (liquid) {
    const color = str(o, 'liquidColor', '#5b0f1c');
    // The volume: floor (over the punt), up the inside of the wall, across a meniscus.
    const rF = rIn(base + mm(1));
    const pts: [number, number][] = [];
    const nF = 14;
    for (let k = 0; k <= nF; k++) { const r = (rF - mm(1.6)) * (k / nF); pts.push([floorAt(r), r]); }
    pts.push([base + mm(0.45), rF - mm(0.45)], [base + mm(1.6), rIn(base + mm(1.6))]);
    const rise = mm(1.4);
    for (const [y] of prof) if (y > base + mm(1.6) && y < yL + rise) pts.push([y, rIn(y)]);
    const rL = rIn(yL + rise);
    const men: [number, number][] = [[yL + rise, rL], [yL + mm(0.55), rL - mm(0.7)], [yL + mm(0.18), rL - mm(1.8)], [yL + mm(0.04), rL - mm(3.5)], [yL, rL * 0.6], [yL, 0]];
    pts.push(...men);
    const lm = liquidMaterial(color, 2 * R, input.scale, glassKind);
    drink = bag.mesh(revolve(pts, 112), lm, group, false);
    // Its surface seen from above (raster only): the volume's own top is hidden behind the glass.
    const sm = liquidSurfaceMaterial(color, 2 * R, input.scale);
    surface = bag.mesh(revolve(men, 112, undefined, -Math.PI, Math.PI, true), sm, group, false);
    surface.userData.shadowOnly = true;
  }

  // Labels.
  const stockId = str(o, 'stock', 'white');
  const stock = stockLook(stockId);
  const labels: { key: string; mat: MeshPhysicalMaterial; back: MeshStandardMaterial | null; s: DielineSurface; die: boolean }[] = [];
  const addLabel = (sid: string, geo: BufferGeometry, die: boolean) => {
    const s = input.dieline.surfaces.find((x) => x.id === sid);
    if (!s) return;
    const { mat, back } = labelMeshes(bag, geo, group, stockId, s);
    labels.push({ key: sid, mat, back, s, die });
    wet.push(mat);
  };
  const front = input.dieline.surfaces.find((s) => s.id === 'front');
  if (front) addLabel('front', labelPatch(prof, L.front.w, L.front.y, L.front.h, 0, front), front.cutKind === 'die');
  const back = input.dieline.surfaces.find((s) => s.id === 'back');
  if (back) addLabel('back', labelPatch(prof, L.back.w, L.back.y, L.back.h, Math.PI, back), false);
  const neck = input.dieline.surfaces.find((s) => s.id === 'neck');
  if (neck) {
    const n = L.neck;
    const wrap = makeWrap(n.rBottom, n.rTop, n.y1 - n.y0, mm(5));
    const box = bleedBox(neck);
    const pts = profileBetween((y) => n.rBottom + ((n.rTop - n.rBottom) * (y - n.y0)) / (n.y1 - n.y0) + mm(0.35), n.y0, n.y1, 8);
    const geo = revolve(pts, 96, (f, _j, y) => {
      const p = wrapToFlat(wrap, (y - n.y0) / (n.y1 - n.y0), f);
      return surfaceUV(box, p.x, p.y);
    }, Math.PI, 3 * Math.PI);
    addLabel('neck', geo, false);
  }

  return {
    group,
    info: {
      rollRadius: L.R,
      glass: true,
      dew: { profile: prof, y0: mm(3), y1: Math.min(H, cl.low) - mm(2), materials: wet, lift: mm(0.35) },
      pour: { mouth: new Vector3(0, H + mm(1), 0), radius: L.R, height: H, stream: mm(4.2) },
    },
    pose({ pour }) {
      const p = pour ?? 0;
      cl.group.visible = p <= 0;
      // The drink stays in the body through the pour, as a tilted bottle still holds most of
      // it, and is gone once the bottle lifts off. The level's surface would hang sideways in a
      // tilted bottle, so it goes.
      if (drink) drink.visible = p <= 0.7;
      if (surface) surface.visible = p <= 0.02;
    },
    applyTextures(tex) {
      for (const l of labels) {
        applyLabel(bag, l.key, l.mat, tex[l.key], l.s, stock, input.anisotropy, l.die);
        // The paper back takes the same die shape.
        if (l.back) { l.back.alphaMap = l.mat.alphaMap; l.back.alphaTest = l.mat.alphaMap ? 0.5 : 0; l.back.needsUpdate = true; }
      }
    },
    dispose: () => bag.dispose(),
  };
}

export { labelStock };
