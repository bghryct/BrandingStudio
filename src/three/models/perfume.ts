/**
 * Perfume flacons in heavy, polished glass: the body lofted from its footprint (rounded
 * rectangle, circle, octagon, chamfered square, pebble) over rows that round, chamfer or step its
 * edges; the fragrance inside as its own volume, inset by the wall and standing on a thick glass
 * base, with its level seen through the glass; a crimped metal collar, the dip tube; caps in
 * metal, lacquer, cut crystal, carved stone or wood; and the decoration as a paper label, a
 * screen print on the glass or a frosted etch.
 */
import { BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, FrontSide, Group, LatheGeometry, MeshPhysicalMaterial, PlaneGeometry, SphereGeometry, Vector2 } from 'three';
import { flaconGeometry, type FlaconGeom } from '../../products/perfume';
import { mm } from '../../products/geom';
import { num, str, type Opts } from '../../products/types';
import { printMaterial, revolve, surfaceUV, bleedBox, CAP_COLORS, type GlassKind } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';
import { labelPatch, labelMeshes, outOfGlass } from './bottle';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MeshStandardMaterial } from 'three';
import {
  chamferFootprint, circleFootprint, fillet, flatCap, invert, loft, polygonFootprint, roundedRectFootprint, superellipseFootprint, wrapGrid,
  type Footprint, type LoftRow,
} from '../glass/geometry';
import { crystalMaterial, hardwareMaterial, liquidMaterial, liquidSurfaceMaterial, polishedGlass, stoneMaterial, woodMaterial } from '../glass/materials';

interface Solid { fp: Footprint; rows: LoftRow[]; faceted: boolean }

/** Rows from y0 to y1, rounding the bottom and/or top edge with radius r. */
function rounded(y0: number, y1: number, r: number, roundBottom: boolean, roundTop: boolean, rTop = r): LoftRow[] {
  const out: LoftRow[] = [];
  const N = 7;
  if (roundBottom) for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); out.push({ y: y0 + r * (1 - Math.cos(a)), inset: r * (1 - Math.sin(a)) }); }
  else out.push({ y: y0, inset: 0 });
  if (roundTop) for (let i = 0; i <= N; i++) { const a = (i / N) * (Math.PI / 2); out.push({ y: y1 - rTop + rTop * Math.sin(a), inset: rTop * (1 - Math.cos(a)) }); }
  else out.push({ y: y1, inset: 0 });
  return out.filter((v, i, a) => i === 0 || v.y > a[i - 1].y + 1e-4 || v.inset !== a[i - 1].inset);
}

/** A body of revolution-like profile from an angle range: y(φ), radius fraction(φ). */
function arcRows(n: number, f: (t: number) => { y: number; inset: number }): LoftRow[] {
  const out: LoftRow[] = [];
  for (let i = 0; i <= n; i++) out.push(f(i / n));
  return out;
}

/** The outer glass of each flacon: footprint, rows (height, inset) and shading. */
function flaconSolid(g: FlaconGeom): Solid {
  const { W, D, H } = g;
  switch (g.shape) {
    case 'round': {
      // A cylinder with pillowed (quarter-round) edges.
      return { fp: circleFootprint(W / 2, 128), rows: rounded(0, H, g.round, true, true), faceted: false };
    }
    case 'faceted': return { fp: polygonFootprint(W / 2, 8), rows: rounded(0, H, mm(1.5), true, true), faceted: true };
    case 'square': {
      // Polished bevels all round: chamfered vertical edges and a crisp bevel at foot and shoulder.
      const c = mm(2.4);
      return { fp: chamferFootprint(W, W, g.round), rows: [{ y: 0, inset: c }, { y: c, inset: 0, crease: true }, { y: H - c, inset: 0, crease: true }, { y: H, inset: c, crease: true }], faceted: true };
    }
    case 'deco': {
      // Art Deco: a tall block stepping in towards the collar in three tiers.
      const c = mm(1.4);
      const s = Math.max(mm(1.2), Math.min(mm(2.6), (D - g.collarD - 2 * c - mm(1)) / 6));
      const y1 = H * 0.7, h1 = H * 0.085, h2 = H * 0.075;
      const rows: LoftRow[] = [
        { y: 0, inset: c }, { y: c, inset: 0, crease: true }, { y: y1, inset: 0, crease: true }, { y: y1, inset: s, crease: true },
        { y: y1 + h1, inset: s, crease: true }, { y: y1 + h1, inset: 2 * s, crease: true }, { y: y1 + h1 + h2, inset: 2 * s, crease: true },
        { y: y1 + h1 + h2, inset: 3 * s, crease: true }, { y: H - c, inset: 3 * s, crease: true }, { y: H, inset: 3 * s + c, crease: true },
      ];
      return { fp: roundedRectFootprint(W, D, g.round, 4), rows, faceted: false };
    }
    case 'column': return { fp: circleFootprint(W / 2, 128), rows: rounded(0, H, mm(2.5), true, true, mm(7)), faceted: false };
    case 'sphere': {
      // A spheroid on a flat foot, its top flattened for the collar.
      const R = W / 2, rf = 0.55, rt = Math.min(0.9, (g.collarD / 2 + mm(3.5)) / R);
      const pf = -Math.asin(Math.sqrt(1 - rf * rf)), pt = Math.asin(Math.sqrt(1 - rt * rt));
      const b = H / (Math.sin(pt) - Math.sin(pf)), yc = -b * Math.sin(pf);
      return { fp: circleFootprint(R, 128), rows: arcRows(30, (t) => { const p = pf + (pt - pf) * t; return { y: Math.max(0, Math.min(H, yc + b * Math.sin(p))), inset: R * (1 - Math.cos(p)) }; }), faceted: false };
    }
    case 'pebble': {
      // A smooth river stone: a superellipse footprint, a softly squared vertical section.
      const m = D / 2, pv = 2.6, rf = 0.62, rt = Math.min(0.9, (g.collarD / 2 + mm(2.5)) / m);
      const pf = -Math.acos(Math.pow(rf, pv / 2)), pt = Math.acos(Math.pow(rt, pv / 2));
      const S = (p: number) => Math.sign(Math.sin(p)) * Math.pow(Math.abs(Math.sin(p)), 2 / pv);
      const b = H / (S(pt) - S(pf)), yc = -b * S(pf);
      return { fp: superellipseFootprint(W, D, 2.4, 128), rows: arcRows(28, (t) => { const p = pf + (pt - pf) * t; return { y: Math.max(0, Math.min(H, yc + b * S(p))), inset: m * (1 - Math.pow(Math.abs(Math.cos(p)), 2 / pv)) }; }), faceted: false };
    }
    default: return { fp: roundedRectFootprint(W, D, g.round), rows: rounded(0, H, mm(3.5), true, true), faceted: false };
  }
}

/** Inset of the outer rows at a height (the innermost where rows share a height). */
function insetAt(rows: LoftRow[], y: number): number {
  let best = -1;
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    if (y < a.y - 1e-6 || y > b.y + 1e-6) continue;
    const v = b.y - a.y < 1e-6 ? Math.max(a.inset, b.inset) : a.inset + ((b.inset - a.inset) * (y - a.y)) / (b.y - a.y);
    best = Math.max(best, v);
  }
  return best < 0 ? rows[rows.length - 1].inset : best;
}

function capMaterial(bag: Bag, o: Opts, scale: number, size: number): MeshPhysicalMaterial {
  const cm = str(o, 'capMaterial', 'gold');
  switch (cm) {
    case 'glass': case 'crystal': return crystalMaterial(scale, size * 0.5);
    case 'wood': return woodMaterial(bag, 'oak', 1 / mm(30));
    case 'walnut': return woodMaterial(bag, 'walnut', 1 / mm(30));
    case 'marble': case 'onyx': return stoneMaterial(bag, cm, 1 / mm(48));
    case 'color': return new MeshPhysicalMaterial({ color: new Color(str(o, 'capColor', '#8e2c48')), metalness: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'brushed-gold': case 'brushed-silver':
    {
      // Brushed metal: the grain draws the studio's lights out into long sheens that sweep across
      // each face as the flacon turns, where a polished face mirrors one flat patch of the room.
      // A flat-sided cap is brushed up its faces. A ball or a pebble is turned, its grain running
      // round it. A column is brushed upright but softer: with a fine grain it mirrored the room
      // as hard black and white stripes, and turned it averaged the room to a dull grey.
      const kind = str(o, 'cap', 'cube');
      const turned = kind === 'sphere' || kind === 'pebble', column = kind === 'cylinder' || kind === 'tall' || kind === 'sculpted';
      return new MeshPhysicalMaterial({
        color: new Color(cm === 'brushed-silver' ? '#e4e7ea' : '#efcd79'), metalness: 1, roughness: column ? 0.22 : turned ? 0.16 : 0.12,
        anisotropy: column ? 0.5 : turned ? 0.6 : 0.8, anisotropyRotation: turned ? 0 : Math.PI / 2, envMapIntensity: 1.4,
      });
    }
    default: {
      const look = CAP_COLORS[cm] ?? CAP_COLORS.gold;
      // Polished metal: a warm, bright gold (the flat faces mirror a grey studio).
      return look.metal
        ? new MeshPhysicalMaterial({ color: new Color(cm === 'silver' ? '#e4e7ea' : '#efcd79'), metalness: 1, roughness: 0.2, envMapIntensity: 1.4 })
        : new MeshPhysicalMaterial({ color: new Color(look.color), metalness: 0, roughness: look.rough, clearcoat: 1, clearcoatRoughness: 0.06 });
    }
  }
}

/** The cap's form, sitting on y0. */
function capGeometry(kind: string, g: FlaconGeom, y0: number): BufferGeometry {
  const s = Math.min(g.W * 0.55, mm(34));
  const deep = g.shape === 'rect' || g.shape === 'deco' || g.shape === 'pebble';
  switch (kind) {
    case 'cylinder': {
      // Turned cylinder with eased edges.
      const r = g.collarD * 0.95, h = mm(26), e = mm(2);
      const pts: Vector2[] = [new Vector2(0.01, 0)];
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new Vector2(r - e + e * Math.sin(a), e - e * Math.cos(a))); }
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new Vector2(r - e + e * Math.cos(a), h - e + e * Math.sin(a))); }
      pts.push(new Vector2(0.01, h));
      return new LatheGeometry(pts, 72).translate(0, y0, 0);
    }
    case 'sphere': return new SphereGeometry(mm(17), 64, 48).translate(0, y0 + mm(15), 0);
    case 'tall': return new CylinderGeometry(g.collarD * 0.62, g.collarD * 0.7, mm(50), 48).translate(0, y0 + mm(25), 0);
    case 'faceted': {
      const r = mm(16);
      const geo = new LatheGeometry([new Vector2(0.01, 0), new Vector2(r * 0.75, 0), new Vector2(r, r * 0.45), new Vector2(r * 0.8, r * 1.4), new Vector2(0.01, r * 1.9)], 8).toNonIndexed();
      geo.computeVertexNormals();
      return geo.translate(0, y0, 0);
    }
    case 'bevel': {
      // A cut block: chamfered corners, a crisp foot bevel and a broad bevel onto a flat table.
      const w = s * 1.04, d = deep ? w * Math.min(1, g.D / g.W + 0.3) : w, h = s * 0.92;
      const b = mm(1.6), t = Math.min(mm(5.5), h * 0.22);
      return loft(chamferFootprint(w, d, Math.min(w, d) * 0.2), [{ y: 0, inset: b }, { y: b, inset: 0, crease: true }, { y: h - t, inset: 0, crease: true }, { y: h, inset: t, crease: true }], { faceted: true }).translate(0, y0, 0);
    }
    case 'pebble': {
      // Carved stone: a smooth, slightly flattened pebble.
      const w = s * 1.25, d = s * 0.85, h = s * 0.78, m = d / 2;
      const pf = -Math.PI / 2 * 0.72, pt = Math.PI / 2 * 0.93;
      const b = h / (Math.sin(pt) - Math.sin(pf)), yc = -b * Math.sin(pf);
      return loft(superellipseFootprint(w, d, 2.3, 96), arcRows(22, (q) => { const p = pf + (pt - pf) * q; return { y: yc + b * Math.sin(p), inset: m * (1 - Math.cos(p)) * 0.98 }; })).translate(0, y0, 0);
    }
    case 'sculpted': {
      // A sculpted bud: twisting flutes rising to a soft point.
      const R0 = s * 0.46, h = s * 1.3;
      const geo = wrapGrid(12 * 14, 64, (a, v) => {
        if (v === 0) return [y0, 0];
        const t = (v - 1 / 64) / (1 - 1 / 64);
        const body = R0 * (0.58 + 0.5 * Math.sin(Math.PI * Math.pow(t, 0.72))) * (1 - Math.pow(t, 5)) + R0 * 0.02;
        const flute = Math.pow(Math.abs(Math.cos(6 * (a + 0.9 * t))), 0.6) - 0.62;
        const r = t >= 1 ? 0 : body * (1 + 0.09 * flute * (1 - t * 0.6));
        return [y0 + Math.max(0, t) * h, Math.max(0, r)];
      });
      return geo;
    }
    default: return new RoundedBoxGeometry(s, s, s * (g.shape === 'rect' ? Math.min(1, g.D / g.W + 0.25) : 1), 4, mm(1.6)).translate(0, y0 + s / 2, 0);
  }
}

/** Decoration geometry on the front (angle 0) or back (π) of the flacon. */
function decoGeometry(g: FlaconGeom, solid: Solid, side: 'front' | 'back', box: { x: number; y: number; w: number; h: number }): BufferGeometry {
  let geo: BufferGeometry;
  if (g.face === 'curved') {
    // Projected onto the pebble's curved front.
    const nx = 36, ny = 18, p = 2.4;
    const pos = new Float32Array((nx + 1) * (ny + 1) * 3), uvs = new Float32Array((nx + 1) * (ny + 1) * 2);
    let k = 0;
    const front = (x: number, y: number) => {
      const ins = insetAt(solid.rows, y);
      const a = g.W / 2 - ins, b = g.D / 2 - ins;
      return b * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / a), p)), 1 / p);
    };
    const e = mm(0.5);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny;
      const x = (u - 0.5) * g.decoW, y = g.decoY + g.decoH * (1 - v);
      // Stand clear of the glass by the same distance however steeply the front curves away.
      const zx = (front(x + e, y) - front(x - e, y)) / (2 * e), zy = (front(x, y + e) - front(x, y - e)) / (2 * e);
      const z = front(x, y) + mm(0.4) * Math.sqrt(1 + zx * zx + zy * zy);
      pos[3 * k] = x; pos[3 * k + 1] = y; pos[3 * k + 2] = z;
      const t = surfaceUV(box, u * g.decoW, v * g.decoH);
      uvs[2 * k] = t[0]; uvs[2 * k + 1] = t[1];
      k++;
    }
    const idx: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1;
      idx.push(a, d, c, a, c, b);
    }
    geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('uv', new BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
  } else {
    geo = new PlaneGeometry(g.decoW, g.decoH);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = surfaceUV(box, uv.getX(i) * g.decoW, (1 - uv.getY(i)) * g.decoH);
      uv.setXY(i, u, v);
    }
    geo.translate(0, g.decoY + g.decoH / 2, g.faceZ + mm(0.25));
  }
  if (side === 'back') geo.rotateY(Math.PI);
  return geo;
}

export function buildPerfume(input: ModelInput): ProductModel {
  const o = input.options;
  const g = flaconGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const kind = str(o, 'glass', 'flint') as GlassKind;
  const solid = flaconSolid(g);

  // Heavy glass: one solid body, deep refraction in its thick base.
  const glass = polishedGlass(kind, g.wall * 2.5, input.scale, { internal: kind === 'amber' || kind === 'smoke' ? 0.5 : 0.95, base: { y: g.base, thickness: g.D * 1.2 } });
  const body = loft(solid.fp, solid.rows, { faceted: solid.faceted });
  const glassMesh = bag.mesh(body, glass, group);

  // The fragrance: the cavity (inset by the wall, its foot rounded) filled to the level.
  const cavTop = g.H - g.top;
  const yL = Math.min(cavTop, g.base + mm(1.5) + num(o, 'fill', 0.8) * (cavTop - g.base - mm(1.5)));
  const liquidColor = str(o, 'liquidColor', '#f2c98a');
  const inner = (y: number) => insetAt(solid.rows, y) + g.wall;
  const f = mm(2);
  const lrows: LoftRow[] = [
    { y: g.base, inset: inner(g.base) + f }, { y: g.base + f * 0.3, inset: inner(g.base + f * 0.3) + f * 0.29 }, { y: g.base + f * 0.7, inset: inner(g.base + f * 0.7) + f * 0.05 },
  ];
  for (const r of solid.rows) if (r.y > g.base + f && r.y < yL) lrows.push({ y: r.y, inset: r.inset + g.wall, crease: r.crease });
  lrows.push({ y: yL, inset: inner(yL), crease: true });
  const lm = liquidMaterial(liquidColor, g.D, input.scale, kind, 0.4);
  bag.mesh(loft(solid.fp, lrows, { faceted: solid.faceted }), lm, group, false);
  // Its surface seen from above (raster only: the volume's own top is hidden behind the glass).
  const surf = bag.mesh(flatCap(solid.fp, inner(yL), yL + mm(0.05), false), liquidSurfaceMaterial(liquidColor, g.D, input.scale), group, false);
  surf.userData.shadowOnly = true;
  // The path tracer's twin: the body plus the cavity's walls and ceiling above the fragrance (normals
  // into the air), so the space over the juice is air rather than solid glass.
  if (cavTop - yL > mm(1.5)) {
    const crows: LoftRow[] = [{ y: yL, inset: inner(yL), crease: true }];
    for (const r of solid.rows) if (r.y > yL + mm(0.2) && r.y < cavTop - mm(0.2)) crows.push({ y: r.y, inset: r.inset + g.wall, crease: r.crease });
    crows.push({ y: cavTop, inset: inner(cavTop), crease: true });
    const cav = invert(loft(solid.fp, crows, { faceted: solid.faceted, capBottom: false }));
    const twin = mergeGeometries([body, cav]);
    cav.dispose();
    if (twin) glassMesh.userData.photoGeometry = bag.add(twin);
  }

  // Collar (a crimped ferrule), the actuator stem and the dip tube.
  const cm = str(o, 'capMaterial', 'gold');
  const silver = ['silver', 'brushed-silver', 'crystal', 'glass', 'marble', 'onyx'].includes(cm);
  const collar = hardwareMaterial(silver ? 'silver' : 'gold', 0.16);
  const rC = g.collarD / 2, H = g.H, cH = g.collarH;
  // Under a clear cap the actuator would show as a peg multiplied in every facet: a flat top there.
  const clearCap = cm === 'crystal' || cm === 'glass';
  const ferrule = fillet([
    [H - mm(0.4), 0], [H - mm(0.4), rC + mm(0.2), mm(0.4)], [H + mm(1.6), rC + mm(0.3), mm(0.5)], [H + mm(2.1), rC - mm(0.15), mm(0.3)], [H + cH - mm(1.2), rC - mm(0.15), mm(1.3)], [H + cH, rC - mm(2.4), mm(0.5)],
    ...(clearCap ? [[H + cH, 0, 0] as [number, number, number]] : [[H + cH, mm(2.4), mm(0.4)], [H + cH + mm(4.5), mm(2.4), mm(1)], [H + cH + mm(4.5), 0, 0]] as [number, number, number][]),
  ], 5);
  bag.mesh(revolve(ferrule, 72), collar, group);
  const tubeTop = H - mm(1), tubeBot = g.base + mm(1.2);
  const tube = (y0: number, y1: number, color: string) => { if (y1 > y0) bag.mesh(new CylinderGeometry(mm(1.05), mm(1.05), y1 - y0, 14).translate(mm(0.6), (y0 + y1) / 2, 0), new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 }), group, false); };
  tube(Math.max(tubeBot, yL), tubeTop, '#e8eded');
  tube(tubeBot, Math.min(yL, tubeTop), `#${new Color(liquidColor).lerp(new Color('#ffffff'), 0.4).getHexString()}`);

  // Cap.
  const y0 = H + cH - mm(1);
  const capKind = str(o, 'cap', 'cube');
  bag.mesh(capGeometry(capKind, g, y0), capMaterial(bag, o, input.scale, Math.min(g.W * 0.55, mm(34))), group);

  // Decoration.
  const decoKind = str(o, 'deco', 'label');
  const decos: { id: string; mat: MeshPhysicalMaterial; back: MeshStandardMaterial | null; under?: MeshPhysicalMaterial }[] = [];
  for (const sid of ['front', 'back'] as const) {
    const s2 = input.dieline.surfaces.find((x) => x.id === sid);
    if (!s2) continue;
    const box = bleedBox(s2);
    const geo = g.face === 'wrap'
      ? labelPatch(solid.rows.map((r) => [r.y, g.W / 2 - r.inset] as [number, number]), g.decoW, g.decoY, g.decoH, sid === 'front' ? 0 : Math.PI, s2, mm(0.22))
      : decoGeometry(g, solid, sid, box);
    if (decoKind === 'label') {
      const lm2 = labelMeshes(bag, geo, group, 'white', s2);
      decos.push({ id: sid, mat: lm2.mat, back: lm2.back });
    } else {
      // Ink on the glass: its face drawn with the glass (out of what the glass looks through, or
      // it showed again as a refracted ghost beside itself); its underside, seen through the
      // flacon from behind, with the set.
      const mat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
      outOfGlass(mat);
      bag.mesh(geo, mat, group, false);
      const under = printMaterial({ side: BackSide, bumpScale: 0.6 });
      bag.mesh(geo, under, group, false);
      decos.push({ id: sid, mat, back: null, under });
    }
  }

  return {
    group,
    // A round flacon's label wraps away from a three-quarter view: it rests nearly square on, as a can.
    info: { faceLens: true, glass: true, round: g.face === 'wrap' },
    pose: () => undefined,
    applyTextures(tex) {
      for (const d of decos) {
        const t = tex[d.id];
        const s2 = input.dieline.surfaces.find((x) => x.id === d.id)!;
        const c = compose({
          art: t?.art ?? null, masks: t?.masks ?? {}, base: decoKind === 'etched' ? '#f4f7f8' : '#f5f1e8',
          roughness: decoKind === 'etched' ? 0.55 : decoKind === 'screen' ? 0.32 : 0.78, metalness: 0, clearcoat: 0,
          mode: decoKind === 'label' ? 'opaque' : decoKind === 'etched' ? 'etched' : 'clear', widthPt: bleedBox(s2).w, anisotropy: input.anisotropy,
        });
        bag.setComposite(d.id, c);
        for (const m of d.under ? [d.mat, d.under] : [d.mat]) {
          applyComposite(m, c);
          // Ink and frosting are cut out (alpha test / hash) rather than blended, so they render
          // as solid surfaces and show through the glass from the other side as well.
          // Coverage, not a hard cut: seen small, a hard cut at half broke thin letters into blocks.
          if (decoKind !== 'label') { m.transparent = false; m.alphaTest = decoKind === 'screen' ? 0.18 : 0; m.alphaHash = decoKind === 'etched'; m.alphaToCoverage = decoKind === 'screen'; }
          if (decoKind === 'etched') { m.map = null; m.color.set('#eef3f4'); m.opacity = 0.75; m.roughness = 1; }
          m.needsUpdate = true;
        }
      }
    },
    dispose: () => bag.dispose(),
  };
}
