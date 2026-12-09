/**
 * Rounded solids for hard goods (devices, frames, stands): rounded-rectangle outlines, slabs with
 * softly rounded edges and smooth normals, and flat plates with 0–1 UVs.
 */
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Shape, ShapeGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A rounded rectangle w × h centred on (cx, cy). */
export function rrShape(w: number, h: number, r: number, cx = 0, cy = 0): Shape {
  const k = Math.max(0, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4));
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const s = new Shape();
  s.moveTo(x0 + k, y0);
  s.lineTo(x1 - k, y0);
  if (k > 0) s.absarc(x1 - k, y0 + k, k, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - k);
  if (k > 0) s.absarc(x1 - k, y1 - k, k, 0, Math.PI / 2, false);
  s.lineTo(x0 + k, y1);
  if (k > 0) s.absarc(x0 + k, y1 - k, k, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + k);
  if (k > 0) s.absarc(x0 + k, y0 + k, k, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** The vertices of one draw group of a non-indexed geometry, as an indexed geometry. */
function groupPart(g: BufferGeometry, start: number, count: number, normals: boolean): BufferGeometry {
  const out = new BufferGeometry();
  const pos = g.getAttribute('position');
  out.setAttribute('position', new BufferAttribute((pos.array as Float32Array).slice(start * 3, (start + count) * 3), 3));
  if (normals) {
    const nrm = g.getAttribute('normal');
    out.setAttribute('normal', new BufferAttribute((nrm.array as Float32Array).slice(start * 3, (start + count) * 3), 3));
  }
  return out;
}

/**
 * A slab with a rounded-rectangle outline (w × h, corner radius r) and t thick, centred on the
 * origin with its faces at z = ±t/2, its rim rounded over `edge`. Groups: 0 = the two flat faces,
 * 1 = the rim (smooth-shaded all round, meeting the faces without a crease).
 */
export function roundedSlab(w: number, h: number, t: number, r: number, edge: number, curve = 16, segments = 5): BufferGeometry {
  const e = Math.max(0, Math.min(edge, t / 2 - 1e-3, w / 2 - 1e-3, h / 2 - 1e-3));
  const depth = Math.max(1e-3, t - 2 * e);
  const raw = new ExtrudeGeometry(rrShape(w - 2 * e, h - 2 * e, Math.max(0.01, r - e)), {
    depth, bevelEnabled: e > 0, bevelThickness: e, bevelSize: e, bevelSegments: segments, curveSegments: curve,
  });
  raw.translate(0, 0, -depth / 2);
  const [faces, rim] = raw.groups;
  const caps = groupPart(raw, faces.start, faces.count, true);
  let side = groupPart(raw, rim.start, rim.count, false);
  side = mergeVertices(side, 1e-4);
  side.computeVertexNormals();
  // The rim's first ring lies in the faces' planes: point its normals straight out of them.
  const sp = side.getAttribute('position'), sn = side.getAttribute('normal');
  const zTop = t / 2 - 1e-4;
  for (let i = 0; i < sp.count; i++) {
    const z = sp.getZ(i);
    if (Math.abs(z) >= zTop) sn.setXYZ(i, 0, 0, Math.sign(z));
  }
  caps.setIndex([...Array(caps.getAttribute('position').count).keys()]);
  raw.dispose();
  const out = mergeGeometries([caps, side], true)!;
  caps.dispose(); side.dispose();
  return out;
}

/** A flat rounded-rectangle plate in the XY plane at depth z (normal +z), UVs 0–1 across it. */
export function plate(w: number, h: number, r: number, z = 0, cx = 0, cy = 0, curve = 16): BufferGeometry {
  const g = new ShapeGeometry(rrShape(w, h, r, cx, cy), curve);
  g.translate(0, 0, z);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - cx) / w + 0.5, (p.getY(i) - cy) / h + 0.5);
  return g;
}
