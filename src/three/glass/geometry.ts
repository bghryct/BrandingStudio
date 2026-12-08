/**
 * Geometry helpers for closures and flacons: profiles with filleted corners, wrapped grids (a
 * surface of revolution whose radius and height vary around the axis: crimped crowns, knurled
 * caps, wax drips, foil hoods), wire paths as tubes, and lofts of a footprint over rows.
 */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A profile [y, r] through corner points, each corner rounded with its own radius (third value):
 * quadratic arcs between the points `f` before and after the corner along its two edges.
 */
export function fillet(pts: [number, number, number?][], n = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [y, r, f = 0] = pts[i];
    if (!f || i === 0 || i === pts.length - 1) { out.push([y, r]); continue; }
    const [y0, r0] = pts[i - 1], [y1, r1] = pts[i + 1];
    const la = Math.hypot(y - y0, r - r0) || 1, lb = Math.hypot(y1 - y, r1 - r) || 1;
    const fa = Math.min(f, la * 0.49), fb = Math.min(f, lb * 0.49);
    const a: [number, number] = [y + ((y0 - y) / la) * fa, r + ((r0 - r) / la) * fa];
    const b: [number, number] = [y + ((y1 - y) / lb) * fb, r + ((r1 - r) / lb) * fb];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * y + t * t * b[0], u * u * a[1] + 2 * u * t * r + t * t * b[1]]);
    }
  }
  return out;
}

/** Resample a polyline profile to about `step` spacing (keeps every corner). */
export function resample(pts: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [y0, r0] = pts[i - 1], [y1, r1] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(y1 - y0, r1 - r0) / step));
    for (let k = 1; k <= n; k++) out.push([y0 + ((y1 - y0) * k) / n, r0 + ((r1 - r0) * k) / n]);
  }
  return out;
}

/**
 * A surface wrapped about the y axis: `na` columns around (seamless, smooth normals) by `nv`
 * rows; `f(a, v)` gives [y, r] at angle a (0 = +z, the front) and row fraction v ∈ [0, 1].
 * UVs: u = a / 2π, v.
 */
export function wrapGrid(na: number, nv: number, f: (a: number, v: number) => [number, number]): BufferGeometry {
  const rows = nv + 1;
  const pos = new Float32Array(na * rows * 3), uvs = new Float32Array(na * rows * 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < na; i++) {
    const a = (i / na) * Math.PI * 2;
    const [y, r] = f(a, j / nv);
    const k = j * na + i;
    pos[3 * k] = r * Math.sin(a); pos[3 * k + 1] = y; pos[3 * k + 2] = r * Math.cos(a);
    uvs[2 * k] = i / na; uvs[2 * k + 1] = j / nv;
  }
  // Rows running up face outward with (a, b, c); rows running down (a cap from its crown to its
  // skirt) need the other winding.
  const down = pos[3 * nv * na + 1] < pos[1];
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < na; i++) {
    const a = j * na + i, b = j * na + ((i + 1) % na), c = (j + 1) * na + ((i + 1) % na), d = (j + 1) * na + i;
    if (down) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A wire along points (smooth Catmull-Rom), radius r. */
export function wire(points: [number, number, number][], r: number, closed = false, tension = 0.5): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)), closed, 'catmullrom', tension);
  const len = curve.getLength();
  return new TubeGeometry(curve, Math.max(8, Math.round(len / (r * 1.5))), r, 8, closed);
}

/** Merge parts into one geometry (same attributes: position, normal, uv). */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const norm = parts.map((g) => {
    const x = g.index ? g.toNonIndexed() : g;
    if (!x.getAttribute('uv')) x.setAttribute('uv', new BufferAttribute(new Float32Array(x.getAttribute('position').count * 2), 2));
    if (!x.getAttribute('normal')) x.computeVertexNormals();
    for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') x.deleteAttribute(k);
    return x;
  });
  const m = mergeGeometries(norm, false)!;
  for (const g of parts) g.dispose();
  for (const g of norm) g.dispose();
  return m;
}

/** A horizontal footprint ring at an inset (counter-clockwise seen from above, [x, z]). */
export type Footprint = (inset: number) => [number, number][];

/** One row of a loft: height, inset of the footprint; `crease` splits the shading there. */
export interface LoftRow { y: number; inset: number; crease?: boolean }

/**
 * Loft a footprint over rows, capped at the bottom and top (fans from the centre). Shading is
 * smooth within each run of rows between creases and around the footprint unless `faceted`
 * (flat facets for cut glass). Normals face outward; UVs are [x, y] (decoration maps its own).
 */
export function loft(fp: Footprint, rows: LoftRow[], o: { faceted?: boolean; capBottom?: boolean; capTop?: boolean; flipCapTop?: boolean } = {}): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Runs of rows between creases.
  let start = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].crease || i === rows.length - 1) {
      parts.push(strip(fp, rows.slice(start, i + 1), !!o.faceted));
      start = i;
    }
  }
  if (o.capBottom !== false) parts.push(cap(fp(rows[0].inset), rows[0].y, false));
  if (o.capTop !== false) parts.push(cap(fp(rows[rows.length - 1].inset), rows[rows.length - 1].y, !o.flipCapTop));
  return merge(parts);
}

function strip(fp: Footprint, rows: LoftRow[], faceted: boolean): BufferGeometry {
  const rings = rows.map((r) => fp(r.inset));
  const n = rings[0].length;
  const pos: number[] = [];
  rings.forEach((ring, j) => { for (const [x, z] of ring) pos.push(x, rows[j].y, z); });
  const idx: number[] = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = (j + 1) * n + ((i + 1) % n), d = (j + 1) * n + i;
    // Counter-clockwise footprints seen from above: (a, c, b), (a, d, c) face outward.
    idx.push(a, c, b, a, d, c);
  }
  let g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  if (faceted) g = g.toNonIndexed();
  g.computeVertexNormals();
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i); uv[2 * i + 1] = p.getY(i); }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

/** A flat fan over a footprint at height y, facing up or down. */
export function flatCap(fp: Footprint, inset: number, y: number, up: boolean): BufferGeometry {
  return cap(fp(inset), y, up);
}

function cap(ring: [number, number][], y: number, up: boolean): BufferGeometry {
  const pos: number[] = [0, y, 0];
  for (const [x, z] of ring) pos.push(x, y, z);
  const n = ring.length, idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % n);
    if (up) idx.push(0, b, a); else idx.push(0, a, b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) nrm[3 * i + 1] = up ? 1 : -1;
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) { uv[2 * i] = pos[3 * i]; uv[2 * i + 1] = pos[3 * i + 2]; }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Footprints. */
export function circleFootprint(R: number, n = 96): Footprint {
  return (inset) => {
    const r = Math.max(0.01, R - inset), pts: [number, number][] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    return pts;
  };
}

export function roundedRectFootprint(W: number, D: number, rc: number, per = 8): Footprint {
  return (inset) => {
    const w = W / 2 - inset, d = D / 2 - inset, r = Math.max(0.01, Math.min(rc - inset * 0.5, w * 0.999, d * 0.999));
    const pts: [number, number][] = [];
    const corner = (cx: number, cz: number, a0: number) => { for (let i = 0; i <= per; i++) { const a = a0 + (i / per) * (Math.PI / 2); pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
    corner(w - r, d - r, 0); corner(-w + r, d - r, Math.PI / 2); corner(-w + r, -d + r, Math.PI); corner(w - r, -d + r, 1.5 * Math.PI);
    return pts;
  };
}

/** A rectangle with 45° chamfered vertical edges (a cut-glass square), chamfer c across. */
export function chamferFootprint(W: number, D: number, c: number): Footprint {
  return (inset) => {
    const w = W / 2 - inset, d = D / 2 - inset, k = Math.max(0.01, Math.min(c - inset * 0.41, w * 0.9, d * 0.9));
    return [[w, d - k], [w - k, d], [-w + k, d], [-w, d - k], [-w, -d + k], [-w + k, -d], [w - k, -d], [w, -d + k]];
  };
}

/** A regular polygon (n sides, a flat facing +z), apothem A. */
export function polygonFootprint(A: number, n: number): Footprint {
  return (inset) => {
    const R = Math.max(0.01, A - inset) / Math.cos(Math.PI / n);
    const pts: [number, number][] = [];
    for (let k = 0; k < n; k++) { const a = Math.PI / 2 + Math.PI / n + (k * 2 * Math.PI) / n; pts.push([R * Math.cos(a), R * Math.sin(a)]); }
    return pts;
  };
}

/** A superellipse (pebble), half-axes W/2 × D/2, exponent p (2 = ellipse). */
export function superellipseFootprint(W: number, D: number, p: number, n = 96): Footprint {
  return (inset) => {
    const a = Math.max(0.01, W / 2 - inset), b = Math.max(0.01, D / 2 - inset), pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pts.push([a * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), b * Math.sign(s) * Math.pow(Math.abs(s), 2 / p)]);
    }
    return pts;
  };
}

/** The same surface facing the other way: winding reversed and normals flipped (in place). */
export function invert(geo: BufferGeometry): BufferGeometry {
  if (geo.index) {
    const a = geo.index.array as Uint16Array | Uint32Array;
    for (let i = 0; i + 2 < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    geo.index.needsUpdate = true;
  } else {
    for (const name of Object.keys(geo.attributes)) {
      const at = geo.getAttribute(name) as BufferAttribute;
      const n = at.itemSize, arr = at.array as Float32Array;
      for (let v = 0; v + 2 < at.count; v += 3) {
        for (let k = 0; k < n; k++) { const i1 = (v + 1) * n + k, i2 = (v + 2) * n + k; const t = arr[i1]; arr[i1] = arr[i2]; arr[i2] = t; }
      }
      at.needsUpdate = true;
    }
  }
  const nrm = geo.getAttribute('normal') as BufferAttribute | undefined;
  if (nrm) { for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i)); nrm.needsUpdate = true; }
  return geo;
}
