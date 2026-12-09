/**
 * Keep a product's artwork where it was when an option resizes its surfaces (a 330 ml can made
 * 500 ml, a rectangular flacon made a faceted octagon, a label made narrower). Without this the
 * elements kept their old coordinates: a name laid out for a 38 mm label ran off a 26 mm facet.
 *
 * Each element keeps its place relative to its frame (its anchor panel, else the surface). Grounds
 * that cover the frame stretch to keep covering it, bands across it keep spanning it, and the rest
 * scale evenly by the smaller change so type and logos keep their proportions.
 */
import type { Element, SurfaceArt } from './types';
import type { Dieline, DielineSurface } from '../products/types';

interface Frame { x: number; y: number; w: number; h: number }

const frameOf = (s: DielineSurface, anchor: string | null | undefined): Frame | null => {
  if (!anchor) return { x: 0, y: 0, w: s.w, h: s.h };
  const p = s.panels.find((q) => q.id === anchor);
  // Anchored coordinates are relative to the panel's origin.
  return p ? { x: 0, y: 0, w: p.w, h: p.h } : null;
};

/** Scale the sizes inside an element that do not live in its box (type, strokes, corners). */
function scaleInner(el: Element, s: number): void {
  switch (el.type) {
    case 'text': {
      const st = el.style;
      st.fontSize *= s; st.leading *= s; st.paragraphSpacing *= s; st.firstLineIndent *= s;
      if (st.leftIndent) st.leftIndent *= s;
      if (st.rightIndent) st.rightIndent *= s;
      el.inset *= s; el.columnGap *= s;
      break;
    }
    case 'shape': el.strokeWidth *= s; el.radius *= s; break;
    case 'path': el.strokeWidth *= s; break;
    case 'rule': el.strokeWidth *= s; break;
    default: break;
  }
}

function refitElement(el: Element, from: Frame, to: Frame): void {
  const sx = to.w / from.w, sy = to.h / from.h;
  // Turned a quarter, the box's width runs along the frame's height.
  const quarter = Math.abs(((el.rotation % 180) + 180) % 180 - 90) < 1;
  const vw = Math.max(1e-3, quarter ? el.h : el.w), vh = Math.max(1e-3, quarter ? el.w : el.h);
  const wide = vw >= from.w * 0.9, tall = vh >= from.h * 0.9;
  // Even scale: by the change along the axis the element mostly spans, so it reverses (a label
  // made narrower and wide again gets its type back), kept inside the frame if it was inside.
  let s = vw / from.w >= vh / from.h ? sx : sy;
  if (vw <= from.w + 0.5 && vh <= from.h + 0.5) s = Math.min(s, to.w / vw, to.h / vh);
  const text = el.type === 'text';
  // A band across the frame keeps spanning it; its depth follows the frame (a colour band) or, for
  // type, the type.
  const kx = wide ? sx : tall && !text ? sx : s;
  const ky = tall ? sy : wide && !text ? sy : s;
  const cx = el.x + el.w / 2 - from.x, cy = el.y + el.h / 2 - from.y;
  const w = el.w * (quarter ? ky : kx), h = el.h * (quarter ? kx : ky);
  el.x = to.x + cx * sx - w / 2;
  el.y = to.y + cy * sy - h / 2;
  el.w = w; el.h = h;
  // A ground stretched to cover keeps its pattern scale and strokes; everything else scales evenly.
  if (!(wide && tall)) scaleInner(el, s);
}

/** Refit `art` (by surface id) from the `before` dieline to the `after` one, in place. */
export function refitArt(art: Record<string, SurfaceArt>, before: Dieline, after: Dieline): void {
  for (const next of after.surfaces) {
    const prev = before.surfaces.find((s) => s.id === next.id);
    const a = art[next.id];
    if (!prev || !a || !a.elements.length) continue;
    const resized = Math.abs(prev.w - next.w) > 0.5 || Math.abs(prev.h - next.h) > 0.5
      || next.panels.some((p) => { const q = prev.panels.find((x) => x.id === p.id); return !!q && (Math.abs(q.w - p.w) > 0.5 || Math.abs(q.h - p.h) > 0.5); });
    if (!resized) continue;
    for (const el of a.elements) {
      const from = frameOf(prev, el.anchor), to = frameOf(next, el.anchor);
      if (!from || !to || from.w <= 0 || from.h <= 0) continue;
      if (Math.abs(from.w - to.w) < 0.5 && Math.abs(from.h - to.h) < 0.5) continue;
      refitElement(el, from, to);
    }
  }
}
