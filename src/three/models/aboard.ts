/**
 * A pavement A-board: two frames hinged at the top and leaning together, each holding a poster
 * (the front to the camera, the back on the far side) under an anti-glare cover, or a printed panel
 * in an oak frame. Each frame has a header with a carrying slot, legs with rubber feet, and a stay
 * on each side that keeps the two from spreading.
 *
 * Units are pt; y is up from the pavement, the front poster looks along +z (tilted a little up).
 */
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, FrontSide, Group, MeshPhysicalMaterial, MeshStandardMaterial, Path, RepeatWrapping, SRGBColorSpace, Shape, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mm } from '../../products/geom';
import { aboardGeometry } from '../../products/signage';
import { grid, printMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { context2d, createCanvas } from '../texutil';
import { rng } from '../../lib/random';
import { Bag, type ModelInput, type ProductModel } from './common';

const grains = new Map<string, HTMLCanvasElement>();

/** Oak grain running down the canvas (tiles both ways): soft bands and darker late-wood lines. */
export function oakGrain(base: string): HTMLCanvasElement {
  const hit = grains.get(base);
  if (hit) return hit;
  const S = 512, n = 64;
  const c = createCanvas(S, S), ctx = context2d(c, true), img = ctx.createImageData(S, S);
  const r = rng(31);
  const k = Array.from({ length: n }, () => r());
  const noise = (t: number) => {
    const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f);
    const a = k[((i % n) + n) % n], b = k[(((i + 1) % n) + n) % n];
    return a + (b - a) * s;
  };
  // The canvas is sRGB: the hex's own values, not three's linear ones.
  const hex = parseInt(base.replace('#', ''), 16);
  const col = { r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255 };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // The grain wanders a little as it runs down the board (whole waves, so it tiles).
    const w = x + 9 * Math.sin((y / S) * Math.PI * 4 + x * 0.02) + 4 * Math.sin((y / S) * Math.PI * 10);
    const t = (w / S) * n;
    const g = noise(t) * 0.6 + noise(t * 4) * 0.3 + noise(t * 16) * 0.1;
    const line = Math.pow(Math.abs(Math.sin(g * 9)), 6);
    const shade = 0.86 + 0.2 * g - 0.2 * line;
    const o = 4 * (y * S + x);
    img.data[o] = Math.min(255, col.r * 255 * shade); img.data[o + 1] = Math.min(255, col.g * 255 * shade); img.data[o + 2] = Math.min(255, col.b * 255 * shade); img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grains.set(base, c);
  return c;
}

export function buildAboard(input: ModelInput): ProductModel {
  const g = aboardGeometry(input.options);
  const { W, H, overlap: c, frame } = g;
  const bag = new Bag();
  const group = new Group();
  const snap = frame.snap;
  // The frame's profile: a rounded snap-frame section, or a squarer timber one.
  const fw = mm(snap ? 32 : 44), fd = mm(snap ? 20 : 24);
  const th = mm(snap ? 95 : 110), legLen = mm(170);
  const Wf = W - 2 * c + 2 * fw;
  const L = th + (H - 2 * c) + fw + legLen;
  const alpha = (11 * Math.PI) / 180;
  const Ht = L * Math.cos(alpha);

  const frameMat = new MeshPhysicalMaterial({
    color: new Color(frame.color),
    metalness: frame.metal ? (frame.value === 'silver' ? 0.9 : 0.6) : 0,
    roughness: frame.metal ? (frame.value === 'silver' ? 0.3 : 0.42) : snap ? 0.38 : 0.62,
    clearcoat: frame.value === 'white' ? 0.35 : frame.value === 'oak' ? 0.15 : 0,
    clearcoatRoughness: 0.4,
  });
  // Oak: the grain down the uprights, along the header and the bottom rail.
  const oak = frame.value === 'oak';
  const railMat = oak ? frameMat.clone() : frameMat;
  if (oak) {
    const tex = (across: boolean) => {
      const t = bag.texture(new CanvasTexture(oakGrain(frame.color)));
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = input.anisotropy;
      if (across) { t.center = new Vector2(0.5, 0.5); t.rotation = Math.PI / 2; }
      return t;
    };
    frameMat.color.set('#ffffff'); railMat.color.set('#ffffff');
    frameMat.map = tex(false); railMat.map = tex(true);
  }
  const backMat = new MeshStandardMaterial({ color: new Color(frame.color).multiplyScalar(frame.value === 'oak' ? 0.8 : 0.88), metalness: frame.metal ? 0.5 : 0, roughness: 0.55 });
  const rubber = new MeshStandardMaterial({ color: '#141414', roughness: 0.9 });
  const steel = new MeshStandardMaterial({ color: '#8d9095', metalness: 0.85, roughness: 0.35 });
  [frameMat, railMat, backMat, rubber, steel].forEach((m) => bag.add(m));

  const faces: { id: string; m: MeshPhysicalMaterial; box: ReturnType<typeof bleedBox> }[] = [];
  /** One frame, hinged at y = 0 and hanging down to −L, its poster facing +z; z from 0 (inside) to fd. */
  const makeFrame = (surfaceId: string) => {
    const f = new Group();
    const r = Math.min(fw, fd) * (snap ? 0.42 : 0.12);
    // Side rails, the full length, down to the feet.
    for (const sx of [-1, 1]) {
      bag.mesh(new RoundedBoxGeometry(fw, L, fd, 4, r), frameMat, f).position.set(sx * (Wf / 2 - fw / 2), -L / 2, fd / 2);
      bag.mesh(new RoundedBoxGeometry(fw * 1.08, mm(34), fd * 1.12, 3, mm(5)), rubber, f).position.set(sx * (Wf / 2 - fw / 2), -L + mm(16), fd / 2);
    }
    // The header with its carrying slot.
    const hw = Wf - 2 * fw + mm(2);
    const head = new Shape();
    head.moveTo(-hw / 2, -th); head.lineTo(hw / 2, -th); head.lineTo(hw / 2, 0); head.lineTo(-hw / 2, 0); head.closePath();
    const sw = Math.min(mm(120), hw * 0.3), sh = mm(32), cy = -th * 0.48;
    const slot = new Path();
    slot.moveTo(-sw / 2 + sh / 2, cy - sh / 2);
    slot.lineTo(sw / 2 - sh / 2, cy - sh / 2);
    slot.absarc(sw / 2 - sh / 2, cy, sh / 2, -Math.PI / 2, Math.PI / 2, false);
    slot.lineTo(-sw / 2 + sh / 2, cy + sh / 2);
    slot.absarc(-sw / 2 + sh / 2, cy, sh / 2, Math.PI / 2, (3 * Math.PI) / 2, false);
    head.holes.push(slot);
    const hd = fd * 0.8, bev = mm(2.5);
    const headGeo = new ExtrudeGeometry(head, { depth: hd - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.6, bevelSegments: 3, curveSegments: 18 });
    headGeo.translate(0, 0, bev);
    // UVs across the header (the extrusion's own are in points), so the grain runs along it.
    const hp = headGeo.getAttribute('position'), huv = headGeo.getAttribute('uv');
    for (let i = 0; i < hp.count; i++) huv.setXY(i, (hp.getX(i) + hw / 2) / hw, (hp.getY(i) + th) / th);
    bag.mesh(headGeo, railMat, f);
    // The bottom rail, under the poster.
    const bottomY = -th - (H - 2 * c) - fw / 2;
    bag.mesh(new RoundedBoxGeometry(hw, fw, fd, 4, r), railMat, f).position.set(0, bottomY, fd / 2);
    // The backing sheet, seen from inside the A.
    bag.mesh(new BoxGeometry(Wf - fw, H - 2 * c + fw * 0.5, mm(2)), backMat, f).position.set(0, -th - (H - 2 * c) / 2, mm(1));
    // The poster, its edges under the frame's lip.
    const srf = input.dieline.surfaces.find((s) => s.id === surfaceId);
    if (srf) {
      const box = bleedBox(srf);
      const m = printMaterial({ side: FrontSide, bumpScale: 0.15 });
      bag.add(m);
      faces.push({ id: surfaceId, m, box });
      const top = -th + c;
      const face = grid(W, H, 2, 2, (u, v) => ({ x: (u - 0.5) * W, y: top - v * H, z: mm(4), uv: surfaceUV(box, u * W, v * H) }));
      bag.mesh(face, m, f);
    }
    return f;
  };

  // The front leans out toward +z at its foot, the back toward −z (turned round to face it).
  const front = makeFrame('front');
  front.rotation.x = -alpha;
  front.position.y = Ht;
  const backTilt = new Group();
  backTilt.rotation.x = alpha;
  backTilt.position.y = Ht;
  const back = makeFrame('back');
  back.rotation.y = Math.PI;
  backTilt.add(back);
  group.add(front, backTilt);
  // Hinges along the top, and a stay on each side just above the legs.
  for (const sx of [-1, 1]) {
    const hinge = bag.mesh(new CylinderGeometry(mm(7), mm(7), mm(70), 16), steel, group);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(sx * (Wf / 2 - fw - mm(70)), Ht - mm(2), 0);
    const s = L - legLen - fw * 0.5;
    const half = s * Math.sin(alpha);
    const stay = bag.mesh(new CylinderGeometry(mm(4), mm(4), 2 * half, 10), steel, group);
    stay.rotation.x = Math.PI / 2;
    stay.position.set(sx * (Wf / 2 - fw / 2), Ht - s * Math.cos(alpha), 0);
  }

  return {
    group,
    info: {},
    pose() {},
    applyTextures(tex) {
      for (const e of faces) {
        const t = tex[e.id];
        // Snap frames: a poster under a satin PVC cover. Oak: a direct-printed panel, matte laminate.
        const c2 = compose({ art: t?.art ?? null, masks: t?.masks ?? {}, base: '#ffffff', roughness: snap ? 0.34 : 0.7, metalness: 0, clearcoat: snap ? 0.55 : 0, mode: 'opaque', widthPt: e.box.w, anisotropy: input.anisotropy });
        bag.setComposite(e.id, c2);
        applyComposite(e.m, c2);
      }
    },
    dispose: () => bag.dispose(),
  };
}
