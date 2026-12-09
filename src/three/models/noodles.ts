/**
 * Instant noodle cup: a tapered paper or foam cup (printed conical wrap mapped through the
 * dieline's arc development, a rolled rim bead, a bottom ring — vertical ribs on foam — and a
 * recessed base), a peel-off lid with a pull tab that sits a little lifted and peels back on the
 * `open` pose to show the noodle block (curly noodles, dried vegetables), and an optional
 * shrink film with glossy wrinkles.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, FrontSide, BackSide, Group,
  IcosahedronGeometry, Matrix4, MeshPhysicalMaterial, NoColorSpace, Quaternion, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noodleGeometry, type NoodleGeometry } from '../../products/noodles';
import { mm, wrapToFlat } from '../../products/geom';
import { bool, str } from '../../products/types';
import type { DielineSurface } from '../../products/types';
import { rng } from '../../lib/random';
import { revolve, profileBetween, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { tiledNormal } from '../assets';
import { createCanvas, context2d, tileFbm } from '../texutil';
import { Bag, type ModelInput, type ProductModel } from './common';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function buildNoodles(input: ModelInput): ProductModel {
  const o = input.options;
  const g = noodleGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const wrapS = input.dieline.surfaces.find((s) => s.id === 'wrap')!;
  const lidS = input.dieline.surfaces.find((s) => s.id === 'lid')!;
  const box = bleedBox(wrapS);
  const foil = str(o, 'lid', 'paper') === 'foil';
  const film = bool(o, 'film');
  const base = wrapS.substrate;
  const { H, rTop, rAt, foam } = g;

  // Materials: the printed band, plain cup stock (foot, rim, inside), the lid's top and underside.
  const bandMat = printMaterial({ side: FrontSide, bumpScale: 0.5 });
  bandMat.normalMap = bag.texture(tiledNormal('paper', box.w / mm(foam ? 34 : 20), box.h / mm(foam ? 34 : 20)));
  bandMat.normalScale = new Vector2(foam ? 0.55 : 0.22, foam ? 0.55 : 0.22);
  const plain = new MeshPhysicalMaterial({ color: new Color(base), roughness: foam ? 0.86 : 0.6, clearcoat: foam ? 0 : 0.15, clearcoatRoughness: 0.4 });
  plain.normalMap = bag.texture(tiledNormal('paper', 6, 3));
  plain.normalScale = new Vector2(foam ? 0.5 : 0.15, foam ? 0.5 : 0.15);
  const inner = new MeshPhysicalMaterial({ color: new Color(foam ? '#f4f3ee' : '#f1efe9'), roughness: 0.88, side: DoubleSide });

  // Printed band.
  const band = profileBetween(rAt, g.y0, g.y1, 28);
  bag.mesh(revolve(band, 160, (f, _j, y) => { const p = wrapToFlat(g.wrap, (y - g.y0) / (g.y1 - g.y0), f); return surfaceUV(box, p.x, p.y); }), bandMat, group);
  // Foot: a rounded bottom edge and a bottom ring (paper: a pressed bead; foam: ribs).
  bag.mesh(footGeometry(g), plain, group);
  // Rolled rim bead: from the top of the band out, over and back down inside.
  const rc = g.rim / 2;
  const rimProf: [number, number][] = [[g.y1, rAt(g.y1)]];
  for (let i = 0; i <= 22; i++) { const a = -Math.PI / 2 + (i / 22) * Math.PI * 1.65; rimProf.push([H - rc + rc * Math.sin(a), rTop + rc * 0.2 + rc * Math.cos(a)]); }
  bag.mesh(revolve(rimProf, 160), plain, group);
  // Inside wall, the floor inside, and the recessed base underneath.
  const floorY = g.foot * 0.85;
  bag.mesh(revolve(profileBetween((y) => rAt(y) - g.wall, floorY, H - rc * 1.4, 16), 128, undefined, -Math.PI, Math.PI, true), inner, group);
  bag.mesh(new CircleGeometry(rAt(floorY) - g.wall, 64).rotateX(-Math.PI / 2).translate(0, floorY, 0), inner, group);
  bag.mesh(new CircleGeometry(rAt(floorY) - g.wall, 64).rotateX(Math.PI / 2).translate(0, floorY - mm(0.6), 0), plain, group);
  bag.mesh(revolve(profileBetween((y) => rAt(y) - g.wall, mm(0.4), floorY - mm(0.6), 4), 96, undefined, -Math.PI, Math.PI, true), plain, group);

  // Contents: the top of the noodle block with dried vegetables, seen once the lid is peeled.
  const contents = buildContents(bag, g);
  group.add(contents);

  // Lid.
  const lid = buildLid(bag, g, lidS, foil);
  group.add(lid.top, lid.under);

  // Shrink film.
  let filmMesh: ReturnType<Bag['mesh']> | null = null;
  if (film) {
    const fm = new MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transmission: 1, thickness: 0, ior: 1.45, specularIntensity: 1, envMapIntensity: 1.05, clearcoat: 0.5, clearcoatRoughness: 0.08, side: FrontSide });
    filmMesh = bag.mesh(filmGeometry(g), fm, group, false);
  }

  let lastOpen = -1;
  const pose = (open: number) => {
    const k = sstep(0, 1, open);
    if (Math.abs(k - lastOpen) < 1e-5) return;
    lastOpen = k;
    lid.peel(k, film);
    if (filmMesh) filmMesh.visible = k < 1e-3;
  };
  pose(0);

  return {
    group,
    info: { hasOpen: true, round: true },
    pose: ({ open }) => pose(open),
    applyTextures(tex) {
      const c = compose({ art: tex.wrap?.art ?? null, masks: tex.wrap?.masks ?? {}, base, roughness: foam ? 0.72 : 0.42, metalness: 0, clearcoat: foam ? 0 : 0.35, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('wrap', c);
      applyComposite(bandMat, c, 0.25);
      const lb = bleedBox(lidS);
      const cl = compose({ art: tex.lid?.art ?? null, masks: tex.lid?.masks ?? {}, base: lidS.substrate, roughness: foil ? 0.3 : 0.5, metalness: 0, clearcoat: foil ? 0 : 0.2, mode: foil ? 'metal' : 'opaque', widthPt: lb.w, anisotropy: input.anisotropy });
      bag.setComposite('lid', cl);
      applyComposite(lid.topMat, cl, 0.2);
      lid.topMat.transparent = false;
      lid.topMat.needsUpdate = true;
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Cup                                                                          */
/* -------------------------------------------------------------------------- */

function footGeometry(g: NoodleGeometry): BufferGeometry {
  const { rAt, foot, foam } = g;
  const prof: [number, number][] = [];
  const edge = foam ? mm(2.4) : mm(0.9);
  const r0 = rAt(0);
  // Rounded bottom edge.
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); prof.push([edge * (1 - Math.cos(a)), r0 - edge + edge * Math.sin(a)]); }
  // Up to the print, with a pressed ring around the base.
  const ringY = foot * 0.5, ringW = mm(foam ? 1.4 : 0.9), ringH = mm(foam ? 0.5 : 0.35);
  for (let j = 1; j <= 18; j++) {
    const y = edge + ((foot - edge) * j) / 18;
    const t = (y - ringY) / ringW;
    prof.push([y, rAt(y) + ringH * Math.exp(-t * t)]);
  }
  const geo = revolve(prof, 192);
  if (foam) {
    // Shallow vertical flutes on the foam foot (they stack the cups).
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const phi = Math.atan2(x, z);
      const m = sstep(edge, edge + mm(1), y) * (1 - sstep(foot - mm(1.2), foot, y));
      const k = 1 + (mm(0.45) * m * (0.5 + 0.5 * Math.cos(phi * 64))) / Math.max(1, Math.hypot(x, z));
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/* -------------------------------------------------------------------------- */
/* Contents                                                                     */
/* -------------------------------------------------------------------------- */

/** Curly dried noodles: colour and height maps (deterministic). */
function noodleMaps(): { color: HTMLCanvasElement; height: HTMLCanvasElement } {
  const S = 1024, STRANDS = 520;
  const color = createCanvas(S, S), height = createCanvas(S, S);
  const c = context2d(color), h = context2d(height);
  c.fillStyle = '#a0733c'; c.fillRect(0, 0, S, S);
  h.fillStyle = '#000'; h.fillRect(0, 0, S, S);
  c.lineCap = h.lineCap = 'round';
  c.lineJoin = h.lineJoin = 'round';
  const r = rng(4242);
  for (let k = 0; k < STRANDS; k++) {
    const x0 = r() * S * 1.2 - S * 0.1, y0 = r() * S * 1.2 - S * 0.1;
    const a = r() * Math.PI * 2, len = 160 + r() * 420, amp = 9 + r() * 7, wl = 34 + r() * 22, ph = r() * 6.28, w = 13 + r() * 6;
    const pts: [number, number][] = [];
    const ca = Math.cos(a), sa = Math.sin(a);
    // A slow bend on top of the crimp, as in a fried noodle block.
    const bend = (r() - 0.5) * 0.004;
    for (let t = 0; t <= len; t += 3) {
      const off = amp * Math.sin((2 * Math.PI * t) / wl + ph) + bend * t * t;
      pts.push([x0 + ca * t - sa * off, y0 + sa * t + ca * off]);
    }
    const path = (ctx: CanvasRenderingContext2D, dx = 0, dy = 0) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy))); };
    // Shadow, body, sheen.
    c.strokeStyle = 'rgba(70,40,12,0.45)'; c.lineWidth = w + 5; path(c, 2.5, 3); c.stroke();
    const tone = r();
    c.strokeStyle = `rgb(${Math.round(222 + 22 * tone)},${Math.round(178 + 30 * tone)},${Math.round(104 + 40 * tone)})`;
    c.lineWidth = w; path(c); c.stroke();
    c.strokeStyle = 'rgba(255,240,205,0.55)'; c.lineWidth = w * 0.28; path(c, -w * 0.18, -w * 0.18); c.stroke();
    // Height: each new strand on top of the last.
    h.strokeStyle = 'rgba(0,0,0,0.6)'; h.lineWidth = w + 6; path(h); h.stroke();
    h.strokeStyle = `rgb(${150 + Math.round(100 * (k / STRANDS))},${150 + Math.round(100 * (k / STRANDS))},${150 + Math.round(100 * (k / STRANDS))})`;
    h.lineWidth = w; path(h); h.stroke();
  }
  return { color, height };
}

let noodleCache: { color: HTMLCanvasElement; height: HTMLCanvasElement } | null = null;

function buildContents(bag: Bag, g: NoodleGeometry): Group {
  const grp = new Group();
  const { H, rAt } = g;
  const yN = H - Math.max(mm(13), H * 0.15);
  const R = rAt(yN) - g.wall - mm(0.2);
  const dome = mm(2.6);
  const heightAt = (r: number) => yN + dome * (1 - (r / R) ** 2);
  // Edge → centre, so the revolved normal faces up.
  const prof: [number, number][] = [];
  for (let i = 0; i <= 14; i++) { const r = R * (1 - i / 14); prof.push([heightAt(r), r]); }
  const maps = (noodleCache ??= noodleMaps());
  const map = bag.texture(new CanvasTexture(maps.color));
  map.colorSpace = SRGBColorSpace;
  const bump = bag.texture(new CanvasTexture(maps.height));
  bump.colorSpace = NoColorSpace;
  for (const t of [map, bump]) { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; }
  const mat = new MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 6, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new Color('#ffe2a8') });
  bag.mesh(revolve(prof, 96, (f, _j, _y, r) => { const phi = -Math.PI + 2 * Math.PI * f; return [0.5 + (r * Math.sin(phi)) / (2 * R), 0.5 + (r * Math.cos(phi)) / (2 * R)]; }), mat, grp);
  // Dried vegetables scattered over the block.
  const rand = rng(77);
  const place = (make: () => BufferGeometry, n: number, color: string, rough: number, lift: number) => {
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(rand()) * R * 0.86, ph = rand() * Math.PI * 2;
      const x = rr * Math.sin(ph), z = rr * Math.cos(ph);
      const q = new Quaternion().setFromAxisAngle(new Vector3(rand() - 0.5, 1.6, rand() - 0.5).normalize(), rand() * Math.PI * 2);
      const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (rand() - 0.5) * 0.5);
      const m = new Matrix4().compose(new Vector3(x, heightAt(rr) + lift, z), q.multiply(tilt), new Vector3(1, 1, 1).multiplyScalar(0.8 + rand() * 0.5));
      parts.push(make().applyMatrix4(m));
    }
    const merged = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    if (merged) bag.mesh(merged, new MeshPhysicalMaterial({ color: new Color(color), roughness: rough }), grp);
  };
  const s = R / mm(44);
  place(() => new CylinderGeometry(mm(1.7) * s, mm(1.7) * s, mm(0.5), 12).scale(1, 1, 0.9), 22, '#6cab3c', 0.7, mm(0.3));
  place(() => new BoxGeometry(mm(2.3) * s, mm(1.8) * s, mm(2.3) * s), 12, '#e9772c', 0.66, mm(0.6));
  place(() => new IcosahedronGeometry(mm(2.4) * s, 0).scale(1.2, 0.38, 0.9), 12, '#f3d470', 0.55, mm(0.4));
  place(() => new BoxGeometry(mm(1.9) * s, mm(1.6) * s, mm(1.9) * s), 9, '#f5c43d', 0.5, mm(0.5));
  place(() => new TorusGeometry(mm(3.2) * s, mm(1.25) * s, 8, 14, Math.PI * 1.25).rotateX(Math.PI / 2), 5, '#f18d6c', 0.5, mm(0.9));
  return grp;
}

/* -------------------------------------------------------------------------- */
/* Lid                                                                          */
/* -------------------------------------------------------------------------- */

interface Lid { top: ReturnType<Bag['mesh']>; under: ReturnType<Bag['mesh']>; topMat: MeshPhysicalMaterial; peel(k: number, film: boolean): void }

/**
 * The lid sheet: a polar mesh over the lid surface (dieline coordinates) whose outer ring is the
 * die outline itself, the circle and the tab. (Cut from a rectangle by an alpha mask, its edge
 * stair-stepped, worst along the far rim seen almost edge-on.) It lies on the rim bead, its
 * overhang turned down a little; peeling rolls the sheet back about a line across it that moves
 * from the tab toward the far side.
 */
function buildLid(bag: Bag, g: NoodleGeometry, s: DielineSurface, foil: boolean): Lid {
  const lb = bleedBox(s);
  const lp = s.panels.find((p) => p.id === 'lid')!;
  const cx = lp.x + lp.w / 2, cy = lp.y + lp.h / 2;
  // How far the outline reaches from the centre in each direction (the farthest crossing, so the
  // tab counts), out along NA spokes, with NR rings between the centre and the edge.
  const NA = 256, NR = 48;
  const reach = new Float32Array(NA);
  for (let a = 0; a < NA; a++) {
    const th = (2 * Math.PI * a) / NA, ux = Math.cos(th), uy = Math.sin(th);
    let best = 0;
    for (const poly of s.cut) for (let e = 0; e < poly.length; e++) {
      const p = poly[e], q = poly[(e + 1) % poly.length];
      const ex = q.x - p.x, ey = q.y - p.y, wx = p.x - cx, wy = p.y - cy;
      const den = ux * ey - uy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = (wx * ey - wy * ex) / den, u = (wx * uy - wy * ux) / den;
      if (t > best && u >= 0 && u <= 1) best = t;
    }
    reach[a] = best || Math.min(lp.w, lp.h) / 2;
  }
  const n = 1 + NA * NR;
  const flat = new Float32Array(n * 2);
  const pos = new Float32Array(n * 3), uvs = new Float32Array(n * 2);
  const put = (k: number, x: number, y: number) => {
    flat[2 * k] = x - cx; flat[2 * k + 1] = y - cy;
    const [u, v] = surfaceUV(lb, x, y);
    uvs[2 * k] = u; uvs[2 * k + 1] = v;
  };
  put(0, cx, cy);
  for (let r = 1; r <= NR; r++) for (let a = 0; a < NA; a++) {
    const th = (2 * Math.PI * a) / NA, f = r / NR;
    put(1 + (r - 1) * NA + a, cx + Math.cos(th) * reach[a] * f, cy + Math.sin(th) * reach[a] * f);
  }
  // Clockwise in dieline coordinates, as the printed side faces up (+y) once laid on the cup.
  const idx: number[] = [];
  const at = (r: number, a: number) => 1 + (r - 1) * NA + (a % NA);
  for (let a = 0; a < NA; a++) idx.push(0, at(1, a + 1), at(1, a));
  for (let r = 1; r < NR; r++) for (let a = 0; a < NA; a++) {
    const A = at(r, a), B = at(r, a + 1), C = at(r + 1, a), D = at(r + 1, a + 1);
    idx.push(A, B, C, B, D, C);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  const topMat = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  // The underside is the foil liner: bright, softly crinkled where it was pressed on the rim.
  const underMat = new MeshPhysicalMaterial({ color: new Color(foil ? '#f1f2f4' : '#eceef0'), metalness: 0.6, roughness: 0.26, side: BackSide });
  const crinkle = bag.texture(new CanvasTexture(crinkleCache ??= crinkleNormal()));
  crinkle.colorSpace = NoColorSpace;
  crinkle.wrapS = crinkle.wrapT = RepeatWrapping;
  crinkle.repeat.set(1.6, 1.6);
  underMat.normalMap = crinkle;
  underMat.normalScale = new Vector2(0.2, 0.2);
  const top = bag.mesh(geo, topMat);
  const under = bag.mesh(geo, underMat);
  // Peel axis: from the tab toward the far side.
  const dx = -Math.cos(g.tabAngle), dz = -Math.sin(g.tabAngle);
  const ex = -dz, ez = dx;
  const lidY = g.H + mm(0.25);
  const peel = (kk: number, film: boolean) => {
    // Closed: the tab lifted a little (folded back flat on the lid under shrink film).
    const s0 = film ? -(g.lidR - mm(1.2)) : -(g.rimOut - mm(2.5));
    const t0 = film ? 3.05 : 0.17;
    const r0 = film ? mm(0.45) : mm(10);
    const sp = lerp(s0, g.rTop * 0.2, kk);
    const th = lerp(t0, 2.0, kk);
    const rho = lerp(r0, mm(10), kk);
    const sign = th < 0 ? -1 : 1, ath = Math.abs(th);
    const L = rho * ath;
    const bow = mm(7) * kk;
    for (let i = 0; i < n; i++) {
      const X = flat[2 * i], Z = flat[2 * i + 1];
      const r = Math.hypot(X, Z);
      // Resting shape: a faint sag in the middle, the overhang past the bead turned down.
      let y = -mm(0.45) * (1 - Math.min(1, (r / g.rTop) ** 2)) - mm(0.9) * sstep(g.rimOut - mm(0.6), g.lidR, Math.min(r, g.lidR));
      const sv = X * dx + Z * dz, q = X * ex + Z * ez;
      let s2 = sv;
      if (sv < sp) {
        const t = sp - sv;
        let lift: number;
        if (t <= L) { const a = t / rho; s2 = sp - rho * Math.sin(a); lift = rho * (1 - Math.cos(a)); }
        else { s2 = sp - rho * Math.sin(ath) - (t - L) * Math.cos(ath); lift = rho * (1 - Math.cos(ath)) + (t - L) * Math.sin(ath); }
        // The peeled part straightens out of the overhang's droop and bows a little across.
        y = y * (1 - sstep(0, mm(3), t)) + sign * lift;
        s2 += bow * (q / g.lidR) ** 2 * sstep(0, L + mm(10), t);
      }
      pos[3 * i] = s2 * dx + q * ex;
      pos[3 * i + 1] = lidY + y;
      pos[3 * i + 2] = s2 * dz + q * ez;
    }
    geo.getAttribute('position').needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    // Frame on the lid's disc: the cut-away corners of the sheet and the tab would push the
    // product off centre in the 3D view's framing.
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    bb.min.x = Math.max(bb.min.x, -g.lidR); bb.max.x = Math.min(bb.max.x, g.lidR);
    bb.min.z = Math.max(bb.min.z, -g.lidR); bb.max.z = Math.min(bb.max.z, g.lidR);
  };
  return { top, under, topMat, peel };
}

let crinkleCache: HTMLCanvasElement | null = null;

/** A tileable normal map of crinkled foil: soft facets from ridged noise. */
function crinkleNormal(): HTMLCanvasElement {
  const S = 256, P = 6;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = tileFbm((x / S) * P, (y / S) * P, P, P, 4, 31);
    h[y * S + x] = 1 - Math.abs(2 * n - 1);
  }
  const c = createCanvas(S, S);
  const ctx = context2d(c);
  const img = ctx.createImageData(S, S);
  const at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = -(at(x + 1, y) - at(x - 1, y)) * 6, ny = (at(x, y + 1) - at(x, y - 1)) * 6;
    const l = Math.hypot(nx, ny, 1);
    const o = 4 * (y * S + x);
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* -------------------------------------------------------------------------- */
/* Shrink film                                                                  */
/* -------------------------------------------------------------------------- */

/** Resample a [y, r] profile at even arc length (dense rows for the wrinkles). */
function resample(p: [number, number][], n: number): [number, number][] {
  const d = [0];
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = d[d.length - 1];
  const out: [number, number][] = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const t = (total * k) / n;
    while (j < p.length - 2 && d[j + 1] < t) j++;
    const f = (t - d[j]) / Math.max(1e-9, d[j + 1] - d[j]);
    out.push([lerp(p[j][0], p[j + 1][0], f), lerp(p[j][1], p[j + 1][1], f)]);
  }
  return out;
}

function filmGeometry(g: NoodleGeometry): BufferGeometry {
  const { H, rAt, rBottom, rim, rimOut, lidR } = g;
  const rc = rim / 2;
  const gap = mm(0.5);
  const p: [number, number][] = [[mm(0.15), rBottom * 0.35], [mm(0.3), rBottom - mm(1.6)], [mm(1.1), rBottom + mm(0.2)]];
  const yb = H - rc * 2 - mm(9);
  for (let i = 0; i <= 12; i++) { const y = mm(2.6) + ((yb - mm(2.6)) * i) / 12; p.push([y, rAt(y) + gap]); }
  // Bridges from the wall to the bead, over the lid's edge and across the top.
  p.push([H - rc * 1.1, rimOut + mm(0.9)], [H + mm(0.4), lidR + mm(0.7)], [H + mm(1.5), lidR - mm(1.4)], [H + mm(1.9), lidR * 0.55], [H + mm(1.75), 0]);
  const prof = resample(p, 150);
  const geo = revolve(prof, 220);
  // Wrinkles: crisp, gathered near the base, at the bead and over the lid edge; long and shallow
  // on the sides. Displaced along the normal with ridged, wrap-around noise.
  const pos = geo.getAttribute('position'), nrm = geo.getAttribute('normal'), uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), f = uv.getX(i);
    const near = (a: number, w: number) => Math.exp(-(((y - a) / w) ** 2));
    const amp = mm(0.26) + mm(0.55) * near(0, mm(3)) + mm(0.7) * near(H - rc, mm(5)) + mm(0.45) * near(H + mm(1.5), mm(2.5));
    const n1 = tileFbm(f * 64, y / mm(2.2), 64, 4096, 3, 11);
    const n2 = tileFbm(f * 18, y / mm(9), 18, 4096, 2, 5);
    const ridged = 1 - Math.abs(2 * n1 - 1);
    const dsp = amp * (0.75 * (ridged - 0.5) + 0.5 * (n2 - 0.5));
    pos.setXYZ(i, pos.getX(i) + nrm.getX(i) * dsp, y + nrm.getY(i) * dsp, pos.getZ(i) + nrm.getZ(i) * dsp);
  }
  geo.computeVertexNormals();
  return geo;
}
