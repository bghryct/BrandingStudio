/**
 * Paper coffee cup (conical wrap mapped through the dieline's arc development, rolled rim,
 * snap-on lid, optional kraft sleeve) and a ceramic mug (glazed body, sublimation wrap that stops
 * short of the handle, coloured interior and handle).
 */
import { BackSide, BufferGeometry, CanvasTexture, Float32BufferAttribute, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, FrontSide, Group, InstancedMesh, Matrix4, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3 } from 'three';
import { liquidMaterial, polishedGlass } from '../glass/materials';
import { outOfGlass } from './bottle';
import { createCanvas, context2d } from '../texutil';
import { rng } from '../../lib/random';
import { cupGeometry, mugGeometry, pintGeometry } from '../../products/drinkware';
import { mm, wrapToFlat } from '../../products/geom';
import { bool, str } from '../../products/types';
import { revolve, profileBetween, printMaterial, plasticMaterial, surfaceUV, bleedBox } from '../build';
import { compose, applyComposite } from '../finishing';
import { Bag, type ModelInput, type ProductModel } from './common';
import { tiledNormal } from '../assets';
import { Vector2 } from 'three';

export function buildCup(input: ModelInput): ProductModel {
  const o = input.options;
  const g = cupGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const paper = str(o, 'paper', 'white');
  const base = paper === 'kraft' ? '#b38858' : paper === 'black' ? '#1d1c1e' : '#fbfaf7';
  const innerColor = paper === 'black' ? '#262426' : paper === 'kraft' ? '#c19a6c' : '#f4f2ee';
  // Printed band (the wrap) and plain paper below / above it.
  const band = profileBetween(g.rAt, g.y0, g.y1, 24);
  const bandMat = printMaterial({ side: FrontSide, bumpScale: 0.6 });
  bandMat.normalMap = bag.texture(tiledNormal(paper === 'kraft' ? 'kraft' : 'paper', box.w / mm(20), box.h / mm(20)));
  bandMat.normalScale = new Vector2(0.28, 0.28);
  bag.mesh(revolve(band, 128, (f, _j, y) => { const p = wrapToFlat(g.wrap, (y - g.y0) / (g.y1 - g.y0), f); return surfaceUV(box, p.x, p.y); }), bandMat, group);
  const plain = new MeshPhysicalMaterial({ color: new Color(base), roughness: 0.75 });
  const dewProfile = profileBetween(g.rAt, mm(0.6), g.H - mm(2), 24);
  bag.mesh(revolve([[mm(1.2), g.rBottom - mm(1)], [0, g.rBottom - mm(0.4)], [mm(0.6), g.rBottom], ...profileBetween(g.rAt, mm(0.6), g.y0, 3)], 96), plain, group);
  // Rolled rim.
  const rimProf: [number, number][] = [[g.y1, g.rAt(g.y1)]];
  const rc = g.rim / 2;
  for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + (i / 16) * Math.PI * 1.6; rimProf.push([g.H - rc + rc * Math.sin(a), g.rTop + rc * 0.2 + rc * Math.cos(a)]); }
  bag.mesh(revolve(rimProf, 96), plain, group);
  // Inside.
  const inner = new MeshPhysicalMaterial({ color: new Color(innerColor), roughness: 0.82, side: DoubleSide });
  bag.mesh(revolve(profileBetween((y) => g.rAt(y) - mm(0.4), g.foot, g.H - mm(0.5), 12), 96, undefined, -Math.PI, Math.PI, true), inner, group);
  // Lid.
  const lidKind = str(o, 'lid', 'white');
  if (lidKind !== 'none') {
    const r = g.rTop, H = g.H;
    const lp: [number, number][] = [[H - mm(5), r + mm(1.6)], [H + mm(1.5), r + mm(2.4)], [H + mm(4.5), r + mm(1.8)], [H + mm(5.2), r - mm(1.5)], [H + mm(7), r - mm(4)], [H + mm(13), r - mm(8)], [H + mm(15.5), r * 0.62], [H + mm(16), r * 0.3], [H + mm(16), 0]];
    const lm = plasticMaterial(lidKind === 'black' ? '#1b1b1d' : '#f2f1ee', 0.35);
    lm.side = DoubleSide;
    bag.mesh(revolve(lp, 96), lm, group);
    // Sip hole recess.
    const hole = new TubeGeometry(new CatmullRomCurve3([new Vector3(-mm(6), H + mm(13.2), r - mm(9)), new Vector3(0, H + mm(13.6), r - mm(8.4)), new Vector3(mm(6), H + mm(13.2), r - mm(9))]), 12, mm(1.4), 8, false);
    bag.mesh(hole, plasticMaterial(lidKind === 'black' ? '#0e0e10' : '#d9d7d2', 0.5), group);
  }
  if (bool(o, 'sleeve')) {
    const sl = profileBetween((y) => g.rAt(y) + mm(1.2), g.H * 0.3, g.H * 0.64, 6);
    bag.mesh(revolve(sl, 96), new MeshPhysicalMaterial({ color: new Color('#a87d4f'), roughness: 0.92 }), group);
  }
  return {
    group,
    info: { rollRadius: g.rTop, dew: { profile: dewProfile, y0: mm(1), y1: g.H - mm(4), materials: [bandMat, plain] } },
    pose: () => undefined,
    applyTextures(tex) {
      const c = compose({ art: tex[s.id]?.art ?? null, masks: tex[s.id]?.masks ?? {}, base, roughness: 0.62, metalness: 0, clearcoat: 0, mode: 'opaque', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('wrap', c);
      applyComposite(bandMat, c);
    },
    dispose: () => bag.dispose(),
  };
}

/**
 * The top of a drink as a disc texture (canvas top = far side of the mug). Coffee: near-black,
 * browner at the rim, a crema ring where it meets the cup. Latte: mottled crema, and a heart of
 * milk foam with its lobes away from you. Tea: amber, darker in the middle.
 */
function drinkTexture(kind: 'coffee' | 'latte' | 'tea'): CanvasTexture {
  const N = 512, c = createCanvas(N, N), x = context2d(c), mid = N / 2, rand = rng(23);
  const disc = (stops: [number, string][]) => {
    const g = x.createRadialGradient(mid, mid, 0, mid, mid, mid);
    for (const [t, col] of stops) g.addColorStop(t, col);
    x.fillStyle = g; x.fillRect(0, 0, N, N);
  };
  if (kind === 'coffee') disc([[0, '#1d0e06'], [0.8, '#2a1409'], [0.93, '#5b321a'], [0.985, '#a7744a'], [1, '#c9a27a']]);
  else if (kind === 'tea') disc([[0, '#5c2408'], [0.75, '#7a360e'], [0.95, '#a2571c'], [1, '#c98a45']]);
  else {
    disc([[0, '#b07842'], [0.7, '#a36a37'], [0.9, '#7e4a22'], [1, '#c79a6c']]);
    // Mottled crema: soft, marbled patches (sharp-edged dots read as bubbles).
    x.save(); x.filter = 'blur(6px)';
    for (let i = 0; i < 520; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * mid * 0.9, s = 6 + rand() * 16;
      x.fillStyle = rand() < 0.5 ? 'rgba(90,45,15,0.09)' : 'rgba(225,180,125,0.10)';
      x.beginPath(); x.ellipse(mid + r * Math.cos(a), mid + r * Math.sin(a), s * 1.6, s, a, 0, Math.PI * 2); x.fill();
    }
    x.restore();
    // The heart: two lobes and a point, soft-edged milk foam, with the pour's line through it.
    x.save(); x.translate(mid, mid + N * 0.02); x.filter = 'blur(3px)';
    const hs = N * 0.25;
    x.fillStyle = '#f4ead9';
    x.beginPath();
    x.moveTo(0, hs * 0.95);
    x.bezierCurveTo(-hs * 1.15, hs * 0.25, -hs * 1.05, -hs * 0.95, -hs * 0.45, -hs * 0.95);
    x.bezierCurveTo(-hs * 0.12, -hs * 0.95, 0, -hs * 0.7, 0, -hs * 0.5);
    x.bezierCurveTo(0, -hs * 0.7, hs * 0.12, -hs * 0.95, hs * 0.45, -hs * 0.95);
    x.bezierCurveTo(hs * 1.05, -hs * 0.95, hs * 1.15, hs * 0.25, 0, hs * 0.95);
    x.fill();
    x.filter = 'blur(1.5px)';
    x.strokeStyle = 'rgba(176,120,66,0.55)'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(0, -hs * 0.55); x.lineTo(0, hs * 1.15); x.stroke();
    x.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildMug(input: ModelInput): ProductModel {
  const o = input.options;
  const g = mugGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  const R = g.D / 2, H = g.H, wall = mm(4.5);
  const glazeColor = str(o, 'glaze', '#f7f6f2');
  const insideColor = str(o, 'inside', glazeColor);
  const matte = str(o, 'finish', 'gloss') === 'matte';
  const glaze = new MeshPhysicalMaterial({ color: new Color(glazeColor), roughness: matte ? 0.55 : 0.12, clearcoat: matte ? 0 : 1, clearcoatRoughness: 0.04 });
  const insideMat = new MeshPhysicalMaterial({ color: new Color(insideColor), roughness: matte ? 0.5 : 0.1, clearcoat: matte ? 0 : 1, clearcoatRoughness: 0.04, side: DoubleSide });
  // Outer body with a rounded foot and rim; inside.
  const outer: [number, number][] = [[mm(2), 0], [0, R - mm(6)]];
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); outer.push([mm(5) * (1 - Math.cos(a)), R - mm(5) + mm(5) * Math.sin(a)]); }
  outer.push([H - mm(2), R]);
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI; outer.push([H - mm(2) + (wall / 2) * Math.sin(a), R - (wall / 2) * (1 - Math.cos(a))]); }
  bag.mesh(revolve(outer, 128), glaze, group);
  const inner: [number, number][] = [[H - mm(2), R - wall], [mm(14), R - wall], [mm(9), R - wall - mm(4)], [mm(8.5), 0]];
  bag.mesh(revolve(inner, 96, undefined, -Math.PI, Math.PI, true), insideMat, group);
  // A drink a finger below the rim: black coffee, a latte with a heart poured in its foam, or tea.
  const drink = str(o, 'drink', 'none');
  if (drink === 'coffee' || drink === 'latte' || drink === 'tea') {
    const surf = new CircleGeometry(R - wall - mm(0.15), 96);
    surf.rotateX(-Math.PI / 2).translate(0, H - mm(14), 0);
    const map = bag.add(drinkTexture(drink));
    const liquid = new MeshPhysicalMaterial({ map, roughness: drink === 'latte' ? 0.45 : 0.04, clearcoat: drink === 'latte' ? 0.2 : 1, clearcoatRoughness: 0.03 });
    bag.mesh(surf, liquid, group, false);
  }
  // Sublimation print: wraps from just behind the handle (at +x) round to just in front of it.
  const gap = (g.C - g.pw) / 2 / R;
  const phi0 = Math.PI / 2 + gap, phi1 = Math.PI / 2 + 2 * Math.PI - gap;
  const y0 = (H - g.ph) / 2;
  const printMat = printMaterial({ side: FrontSide, bumpScale: 0.2 });
  bag.mesh(revolve(profileBetween(() => R + mm(0.08), y0, y0 + g.ph, 8), 160, (f, _j, y) => surfaceUV(box, f * g.pw, y0 + g.ph - y), phi0, phi1), printMat, group);
  // Handle.
  const curve = new CatmullRomCurve3([
    new Vector3(R - mm(2), H * 0.8, 0), new Vector3(R + mm(16), H * 0.84, 0), new Vector3(R + mm(29), H * 0.62, 0), new Vector3(R + mm(27), H * 0.36, 0), new Vector3(R + mm(14), H * 0.2, 0), new Vector3(R - mm(2), H * 0.22, 0),
  ]);
  const handle = new TubeGeometry(curve, 64, mm(5.6), 20, false);
  handle.scale(1, 1, 0.82);
  bag.mesh(handle, insideColor === glazeColor ? glaze : insideMat, group);
  return {
    group,
    info: {},
    pose: () => undefined,
    applyTextures(tex) {
      const c = compose({ art: tex[s.id]?.art ?? null, masks: tex[s.id]?.masks ?? {}, base: glazeColor, roughness: matte ? 0.55 : 0.12, metalness: 0, clearcoat: matte ? 0 : 1, mode: 'clear', widthPt: box.w, anisotropy: input.anisotropy });
      bag.setComposite('wrap', c);
      applyComposite(printMat, c, 0.04);
    },
    dispose: () => bag.dispose(),
  };
}

/* -------------------------------------------------------------------------- */
/* Pint glass                                                                   */
/* -------------------------------------------------------------------------- */

const BEERS: Record<string, { color: string; dark: number; haze: number; foam: string; head: number; fizz: number }> = {
  lager: { color: '#f4b51e', dark: 0.55, haze: 0, foam: '#f8f3e6', head: 18, fizz: 1 },
  ipa: { color: '#f0a630', dark: 0.75, haze: 0.4, foam: '#f6eedb', head: 15, fizz: 0.6 },
  amber: { color: '#b9541a', dark: 1, haze: 0.05, foam: '#f2e4c9', head: 16, fizz: 0.7 },
  stout: { color: '#1e0d05', dark: 4, haze: 0, foam: '#e9d4b0', head: 20, fizz: 0 },
};

/** Fine foam: tiny bubbles packed tight, a few larger ones, as a seamless bump tile. */
function foamBump(): CanvasTexture {
  const N = 256, c = createCanvas(N, N), x = context2d(c), rand = rng(41);
  x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 1400; i++) {
    const px = rand() * N, py = rand() * N, r = rand() < 0.96 ? 1 + rand() * 2.2 : 3 + rand() * 4;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const cx = px + dx, cy = py + dy;
      if (cx < -r || cx > N + r || cy < -r || cy > N + r) continue;
      const gr = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.75, '#c8c8c8'); gr.addColorStop(1, '#5a5a5a');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace; t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export function buildPint(input: ModelInput): ProductModel {
  const o = input.options;
  const g = pintGeometry(o);
  const bag = new Bag();
  const group = new Group();
  const { H, base, wall, rAt } = g;
  const s = input.dieline.surfaces[0];
  const box = bleedBox(s);
  // The glass: a real hollow shell (outside up, over a rolled rim, down the inside, across a
  // heavy base), so it reads as a drinking glass from above and the tracer sees a closed solid.
  const prof: [number, number][] = [[0, 0], [0, rAt(0) - mm(4)]];
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); prof.push([mm(4) * (1 - Math.cos(a)), rAt(0) - mm(4) + mm(4) * Math.sin(a)]); }
  const top = H - wall / 2;
  for (let i = 1; i <= 40; i++) { const y = mm(4) + ((top - mm(4)) * i) / 40; prof.push([y, rAt(y)]); }
  const rc = rAt(top) - wall / 2;
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI; prof.push([top + (wall / 2) * Math.sin(a), rc + (wall / 2) * Math.cos(a)]); }
  const rIn = (y: number) => rAt(y) - wall;
  const outside = prof.slice();
  for (let i = 1; i <= 40; i++) { const y = top - ((top - base - mm(4)) * i) / 40; prof.push([y, rIn(y)]); }
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); prof.push([base + mm(4) * (1 - Math.sin(a)), rIn(base + mm(4)) - mm(4) * (1 - Math.cos(a))]); }
  prof.push([base + mm(0.6), 0]);
  const glass = polishedGlass('flint', wall * 2, input.scale, { base: { y: base, thickness: g.rBottom * 1.4 } });
  const beer = BEERS[str(o, 'beer', 'lager')];
  const yT = H - mm(3.5), yL = yT - mm(beer?.head ?? 0);
  if (beer) {
    // Poured, the live view takes the glass as a solid round the drink (as the bottles do): its
    // inside wall in front of the beer hid it from the glass's view through. The wall comes down
    // the inside only to the head; the tracer gets the true hollow glass.
    const live = outside.slice();
    const yc = yL - mm(1.2);
    for (let i = 1; i <= 16; i++) { const y = top - ((top - yc) * i) / 16; live.push([y, rIn(y)]); }
    live.push([yc, 0]);
    const mesh = bag.mesh(revolve(live, 128), glass, group);
    mesh.userData.photoGeometry = bag.add(revolve(prof, 128));
  } else bag.mesh(revolve(prof, 128), glass, group);
  // Condensation (the Ice cold look) beads where the cold beer is, up to the head.
  const dewProf: [number, number][] = [];
  for (let i = 0; i <= 40; i++) { const y = (top * i) / 40; dewProf.push([y, rAt(y)]); }

  // The pour: the beer as a volume (deep in the middle, light at the rim), a head of foam domed a
  // little under the rim, and in the lighter beers streams of bubbles rising from the base.
  if (beer) {
    const rL = (y: number) => rIn(y) - mm(0.3);
    const liq: [number, number][] = [[base + mm(0.9), 0], [base + mm(0.9), rL(base + mm(4)) - mm(4)]];
    for (let i = 1; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); liq.push([base + mm(0.9) + mm(3.1) * (1 - Math.cos(a)), rL(base + mm(4)) - mm(4) + mm(4) * Math.sin(a)]); }
    for (let i = 1; i <= 24; i++) { const y = base + mm(4) + ((yL - base - mm(4)) * i) / 24; liq.push([y, rL(y)]); }
    liq.push([yL, 0]);
    const lm = liquidMaterial(beer.color, 2 * g.rTop, input.scale, 'flint', beer.dark);
    if (beer.haze) lm.roughness = beer.haze * 0.6;
    bag.mesh(revolve(liq, 112), lm, group, false);
    // The head: from a little under the beer's top up the wall, then domed across.
    const head: [number, number][] = [[yL - mm(0.6), rL(yL - mm(0.6))]];
    for (let i = 1; i <= 8; i++) { const y = yL + ((yT - mm(2) - yL) * i) / 8; head.push([y, rL(y)]); }
    const rTopFoam = rL(yT - mm(2));
    for (let i = 1; i <= 10; i++) { const t = i / 10; head.push([yT - mm(2) + mm(2.6) * Math.sin((t * Math.PI) / 2), rTopFoam * (1 - t)]); }
    const tile = mm(10), reps = Math.max(1, Math.round((2 * Math.PI * rTopFoam) / tile));
    const bump = bag.add(foamBump());
    const foam = new MeshPhysicalMaterial({ color: new Color(beer.foam), roughness: 0.8, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new Color('#ffffff'), bumpMap: bump, bumpScale: 2 });
    bag.mesh(revolve(head, 112, (f, _j, y, r) => [f * reps, (y + (rTopFoam - r)) / tile]), foam, group);
    if (beer.fizz > 0) {
      const rand = rng(5), streams = Math.round(7 * beer.fizz), per = 22;
      const bubble = bag.add(new SphereGeometry(1, 10, 8));
      const bm = bag.add(new MeshPhysicalMaterial({ color: new Color('#fff6dc'), roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.55, emissive: new Color(beer.color), emissiveIntensity: 0.15 }));
      const inst = new InstancedMesh(bubble, bm, streams * per);
      const m4 = new Matrix4();
      let k = 0;
      for (let st = 0; st < streams; st++) {
        const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * 0.75;
        for (let i = 0; i < per; i++) {
          const y = base + mm(2) + (yL - base - mm(4)) * ((i + rand() * 0.6) / per);
          const r = rr * rL(y), sz = mm(0.22 + 0.4 * (y - base) / (yL - base));
          m4.makeScale(sz, sz, sz).setPosition(r * Math.sin(a) + mm(0.4) * (rand() - 0.5), y, r * Math.cos(a) + mm(0.4) * (rand() - 0.5));
          inst.setMatrixAt(k++, m4);
        }
      }
      inst.castShadow = false;
      inst.userData.liveOnly = true;
      group.add(inst);
    }
  }

  // The decoration: ink or frosting on the cone. Its underside, seen through the glass from
  // behind, mirror-reads like a real printed glass.
  const deco = str(o, 'deco', 'screen');
  const band = profileBetween((y) => rAt(y) + mm(0.06), g.y0, g.y1, 10);
  const uv = (f: number, _j: number, y: number) => { const q = wrapToFlat(g.wrap, (y - g.y0) / (g.y1 - g.y0), f); return surfaceUV(box, q.x, q.y); };
  const geo = revolve(band, 160, uv);
  const mat = printMaterial({ side: FrontSide, bumpScale: 0.4 });
  outOfGlass(mat);
  const bandMesh = bag.mesh(geo, mat, group, false);
  const under = printMaterial({ side: BackSide, bumpScale: 0.4 });
  // The tracer sees both faces of the band itself (its twin below): the underside is live-only.
  bag.mesh(geo, under, group, false).userData.liveOnly = true;
  let twin: MeshPhysicalMaterial | null = null, inkGeo: BufferGeometry | null = null;
  // The photo's band: only the cells of a fine grid that carry ink. A whole band round the glass,
  // however clear, upset the tracer's paths through the glass and the beer (a veil over the band
  // and a darker beer above and below it).
  const inkOnly = (alpha: HTMLCanvasElement | OffscreenCanvas): BufferGeometry | null => {
    const W = alpha.width, Hh = alpha.height;
    const data = (alpha.getContext('2d') as CanvasRenderingContext2D | null)?.getImageData(0, 0, W, Hh).data;
    if (!data) return null;
    const at = (u: number, v: number) => data[4 * (Math.min(Hh - 1, Math.max(0, Math.floor((1 - v) * Hh))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))) + 1] / 255; // an alpha map's coverage is its green
    const NU = 480, NV = 80, pos: number[] = [], nrm: number[] = [], uvs: number[] = [];
    const vert = (f: number, t: number) => {
      const y = g.y0 + (g.y1 - g.y0) * t, r = rAt(y) + mm(0.06), phi = -Math.PI + 2 * Math.PI * f;
      const [u, v] = uv(f, 0, y);
      pos.push(r * Math.sin(phi), y, r * Math.cos(phi)); nrm.push(Math.sin(phi), 0, Math.cos(phi)); uvs.push(u, v);
    };
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const f0 = i / NU, f1 = (i + 1) / NU, t0 = j / NV, t1 = (j + 1) / NV;
      let ink = 0;
      for (const [f, t] of [[f0, t0], [f1, t0], [f0, t1], [f1, t1], [(f0 + f1) / 2, (t0 + t1) / 2]]) {
        const [u, v] = uv(f, 0, g.y0 + (g.y1 - g.y0) * t);
        ink = Math.max(ink, u >= 0 && u <= 1 && v >= 0 && v <= 1 ? at(u, v) : 0);
      }
      if (ink < 0.05) continue;
      vert(f0, t0); vert(f1, t0); vert(f1, t1);
      vert(f0, t0); vert(f1, t1); vert(f0, t1);
    }
    if (!pos.length) return null;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    return geo;
  };
  return {
    group,
    info: { rollRadius: g.rTop, ...(beer ? { dew: { profile: dewProf, y0: mm(5), y1: yL, materials: [glass, mat] } } : {}) },
    pose: () => undefined,
    applyTextures(tex) {
      const t = tex[s.id];
      const c = compose({
        art: t?.art ?? null, masks: t?.masks ?? {}, base: deco === 'etched' ? '#f4f7f8' : '#f5f1e8',
        roughness: deco === 'etched' ? 0.55 : 0.32, metalness: 0, clearcoat: 0,
        mode: deco === 'etched' ? 'etched' : 'clear', widthPt: box.w, anisotropy: input.anisotropy,
      });
      bag.setComposite('print', c);
      for (const m of [mat, under]) {
        applyComposite(m, c);
        // Cut out rather than blended, so the ink and the frosting stay solid through the glass.
        // Coverage rather than a hard cut at 0.5: seen small (a line-up), the mipmapped mask of thin
        // letters averages under half and the print broke into blocks.
        m.transparent = false; m.alphaTest = deco === 'screen' ? 0.18 : 0; m.alphaHash = deco === 'etched';
        m.alphaToCoverage = deco === 'screen';
        if (deco === 'etched') { m.map = null; m.color.set('#eef3f4'); m.opacity = 0.75; m.roughness = 1; }
        m.needsUpdate = true;
      }
      // The photo's band: no transmission of its own and cut by its alpha, so the clear glass
      // between the ink is clear (as traced, the live material's trace of transmission veiled the
      // beer behind the whole band).
      twin?.dispose(); inkGeo?.dispose();
      twin = mat.clone();
      twin.transmission = 0; twin.side = DoubleSide; twin.transparent = true; twin.alphaTest = 0.5; twin.alphaHash = false;
      if (deco === 'etched') { twin.alphaTest = 0.02; twin.opacity = 0.8; }
      bandMesh.userData.photoMaterial = twin;
      inkGeo = c.alpha?.image ? inkOnly(c.alpha.image as HTMLCanvasElement) : null;
      bandMesh.userData.photoGeometry = inkGeo ?? undefined;
      // No ink at all: the photo leaves the band out.
      bandMesh.userData.liveOnly = !inkGeo;
    },
    dispose: () => { twin?.dispose(); inkGeo?.dispose(); bag.dispose(); },
  };
}
