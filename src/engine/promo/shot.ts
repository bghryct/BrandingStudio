/**
 * Placing a product shot (a transparent 3D still) into a promo design: onto the layout's product
 * stage when it has one (the stage's brand mark makes way), otherwise into the emptiest part of the
 * canvas, under the copy.
 */
import type { Element, SurfaceArt } from '../../model/types';
import type { DielineSurface } from '../../products/types';
import { makeImage } from '../../model/factory';

interface Box { x: number; y: number; w: number; h: number }

const area = (b: Box) => Math.max(0, b.w) * Math.max(0, b.h);
function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Where a product shot would go in a design (the stage, or the emptiest region). */
export function shotTarget(art: SurfaceArt, surface: DielineSurface): { box: Box; stage: Element | null } {
  const W = surface.w, H = surface.h;
  const canvas = { x: 0, y: 0, w: W, h: H };
  const zones: Box[] = surface.zones.filter((z) => z.kind === 'nonprint').map((z) => {
    const xs = z.poly.map((p) => p.x), ys = z.poly.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  });
  const stage = [...art.elements].reverse().find((e) => e.name === 'Product stage' && !e.hidden) ?? null;
  if (stage) {
    // The visible part of the stage, clear of the platform's interface.
    let b: Box = { x: Math.max(stage.x, 0), y: Math.max(stage.y, 0), w: 0, h: 0 };
    b.w = Math.min(stage.x + stage.w, W) - b.x;
    b.h = Math.min(stage.y + stage.h, H) - b.y;
    for (const z of zones) {
      if (overlap(b, z) <= 0) continue;
      // Trim the side the zone covers: zones are bands across the top or foot, columns down the
      // sides (a Facebook cover's edges, cropped on phones) and corners.
      const column = z.h >= H * 0.6 && z.w < W * 0.6;
      if (column) {
        if (z.x + z.w >= W - 0.5 && z.x > b.x) b.w = Math.min(b.w, z.x - b.x);
        else if (z.x <= 0.5 && z.x + z.w < b.x + b.w) { const d = z.x + z.w - b.x; if (d > 0) { b.x += d; b.w -= d; } }
      } else if (z.y + z.h >= H - 0.5 && z.y > b.y) b.h = Math.min(b.h, z.y - b.y);
      else if (z.y <= 0.5 && z.y + z.h < b.y + b.h) { const d = z.y + z.h - b.y; if (d > 0) { b.y += d; b.h -= d; } }
    }
    if (stage.type === 'shape' && stage.shape === 'arch') b.h = Math.min(b.h, stage.w * 1.25);
    const k = stage.type === 'shape' && stage.shape === 'ellipse' ? 0.9 : 0.86;
    b = { x: b.x + (b.w * (1 - k)) / 2, y: b.y + (b.h * (1 - k)) / 2, w: b.w * k, h: b.h * k };
    if (b.w > W * 0.08 && b.h > H * 0.08) return { box: b, stage };
  }
  // No stage: the region with the least copy on it.
  const copy = art.elements.filter((e) => !e.hidden && (e.type === 'text' || e.type === 'logo' || e.type === 'barcode' || e.type === 'nutrition'))
    .map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h }));
  const m = Math.min(W, H) * 0.06;
  const cands: Box[] = [
    { x: W / 2, y: m, w: W / 2 - m, h: H - 2 * m },
    { x: m, y: m, w: W / 2 - m, h: H - 2 * m },
    { x: m, y: H / 2, w: W - 2 * m, h: H / 2 - m },
    { x: m, y: m, w: W - 2 * m, h: H / 2 - m },
    { x: W * 0.2, y: H * 0.2, w: W * 0.6, h: H * 0.6 },
  ].map((c) => {
    // Shrink candidates away from the platform's interface.
    let b = c;
    for (const z of zones) if (overlap(b, z) > area(b) * 0.3) b = { ...b, h: Math.max(0, Math.min(b.h, z.y - b.y)) };
    return b;
  }).filter((b) => area(b) > 0);
  let best = cands[0] ?? canvas, score = Infinity;
  for (const c of cands) {
    const s = copy.reduce((t, b) => t + overlap(c, b), 0) / Math.max(1, area(c)) - area(c) / (W * H) * 0.05;
    if (s < score) { score = s; best = c; }
  }
  return { box: best, stage: null };
}

/**
 * The design with a product shot placed: on the stage (whose mark is removed) or in the emptiest
 * region, above the ground and decoration and under the copy.
 */
export function placeShot(art: SurfaceArt, surface: DielineSurface, asset: { id: string; width: number; height: number; name: string }): SurfaceArt {
  const { box, stage } = shotTarget(art, surface);
  const iw = Math.max(1, asset.width), ih = Math.max(1, asset.height);
  const k = Math.min(box.w / iw, box.h / ih);
  const w = iw * k, h = ih * k;
  // Centred; on a stage the product stands a little low, as if on it.
  const y = stage ? box.y + (box.h - h) * 0.62 : box.y + (box.h - h) / 2;
  const img = makeImage({ name: 'Product shot', assetId: asset.id, x: box.x + (box.w - w) / 2, y, w, h, fit: 'fill' });
  const elements = art.elements.filter((e) => !(stage && e.name === 'Stage mark'));
  let at: number;
  if (stage) {
    // Above the stage and the pattern laid over it.
    at = elements.indexOf(stage) + 1;
    while (elements[at] && elements[at].type === 'pattern') at++;
  }
  else {
    at = elements.findIndex((e) => e.type === 'text' || e.type === 'logo');
    if (at < 0) at = elements.length;
  }
  elements.splice(at, 0, img);
  return { ...art, elements };
}
