/**
 * Bottle closures, modelled from the real parts: a foil capsule with rolled ribs, a crimped crown
 * (21 flutes), a knurled screw cap with its tamper band or a long wine screw cap, a natural cork
 * standing proud of the lip (optionally sealed in dripping wax), a bar-top stopper with a turned
 * wood, metal or crystal head, a champagne mushroom cork under its wire cage (muselet) and foil
 * hood, a swing top (porcelain stopper, rubber seal, wire bail and lever), and for skincare a
 * serum dropper (collar, ribbed rubber bulb, glass pipette) and a lotion pump (ribbed collar, stem,
 * actuator head with its spout, dip tube).
 */
import { CircleGeometry, Color, CylinderGeometry, Group, LatheGeometry, MeshPhysicalMaterial, TorusGeometry, Vector2, type BufferGeometry, type Material } from 'three';
import { radiusAt } from '../../products/bottles';
import { mm } from '../../products/geom';
import { rng } from '../../lib/random';
import { revolve, profileBetween } from '../build';
import type { Bag } from '../models/common';
import { fillet, merge, resample, wire, wrapGrid } from './geometry';
import { corkMaterial, crystalMaterial, finishMaterial, foilMaterial, hardwareMaterial, porcelainMaterial, rubberMaterial, stoneMaterial, waxMaterial, woodMaterial } from './materials';

export type ClosureKind = 'capsule' | 'crown' | 'screw' | 'cork' | 'bartop' | 'mushroom' | 'swing' | 'dropper' | 'pump';

export interface ClosureInput {
  kind: ClosureKind;
  /** Outer glass profile [y, r] (pt), base to lip. */
  prof: [number, number][];
  /** Height of the lip (pt). */
  H: number;
  /** Inner radius of the neck at the lip (pt). */
  bore: number;
  color: string;
  finish: string;
  /** Bar-top head: oak, walnut, ebony, gold, silver, black, crystal, marble. */
  stopper: string;
  /** Wire cage, swing-top wire, plaque. */
  hardware: string;
  /** Dropper bulb colour. */
  bulb?: string;
  /** Sealing-wax colour over a natural cork, or null. */
  wax: string | null;
  /** Capsule length (pt). */
  capsuleLen: number;
  /** Champagne foil: lowest height at the back (pt). */
  foilFrom: number;
  /** Wine bottle: the cork sits nearly flush, the screw cap is a long sleeve. */
  wine: boolean;
  scale: number;
}

export interface ClosureModel {
  group: Group;
  /** Lowest height the closure covers on the outside (dew stops there). */
  low: number;
  /** How deep it reaches into the neck (the drink stays below). */
  insert: number;
}

const TAU = Math.PI * 2;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** UVs for cork on a revolve, in tiles of `tile` pt: around × up, planar on flat tops. */
const corkUV = (tile: number, flatFrom: number) => (f: number, _j: number, y: number, r: number): [number, number] => {
  if (y >= flatFrom) { const a = -Math.PI + TAU * f; return [(r * Math.sin(a)) / tile + 0.5, (r * Math.cos(a)) / tile + 0.5]; }
  return [(f * TAU * Math.max(r, mm(4))) / tile, y / tile];
};

export function buildClosure(bag: Bag, c: ClosureInput): ClosureModel {
  const group = new Group();
  const H = c.H;
  const lipR = radiusAt(c.prof, H - mm(3));
  const add = (g: BufferGeometry, m: Material, shadow = true) => bag.mesh(g, m, group, shadow);
  switch (c.kind) {
    case 'capsule': {
      const y0 = H - c.capsuleLen;
      const top = H - mm(1.4);
      const ribs = [H - mm(6.5), H - mm(9)];
      const rib = (y: number) => ribs.reduce((s, yr) => s + mm(0.32) * Math.exp(-(((y - yr) / mm(0.55)) ** 2)), 0);
      const pts: [number, number][] = [[y0, radiusAt(c.prof, y0) + mm(0.08)], [y0, radiusAt(c.prof, y0) + mm(0.45)]];
      for (const [y, r] of profileBetween((y) => radiusAt(c.prof, y) + mm(0.45) + rib(y), y0, top, Math.max(40, Math.round((top - y0) / mm(0.6))))) pts.push([y, r]);
      const rTop = radiusAt(c.prof, top) + mm(0.45);
      for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push([top + Math.sin(a) * mm(1.7), rTop - mm(1.7) * (1 - Math.cos(a))]); }
      pts.push([H + mm(0.25), rTop * 0.72], [H + mm(0.12), rTop * 0.45], [H + mm(0.2), 0]);
      // Fine vertical creases where the foil was spun and pressed onto the neck: strongest over
      // the lip, fading down the sleeve, none on the top disc. They break up the highlights.
      const N = pts.length - 1;
      const geo = wrapGrid(240, N, (a, v) => {
        const [y, r] = pts[Math.round(v * N)];
        if (y > top + mm(0.2) || v < 2 / N) return [y, r];
        const k = 0.35 + 0.65 * sm(top - mm(16), top - mm(2), y);
        const crease = 1 - Math.abs(Math.sin(a * 23 + 0.8 * Math.sin(a * 5 + 1.7))) ** 0.6;
        const fine = 0.5 + 0.5 * Math.sin(a * 61 + 2.3 * Math.sin(a * 3));
        return [y, r - mm(0.12) * k * (0.75 * crease + 0.25 * fine)];
      });
      add(geo, foilMaterial(c.color, c.finish));
      return { group, low: y0, insert: c.wine ? mm(46) : mm(20) };
    }
    case 'crown': {
      const rc = lipR + mm(1.35), top = H + mm(1.1), bottom = H - mm(5.4);
      const base = resample(fillet([[top + mm(0.3), 0], [top, rc, mm(1.6)], [bottom + mm(1.2), rc + mm(0.25)], [bottom, rc + mm(0.85)]], 8), mm(0.35));
      const N = base.length - 1;
      const geo = wrapGrid(21 * 10, N, (a, v) => {
        const [y, r] = base[Math.round(v * N)];
        // Crimps: rounded teeth with sharp folds, growing from the shoulder to the flared edge.
        const amp = mm(0.95) * sm(top - mm(0.6), bottom + mm(0.6), y);
        const tooth = Math.pow(Math.abs(Math.cos((21 * a) / 2)), 0.55);
        return [y, Math.max(0, r + amp * (tooth - 0.72))];
      });
      const m = finishMaterial(c.color, c.finish);
      if (c.finish === 'metallic') m.roughness = 0.24;
      add(geo, m);
      return { group, low: bottom, insert: 0 };
    }
    case 'screw': {
      if (c.wine) {
        // A long aluminium screw cap (Stelvin): a straight sleeve with a rolled bead and the
        // thread impressions under its head.
        let rs = 0;
        const len = Math.max(mm(44), Math.min(mm(60), c.capsuleLen));
        for (let y = H - len; y <= H; y += mm(1)) rs = Math.max(rs, radiusAt(c.prof, y));
        rs += mm(0.6);
        const bead = (y: number) => -mm(0.4) * Math.exp(-(((y - (H - mm(19))) / mm(0.55)) ** 2)) - mm(0.25) * Math.exp(-(((y - (H - mm(21.5))) / mm(0.35)) ** 2));
        const thread = (y: number) => (y > H - mm(15) && y < H - mm(4) ? mm(0.16) * Math.sin(((y - (H - mm(15))) / mm(3)) * TAU) : 0);
        const y0 = H - len;
        const pts: [number, number][] = [[y0, rs - mm(0.35)], [y0, rs]];
        for (const [y, r] of profileBetween((y) => rs + bead(y) + thread(y), y0, H, Math.round(len / mm(0.4)))) pts.push([y, r]);
        for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push([H + Math.sin(a) * mm(2), rs - mm(2) * (1 - Math.cos(a))]); }
        pts.push([H + mm(2), 0]);
        add(revolve(pts, 128), finishMaterial(c.color, c.finish));
        return { group, low: y0, insert: mm(6) };
      }
      // A knurled cap with a tamper-evident band below a hairline gap.
      const rs = lipR + mm(1.8), top = H + mm(2.2), y0 = H - mm(11.5);
      const capProf = resample(fillet([[y0, rs - mm(0.4)], [y0, rs, 0], [top, rs, mm(1.5)], [top + mm(0.15), 0]], 8), mm(0.4));
      const N = capProf.length - 1;
      const cap = wrapGrid(96 * 4, N, (a, v) => {
        const [y, r] = capProf[Math.round(v * N)];
        const knurl = y > y0 + mm(1) && y < top - mm(2) && r > rs - mm(0.5) ? mm(0.32) * (0.5 + 0.5 * Math.tanh(4 * Math.cos(96 * a))) : 0;
        return [y, r + knurl];
      });
      const m = finishMaterial(c.color, c.finish);
      add(cap, m);
      const bandProf: [number, number][] = [[y0 - mm(5), rs - mm(0.6)], [y0 - mm(5), rs - mm(0.1)], [y0 - mm(4.2), rs + mm(0.1)], [y0 - mm(1.2), rs + mm(0.1)], [y0 - mm(0.7), rs - mm(0.1)], [y0 - mm(0.7), rs - mm(0.6)]];
      add(revolve(bandProf, 96), m);
      return { group, low: y0 - mm(5), insert: 0 };
    }
    case 'cork': {
      const corkR = c.bore;
      const proud = c.wax ? mm(5) : c.wine ? mm(2.5) : mm(12);
      const insert = c.wine ? mm(44) : mm(28);
      const rTop = c.wine || c.wax ? corkR + mm(0.5) : corkR + mm(1.8);
      const yt = H + proud;
      const prof = fillet([[H - insert, 0], [H - insert, corkR - mm(1), 0], [H - insert + mm(1), corkR, 0], [H, corkR, 0], [H + mm(0.6), corkR + mm(0.5), 0], [yt, rTop, mm(1.4)], [yt, 0, 0]], 5);
      const geo = revolve(resample(prof, mm(1)), 64, corkUV(mm(18), yt - mm(0.01)));
      add(geo, corkMaterial(bag, 1, 1));
      let low = H;
      // The wax lies over the neck, bridges the rounded lip and slopes onto the cork.
      if (c.wax) low = sealingWax(bag, group, c, (y) => Math.max(y < H ? radiusAt(c.prof, y) : 0, y > H - mm(3) ? lipR - Math.max(0, y - H) * 0.9 : 0, y >= H ? rTop : 0), yt);
      return { group, low, insert };
    }
    case 'bartop': {
      const corkR = c.bore;
      const gap = mm(1.6);
      // The shank (cork) runs into the neck and shows a sliver between lip and head.
      const shank = fillet([[H - mm(24), 0], [H - mm(24), corkR - mm(1), 0], [H - mm(23), corkR, 0], [H + gap + mm(0.5), corkR + mm(0.3), 0], [H + gap + mm(0.5), 0, 0]]);
      add(revolve(shank, 48, corkUV(mm(18), H + gap + mm(0.4))), corkMaterial(bag, 1, 1));
      headOn(bag, group, c, lipR, H + gap);
      return { group, low: H, insert: mm(24) };
    }
    case 'mushroom': return champagne(bag, group, c, lipR);
    case 'swing': return swingTop(bag, group, c, lipR);
    case 'dropper': return dropper(bag, group, c, lipR);
    case 'pump': return pump(bag, group, c, lipR);
  }
}

/** The head of a bar-top stopper: turned wood, polished metal, cut crystal or stone. */
function headOn(bag: Bag, group: Group, c: ClosureInput, lipR: number, y0: number) {
  const hr = lipR + mm(4.6), hh = mm(15.5);
  const kind = c.stopper;
  if (kind === 'crystal') {
    // Cut crystal: an octagonal head with bevels top and bottom (flat facets).
    const p = [new Vector2(0.001, 0), new Vector2(hr * 0.72, 0), new Vector2(hr, mm(4)), new Vector2(hr, hh - mm(5)), new Vector2(hr * 0.66, hh), new Vector2(0.001, hh)];
    const g = new LatheGeometry(p, 8, Math.PI / 8).toNonIndexed();
    g.computeVertexNormals();
    g.translate(0, y0, 0);
    bag.mesh(g, crystalMaterial(c.scale, hh), group);
    return;
  }
  const wood = kind === 'oak' || kind === 'walnut' || kind === 'ebony';
  const groove = (y: number) => -mm(0.45) * Math.exp(-(((y - (y0 + mm(3.2))) / mm(0.45)) ** 2));
  const prof: [number, number][] = wood
    // Turned wood: a gently flared drum, a groove near the foot, an eased, slightly domed top.
    ? fillet([[y0, 0], [y0, hr - mm(1.4), 0], [y0 + mm(0.1), hr - mm(0.8), mm(0.8)], [y0 + hh - mm(1), hr, mm(2.6)], [y0 + hh + mm(0.6), hr * 0.55, mm(4)], [y0 + hh + mm(1.1), 0, 0]], 6)
    // Metal: a stepped foot, a straight drum and a crisp bevel onto a flat top.
    : fillet([[y0, 0], [y0, hr - mm(3.2), 0], [y0 + mm(2.6), hr - mm(3.2), mm(0.4)], [y0 + mm(2.6), hr, mm(0.4)], [y0 + hh - mm(2.2), hr, mm(0.3)], [y0 + hh, hr - mm(2.2), mm(0.3)], [y0 + hh, 0, 0]], 4);
  const pts = resample(prof, mm(0.5)).map(([y, r]): [number, number] => [y, wood && r > hr * 0.6 ? r + groove(y) : r]);
  let mat: MeshPhysicalMaterial;
  if (wood) mat = woodMaterial(bag, kind as 'oak', 1 / mm(34));
  else if (kind === 'marble' || kind === 'onyx') mat = stoneMaterial(bag, kind, 1 / mm(70));
  else mat = hardwareMaterial(kind === 'black' ? 'black' : kind === 'silver' ? 'silver' : 'gold', 0.16);
  bag.mesh(revolve(pts, 96), mat, group);
}

/** Sealing wax dipped over the cork and neck, with drips of different lengths. Returns its lowest point. */
function sealingWax(bag: Bag, group: Group, c: ClosureInput, core: (y: number) => number, topY: number): number {
  const r = rng(Math.round(c.H * 7) + 3);
  const drips: { a: number; w: number; len: number }[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) drips.push({ a: (i / n) * TAU + (r() - 0.5) * 0.7, w: 0.09 + r() * 0.1, len: mm(6) + Math.pow(r(), 1.4) * mm(30) });
  const dip = mm(22);
  /** How far the wax runs down at an angle, and how much of a drip is there (0 … 1). */
  const reach = (a: number) => {
    let L = dip + mm(2.5) * (Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 7 + 2) * 0.3), g = 0;
    for (const d of drips) {
      let da = Math.abs(a - d.a) % TAU; if (da > Math.PI) da = TAU - da;
      const k = Math.exp(-((da / d.w) ** 2));
      L = Math.max(L, dip - mm(1) + d.len * k);
      g = Math.max(g, k);
    }
    return { L, g };
  };
  const t = mm(1.5);
  const coreTop = core(topY);
  const sTop = 0.16;
  let low = c.H;
  const geo = wrapGrid(280, 110, (a, v) => {
    const { L, g } = reach(a);
    const yEnd = c.H - L;
    if (v <= sTop) {
      const k = v / sTop;
      const rr = (coreTop + t) * Math.sin((k * Math.PI) / 2);
      return [topY + t + mm(0.8) * Math.cos((k * Math.PI) / 2) - mm(0.6) * k * k, rr];
    }
    const k = (v - sTop) / (1 - sTop);
    if (k < 0.93) {
      const y = topY + t - mm(0.6) - (k / 0.93) * (topY + t - mm(0.6) - yEnd);
      // Below the dip only the drips run on: rounded rivulets, swelling into a bead at the end.
      const run = sm(c.H - dip + mm(3), c.H - dip - mm(3), y);
      const bead = Math.pow(k / 0.93, 8) * Math.min(1, (L - dip) / mm(6) + 0.3);
      const th = t * (1 + run * (0.9 * g - 0.25) + 1.1 * bead);
      low = Math.min(low, y);
      return [y, core(Math.min(y, topY - mm(0.5))) + th];
    }
    // Round off the edge back onto the glass.
    const e = (k - 0.93) / 0.07;
    const y = yEnd - t * 0.9 * Math.sin((e * Math.PI) / 2);
    low = Math.min(low, y);
    return [y, core(y) + t * 1.4 * Math.cos((e * Math.PI) / 2) + mm(0.05)];
  });
  bag.mesh(geo, waxMaterial(c.wax ?? '#7d1a22'), group);
  return low;
}

/** Champagne: a mushroom cork under a plaque and wire cage, the neck in a foil hood. */
function champagne(bag: Bag, group: Group, c: ClosureInput, lipR: number): ClosureModel {
  const H = c.H;
  const neck = (y: number) => radiusAt(c.prof, y);
  const cr = lipR - mm(0.3), ct = H + mm(19);
  // Cork: compressed into the neck, swelling into the mushroom above the lip.
  const cork = fillet([[H - mm(24), 0], [H - mm(24), c.bore - mm(1), 0], [H - mm(23), c.bore, 0], [H, c.bore, 0], [H + mm(3), cr - mm(0.5), mm(1.5)], [ct - mm(4), cr + mm(0.4), mm(2)], [ct, cr - mm(2.5), mm(2)], [ct + mm(0.2), 0, 0]], 6);
  const corkR = (y: number) => {
    for (let i = 0; i < cork.length - 1; i++) if (y >= cork[i][0] && y <= cork[i + 1][0] && cork[i + 1][0] > cork[i][0]) return cork[i][1] + ((cork[i + 1][1] - cork[i][1]) * (y - cork[i][0])) / (cork[i + 1][0] - cork[i][0]);
    return cr;
  };
  const add = (g: BufferGeometry, m: Material, shadow = true) => bag.mesh(g, m, group, shadow);
  add(revolve(resample(cork, mm(0.8)), 72, corkUV(mm(16), ct - mm(0.01))), corkMaterial(bag, 1, 1, true));
  const hw = hardwareMaterial(c.hardware);
  // Plaque (capsule de muselet): a shallow domed disc with a rolled rim.
  const pr = cr - mm(1.2);
  const plaque = fillet([[ct - mm(0.6), 0], [ct - mm(0.6), pr - mm(0.3), 0], [ct + mm(0.9), pr + mm(0.2), mm(0.6)], [ct + mm(1.6), pr - mm(1.2), mm(0.8)], [ct + mm(2.1), 0, 0]], 5);
  add(revolve(plaque, 72), hw);
  // Foil hood: from a V at the front down the neck, over the bague and the foot of the mushroom.
  const foilTop = H + mm(7.5);
  const cover = (y: number) => {
    if (y < H - mm(0.5)) return neck(y);
    // Over the lip the foil bridges from the glass onto the swelling cork.
    const k = sm(H - mm(0.5), H + mm(4), y);
    return Math.max(corkR(y), lipR * (1 - k) + corkR(y) * k);
  };
  const ft = mm(0.45);
  const foil = wrapGrid(200, 120, (a, v) => {
    const bottom = c.foilFrom - mm(9) * Math.pow(Math.max(0, Math.cos(a)), 10);
    const y = bottom + (foilTop - bottom) * v;
    // Pleats where the foil gathers on the narrowing neck; flatter over the bague.
    const gather = sm(c.foilFrom + mm(6), H - mm(14), y) * (1 - sm(H - mm(10), H - mm(8), y)) + sm(H + mm(1), foilTop, y) * 1.3;
    const pleat = gather * mm(0.3) * (0.55 * Math.sin(a * 9 + 1.3 * Math.sin(y * 0.05)) + 0.3 * Math.sin(a * 17 + 2 + y * 0.02) + 0.15 * Math.sin(a * 31 + y * 0.08));
    // The tear strip: a narrow raised band running up the front-left.
    let da = Math.abs(a - 5.5) % TAU; if (da > Math.PI) da = TAU - da;
    const strip = mm(0.16) * sm(0.05, 0.03, da) * (1 - sm(H - mm(12), H - mm(9), y));
    const edge = v > 0.995 ? -mm(0.3) : 0;
    return [y, cover(y) + ft + pleat + strip + edge];
  });
  add(foil, finishMaterial(c.color, c.finish === 'matte' ? 'matte' : c.finish === 'gloss' ? 'gloss' : 'metallic'));
  // Cage: four double legs from the plaque down to the ring under the bague, its twisted key at the front.
  let bagueLow = H - mm(8);
  for (let y = H - mm(2); y > H - mm(16); y -= mm(0.25)) { if (neck(y) < lipR - mm(0.7)) { bagueLow = y; break; } }
  const ringY = bagueLow - mm(1.2), ringR = neck(ringY) + ft + mm(0.6);
  const wr = mm(0.48);
  const parts: BufferGeometry[] = [];
  parts.push(new TorusGeometry(ringR, wr, 8, 96).rotateX(Math.PI / 2).translate(0, ringY, 0));
  for (let k = 0; k < 4; k++) {
    for (const s of [-1, 1]) {
      const a = Math.PI / 4 + (k * Math.PI) / 2 + s * 0.055;
      const at = (r: number, y: number, da = 0): [number, number, number] => [r * Math.sin(a + da), y, r * Math.cos(a + da)];
      const legs: [number, number, number][] = [
        at(pr * 0.8, ct + mm(2.1)), at(pr + mm(0.7), ct + mm(1.2)), at(corkR(ct - mm(3)) + mm(0.7), ct - mm(3)), at(corkR(H + mm(10)) + mm(0.8), H + mm(10)),
        at(cover(foilTop - mm(0.5)) + ft + mm(0.5), foilTop - mm(0.5)), at(lipR + ft + mm(0.5), H - mm(2.5)), at(ringR, ringY, -s * 0.04),
      ];
      parts.push(wire(legs, wr));
    }
  }
  // The key: twisted wire looped out at the front.
  parts.push(new TorusGeometry(mm(2.6), wr, 8, 24).rotateY(Math.PI / 2).translate(0, ringY - mm(2.6), ringR + mm(0.4)));
  parts.push(wire([[0, ringY, ringR], [mm(0.3), ringY - mm(0.8), ringR + mm(0.3)], [-mm(0.3), ringY - mm(1.6), ringR + mm(0.35)], [0, ringY - mm(2.2), ringR + mm(0.4)]], wr * 1.1));
  add(merge(parts), hw);
  return { group, low: c.foilFrom - mm(9), insert: mm(24) };
}

/** Swing top: porcelain stopper on a rubber seal, a wire bail over it and a lever on the neck. */
function swingTop(bag: Bag, group: Group, c: ClosureInput, lipR: number): ClosureModel {
  const H = c.H;
  const neck = (y: number) => radiusAt(c.prof, y);
  const porcelain = porcelainMaterial(c.color === '#2b2b2e' ? '#f4f1ea' : c.color);
  const pr = lipR + mm(0.6), y0 = H + mm(1.9);
  const plug = fillet([[H - mm(12), 0], [H - mm(12), c.bore - mm(1.2), 0], [H - mm(11), c.bore - mm(0.4), 0], [H + mm(1), c.bore - mm(0.4), 0], [H + mm(1), lipR - mm(2.6), 0], [y0, pr - mm(1), mm(0.8)], [y0 + mm(4.5), pr, mm(1.5)], [y0 + mm(10.5), pr * 0.55, mm(5)], [y0 + mm(11.5), 0, 0]], 6);
  bag.mesh(revolve(resample(plug, mm(0.5)), 72), porcelain, group);
  bag.mesh(new TorusGeometry(lipR - mm(1.6), mm(1.25), 12, 72).rotateX(Math.PI / 2).translate(0, H + mm(0.95), 0), rubberMaterial(), group);
  const hw = hardwareMaterial(c.hardware === 'gold' ? 'gold' : c.hardware === 'black' ? 'black' : 'silver', 0.24);
  const wr = mm(0.95);
  const yP = H - mm(13);
  const rP = neck(yP) + mm(1.6);
  const parts: BufferGeometry[] = [];
  // The ring round the neck with its pivots at the sides.
  parts.push(new TorusGeometry(neck(yP) + wr, wr, 8, 72).rotateX(Math.PI / 2).translate(0, yP, 0));
  const yH = yP - mm(24);
  const rH = neck(yH) + mm(2.8);
  for (const s of [-1, 1]) {
    // Lever arm: from the pivot down the side to the handle across the front.
    parts.push(wire([[s * rP, yP, 0], [s * (rP + mm(0.8)), yP - mm(8), mm(2)], [s * (neck(yH + mm(6)) + mm(2.6)), yH + mm(5), mm(6)], [s * rH * 0.72, yH, rH * 0.7]], wr));
    // Bail: from the lever's cam beside the pivot up over the stopper's side.
    parts.push(wire([[s * (rP + mm(1.2)), yP + mm(2.4), -mm(2.2)], [s * (lipR + mm(2.6)), H - mm(2), -mm(0.8)], [s * (pr + mm(1)), y0 + mm(3.5), 0], [s * (pr - mm(0.3)), y0 + mm(5.2), 0]], wr * 0.9));
  }
  parts.push(wire([[-rH * 0.72, yH, rH * 0.7], [0, yH - mm(0.6), rH + mm(0.4)], [rH * 0.72, yH, rH * 0.7]], wr));
  bag.mesh(merge(parts), hw, group);
  return { group, low: yH - mm(2), insert: mm(12) };
}

/** What a pipette or dip tube is seen as through the bottle: glossy and pale (the glass shader shows opaque things behind it). */
const insideMaterial = (color: string, roughness: number) => new MeshPhysicalMaterial({ color: new Color(color), metalness: 0, roughness, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });

/** How low a pipette or dip tube reaches: near the floor of the bottle. */
const reach = (H: number) => Math.max(mm(8), H * 0.1);

/**
 * A serum dropper: a metal collar over the neck, a rubber bulb (a flange, grip rings, a waist,
 * a domed top) and a glass pipette running down into the bottle to a tapered tip.
 */
function dropper(bag: Bag, group: Group, c: ClosureInput, lipR: number): ClosureModel {
  const H = c.H;
  const rs = lipR + mm(1.5), y0 = H - mm(10.5), top = H + mm(3);
  const rb = rs * 0.64;
  const collar = resample(fillet([[y0, rs - mm(0.4)], [y0, rs, 0], [top, rs, mm(0.9)], [top, rb + mm(0.7), mm(0.3)], [top - mm(0.8), rb + mm(0.7), 0], [top - mm(0.8), rb, 0]], 6), mm(0.3));
  // A hairline bead a third of the way up, where the collar's two parts meet.
  const bead = (y: number) => -mm(0.18) * Math.exp(-(((y - (y0 + (top - y0) * 0.32)) / mm(0.3)) ** 2));
  bag.mesh(revolve(collar.map(([y, r]): [number, number] => [y, r > rs - mm(0.05) ? r + bead(y) : r]), 128), finishMaterial(c.color, c.finish), group);
  const hb = Math.max(mm(16), rs * 2.1), yb = top - mm(0.8);
  const bulb: [number, number][] = [[yb, 0], [yb, rb]];
  const N = 72;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    let r = t < 0.62 ? rb * (1 - 0.12 * sm(0.02, 0.08, t) + 0.14 * sm(0.08, 0.45, t)) : rb * 1.02 * Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2));
    for (const tc of [0.12, 0.18, 0.24]) r += mm(0.22) * Math.exp(-(((t - tc) / 0.013) ** 2));
    bulb.push([yb + hb * t, r]);
  }
  bag.mesh(revolve(bulb, 96), rubberMaterial(c.bulb ?? '#1d1d1f'), group);
  const rp = Math.min(mm(3.3), c.bore * 0.55), bottom = reach(H);
  const pip: [number, number][] = [[bottom, 0], [bottom, mm(0.8)]];
  for (let i = 1; i <= 12; i++) { const t = i / 12; pip.push([bottom + mm(14) * t, mm(0.8) + (rp - mm(0.8)) * Math.pow(t, 0.7)]); }
  pip.push([yb, rp], [yb, 0]);
  bag.mesh(revolve(pip, 32), insideMaterial('#e3ebe8', 0.06), group, false);
  return { group, low: y0, insert: 0 };
}

/**
 * A lotion pump: a ribbed screw collar, the housing ring and stem, an actuator head with a
 * tapered spout pointing to the right (it dips a little) and a milky dip tube to the floor.
 */
function pump(bag: Bag, group: Group, c: ClosureInput, lipR: number): ClosureModel {
  const H = c.H;
  const rs = lipR + mm(1.7), y0 = H - mm(9.5), top = H + mm(1.6);
  const rh0 = Math.min(mm(5.4), rs * 0.5), stemR = mm(2.6);
  const capProf = resample(fillet([[y0, rs - mm(0.4)], [y0, rs, 0], [top, rs, mm(1)], [top, rh0, 0]], 8), mm(0.35));
  const N = capProf.length - 1;
  const ribs = Math.round((Math.PI * 2 * rs) / mm(1.3));
  const m = finishMaterial(c.color, c.finish);
  bag.mesh(wrapGrid(ribs * 4, N, (a, v) => {
    const [y, r] = capProf[Math.round(v * N)];
    const rib = y > y0 + mm(1) && y < top - mm(1.3) && r > rs - mm(0.5) ? mm(0.3) * Math.pow(0.5 + 0.5 * Math.cos(ribs * a), 2) : 0;
    return [y, r + rib];
  }), m, group);
  const yh = top + mm(8.5);
  const stem = fillet([[top - mm(0.1), rh0], [top + mm(2.4), rh0, mm(0.4)], [top + mm(2.4), stemR, 0], [yh + mm(0.5), stemR, 0], [yh + mm(0.5), 0, 0]], 4);
  bag.mesh(revolve(stem, 48), m, group);
  const rh = Math.max(mm(8), rs * 0.66), hh = mm(11.5);
  const head = resample(fillet([[yh, 0], [yh, rh - mm(1.2), 0], [yh + mm(1.2), rh, mm(1)], [yh + hh, rh, mm(2.4)], [yh + hh + mm(0.5), 0, 0]], 8), mm(0.4));
  bag.mesh(revolve(head, 96), m, group);
  const tilt = 0.1, len = rh + mm(17), ys = yh + hh * 0.6;
  const spout = new CylinderGeometry(mm(2.2), mm(3.1), len, 32, 1, false);
  spout.rotateZ(-Math.PI / 2 - tilt);
  spout.translate((Math.cos(tilt) * len) / 2, ys - (Math.sin(tilt) * len) / 2, 0);
  bag.mesh(spout, m, group);
  const hole = new CircleGeometry(mm(1.25), 24);
  hole.rotateY(Math.PI / 2);
  hole.rotateZ(-tilt);
  hole.translate(Math.cos(tilt) * len + mm(0.02), ys - Math.sin(tilt) * len, 0);
  bag.mesh(hole, new MeshPhysicalMaterial({ color: new Color('#0d0d0f'), roughness: 0.9 }), group, false);
  const bottom = reach(H), dipTop = H - mm(6);
  const dip = new CylinderGeometry(mm(1.9), mm(1.9), dipTop - bottom, 16, 1, false);
  dip.translate(0, (dipTop + bottom) / 2, 0);
  bag.mesh(dip, insideMaterial('#eef0ed', 0.4), group, false);
  return { group, low: y0, insert: 0 };
}
