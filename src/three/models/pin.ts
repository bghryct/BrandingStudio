/**
 * An enamel pin on its backing card. The pin is a die-struck metal blank (the chosen shape, or
 * the artwork traced and grown by a rim) with a soft bevel round its edge. Its face is built from
 * the artwork the way the pin is made: every flat colour is an enamel fill and a metal line runs
 * round each one (found where the colours change), with metal wherever nothing is painted. Hard
 * enamel is polished flush and glossy; soft enamel sits below the raised lines. The card is
 * 400 gsm board with its hanging slot, printed, the pin sitting at its marked place.
 *
 * Units are pt; everything lies flat, y up, the card's top edge away from the camera.
 */
import { BoxGeometry, CanvasTexture, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Path, SRGBColorSpace, Shape, Vector2, type BufferGeometry, type Texture } from 'three';
import { mm } from '../../products/geom';
import { pinGeometry } from '../../products/pin';
import type { P2 } from '../../products/types';
import { bleedBox, printMaterial, surfaceUV } from '../build';
import { compose, applyComposite } from '../finishing';
import { context2d, createCanvas } from '../texutil';
import { shapesOf, traceArt } from '../trace';
import { Bag, mirrorRoom, type ModelInput, type ProductModel } from './common';

/** Round a closed polygon's corners (Chaikin's corner cutting, `n` times). */
function smooth(pts: Vector2[], n: number): Vector2[] {
  let p = pts;
  for (let k = 0; k < n; k++) {
    const out: Vector2[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      out.push(a.clone().lerp(b, 0.25), a.clone().lerp(b, 0.75));
    }
    p = out;
  }
  return p;
}

/** Convex hull (monotone chain) of points. */
function hull(pts: Vector2[]): Vector2[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vector2, a: Vector2, b: Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vector2[] = [], upper: Vector2[] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

interface FaceMaps { color: HTMLCanvasElement; orm: HTMLCanvasElement; bump: HTMLCanvasElement }

/**
 * The pin face's maps from its artwork: enamel where a colour is painted, metal lines round every
 * colour and metal wherever nothing is painted (and along `rim`, the blank's edge, in px).
 */
function faceMaps(art: HTMLCanvasElement, widthMm: number, metal: { color: string; rough: number }, soft: boolean, rim: { poly: P2[]; scale: number; width: number } | null): FaceMaps {
  const N = 1024;
  const w = art.width >= art.height ? N : Math.round((N * art.width) / art.height);
  const h = art.width >= art.height ? Math.round((N * art.height) / art.width) : N;
  const src = createCanvas(w, h), sx = context2d(src, true);
  sx.drawImage(art, 0, 0, w, h);
  const px = sx.getImageData(0, 0, w, h).data;
  const pxPerMm = w / widthMm;
  // Where the colour changes (anti-aliased edges included).
  const edge = new Uint8Array(w * h);
  const diff = (i: number, j: number) => Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) + 2 * Math.abs(px[i + 3] - px[j + 3]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, i = 4 * k;
    if (x + 1 < w && diff(i, i + 4) > 54) { edge[k] = 1; edge[k + 1] = 1; }
    if (y + 1 < h && diff(i, i + 4 * w) > 54) { edge[k] = 1; edge[k + w] = 1; }
  }
  // Grow the lines to about 0.28 mm (a square brush, in two passes).
  const r = Math.max(1, Math.round(0.12 * pxPerMm));
  const tmp = new Uint8Array(w * h), line = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let run = -1e9;
    for (let x = 0; x < w; x++) { if (edge[y * w + x]) run = x; if (x - run <= r) tmp[y * w + x] = 1; }
    run = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (edge[y * w + x]) run = x; if (run - x <= r) tmp[y * w + x] = 1; }
  }
  for (let x = 0; x < w; x++) {
    let run = -1e9;
    for (let y = 0; y < h; y++) { if (tmp[y * w + x]) run = y; if (y - run <= r) line[y * w + x] = 1; }
    run = 1e9;
    for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) run = y; if (run - y <= r) line[y * w + x] = 1; }
  }
  // The rim round a die-struck blank's edge.
  let rimMask: Uint8ClampedArray | null = null;
  if (rim) {
    const c = createCanvas(w, h), x = context2d(c, true);
    const k = w / art.width;
    x.strokeStyle = '#fff';
    x.lineWidth = rim.width * k * 2;
    x.lineJoin = 'round';
    x.beginPath();
    rim.poly.forEach((p, i) => (i ? x.lineTo(p.x * rim.scale * k, p.y * rim.scale * k) : x.moveTo(p.x * rim.scale * k, p.y * rim.scale * k)));
    x.closePath();
    x.stroke();
    rimMask = x.getImageData(0, 0, w, h).data;
  }
  // The metal's colour as the canvas wants it (sRGB, not three's linear components).
  const hex = parseInt(metal.color.replace('#', ''), 16);
  const ms = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const color = createCanvas(w, h), orm = createCanvas(w, h), bump = createCanvas(w, h);
  const cx = context2d(color), ox = context2d(orm), bx = context2d(bump);
  const ci = cx.createImageData(w, h), oi = ox.createImageData(w, h), bi = bx.createImageData(w, h);
  const enamelRough = soft ? 0.3 : 0.05;
  // The lines are struck, then polished: a satin sheen that reads as the metal from any angle.
  const lineRough = Math.max(0.34, metal.rough + 0.16);
  for (let k = 0; k < w * h; k++) {
    const i = 4 * k;
    const isMetal = line[k] === 1 || px[i + 3] < 128 || (rimMask !== null && rimMask[i + 3] > 100);
    if (isMetal) { ci.data[i] = ms[0]; ci.data[i + 1] = ms[1]; ci.data[i + 2] = ms[2]; }
    else { ci.data[i] = px[i]; ci.data[i + 1] = px[i + 1]; ci.data[i + 2] = px[i + 2]; }
    ci.data[i + 3] = 255;
    oi.data[i] = 255; oi.data[i + 1] = Math.round(255 * (isMetal ? lineRough : enamelRough)); oi.data[i + 2] = isMetal ? 255 : 0; oi.data[i + 3] = 255;
    const v = isMetal ? (soft ? 230 : 140) : (soft ? 40 : 128);
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = v; bi.data[i + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); ox.putImageData(oi, 0, 0);
  // A little softness on the bump so the lines have rounded shoulders.
  const raw = createCanvas(w, h);
  context2d(raw).putImageData(bi, 0, 0);
  bx.filter = `blur(${Math.max(0.6, r * 0.35)}px)`;
  bx.drawImage(raw, 0, 0);
  bx.filter = 'none';
  return { color, orm, bump };
}

export function buildPin(input: ModelInput): ProductModel {
  const g = pinGeometry(input.options);
  const sPin = input.dieline.surfaces.find((s) => s.id === 'pin')!;
  const sCard = input.dieline.surfaces.find((s) => s.id === 'card') ?? null;
  const soft = g.enamel.value === 'soft';
  const bag = new Bag();
  const group = new Group();

  // The card: 0.5 mm board with its hanging slot, printed on top, lying with its top edge away.
  const cardT = mm(0.5);
  let cardMat: MeshPhysicalMaterial | null = null;
  if (sCard) {
    const { cardW: W, cardH: H } = g;
    const box = bleedBox(sCard);
    const r = mm(3);
    const outline = new Shape();
    outline.moveTo(-W / 2 + r, -H / 2);
    outline.lineTo(W / 2 - r, -H / 2); outline.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r);
    outline.lineTo(W / 2, H / 2 - r); outline.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
    outline.lineTo(-W / 2 + r, H / 2); outline.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r);
    outline.lineTo(-W / 2, -H / 2 + r); outline.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
    // The hanging slot (y up here: the card's top is +y).
    const slot = new Path();
    const sw = mm(18), sh = mm(4), sy = H / 2 - mm(4.5) - sh, sr = mm(2);
    slot.moveTo(-sw / 2 + sr, sy);
    slot.lineTo(sw / 2 - sr, sy); slot.absarc(sw / 2 - sr, sy + sr, sr, -Math.PI / 2, Math.PI / 2, false);
    slot.lineTo(-sw / 2 + sr, sy + sh); slot.absarc(-sw / 2 + sr, sy + sr, sr, Math.PI / 2, (3 * Math.PI) / 2, false);
    outline.holes.push(slot);
    const geo = new ExtrudeGeometry(outline, {
      depth: cardT, bevelEnabled: false, curveSegments: 10,
      UVGenerator: {
        generateTopUV: (_g: unknown, v: number[], a: number, b: number, c: number) => [a, b, c].map((i) => new Vector2(...surfaceUV(box, v[i * 3] + W / 2, H / 2 - v[i * 3 + 1]))),
        generateSideWallUV: () => [new Vector2(), new Vector2(), new Vector2(), new Vector2()],
      } as unknown as never,
    });
    geo.rotateX(-Math.PI / 2);
    cardMat = printMaterial({ bumpScale: 0.4 });
    const edge = new MeshStandardMaterial({ color: new Color('#f1efe9'), roughness: 0.9 });
    bag.add(cardMat); bag.add(edge);
    bag.mesh(geo, [cardMat, edge], group);
  }

  // The pin, at its place on the card.
  const pinG = new Group();
  pinG.position.set(sCard ? g.pinAt.x - g.cardW / 2 : 0, sCard ? cardT : 0, sCard ? g.pinAt.y - g.cardH / 2 : 0);
  group.add(pinG);
  // Polished metal lines lie flat, facing up: they mirror the lit room (common.mirrorRoom), not the
  // dim studio above, or gold reads as olive. The enamel between them keeps its colour.
  const metal = mirrorRoom(new MeshPhysicalMaterial({ color: new Color(g.metal.color), metalness: 1, roughness: g.metal.rough + 0.04 }), 1.4);
  const face = mirrorRoom(new MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 1, bumpScale: soft ? 2.4 : 0.8, clearcoat: soft ? 0 : 1, clearcoatRoughness: 0.04 }), 1.4, true);
  bag.add(metal); bag.add(face);
  const pinBox = bleedBox(sPin);

  /** The blank from outlines in the pin surface's coordinates (pt, y down). */
  const blank = (shapes: Shape[]) => {
    const bev = mm(0.22);
    const geo = new ExtrudeGeometry(shapes, {
      depth: g.thickness - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 24,
      UVGenerator: {
        generateTopUV: (_g: unknown, v: number[], a: number, b: number, c: number) => [a, b, c].map((i) => new Vector2(...surfaceUV(pinBox, v[i * 3] + g.w / 2, g.h / 2 - v[i * 3 + 1]))),
        generateSideWallUV: () => [new Vector2(), new Vector2(), new Vector2(), new Vector2()],
      } as unknown as never,
    });
    geo.translate(0, 0, bev);
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  const toShape = (poly: P2[]) => new Shape(poly.map((p) => new Vector2(p.x - g.w / 2, g.h / 2 - p.y)));
  let pinMesh: Mesh | null = null;
  /** Put a new blank in place (its geometry is kept under 'blank' and freed on the next). */
  const setBlank = (geo: BufferGeometry) => {
    if (pinMesh) pinG.remove(pinMesh);
    pinMesh = new Mesh(geo, [face, metal]);
    pinMesh.castShadow = pinMesh.receiveShadow = true;
    pinG.add(pinMesh);
    bag.keep('blank', geo);
  };
  if (g.shape.value !== 'art') setBlank(blank([toShape(g.outline)]));
  else {
    // The pin's box, hidden: the view frames it before the artwork (and the traced blank) arrive.
    const frame = bag.mesh(new BoxGeometry(g.w, g.thickness, g.h), new MeshBasicMaterial(), pinG, false);
    frame.visible = false;
    frame.userData.frame = true;
    frame.position.y = g.thickness / 2;
  }

  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[sPin.id];
      if (t) {
        let rim: { poly: P2[]; scale: number; width: number } | null = null;
        if (g.shape.value === 'art') {
          // Traced from the artwork, grown by the rim. Parts that don't touch (a sun's rays round its
          // disc) are joined by growing further, as a die-striker would web them; failing that, one
          // rounded blank round them all.
          const cells = 420, perMm = cells / (g.w / mm(1));
          let found: ReturnType<typeof shapesOf> = [];
          for (const grow of [0.42, 0.75, 1.1, 1.6]) {
            found = shapesOf(traceArt(t.art, g.w, g.h, cells, { iso: 0.1, grow: grow * perMm }).loops);
            if (found.length <= 1) break;
          }
          if (found.length) {
            // Traced points are y up from the bottom edge: centre them.
            const centred = (pts: Vector2[]) => new Shape(pts.map((p) => new Vector2(p.x - g.w / 2, p.y - g.h / 2)));
            const out = found.length === 1
              ? [(() => { const s = centred(found[0].outer); s.holes = found[0].holes.map((h) => centred(h)); return s; })()]
              : [centred(smooth(hull(found.flatMap((f) => f.outer)), 4))];
            setBlank(blank(out));
          }
        } else {
          rim = { poly: g.outline, scale: t.art.width / t.box.w, width: g.rim };
        }
        const maps = faceMaps(t.art, g.w / mm(1), g.metal, soft, rim);
        const color = new CanvasTexture(maps.color), orm = new CanvasTexture(maps.orm), bump = new CanvasTexture(maps.bump);
        color.colorSpace = SRGBColorSpace;
        for (const x of [color, orm, bump] as Texture[]) x.anisotropy = input.anisotropy;
        face.map = color; face.roughnessMap = orm; face.metalnessMap = orm; face.bumpMap = bump;
        face.needsUpdate = true;
        bag.keep('face', color, orm, bump);
      }
      const c = sCard ? tex[sCard.id] : null;
      if (sCard && cardMat) {
        const comp = compose({ art: c?.art ?? null, masks: c?.masks ?? {}, base: '#ffffff', roughness: 0.72, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: g.cardW, anisotropy: input.anisotropy });
        bag.setComposite(sCard.id, comp);
        applyComposite(cardMat, comp, 0.3);
      }
    },
    dispose: () => bag.dispose(),
  };
}
