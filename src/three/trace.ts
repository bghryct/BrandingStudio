/**
 * Outlines from artwork: what is painted on a canvas traced with marching squares (at a chosen
 * coverage level, after an optional blur that grows the shapes), simplified, and nested into
 * shapes with their counters as holes. Used for a reception sign's letters and a die-struck pin.
 */
import { Shape, ShapeUtils, Vector2 } from 'three';
import { context2d, createCanvas } from './texutil';

export interface Traced { loops: Vector2[][]; colour: string | null }

/**
 * The outlines of what is painted on a canvas (alpha ≥ `iso`), in the surface's units with y up
 * from its bottom edge, and the average colour of the paint. `cells` is the grid's long side;
 * `grow` blurs the coverage first (in grid cells), so a low `iso` traces a shape grown round the art.
 */
export function traceArt(art: HTMLCanvasElement, W: number, H: number, cells: number, o: { iso?: number; grow?: number } = {}): Traced {
  const cols = W >= H ? cells : Math.max(8, Math.round((cells * W) / H));
  const rows = W >= H ? Math.max(8, Math.round((cells * H) / W)) : cells;
  const cv = createCanvas(cols, rows);
  const ctx = context2d(cv, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (o.grow) ctx.filter = `blur(${o.grow}px)`;
  ctx.drawImage(art, 0, 0, cols, rows);
  ctx.filter = 'none';
  const px = ctx.getImageData(0, 0, cols, rows).data;
  const a = new Float32Array(cols * rows);
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < cols * rows; i++) {
    a[i] = px[4 * i + 3] / 255;
    if (a[i] > 0.5) { r += px[4 * i]; g += px[4 * i + 1]; b += px[4 * i + 2]; n++; }
  }
  const colour = n ? `#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}` : null;
  const at = (c: number, rr: number) => (c < 0 || rr < 0 || c >= cols || rr >= rows ? 0 : a[rr * cols + c]);
  const iso = o.iso ?? 0.5;
  // Edge ids: horizontal (c,r)–(c+1,r) and vertical (c,r)–(c,r+1), over a grid padded by one.
  const stride = cols + 2;
  const hId = (c: number, rr: number) => ((rr + 1) * stride + (c + 1)) * 2;
  const vId = (c: number, rr: number) => ((rr + 1) * stride + (c + 1)) * 2 + 1;
  const point = (id: number): Vector2 => {
    const k = id >> 1, c = (k % stride) - 1, rr = Math.floor(k / stride) - 1;
    if (id & 1) { const v0 = at(c, rr), v1 = at(c, rr + 1); return new Vector2(c, rr + (iso - v0) / (v1 - v0 || 1e-6)); }
    const v0 = at(c, rr), v1 = at(c + 1, rr);
    return new Vector2(c + (iso - v0) / (v1 - v0 || 1e-6), rr);
  };
  const nb = new Map<number, number[]>();
  const link = (p: number, q: number) => {
    (nb.get(p) ?? nb.set(p, []).get(p)!).push(q);
    (nb.get(q) ?? nb.set(q, []).get(q)!).push(p);
  };
  for (let rr = -1; rr < rows; rr++) for (let c = -1; c < cols; c++) {
    const tl = at(c, rr), tr = at(c + 1, rr), br = at(c + 1, rr + 1), bl = at(c, rr + 1);
    const k = (tl >= iso ? 8 : 0) | (tr >= iso ? 4 : 0) | (br >= iso ? 2 : 0) | (bl >= iso ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const T = hId(c, rr), R = vId(c + 1, rr), B = hId(c, rr + 1), L = vId(c, rr);
    const mid = (tl + tr + br + bl) / 4 >= iso;
    switch (k) {
      case 1: case 14: link(L, B); break;
      case 2: case 13: link(B, R); break;
      case 3: case 12: link(L, R); break;
      case 4: case 11: link(T, R); break;
      case 6: case 9: link(T, B); break;
      case 7: case 8: link(L, T); break;
      case 5: if (mid) { link(L, T); link(B, R); } else { link(T, R); link(L, B); } break;
      case 10: if (mid) { link(T, R); link(L, B); } else { link(L, T); link(B, R); } break;
    }
  }
  const seen = new Set<number>();
  const loops: Vector2[][] = [];
  const sx = W / cols, sy = H / rows;
  for (const start of nb.keys()) {
    if (seen.has(start)) continue;
    const ids: number[] = [];
    let prev = -1, cur = start;
    for (;;) {
      seen.add(cur);
      ids.push(cur);
      const ns = nb.get(cur)!;
      const next = ns[0] !== prev ? ns[0] : ns[1];
      if (next === undefined || next === start || seen.has(next)) break;
      prev = cur; cur = next;
    }
    if (ids.length < 4) continue;
    // Grid points sample pixel centres; y turns up from the surface's bottom edge.
    const pts = simplify(ids.map(point), 0.28).map((p) => new Vector2((p.x + 0.5) * sx, H - (p.y + 0.5) * sy));
    if (pts.length >= 3 && Math.abs(ShapeUtils.area(pts)) > sx * sy * 2) loops.push(pts);
  }
  return { loops, colour };
}

/** Ramer–Douglas–Peucker on a closed loop (`eps` in the loop's units). */
export function simplify(pts: Vector2[], eps: number): Vector2[] {
  if (pts.length < 8) return pts;
  // Split the loop at its first point and the point farthest from it.
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = pts[i].distanceToSquared(pts[0]); if (d > fd) { fd = d; far = i; } }
  const run = (a: number, b: number): Vector2[] => {
    const keep = new Uint8Array(b - a + 1);
    keep[0] = keep[b - a] = 1;
    const stack: [number, number][] = [[a, b]];
    while (stack.length) {
      const [i, j] = stack.pop()!;
      const p = pts[i], q = pts[j % pts.length];
      const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1e-9;
      let best = -1, bd = eps;
      for (let k = i + 1; k < j; k++) {
        const d = Math.abs((pts[k].x - p.x) * dy - (pts[k].y - p.y) * dx) / len;
        if (d > bd) { bd = d; best = k; }
      }
      if (best >= 0) { keep[best - a] = 1; stack.push([i, best], [best, j]); }
    }
    const out: Vector2[] = [];
    for (let k = a; k < b; k++) if (keep[k - a]) out.push(pts[k % pts.length]);
    return out;
  };
  return [...run(0, far), ...run(far, pts.length)];
}

/** Point in polygon (even–odd). */
export function inside(p: Vector2, poly: Vector2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Outlines into shapes: each loop at an even depth of nesting is a shape, the loops just inside it its holes. */
export function shapesOf(loops: Vector2[][]): { shape: Shape; outer: Vector2[]; holes: Vector2[][] }[] {
  const area = loops.map((l) => Math.abs(ShapeUtils.area(l)));
  const depth = loops.map((l, i) => loops.reduce((d, o, j) => (j !== i && area[j] > area[i] && inside(l[0], o) ? d + 1 : d), 0));
  const out = new Map<number, { shape: Shape; outer: Vector2[]; holes: Vector2[][] }>();
  loops.forEach((l, i) => { if (depth[i] % 2 === 0) out.set(i, { shape: new Shape(l), outer: l, holes: [] }); });
  loops.forEach((l, i) => {
    if (depth[i] % 2 === 0) return;
    // Its parent: the smallest loop one level out that contains it.
    let parent = -1;
    loops.forEach((o, j) => { if (depth[j] === depth[i] - 1 && inside(l[0], o) && (parent < 0 || area[j] < area[parent])) parent = j; });
    const s = out.get(parent);
    if (s) { s.shape.holes.push(new Shape(l)); s.holes.push(l); }
  });
  return [...out.values()];
}
