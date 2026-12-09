/**
 * Stationery: a pair of business cards (front up, and a second one turned to show its back) with
 * real thickness and painted edges (gift and loyalty cards the same way, in smooth plastic or board,
 * with a magnetic stripe on the back); a letterhead sheet with a gentle curl; a pair of envelopes
 * folded from their net (front up, and one turned over whose seal flap opens), with the window
 * film and the letter showing through it; compliments slips; stickers on their backing sheet; swing
 * tags with an eyelet and a string loop; a greeting card standing open; and trifold brochures, one
 * unfolding and one standing open.
 */
import {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, FrontSide, Group,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Shape, ShapeUtils, TorusGeometry, TubeGeometry, Vector3,
  type Material,
} from 'three';
import { giftCardGeometry } from '../../products/giftcard';
import { brochureGeometry } from '../../products/brochure';
import { folderGeometry, folderSlits } from '../../products/folder';
import { cardGeometry, CARD_STOCKS, envelopeGeometry, envelopeNet, greetingGeometry, slipGeometry, stickerGeometry, swingTagGeometry, type EnvelopeGeometry } from '../../products/stationery';
import { ellipsePoly, mm, rectPoly, roundedRectPoly } from '../../products/geom';
import { bool, str, type P2 } from '../../products/types';
import { flatShape, grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite, installDetailBump, detailUniforms } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';
import { Vector2, type Texture } from 'three';
import { tiledNormal } from '../assets';

const FINISH: Record<string, { rough: number; cc: number; sheen: number }> = {
  uncoated: { rough: 0.9, cc: 0, sheen: 0 }, matte: { rough: 0.7, cc: 0, sheen: 0 }, 'soft-touch': { rough: 0.92, cc: 0, sheen: 0.35 }, gloss: { rough: 0.3, cc: 1, sheen: 0 },
};

export function buildCard(input: ModelInput): ProductModel {
  const o = input.options;
  const g = cardGeometry(o);
  const stock = CARD_STOCKS.find((s) => s.value === str(o, 'stock')) ?? CARD_STOCKS[0];
  const edgePaint = str(o, 'edge', '#00000000');
  return cardPair(input, {
    w: g.w, h: g.h, thickness: g.thickness, stock: stock.color, finish: str(o, 'finish', 'uncoated'),
    edge: /^#[0-9a-f]{6}00$/i.test(edgePaint) ? stock.color : edgePaint.slice(0, 7),
    tooth: str(o, 'stock') === 'cotton' || str(o, 'stock') === 'cream', paper: true,
  });
}

/** Gift, loyalty and membership cards: the business card's pair, in plastic or board. */
export function buildGiftCard(input: ModelInput): ProductModel {
  const g = giftCardGeometry(input.options);
  // PVC has a white (or black) core showing at the edge; board shows its own colour.
  return cardPair(input, {
    w: g.w, h: g.h, thickness: g.thickness, stock: g.material.color, finish: str(input.options, 'finish', 'gloss'),
    edge: g.material.color, tooth: false, paper: !g.material.plastic,
    stripe: g.stripe ? { top: g.stripeTop, h: g.stripeH } : undefined,
  });
}

/** Two cards, the front one face up resting on a second turned over to show its back. */
function cardPair(input: ModelInput, g: { w: number; h: number; thickness: number; stock: string; finish: string; edge: string; tooth: boolean; paper: boolean; stripe?: { top: number; h: number } }): ProductModel {
  const bag = new Bag();
  const group = new Group();
  const front = input.dieline.surfaces.find((s) => s.id === 'front')!;
  const back = input.dieline.surfaces.find((s) => s.id === 'back')!;
  const stock = { color: g.stock };
  const fin = FINISH[g.finish] ?? FINISH.uncoated;
  const edgeColor = g.edge;
  const cut = front.cut[0];
  const T = g.thickness;
  const fm = printMaterial({ side: FrontSide, sheen: fin.sheen, bumpScale: 0.7 });
  const bm = printMaterial({ side: FrontSide, sheen: fin.sheen, bumpScale: 0.7 });
  const edge = new MeshStandardMaterial({ color: new Color(edgeColor), roughness: g.paper ? 0.85 : 0.4 });
  const hidden = new MeshStandardMaterial({ visible: false });
  bag.add(fm); bag.add(bm); bag.add(edge); bag.add(hidden);
  // A magnetic stripe: dark iron oxide with a soft sheen, laid on the back across the card's length.
  const stripeMat = g.stripe ? new MeshPhysicalMaterial({ color: new Color('#1d1b19'), roughness: 0.38, metalness: 0.25, clearcoat: 0.4, clearcoatRoughness: 0.3 }) : null;
  if (stripeMat) bag.add(stripeMat);
  const owned: Texture[] = [];
  if (g.tooth) {
    installDetailBump(fm, detailUniforms('tooth', g.w / mm(6), g.h / mm(6), 0.5, input.anisotropy, owned), 'card-tooth');
    installDetailBump(bm, detailUniforms('tooth', g.w / mm(6), g.h / mm(6), 0.5, input.anisotropy, owned), 'card-tooth');
  }
  owned.forEach((t) => bag.texture(t));
  const fb = bleedBox(front), bb = bleedBox(back);
  const makeCard = () => {
    const card = new Object3D();
    // Built in the XY plane (y up = towards the top of the art), centred, then laid flat.
    const centred = cut.map((p) => ({ x: p.x - g.w / 2, y: p.y - g.h / 2 }));
    const top = flatShape(centred, (p) => surfaceUV(fb, p.x + g.w / 2, p.y + g.h / 2), T / 2);
    const bot = flatShape(centred, (p) => surfaceUV(bb, g.w / 2 - p.x, p.y + g.h / 2), -T / 2, true);
    const shape = new Shape(centred.map((p) => ({ x: p.x, y: -p.y })) as never);
    const side = new ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 12 });
    side.translate(0, 0, -T / 2);
    bag.mesh(top, fm, card);
    bag.mesh(bot, bm, card);
    bag.mesh(side, [hidden, edge], card);
    if (g.stripe && stripeMat) {
      // The back faces -z; the stripe sits a hair proud of it (art y runs down, 3D y up).
      const sg = new PlaneGeometry(g.w, g.stripe.h);
      sg.rotateY(Math.PI);
      sg.translate(0, g.h / 2 - g.stripe.top - g.stripe.h / 2, -T / 2 - mm(0.03));
      bag.mesh(sg, stripeMat, card);
    }
    card.rotation.x = -Math.PI / 2;
    return card;
  };
  const a = new Group(), b = new Group();
  a.add(makeCard());
  const bc = makeCard();
  bc.rotation.y = Math.PI; // turned over: its back faces up
  b.add(bc);
  // The second card lies on the floor, the first rests on top of it where they overlap (they used
  // to share a plane there and z-fight).
  const aY = T * 1.5 + mm(0.05);
  a.position.set(-g.w * 0.28, aY, g.h * 0.12);
  a.rotation.y = 0.18;
  b.position.set(g.w * 0.42, T / 2, -g.h * 0.32);
  b.rotation.y = -0.22;
  // Paper has a tooth; plastic is smooth.
  if (g.paper) for (const m of [fm, bm]) { m.normalMap = bag.texture(tiledNormal('paper', g.w / mm(18), g.h / mm(18))); m.normalScale = new Vector2(0.25, 0.25); }
  group.add(a, b);
  return {
    group,
    info: { lying: true, hasOpen: true },
    pose({ open }) {
      // "Spin": the front card lifts and flips over its long axis.
      const t = Math.max(0, Math.min(1, open));
      a.position.y = aY + Math.sin(Math.PI * t) * g.h * 0.55;
      a.rotation.z = t * Math.PI * 2;
    },
    applyTextures(tex) {
      for (const [key, s, m] of [['front', front, fm], ['back', back, bm]] as const) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base: stock.color, roughness: fin.rough, metalness: 0, clearcoat: fin.cc, mode: 'opaque', widthPt: bleedBox(s).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/**
 * The letterhead's artwork with a typed letter over it, for the 3D view only: a mockup of a
 * blank letterhead reads as a blank sheet, a letter on it reads as the brand's correspondence.
 * Laid out the DIN 5008 way: the address in the envelope window, the date on the right, the body
 * between the letterhead's header and footer.
 */
function sampleLetter(art: HTMLCanvasElement | null, s: { w: number; h: number; bleed: number }, brand: ModelInput['brand']): HTMLCanvasElement {
  const box = bleedBox(s);
  const k = art && art.width > 1 ? art.width / box.w : Math.min(4, 2400 / box.w);
  const c = document.createElement('canvas');
  c.width = art && art.width > 1 ? art.width : Math.round(box.w * k);
  c.height = art && art.height > 1 ? art.height : Math.round(box.h * k);
  const ctx = c.getContext('2d')!;
  if (art && art.width > 1) ctx.drawImage(art, 0, 0, c.width, c.height);
  // Sheet coordinates (pt from the trim's top left) to canvas pixels.
  const X = (x: number) => (x - box.x) * k, Y = (y: number) => (y - box.y) * k;
  const name = brand?.name?.trim() || 'us';
  const family = `${brand?.bodyFamily ? `${brand.bodyFamily}, ` : ''}"Helvetica Neue", Helvetica, Arial, sans-serif`;
  const size = 9.5, lead = 14;
  const left = mm(25), right = s.w - mm(20), width = right - left;
  ctx.fillStyle = '#16161a';
  ctx.textBaseline = 'alphabetic';
  const font = (weight: number, pt = size) => { ctx.font = `${weight} ${pt * k}px ${family}`; };
  const line = (t: string, x: number, y: number, align: CanvasTextAlign = 'left') => { ctx.textAlign = align; ctx.fillText(t, X(x), Y(y)); };
  const para = (t: string, y: number): number => {
    let row = '';
    for (const w of t.split(' ')) {
      const next = row ? `${row} ${w}` : w;
      if (ctx.measureText(next).width > width * k && row) { line(row, left, y); y += lead; row = w; } else row = next;
    }
    if (row) { line(row, left, y); y += lead; }
    return y + lead * 0.6;
  };
  // The address, in the envelope window.
  font(500);
  let y = mm(45) + mm(17);
  for (const t of ['Ms Avery Example', '21 Sample Street', 'Springfield 01234']) { line(t, mm(25), y); y += lead; }
  line(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), right, mm(100), 'right');
  font(700);
  line('A note of thanks', left, mm(112));
  font(500);
  y = mm(124);
  line('Dear Avery,', left, y);
  y += lead * 1.6;
  y = para(`Thank you for being with ${name} from the start. This letter is set on our new letterhead, printed on the paper we chose for it, so you can see how everything we send will look and feel.`, y);
  y = para('The packaging, the website, the cards in our shop and the letters in your post all carry the same logo, colours and type: one brand, wherever you meet it.', y);
  y = para('If anything here is unclear, write back or call us. We answer every letter.', y);
  line('With best wishes,', left, y);
  // A signature in blue-black ink.
  const sy = y + mm(5), sx = left + mm(2);
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 40, 86, 0.9)';
  ctx.lineWidth = 0.9 * k;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(X(sx), Y(sy + mm(5)));
  ctx.bezierCurveTo(X(sx + mm(3)), Y(sy - mm(4)), X(sx + mm(6)), Y(sy - mm(3)), X(sx + mm(5)), Y(sy + mm(4)));
  ctx.bezierCurveTo(X(sx + mm(9)), Y(sy - mm(2)), X(sx + mm(12)), Y(sy + mm(5)), X(sx + mm(15)), Y(sy + mm(1)));
  ctx.bezierCurveTo(X(sx + mm(18)), Y(sy - mm(2)), X(sx + mm(20)), Y(sy + mm(4)), X(sx + mm(24)), Y(sy + mm(2)));
  ctx.bezierCurveTo(X(sx + mm(28)), Y(sy), X(sx + mm(31)), Y(sy + mm(3)), X(sx + mm(36)), Y(sy + mm(1.5)));
  ctx.moveTo(X(sx + mm(2)), Y(sy + mm(7)));
  ctx.bezierCurveTo(X(sx + mm(12)), Y(sy + mm(5.5)), X(sx + mm(24)), Y(sy + mm(6.5)), X(sx + mm(38)), Y(sy + mm(5)));
  ctx.stroke();
  ctx.restore();
  y = sy + mm(13);
  line('Jordan Example', left, y);
  ctx.fillStyle = '#6a6a72';
  line('Founder', left, y + lead);
  return c;
}

export function buildLetterhead(input: ModelInput): ProductModel {
  const o = input.options;
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const stock = CARD_STOCKS.find((x) => x.value === str(o, 'stock')) ?? CARD_STOCKS[0];
  const bag = new Bag();
  const group = new Group();
  const W = s.w, H = s.h;
  const geo = grid(W, H, 40, 56, (u, v) => {
    const curl = Math.pow(Math.max(0, u + v - 1.35) / 0.65, 2) * mm(14);
    return { x: (u - 0.5) * W, y: (0.5 - v) * H, z: curl + Math.sin(u * Math.PI) * mm(1.5), uv: surfaceUV(box, u * W, v * H) };
  });
  const mat = printMaterial({ side: DoubleSide, bumpScale: 0.4 });
  mat.normalMap = bag.texture(tiledNormal('paper', W / mm(20), H / mm(20)));
  mat.normalScale = new Vector2(0.3, 0.3);
  const owned: Texture[] = [];
  installDetailBump(mat, detailUniforms('tooth', W / mm(8), H / mm(8), 0.35, input.anisotropy, owned), 'sheet-tooth');
  owned.forEach((t) => bag.texture(t));
  const sheet = bag.mesh(geo, mat, group);
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = mm(0.45);
  // A few blank sheets under it, a touch askew: the stack's edges and the shadow between the
  // sheets give the paper its thickness.
  const plain = new MeshStandardMaterial({ color: new Color(stock.color), roughness: 0.9, side: DoubleSide });
  plain.normalMap = mat.normalMap;
  plain.normalScale = new Vector2(0.25, 0.25);
  bag.add(plain);
  for (const [k, rot, dx, dz] of [[1, 0.035, mm(3), mm(-2)], [2, -0.025, mm(-2), mm(2.5)]] as const) {
    const under = new ExtrudeGeometry(new Shape([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map(([x, y]) => ({ x, y })) as never), { depth: mm(0.1), bevelEnabled: false });
    under.rotateX(-Math.PI / 2);
    const m = bag.mesh(under, plain, group);
    m.position.set(dx, mm(0.45) - k * mm(0.14), dz);
    m.rotation.y = rot;
    m.castShadow = true;
  }
  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      const art = tex[s.id]?.art ?? null;
      const page = bool(o, 'letter', true) ? sampleLetter(art, s, input.brand) : art;
      const c = compose({ art: page, masks: tex[s.id]?.masks ?? {}, base: stock.color, roughness: 0.88, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('sheet', c);
      applyComposite(mat, c);
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Sheet geometry                                                              */
/* -------------------------------------------------------------------------- */

type UV = (p: P2) => [number, number];

/** A flat face of a cut sheet: outline and holes (sheet coordinates, y down) placed by `at`, facing `normal`. */
function sheetFace(outline: P2[], holes: P2[][], at: (p: P2) => Vector3, normal: Vector3, uv: UV): BufferGeometry {
  const contour = outline.map((p) => new Vector2(p.x, p.y));
  const hs = holes.map((h) => h.map((p) => new Vector2(p.x, p.y)));
  const tris = ShapeUtils.triangulateShape(contour, hs);
  const pts = [contour, ...hs].flat();
  const v3 = pts.map((v) => at({ x: v.x, y: v.y }));
  const pos = new Float32Array(pts.length * 3), nrm = new Float32Array(pts.length * 3), uvs = new Float32Array(pts.length * 2);
  v3.forEach((v, i) => {
    pos[3 * i] = v.x; pos[3 * i + 1] = v.y; pos[3 * i + 2] = v.z;
    nrm[3 * i] = normal.x; nrm[3 * i + 1] = normal.y; nrm[3 * i + 2] = normal.z;
    const t = uv({ x: pts[i].x, y: pts[i].y });
    uvs[2 * i] = t[0]; uvs[2 * i + 1] = t[1];
  });
  const idx: number[] = [];
  const e1 = new Vector3(), e2 = new Vector3();
  for (const [a, b, c] of tris) {
    e1.subVectors(v3[b], v3[a]); e2.subVectors(v3[c], v3[a]);
    if (e1.cross(e2).dot(normal) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 3));
  g.setAttribute('uv', new BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

/**
 * The cut edge of a sheet lying in the XY plane (sheet point p → x = p.x − cx, y = cy − p.y)
 * between z0 and z1, round every loop (outline and holes). `bulge` > 0 gives it a soft, half-round
 * profile (stickers); corners sharper than 40° keep a crisp edge.
 */
function sheetEdge(loops: { pts: P2[]; hole: boolean }[], cx: number, cy: number, z0: number, z1: number, uv: UV | null, bulge = 0): BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], idx: number[] = [];
  const rings = bulge > 0 ? 6 : 1;
  const zc = (z0 + z1) / 2, hz = (z1 - z0) / 2;
  const cosLim = Math.cos((40 * Math.PI) / 180);
  for (const loop of loops) {
    const src = loop.pts.filter((p, i, a) => Math.hypot(p.x - a[(i + 1) % a.length].x, p.y - a[(i + 1) % a.length].y) > 1e-3);
    const n = src.length;
    if (n < 3) continue;
    const P = src.map((p) => ({ X: p.x - cx, Y: cy - p.y, p }));
    let area = 0;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a.X * b.Y - b.X * a.Y; }
    const s = (area > 0 ? 1 : -1) * (loop.hole ? -1 : 1);
    const en = P.map((a, i) => {
      const b = P[(i + 1) % n];
      const dx = b.X - a.X, dy = b.Y - a.Y, l = Math.hypot(dx, dy) || 1;
      return { x: (s * dy) / l, y: (-s * dx) / l };
    });
    const corner = (other: { x: number; y: number }, own: { x: number; y: number }) => {
      if (other.x * own.x + other.y * own.y < cosLim) return own;
      const x = other.x + own.x, y = other.y + own.y, l = Math.hypot(x, y) || 1;
      return { x: x / l, y: y / l };
    };
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const ends = [[a, corner(en[(i - 1 + n) % n], en[i])], [b, corner(en[(i + 1) % n], en[i])]] as const;
      const base = pos.length / 3;
      for (const [q, nq] of ends) {
        const t = uv ? uv(q.p) : [0, 0];
        for (let k = 0; k <= rings; k++) {
          const th = -Math.PI / 2 + (Math.PI * k) / rings;
          const out = bulge * Math.cos(th);
          pos.push(q.X + nq.x * out, q.Y + nq.y * out, zc + hz * Math.sin(th));
          if (bulge > 0) {
            const nx = nq.x * Math.cos(th) * hz, ny = nq.y * Math.cos(th) * hz, nz = Math.sin(th) * bulge, l = Math.hypot(nx, ny, nz) || 1;
            nrm.push(nx / l, ny / l, nz / l);
          } else nrm.push(nq.x, nq.y, 0);
          uvs.push(t[0], t[1]);
        }
      }
      for (let k = 0; k < rings; k++) {
        const a0 = base + k, a1 = a0 + 1, b0 = base + rings + 1 + k, b1 = b0 + 1;
        // Wind each quad to face outward.
        const ax = pos[3 * b0] - pos[3 * a0], ay = pos[3 * b0 + 1] - pos[3 * a0 + 1], az = pos[3 * b0 + 2] - pos[3 * a0 + 2];
        const bx = pos[3 * a1] - pos[3 * a0], by = pos[3 * a1 + 1] - pos[3 * a0 + 1], bz = pos[3 * a1 + 2] - pos[3 * a0 + 2];
        const cxp = ay * bz - az * by, cyp = az * bx - ax * bz;
        const outward = cxp * (nrm[3 * a0] + nrm[3 * b0]) + cyp * (nrm[3 * a0 + 1] + nrm[3 * b0 + 1]) >= 0;
        if (outward) idx.push(a0, b0, b1, a0, b1, a1); else idx.push(a0, b1, b0, a0, a1, b1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  g.setIndex(idx);
  return g;
}

/** A piece of stock T thick, centred on (cx, cy) of its sheet, faces at z = ±T/2. */
function slab(outline: P2[], holes: P2[][], cx: number, cy: number, T: number, uvTop: UV, uvBottom: UV, edgeUv: UV | null, bulge = 0) {
  const at = (z: number) => (p: P2) => new Vector3(p.x - cx, cy - p.y, z);
  return {
    top: sheetFace(outline, holes, at(T / 2), new Vector3(0, 0, 1), uvTop),
    bottom: sheetFace(outline, holes, at(-T / 2), new Vector3(0, 0, -1), uvBottom),
    edge: sheetEdge([{ pts: outline, hole: false }, ...holes.map((h) => ({ pts: h, hole: true }))], cx, cy, -T / 2, T / 2, edgeUv, bulge),
  };
}

/** A rounded crease along a fold: an open cylinder of radius r about an axis through `c`, UVs from `uvAt(s)`, s along the axis. */
function crease(len: number, r: number, axis: 'x' | 'y', c: Vector3, uvAt: (s: number) => [number, number]): BufferGeometry {
  const g = new CylinderGeometry(r, r, len, 14, 1, true);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) { const t = uvAt(p.getY(i)); uv.setXY(i, t[0], t[1]); }
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  g.translate(c.x, c.y, c.z);
  return g;
}

/** A paper material for unprinted faces. */
function plainPaper(bag: Bag, color: string, w: number, h: number, rough = 0.9): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(color), roughness: rough, metalness: 0, side: FrontSide });
  m.normalMap = bag.texture(tiledNormal('paper', w / mm(20), h / mm(20)));
  m.normalScale = new Vector2(0.22, 0.22);
  bag.add(m);
  return m;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };

/* -------------------------------------------------------------------------- */
/* Envelope                                                                    */
/* -------------------------------------------------------------------------- */

/** The letter inside a window envelope: plain paper with an address where the window is. */
function letterCanvas(g: EnvelopeGeometry, x0: number, y0: number, w: number, h: number): HTMLCanvasElement {
  const k = Math.min(4, 2400 / w);
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d')!;
  // Office paper: a cooler, brighter white than the envelope, so the letter reads as another sheet.
  ctx.fillStyle = '#f6f8f9';
  ctx.fillRect(0, 0, c.width, c.height);
  if (g.window) {
    // The recess under the window's cut edge: a soft shadow inside the opening, heavier at the top
    // and left where the edge shades the letter, and a fine dark line at the cut itself.
    const wx = (g.window.x - x0) * k, wy = (g.window.y - y0) * k, ww = g.window.w * k, wh = g.window.h * k;
    const wr = Math.min(g.window.r * k, ww / 2, wh / 2);
    const rr = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    };
    ctx.save();
    ctx.beginPath(); rr(wx, wy, ww, wh, wr); ctx.clip();
    ctx.shadowColor = 'rgba(30, 32, 36, 0.32)';
    ctx.shadowBlur = mm(1.4) * k;
    ctx.shadowOffsetX = mm(0.35) * k; ctx.shadowOffsetY = mm(0.45) * k;
    ctx.beginPath();
    ctx.rect(wx - ww, wy - wh, ww * 3, wh * 3);
    rr(wx, wy, ww, wh, wr);
    ctx.fillStyle = '#000';
    ctx.fill('evenodd');
    ctx.restore();
    ctx.save();
    ctx.beginPath(); rr(wx, wy, ww, wh, wr);
    ctx.strokeStyle = 'rgba(30, 32, 36, 0.28)';
    ctx.lineWidth = Math.max(1, mm(0.18) * k);
    ctx.stroke();
    ctx.restore();
    const fs = mm(3.3) * k;
    ctx.fillStyle = '#26262a';
    ctx.font = `500 ${fs}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.textBaseline = 'alphabetic';
    const lx = (g.window.x - x0 + mm(7)) * k;
    let ly = (g.window.y - y0 + mm(13)) * k;
    for (const line of ['Ms Avery Example', '21 Sample Street', 'Springfield 01234']) { ctx.fillText(line, lx, ly); ly += fs * 1.45; }
  }
  return c;
}

export function buildEnvelope(input: ModelInput): ProductModel {
  const o = input.options;
  const g = envelopeGeometry(o);
  const net = envelopeNet(g);
  const out = input.dieline.surfaces.find((s) => s.id === 'outside')!;
  const ins = input.dieline.surfaces.find((s) => s.id === 'inside') ?? null;
  const ob = bleedBox(out), ib = ins ? bleedBox(ins) : null;
  const { W, H, F, fx, fy } = g;
  const bag = new Bag();
  const group = new Group();
  // Layers: the front at z = 0 … −t, the side flaps folded in at −hS, the back flap over them at
  // −hB, the seal flap over everything at −hF; the letter inside keeps the back off the front.
  const t = mm(0.1), d = mm(1.1), gap = mm(0.24);
  const hS = d, hB = d + gap, hF = d + 2 * gap;
  const cx = fx + W / 2, cy = fy + H / 2;
  const X = (x: number) => x - cx, Y = (y: number) => cy - y;
  const uvO: UV = (p) => surfaceUV(ob, p.x, p.y);
  const uvI: UV = ib ? (p) => surfaceUV(ib, g.w - p.x, p.y) : () => [0, 0];
  const outside = printMaterial({ side: FrontSide, bumpScale: 0.5 });
  outside.normalMap = bag.texture(tiledNormal(g.stock.value === 'kraft' ? 'kraft' : 'paper', ob.w / mm(20), ob.h / mm(20)));
  outside.normalScale = new Vector2(0.22, 0.22);
  bag.add(outside);
  let inside: MeshPhysicalMaterial | MeshStandardMaterial;
  if (ins) {
    const m = printMaterial({ side: FrontSide, bumpScale: 0.5 });
    m.normalMap = outside.normalMap;
    m.normalScale = new Vector2(0.2, 0.2);
    bag.add(m);
    inside = m;
  } else inside = plainPaper(bag, g.stock.inside, ob.w, ob.h);
  // Glassine window film: a faint cool haze with a glossy face that catches the studio lights.
  const film = new MeshPhysicalMaterial({ color: new Color('#e4ebf0'), roughness: 0.1, metalness: 0, transparent: true, opacity: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: DoubleSide, depthWrite: false });
  bag.add(film);
  let letterMat: MeshStandardMaterial | null = null;
  const letterBox = { x: fx + mm(3), y: fy + mm(2.5), w: W - mm(6), h: H - mm(5) };
  if (g.window) {
    const tex = new CanvasTexture(letterCanvas(g, letterBox.x, letterBox.y, letterBox.w, letterBox.h));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = input.anisotropy;
    bag.texture(tex);
    letterMat = new MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 });
    bag.add(letterMat);
  }
  const holes = g.window ? [roundedRectPoly(g.window.x, g.window.y, g.window.w, g.window.h, g.window.r)] : [];
  const zPos = new Vector3(0, 0, 1), zNeg = new Vector3(0, 0, -1);

  /** One envelope (local: front at z = 0 facing +z, the art's top toward +y); returns its seal-flap pivot. */
  const envelopeAt = (parent: Object3D): Object3D => {
    const env = new Object3D();
    parent.add(env);
    const mesh = (geo: BufferGeometry, mat: Material, into: Object3D, shadow = true) => { const m = bag.mesh(geo, mat, into); m.castShadow = shadow; return m; };
    // Front panel (with the window cut out).
    mesh(sheetFace(net.front, holes, (p) => new Vector3(X(p.x), Y(p.y), 0), zPos, uvO), outside, env);
    mesh(sheetFace(net.front, holes, (p) => new Vector3(X(p.x), Y(p.y), -t), zNeg, uvI), inside, env, false);
    // Side flaps and the back flap, folded over to the back.
    const folded = (poly: P2[], map: (p: P2) => P2, h: number) => {
      mesh(sheetFace(poly, [], (p) => { const q = map(p); return new Vector3(X(q.x), Y(q.y), -h); }, zNeg, uvO), outside, env);
      mesh(sheetFace(poly, [], (p) => { const q = map(p); return new Vector3(X(q.x), Y(q.y), -h + t); }, zPos, uvI), inside, env, false);
    };
    folded(net.sideL, (p) => ({ x: 2 * fx - p.x, y: p.y }), hS);
    folded(net.sideR, (p) => ({ x: 2 * (fx + W) - p.x, y: p.y }), hS);
    folded(net.bottom, (p) => ({ x: p.x, y: 2 * (fy + H) - p.y }), hB);
    // The seal flap turns on its hinge: built open (in the plane of the front), folded by the pivot.
    const pivot = new Object3D();
    pivot.position.set(0, Y(fy), -hF / 2);
    env.add(pivot);
    mesh(sheetFace(net.flap, [], (p) => new Vector3(X(p.x), fy - p.y, hF / 2), zPos, uvO), outside, pivot);
    mesh(sheetFace(net.flap, [], (p) => new Vector3(X(p.x), fy - p.y, hF / 2 - t), zNeg, uvI), inside, pivot, false);
    // Rounded folds: the envelope's edges catch a soft highlight instead of a knife edge.
    mesh(crease(W, hF / 2, 'x', new Vector3(0, Y(fy), -hF / 2), (s) => uvO({ x: cx + s, y: fy })), outside, env, false);
    mesh(crease(W, hB / 2, 'x', new Vector3(0, Y(fy + H), -hB / 2), (s) => uvO({ x: cx + s, y: fy + H })), outside, env, false);
    mesh(crease(H, hS / 2, 'y', new Vector3(X(fx), 0, -hS / 2), (s) => uvO({ x: fx, y: cy - s })), outside, env, false);
    mesh(crease(H, hS / 2, 'y', new Vector3(X(fx + W), 0, -hS / 2), (s) => uvO({ x: fx + W, y: cy - s })), outside, env, false);
    if (g.window && letterMat) {
      // The window film, glued inside the front, and the letter behind it.
      const wn = g.window, m = mm(4);
      mesh(sheetFace(rectPoly(wn.x - m, wn.y - m, wn.w + 2 * m, wn.h + 2 * m), [], (p) => new Vector3(X(p.x), Y(p.y), -t - mm(0.03)), zPos, () => [0, 0]), film, env, false).renderOrder = 2;
      const lb = letterBox;
      mesh(sheetFace(rectPoly(lb.x, lb.y, lb.w, lb.h), [], (p) => new Vector3(X(p.x), Y(p.y), -t - mm(0.3)), zPos, (p) => [(p.x - lb.x) / lb.w, 1 - (p.y - lb.y) / lb.h]), letterMat, env, false);
    }
    return pivot;
  };

  // Two envelopes: one showing the front, one turned over to show the back and its flap, which opens.
  const a = new Group(), b = new Group();
  const ea = new Object3D(), eb = new Object3D();
  a.add(ea); b.add(eb);
  ea.rotation.x = -Math.PI / 2;
  eb.rotation.set(-Math.PI / 2, Math.PI, 0);
  // The front-up envelope is sealed: its flap folded down over the back.
  envelopeAt(ea).rotation.x = -Math.PI;
  const flapB = envelopeAt(eb);
  a.position.set(-W * 0.12, hF + mm(0.06), H * 0.6);
  a.rotation.y = 0.08;
  b.position.set(W * 0.14, mm(0.06), -H * 0.6);
  b.rotation.y = -0.1;
  group.add(a, b);
  const setFlap = (open: number) => { flapB.rotation.x = -Math.PI * (1 - 0.93 * smooth(open)); };
  setFlap(0);
  return {
    group,
    info: { lying: true, hasOpen: true },
    pose({ open }) { setFlap(open); },
    applyTextures(tex) {
      const c = compose({ art: tex.outside?.art ?? null, masks: tex.outside?.masks ?? {}, base: g.stock.color, roughness: 0.9, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: ob.w, anisotropy: input.anisotropy });
      bag.setComposite('outside', c);
      applyComposite(outside, c);
      if (ins && ib && inside instanceof MeshPhysicalMaterial) {
        const ci = compose({ art: tex.inside?.art ?? null, masks: tex.inside?.masks ?? {}, base: g.stock.inside, roughness: 0.9, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: ib.w, anisotropy: input.anisotropy });
        bag.setComposite('inside', ci);
        applyComposite(inside, ci);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Compliments slip                                                            */
/* -------------------------------------------------------------------------- */

export function buildCompliments(input: ModelInput): ProductModel {
  const g = slipGeometry(input.options);
  const front = input.dieline.surfaces.find((s) => s.id === 'front')!;
  const back = input.dieline.surfaces.find((s) => s.id === 'back') ?? null;
  const W = g.w, H = g.h, T = mm(0.14);
  const bag = new Bag();
  const group = new Group();
  const fm = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  const bm = back ? printMaterial({ side: FrontSide, bumpScale: 0.4 }) : null;
  const normal = bag.texture(tiledNormal(g.stock.value === 'kraft' ? 'kraft' : 'paper', W / mm(18), H / mm(18)));
  for (const m of [fm, bm]) if (m) { bag.add(m); m.normalMap = normal; m.normalScale = new Vector2(0.24, 0.24); }
  const owned: Texture[] = [];
  if (g.stock.value === 'cotton' || g.stock.value === 'cream') for (const m of [fm, bm]) if (m) installDetailBump(m, detailUniforms('tooth', W / mm(7), H / mm(7), 0.4, input.anisotropy, owned), 'slip-tooth');
  owned.forEach((x) => bag.texture(x));
  const plain = plainPaper(bag, g.stock.color, W, H, 0.88);
  const fb = bleedBox(front), bb = back ? bleedBox(back) : fb;
  /** A slip in the XY plane (top face +z), curled by `lift`. */
  const sheet = (lift: (u: number, v: number) => number, top: Material, under: Material, topBox: typeof fb, underBox: typeof fb, mirrorUnder: boolean) => {
    const s = new Group();
    const topGeo = grid(W, H, 30, 16, (u, v) => ({ x: (u - 0.5) * W, y: (0.5 - v) * H, z: T / 2 + lift(u, v), uv: surfaceUV(topBox, u * W, v * H) }));
    const underGeo = grid(W, H, 30, 16, (u, v) => ({ x: (u - 0.5) * W, y: (0.5 - v) * H, z: -T / 2 + lift(u, v), uv: surfaceUV(underBox, (mirrorUnder ? 1 - u : u) * W, v * H) }));
    flipWinding(underGeo);
    bag.mesh(topGeo, top, s);
    bag.mesh(underGeo, under, s).castShadow = false;
    s.rotation.x = -Math.PI / 2;
    return s;
  };
  const curl = (u: number, v: number) => Math.pow(Math.max(0, u + v - 1.35) / 0.65, 2) * mm(7) + Math.sin(u * Math.PI) * mm(0.6);
  const yBase = mm(0.45);
  if (back && bm) {
    // Two slips: the front one across the other, which lies turned over to show its back.
    const sa = sheet(curl, fm, bm, fb, bb, true), sb = sheet((u, v) => Math.pow(Math.max(0, 0.45 - u - v + 0.55) / 0.55, 2) * mm(3), bm, fm, bb, fb, true);
    const A = new Group(), B = new Group();
    A.add(sa); B.add(sb);
    A.position.set(-W * 0.12, yBase + T + mm(0.45), H * 0.3);
    A.rotation.y = 0.12;
    B.position.set(W * 0.16, yBase, -H * 0.42);
    B.rotation.y = -0.16;
    group.add(A, B);
  } else {
    // A small pile: the top slip printed, two more under it, a touch askew.
    const top = sheet(curl, fm, plain, fb, fb, false);
    top.position.y = yBase + 2 * T + mm(0.3);
    group.add(top);
    for (const [k, rot, dx, dz] of [[1, 0.05, mm(4), mm(-3)], [2, -0.035, mm(-3), mm(3)]] as const) {
      const s = sheet(() => 0, plain, plain, fb, fb, false);
      s.position.set(dx, yBase + (2 - k) * (T + mm(0.12)), dz);
      const holder = new Group();
      holder.add(s);
      holder.rotation.y = rot;
      group.add(holder);
    }
  }
  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      const stock = g.stock.value === 'kraft' ? 0.92 : 0.86;
      for (const [key, srf, m] of [['front', front, fm], ['back', back, bm]] as const) {
        if (!srf || !m) continue;
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base: g.stock.color, roughness: stock, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(srf).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

function flipWinding(g: BufferGeometry): void {
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const b = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, b);
  }
  g.computeVertexNormals();
}

/* -------------------------------------------------------------------------- */
/* Sticker                                                                     */
/* -------------------------------------------------------------------------- */

const STICKER_FINISH: Record<string, { rough: number; cc: number; normal: 'paper' | 'kraft'; nScale: number }> = {
  matte: { rough: 0.74, cc: 0, normal: 'paper', nScale: 0.25 },
  gloss: { rough: 0.32, cc: 1, normal: 'paper', nScale: 0.08 },
  clear: { rough: 0.22, cc: 1, normal: 'paper', nScale: 0.02 },
  kraft: { rough: 0.93, cc: 0, normal: 'kraft', nScale: 0.6 },
};

export function buildSticker(input: ModelInput): ProductModel {
  const g = stickerGeometry(input.options);
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const fin = STICKER_FINISH[g.finish.value] ?? STICKER_FINISH.gloss;
  const clear = g.finish.value === 'clear';
  const T = mm(0.24);
  const bag = new Bag();
  const group = new Group();
  const print = printMaterial({ side: FrontSide, bumpScale: 0.3 });
  print.normalMap = bag.texture(tiledNormal(fin.normal, box.w / mm(16), box.h / mm(16)));
  print.normalScale = new Vector2(fin.nScale, fin.nScale);
  bag.add(print);
  // The edge shows the printed bleed (the die cuts through it); the back is the adhesive side.
  const edge = printMaterial({ side: FrontSide, bumpScale: 0 });
  bag.add(edge);
  const backing = new MeshStandardMaterial({ color: new Color(clear ? '#e9eef0' : g.finish.value === 'kraft' ? '#a9844f' : '#f1f0ec'), roughness: 0.6, side: FrontSide, transparent: clear, opacity: clear ? 0.25 : 1 });
  bag.add(backing);
  // Clear vinyl: a glossy film under the print, transparent where nothing is printed.
  const filmMat = new MeshPhysicalMaterial({ color: new Color('#f4f8fa'), roughness: 0.06, metalness: 0, transparent: true, opacity: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, side: FrontSide, depthWrite: false });
  bag.add(filmMat);
  const uv: UV = (p) => surfaceUV(box, p.x, p.y);
  const cx = g.w / 2, cy = g.h / 2;
  const makeSticker = (parent: Object3D) => {
    const sl = slab(g.outline, [], cx, cy, T, uv, (p) => surfaceUV(box, g.w - p.x, p.y), uv, T * 0.5);
    const holder = new Object3D();
    holder.rotation.x = -Math.PI / 2;
    parent.add(holder);
    if (clear) {
      // The film lets the light through: it casts no shadow (the ink layer is far too thin to).
      holder.userData.noContactShadow = true;
      const film = bag.mesh(sl.top, filmMat, holder, false);
      film.renderOrder = 1;
      const printed = bag.mesh(sheetFace(g.outline, [], (p) => new Vector3(p.x - cx, cy - p.y, T / 2 + mm(0.01)), new Vector3(0, 0, 1), uv), print, holder, false);
      printed.receiveShadow = true;
      printed.renderOrder = 2;
      bag.mesh(sl.edge, filmMat, holder, false).renderOrder = 1;
      bag.mesh(sl.bottom, backing, holder, false);
    } else {
      bag.mesh(sl.top, print, holder);
      bag.mesh(sl.edge, edge, holder, false);
      bag.mesh(sl.bottom, backing, holder, false);
    }
    return holder;
  };
  // One sticker on its backing sheet, a second one peeled off and lying beside it.
  const linerPad = Math.max(mm(5), g.h * 0.1);
  const lw = g.w + 2 * linerPad, lh = g.h + 2 * linerPad, LT = mm(0.16);
  const linerMat = new MeshPhysicalMaterial({ color: new Color('#f6f5f1'), roughness: 0.38, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.2 });
  linerMat.normalMap = print.normalMap;
  linerMat.normalScale = new Vector2(0.1, 0.1);
  bag.add(linerMat);
  const linerOutline = roundedRectPoly(0, 0, lw, lh, mm(2.5), 6);
  const ls = slab(linerOutline, [], lw / 2, lh / 2, LT, () => [0, 0], () => [0, 0], null);
  const liner = new Group();
  const lh0 = new Object3D();
  lh0.rotation.x = -Math.PI / 2;
  lh0.position.y = LT / 2 + mm(0.04);
  liner.add(lh0);
  bag.mesh(ls.top, linerMat, lh0);
  bag.mesh(ls.edge, linerMat, lh0, false);
  bag.mesh(ls.bottom, linerMat, lh0, false);
  const onLiner = new Group();
  makeSticker(onLiner);
  onLiner.position.y = LT + mm(0.04) + T / 2 + mm(0.01);
  liner.add(onLiner);
  const loose = new Group();
  makeSticker(loose);
  loose.position.y = T / 2 + mm(0.05);
  const span = Math.max(lw, lh);
  liner.position.set(-span * 0.34, 0, -lh * 0.08);
  liner.rotation.y = 0.1;
  loose.position.x = span * 0.5;
  loose.position.z = lh * 0.16;
  loose.rotation.y = -0.42;
  group.add(liner, loose);
  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[s.id];
      const c = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: clear ? '#ffffff' : g.finish.color, roughness: fin.rough, metalness: 0, clearcoat: fin.cc, mode: clear ? 'clear' : 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('front', c);
      applyComposite(print, c, 0.04);
      if (!clear) {
        const ce = compose({ art: t?.art ?? null, masks: {}, base: g.finish.color, roughness: fin.rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy, maxPx: 512 });
        bag.setComposite('edge', ce);
        applyComposite(edge, ce);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Swing tag                                                                   */
/* -------------------------------------------------------------------------- */

/** A twisted-cord bump: diagonal grooves, tiled along the string. */
function cordBump(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(64, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    const ph = ((x / 64) * 3 + y / 32) % 1;
    const v = Math.round(255 * (0.5 + 0.5 * Math.cos(ph * Math.PI * 2)));
    const i = 4 * (y * 64 + x);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function buildSwingTag(input: ModelInput): ProductModel {
  const o = input.options;
  const g = swingTagGeometry(o);
  const front = input.dieline.surfaces.find((s) => s.id === 'front')!;
  const back = input.dieline.surfaces.find((s) => s.id === 'back')!;
  const fb = bleedBox(front), bb = bleedBox(back);
  const T = g.thickness;
  const bag = new Bag();
  const group = new Group();
  const fm = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const bm = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  const kraft = g.stock.value === 'kraft';
  const normal = bag.texture(tiledNormal(kraft ? 'kraft' : 'paper', g.w / mm(14), g.h / mm(14)));
  for (const m of [fm, bm]) { bag.add(m); m.normalMap = normal; m.normalScale = new Vector2(kraft ? 0.45 : 0.22, kraft ? 0.45 : 0.22); }
  const edgeMat = new MeshStandardMaterial({ color: new Color(g.stock.color).multiplyScalar(g.stock.value === 'black' ? 1.6 : 0.88), roughness: 0.95 });
  bag.add(edgeMat);
  const ey = g.eyelet;
  const metal = new MeshPhysicalMaterial({ color: new Color(ey.color || '#cccccc'), metalness: ey.value === 'black' ? 0.5 : 1, roughness: ey.value === 'brass' ? 0.42 : ey.value === 'black' ? 0.38 : 0.24, clearcoat: ey.value === 'black' ? 0.5 : 0 });
  bag.add(metal);
  const cord = new MeshStandardMaterial({ color: new Color(str(o, 'string', '#d9ccb2').slice(0, 7)), roughness: 0.94 });
  const bump = new CanvasTexture(cordBump());
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bag.texture(bump);
  cord.bumpMap = bump;
  cord.bumpScale = 1.2;
  bag.add(cord);
  const hole = ellipsePoly(g.hole.x, g.hole.y, g.hole.r, g.hole.r, 40);
  const cx = g.w / 2, cy = g.h / 2;
  const rCord = mm(0.55);
  const rimH = g.ring ? mm(0.7) : 0;
  // The tag's top end rests on the string that passes under it.
  const hy = g.hole.y;
  const tilt = Math.asin(Math.min(0.2, (2 * rCord + mm(0.2) + rimH) / (g.h - hy)));
  /** A tag lying with `up` printed side up and its string loop (unit coordinates: the tag's top toward −z). */
  const unit = (up: 'front' | 'back') => {
    const u = new Group();
    const tiltG = new Group();
    tiltG.rotation.x = tilt;
    tiltG.position.y = (T / 2) * Math.cos(tilt) + (g.h / 2) * Math.sin(tilt);
    u.add(tiltG);
    const tag = new Object3D();
    tag.rotation.x = -Math.PI / 2;
    tiltG.add(tag);
    const [topBox, botBox, topMat, botMat] = up === 'front' ? [fb, bb, fm, bm] : [bb, fb, bm, fm];
    const sl = slab(g.outline, [hole], cx, cy, T, (p) => surfaceUV(topBox, p.x, p.y), (p) => surfaceUV(botBox, g.w - p.x, p.y), null);
    bag.mesh(sl.top, topMat, tag);
    bag.mesh(sl.bottom, botMat, tag, false);
    bag.mesh(sl.edge, edgeMat, tag, false);
    // Tag-local (x right, y toward the top, z out of the up face) → unit coordinates.
    u.updateMatrixWorld(true);
    const M = tag.matrixWorld.clone().premultiply(u.matrixWorld.clone().invert());
    const P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(M);
    const hx = g.hole.x - cx, hyl = cy - g.hole.y;
    if (g.ring) {
      // A rolled eyelet: a rim on each face and a barrel lining the hole.
      const rim = mm(0.62);
      for (const side of [1, -1]) {
        const tor = new TorusGeometry(g.hole.r + rim * 0.8, rim, 10, 48);
        tor.scale(1, 1, 0.62);
        tor.translate(hx, hyl, side * (T / 2 + rim * 0.3));
        bag.mesh(tor, metal, tag, side > 0);
      }
      const lining = new CylinderGeometry(g.hole.r - mm(0.04), g.hole.r - mm(0.04), T + rim * 0.8, 40, 1, true);
      lining.rotateX(Math.PI / 2);
      lining.translate(hx, hyl, 0);
      const lm = new MeshPhysicalMaterial({ color: metal.color, metalness: metal.metalness, roughness: metal.roughness, side: BackSide });
      bag.mesh(lining, lm, tag, false);
    }
    // The string: up through the hole, over the top face and the top edge, round a loose loop on
    // the table, and back under the tag to the hole.
    const topY = g.h / 2, zUp = T / 2 + rCord + rimH * 0.9;
    const edgeP = P(0, topY, 0);
    const zEdge = edgeP.z;
    const L = Math.min(mm(72), g.h * 0.85);
    const r = rCord;
    const under = P(hx, hyl, 0);
    const pts = [
      P(hx, hyl, 0),
      P(hx + mm(0.2), hyl, zUp),
      P(hx + mm(0.9), hyl + (topY - hyl) * 0.55, T / 2 + r * 1.02),
      P(hx + mm(1.5), topY + r * 0.75, T / 2 + r * 0.75),
      new Vector3(mm(3.5), r, zEdge - mm(7)),
      new Vector3(L * 0.2, r, zEdge - L * 0.42),
      new Vector3(L * 0.13, r, zEdge - L * 0.86),
      new Vector3(-L * 0.06, r, zEdge - L),
      new Vector3(-L * 0.22, r, zEdge - L * 0.68),
      new Vector3(-L * 0.15, r, zEdge - L * 0.3),
      new Vector3(-mm(3), r, zEdge - mm(5)),
      new Vector3(-mm(1.3), r, zEdge + mm(2)),
      new Vector3(under.x - mm(0.6), r, under.z - mm(2.2)),
      new Vector3(under.x - mm(0.2), r, under.z),
    ];
    const curve = new CatmullRomCurve3(pts, true, 'centripetal');
    const tube = new TubeGeometry(curve, 420, r, 9, true);
    bump.repeat.set(curve.getLength() / mm(2.2), 1);
    bag.mesh(tube, cord, u);
    return u;
  };
  const a = unit('front'), b = unit('back');
  a.position.set(-g.w * 0.72, 0, g.h * 0.12);
  a.rotation.y = 0.12;
  b.position.set(g.w * 0.72, 0, g.h * 0.02);
  b.rotation.y = -0.2;
  group.add(a, b);
  return {
    group,
    info: { lying: true },
    pose: () => undefined,
    applyTextures(tex) {
      const rough = kraft ? 0.92 : 0.84;
      for (const [key, srf, m] of [['front', front, fm], ['back', back, bm]] as const) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base: g.stock.color, roughness: rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(srf).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Greeting card                                                               */
/* -------------------------------------------------------------------------- */

/** A folded card; `geometry` stands in for the greeting card's own (a folded menu passes its). */
export function buildGreetingCard(input: ModelInput, geometry?: Pick<ReturnType<typeof greetingGeometry>, 'pw' | 'ph' | 'thickness' | 'stock'>): ProductModel {
  const g = geometry ?? greetingGeometry(input.options);
  const out = input.dieline.surfaces.find((s) => s.id === 'outside')!;
  const ins = input.dieline.surfaces.find((s) => s.id === 'inside')!;
  const ob = bleedBox(out), ib = bleedBox(ins);
  const pw = g.pw, ph = g.ph, T = g.thickness, e = mm(0.04);
  const bag = new Bag();
  const group = new Group();
  const om = printMaterial({ side: FrontSide, bumpScale: 0.5 });
  const im = printMaterial({ side: FrontSide, bumpScale: 0.5 });
  const kraft = g.stock.value === 'kraft';
  const normal = bag.texture(tiledNormal(kraft ? 'kraft' : 'paper', ob.w / mm(18), ob.h / mm(18)));
  for (const m of [om, im]) { bag.add(m); m.normalMap = normal; m.normalScale = new Vector2(kraft ? 0.4 : 0.22, kraft ? 0.4 : 0.22); }
  const owned: Texture[] = [];
  if (g.stock.value === 'cotton' || g.stock.value === 'cream') for (const m of [om, im]) installDetailBump(m, detailUniforms('tooth', ob.w / mm(7), ob.h / mm(7), 0.45, input.anisotropy, owned), 'greeting-tooth');
  owned.forEach((x) => bag.texture(x));
  const edgeMat = new MeshStandardMaterial({ color: new Color(g.stock.color).multiplyScalar(0.92), roughness: 0.92 });
  bag.add(edgeMat);
  const leafOutline = rectPoly(0, 0, pw, ph);
  /**
   * A leaf standing on its bottom edge, hinged on the fold at x = 0 and reaching along +x: `outer`
   * faces +z (`outerUV`), `inner` faces −z, each face's sheet point given by its own mapping.
   */
  const leaf = (outerZ: number, innerZ: number, outerMat: Material, innerMat: Material, outerUV: UV, innerUV: UV) => {
    const l = new Object3D();
    const at = (z: number) => (p: P2) => new Vector3(p.x, ph - p.y, z);
    const sgn = Math.sign(outerZ - innerZ);
    bag.mesh(sheetFace(leafOutline, [], at(outerZ), new Vector3(0, 0, sgn), outerUV), outerMat, l);
    bag.mesh(sheetFace(leafOutline, [], at(innerZ), new Vector3(0, 0, -sgn), innerUV), innerMat, l);
    bag.mesh(sheetEdge([{ pts: leafOutline, hole: false }], 0, ph, Math.min(outerZ, innerZ), Math.max(outerZ, innerZ), null), edgeMat, l, false);
    return l;
  };
  /**
   * One card standing on its bottom edge, the fold on the y axis: the back leaf reaches along +x
   * (inside right toward +z), the front leaf is turned open from it by `set(angle)`.
   * Leaf coordinates: x from the fold, y down from the top edge (as in the sheet).
   */
  const makeCard = () => {
    const frontLeaf = leaf(T + e, e, om, im, (p) => surfaceUV(ob, pw + p.x, p.y), (p) => surfaceUV(ib, pw - p.x, p.y));
    const backLeaf = leaf(-T - e, -e, om, im, (p) => surfaceUV(ob, pw - p.x, p.y), (p) => surfaceUV(ib, pw + p.x, p.y));
    const card = new Group();
    // The fold: a rounded spine over the hinge.
    bag.mesh(crease(ph, T + e, 'y', new Vector3(0, ph / 2, 0), (s) => surfaceUV(ob, pw, ph / 2 - s)), om, card, false);
    card.add(frontLeaf, backLeaf);
    return { card, set: (angle: number) => { frontLeaf.rotation.y = -angle; } };
  };
  // Two cards, staged for the camera's resting view (azimuth −0.5): one standing a little open
  // with its front cover to the camera, one behind it opened toward the camera, showing the
  // inside spread. The open control opens that one wide. (A single card cannot show its front
  // and its inside at once: from wherever the front reads, the front leaf hides the inside.)
  const deg = Math.PI / 180;
  const stage = new Group();
  stage.rotation.y = -0.5;
  group.add(stage);
  const a = makeCard();
  a.set(95 * deg);
  a.card.rotation.y = 80 * deg;
  a.card.position.set(-1.5 * pw, 0, 0.62 * pw);
  const b = makeCard();
  b.card.position.set(0.4 * pw, 0, -0.68 * pw);
  stage.add(a.card, b.card);
  const setOpen = (open: number) => {
    const angle = (120 + 52 * smooth(open)) * deg;
    b.set(angle);
    // Turned on its fold so the spread keeps facing the camera as it opens.
    b.card.rotation.y = -(Math.PI - angle) / 2;
  };
  setOpen(0);
  return {
    group,
    info: { hasOpen: true },
    pose({ open }) { setOpen(open); },
    applyTextures(tex) {
      const rough = kraft ? 0.92 : 0.84;
      for (const [key, srf, m] of [['outside', out, om], ['inside', ins, im]] as const) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base: g.stock.color, roughness: rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(srf).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Trifold brochure                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Two trifold brochures: one lying closed with its cover up, which the open control unfolds (the
 * cover first, showing the flap beside the inside left page, then the flap, showing all three
 * pages), and one standing behind it open in a shallow U, the inside to the camera.
 *
 * One frame serves every leaf: the sheet laid flat with the inside toward +z, the middle panel
 * centred on x = 0, the cover's leaf to the left and the flap's to the right; y is up from the
 * bottom edge. A point at x reads xo = F + P/2 − x on the outside and xi = x + 3P/2 on the inside.
 */
export function buildBrochure(input: ModelInput): ProductModel {
  const g = brochureGeometry(input.options);
  const out = input.dieline.surfaces.find((s) => s.id === 'outside')!;
  const ins = input.dieline.surfaces.find((s) => s.id === 'inside')!;
  const ob = bleedBox(out), ib = bleedBox(ins);
  const { P, F, H } = g, T = g.thickness, e = mm(0.03);
  const bag = new Bag();
  const group = new Group();
  const om = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  const im = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  const silk = g.stock.paper === 'silk';
  const normal = bag.texture(tiledNormal('paper', ob.w / mm(18), ob.h / mm(18)));
  for (const m of [om, im]) { bag.add(m); m.normalMap = normal; m.normalScale = new Vector2(silk ? 0.1 : 0.22, silk ? 0.1 : 0.22); }
  const edgeMat = new MeshStandardMaterial({ color: new Color(g.stock.color).multiplyScalar(0.9), roughness: 0.9 });
  bag.add(edgeMat);
  const outerUV: UV = (p) => surfaceUV(ob, F + P / 2 - p.x, p.y);
  const innerUV: UV = (p) => surfaceUV(ib, p.x + (3 * P) / 2, p.y);
  /** A leaf from x0 to x1 of the flat frame, turning about a hinge at (xh, zc); faces T apart about z = 0 when flat. */
  const leaf = (x0: number, x1: number, xh: number, zc: number) => {
    const pivot = new Object3D();
    pivot.position.set(xh, 0, zc);
    const outline = rectPoly(x0, 0, x1 - x0, H);
    const at = (z: number) => (p: P2) => new Vector3(p.x - xh, H - p.y, z - zc);
    bag.mesh(sheetFace(outline, [], at(-T / 2), new Vector3(0, 0, -1), outerUV), om, pivot);
    bag.mesh(sheetFace(outline, [], at(T / 2), new Vector3(0, 0, 1), innerUV), im, pivot);
    bag.mesh(sheetEdge([{ pts: outline, hole: false }], xh, H, -T / 2 - zc, T / 2 - zc, null), edgeMat, pivot, false);
    return pivot;
  };
  /** One brochure: `set(cover, flap)` folds each side leaf in by an angle (0 flat, π closed). */
  const makeBrochure = () => {
    const b = new Group();
    const middle = leaf(-P / 2, P / 2, 0, 0);
    // The flap folds in first, so it lies next to the middle; the cover closes over it.
    const flap = leaf(P / 2, P / 2 + F, P / 2, T / 2 + e);
    const cover = leaf((-3 * P) / 2, -P / 2, -P / 2, T + 2 * e);
    b.add(middle, flap, cover);
    return { b, set: (c: number, f: number) => { cover.rotation.y = c; flap.rotation.y = -f; } };
  };
  const deg = Math.PI / 180;
  const stage = new Group();
  stage.rotation.y = -0.5;
  group.add(stage);
  // Standing open behind.
  const stand = makeBrochure();
  stand.set(28 * deg, 40 * deg);
  stand.b.position.set(0.3 * P, 0, -0.42 * H);
  stand.b.rotation.y = 0.12;
  // Lying closed in front, cover up: the frame's +z turned to face up, its top edge away from the camera.
  const lie = makeBrochure();
  const flat = new Group();
  lie.b.position.y = -H / 2;
  flat.add(lie.b);
  flat.rotation.x = -Math.PI / 2;
  flat.rotation.z = 0.18;
  flat.position.set(-0.75 * P, T / 2 + e, 0.5 * H);
  stage.add(stand.b, flat);
  const setOpen = (open: number) => {
    const c = smooth(open / 0.55), f = smooth((open - 0.45) / 0.55);
    lie.set(Math.PI - (Math.PI - 3 * deg) * c, Math.PI - (Math.PI - 2 * deg) * f);
  };
  setOpen(0);
  return {
    group,
    info: { hasOpen: true },
    pose({ open }) { setOpen(open); },
    applyTextures(tex) {
      const rough = silk ? 0.62 : 0.86;
      for (const [key, srf, m] of [['outside', out, om], ['inside', ins, im]] as const) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base: g.stock.color, roughness: rough, metalness: 0, clearcoat: silk ? 0.05 : 0, mode: 'opaque', widthPt: bleedBox(srf).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}

export { MeshPhysicalMaterial };

/* -------------------------------------------------------------------------- */
/* Presentation folder                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Two presentation folders: one lying open behind, the letterhead in its pocket and the business
 * card held in the pocket's slits by its lower corners, and one lying closed in front of it, front
 * cover up, which the open control opens like a book (to the same view as the one behind).
 *
 * One frame serves each folder: the sheet with its inside toward +z, the back cover's leaf from
 * x = 0 to W (y up from the bottom edge), the spine from −S to 0 and the front cover's leaf from
 * −S − W to −S. A point at x reads W + S + x on the inside spread and W − x on the outside.
 */
export function buildFolder(input: ModelInput): ProductModel {
  const g = folderGeometry(input.options);
  const srf = (id: string) => input.dieline.surfaces.find((s) => s.id === id)!;
  const out = srf('outside'), ins = srf('inside'), pkt = srf('pocket'), sheet = srf('insert'), cardS = srf('card');
  const ob = bleedBox(out), ib = bleedBox(ins), pb = bleedBox(pkt), sb = bleedBox(sheet), cb = bleedBox(cardS);
  const { W, H, S, P } = g, T = g.thickness, e = mm(0.03);
  const tS = mm(0.1), tC = mm(0.38);
  const bag = new Bag();
  const group = new Group();
  const kraft = g.stock.value === 'kraft';
  const tooth = g.stock.value === 'uncoated';
  const paperNormal = (w: number, h: number, k = kraft ? 0.4 : 0.2) => {
    const t = bag.texture(tiledNormal(kraft ? 'kraft' : 'paper', w / mm(18), h / mm(18)));
    return { t, s: new Vector2(k, k) };
  };
  const printed = (w: number, h: number, sheen = 0, k?: number) => {
    const m = printMaterial({ side: FrontSide, bumpScale: 0.4, sheen });
    bag.add(m);
    const n = paperNormal(w, h, k);
    m.normalMap = n.t; m.normalScale = n.s;
    return m;
  };
  const soft = g.stock.value === 'soft' ? 0.3 : 0;
  const om = printed(ob.w, ob.h, soft), im = printed(ib.w, ib.h, soft), pm = printed(pb.w, pb.h, soft);
  const sm = printed(sb.w, sb.h, 0, 0.25), cm = printed(cb.w, cb.h, 0, 0.25);
  const owned: Texture[] = [];
  if (tooth) for (const [m, b] of [[om, ob], [im, ib], [pm, pb]] as const) installDetailBump(m, detailUniforms('tooth', b.w / mm(7), b.h / mm(7), 0.4, input.anisotropy, owned), 'folder-tooth');
  installDetailBump(sm, detailUniforms('tooth', sb.w / mm(8), sb.h / mm(8), 0.3, input.anisotropy, owned), 'sheet-tooth');
  owned.forEach((x) => bag.texture(x));
  const edgeMat = new MeshStandardMaterial({ color: new Color(g.stock.color).multiplyScalar(0.9), roughness: 0.9 });
  const whiteEdge = new MeshStandardMaterial({ color: new Color('#f4f3ef'), roughness: 0.9 });
  bag.add(edgeMat); bag.add(whiteEdge);
  const pocketBack = plainPaper(bag, g.stock.color, W, P);
  const sheetBack = plainPaper(bag, '#fbfbf9', g.sheet.w, g.sheet.h);

  const outerUV: UV = (p) => surfaceUV(ob, W - p.x, p.y);
  const innerUV: UV = (p) => surfaceUV(ib, W + S + p.x, p.y);
  /** A cover leaf (or the spine) from x0 to x1, turning about a hinge at (xh, zc); faces T apart about z = 0 when open flat. */
  const leaf = (x0: number, x1: number, xh: number, zc: number) => {
    const pivot = new Object3D();
    pivot.position.set(xh, 0, zc);
    const outline = rectPoly(x0, 0, x1 - x0, H);
    const at = (z: number) => (p: P2) => new Vector3(p.x - xh, H - p.y, z - zc);
    bag.mesh(sheetFace(outline, [], at(-T / 2), new Vector3(0, 0, -1), outerUV), om, pivot);
    bag.mesh(sheetFace(outline, [], at(T / 2), new Vector3(0, 0, 1), innerUV), im, pivot);
    bag.mesh(sheetEdge([{ pts: outline, hole: false }], xh, H, -T / 2 - zc, T / 2 - zc, null), edgeMat, pivot, false);
    return pivot;
  };
  /** A flat sheet lying at z0..z1 of the frame, its sheet point p at `place(p)` (y up). */
  const flatSheet = (parent: Object3D, outline: P2[], holes: P2[][], place: (p: P2) => { x: number; y: number }, z0: number, z1: number, top: Material, topUV: UV, under: Material, edge: Material) => {
    const at = (z: number) => (p: P2) => { const q = place(p); return new Vector3(q.x, q.y, z); };
    bag.mesh(sheetFace(outline, holes, at(z1), new Vector3(0, 0, 1), topUV), top, parent);
    bag.mesh(sheetFace(outline, holes, at(z0), new Vector3(0, 0, -1), () => [0.5, 0.5]), under, parent, false);
    // sheetEdge maps p to (p.x − cx, cy − p.y): placements here are a shift and a flip of y.
    const o = place({ x: 0, y: 0 });
    const edgeGeo = sheetEdge([{ pts: outline, hole: false }, ...holes.map((h) => ({ pts: h, hole: true }))], 0, 0, z0, z1, null);
    const m = bag.mesh(edgeGeo, edge, parent, false);
    m.position.set(o.x, o.y, 0);
  };
  // The stack on the inside back, from the back cover up: the letterhead, the pocket, the card.
  const zi0 = T / 2 + e, zi1 = zi0 + tS;
  const zp0 = zi1 + e, zp1 = zp0 + T;
  const zc0 = zp1 + e, zc1 = zc0 + tC;
  /** The business card's outline with its lower corners cut where the pocket's slits take them. */
  const cw = g.card.w, ch = g.card.h, cut = mm(10);
  const cardOutline: P2[] = [{ x: 0, y: 0 }, { x: cw, y: 0 }, { x: cw, y: ch - cut }, { x: cw - cut, y: ch }, { x: cut, y: ch }, { x: 0, y: ch - cut }];

  /** One folder: `set(a)` turns the front cover from open flat (0) to closed over the back (π). */
  const makeFolder = () => {
    const f = new Group();
    f.add(leaf(0, W, 0, 0));
    // The letterhead in the pocket, standing a little proud of it.
    const sx = (W - g.sheet.w) / 2, sy = mm(5);
    flatSheet(f, rectPoly(0, 0, g.sheet.w, g.sheet.h), [], (p) => ({ x: sx + p.x, y: sy + g.sheet.h - p.y }), zi0, zi1, sm, (p) => surfaceUV(sb, p.x, p.y), sheetBack, whiteEdge);
    // The pocket, folded up from the bottom edge, with its fold rounded over the edge.
    flatSheet(f, rectPoly(0, 0, W, P), folderSlits(g), (p) => ({ x: p.x, y: P - p.y }), zp0, zp1, pm, (p) => surfaceUV(pb, p.x, p.y), pocketBack, edgeMat);
    const r = (zp1 + T / 2) / 2;
    // The fold's outer face carries on from the back cover's foot (the pocket is printed on the same side).
    const fold = bag.mesh(crease(W, r, 'x', new Vector3(0, 0, 0), (s) => outerUV({ x: W / 2 + s, y: H })), om, f, false);
    fold.position.set(W / 2, 0, (zp1 - T / 2) / 2);
    // The card, its cut corners tucked under the slits.
    flatSheet(f, cardOutline, [], (p) => ({ x: g.slot.x + p.x, y: P - g.slot.y - p.y }), zc0, zc1, cm, (p) => surfaceUV(cb, p.x, p.y), sheetBack, whiteEdge);
    let set: (a: number) => void;
    if (S > 0) {
      // The spine stands up on the back's edge and the front cover turns over from its top.
      const spine = leaf(-S, 0, 0, 0);
      const front = leaf(-S - W, -S, -S, 0);
      spine.add(front);
      f.add(spine);
      set = (a) => { spine.rotation.y = a / 2; front.rotation.y = a / 2; };
    } else {
      // No spine: the cover closes over what is in the pocket, the fold rounding over it.
      const lift = (zc1 + e + T / 2) / 2;
      const front = leaf(-W, 0, 0, lift);
      f.add(front);
      const hinge = bag.mesh(crease(H, lift, 'y', new Vector3(0, 0, 0), (s) => surfaceUV(ob, W, H / 2 - s)), om, f, false);
      hinge.position.set(0, H / 2, lift);
      set = (a) => {
        front.rotation.y = a;
        const k = Math.max(0.001, Math.min(1, a / Math.PI));
        hinge.scale.set(k, 1, k);
      };
    }
    return { f, set };
  };

  const deg = Math.PI / 180;
  const stage = new Group();
  // Turned most of the way to the camera's resting view (azimuth −0.5).
  stage.rotation.y = -0.4;
  group.add(stage);
  /** Lay a folder's frame on the table: +z up, its top edge away from the camera. */
  const lay = (f: Group, cx: number) => {
    const flat = new Group();
    f.position.set(-cx, -H / 2, 0);
    flat.add(f);
    flat.rotation.x = -Math.PI / 2;
    return flat;
  };
  // Open on the right, the pocket at the far right; closed on the left, a little forward and
  // turned, clear of it (its cover opens away to the left).
  const ao = 0.04, ac = 0.12;
  const open = makeFolder();
  open.set(1.5 * deg);
  const back = lay(open.f, -S / 2);
  back.rotation.z = ao;
  back.position.set(0.36 * W, T / 2, -0.12 * H);
  const closed = makeFolder();
  const front = lay(closed.f, W / 2);
  front.rotation.z = ac;
  const reach = (o: number, a: number) => o * Math.cos(a) + (H / 2) * Math.sin(Math.abs(a));
  front.position.set(0.36 * W - reach(W + S / 2, ao) - mm(14) - reach(W / 2, ac), T / 2, 0.26 * H);
  stage.add(back, front);
  const setOpen = (t: number) => closed.set(Math.PI - (Math.PI - 1.5 * deg) * smooth(t));
  setOpen(0);
  return {
    group,
    info: { lying: true, spread: true, hasOpen: true },
    pose({ open: t }) { setOpen(t); },
    applyTextures(tex) {
      const rough = g.stock.rough;
      const surfaces = [['outside', out, om, g.stock.color], ['inside', ins, im, g.stock.color], ['pocket', pkt, pm, g.stock.color], ['insert', sheet, sm, '#fbfbf9'], ['card', cardS, cm, '#fbfbf9']] as const;
      for (const [key, s, m, base] of surfaces) {
        const c = compose({ art: tex[key]?.art ?? null, masks: tex[key]?.masks ?? {}, base, roughness: key === 'insert' || key === 'card' ? 0.88 : rough, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: bleedBox(s).w, anisotropy: input.anisotropy });
        bag.setComposite(key, c);
        applyComposite(m, c);
      }
    },
    dispose: () => bag.dispose(),
  };
}
