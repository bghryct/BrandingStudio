/**
 * Keep a product's artwork where it was when an option resizes its surfaces (a 330 ml can made
 * 500 ml, a rectangular flacon made a faceted octagon, a label made narrower). Without this the
 * elements kept their old coordinates: a name laid out for a 38 mm label ran off a 26 mm facet.
 *
 * Each element keeps its place relative to its frame (its anchor panel, else the surface). Grounds
 * that cover the frame stretch to keep covering it, bands across it keep spanning it, and the rest
 * scale evenly by the smaller change so type and logos keep their proportions and a stack of
 * lines never runs together. Each element remembers the layout it had before the first refit, and
 * later refits work from it while the element is untouched: going back to a shape restores its
 * layout exactly, however many shapes were tried in between.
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

/** The sizes inside an element that do not live in its box (type, strokes, corners). */
function inner(el: Element): number[] {
  switch (el.type) {
    case 'text': {
      const st = el.style;
      return [st.fontSize, st.leading, st.paragraphSpacing, st.firstLineIndent, st.leftIndent ?? 0, st.rightIndent ?? 0, el.inset, el.columnGap];
    }
    case 'shape': return [el.strokeWidth, el.radius];
    case 'path': case 'rule': return [el.strokeWidth];
    default: return [];
  }
}

function setInner(el: Element, v: number[]): void {
  switch (el.type) {
    case 'text': {
      const st = el.style;
      [st.fontSize, st.leading, st.paragraphSpacing, st.firstLineIndent] = v;
      if (st.leftIndent !== undefined || v[4]) st.leftIndent = v[4];
      if (st.rightIndent !== undefined || v[5]) st.rightIndent = v[5];
      el.inset = v[6]; el.columnGap = v[7];
      break;
    }
    case 'shape': [el.strokeWidth, el.radius] = v; break;
    case 'path': case 'rule': el.strokeWidth = v[0]; break;
    default: break;
  }
}

const layout = (el: Element): number[] => [el.x, el.y, el.w, el.h, ...inner(el)];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1e-6 * Math.max(1, Math.abs(v)));

function refitElement(el: Element, from: Frame, to: Frame): void {
  // Work from the layout before earlier refits while the element is as the last refit left it.
  const memo = el.refit;
  let fw = from.w, fh = from.h, base = layout(el);
  if (memo && same(memo.out, base) && memo.base.length === base.length) { fw = memo.fw; fh = memo.fh; base = memo.base; }
  [el.x, el.y, el.w, el.h] = base;
  setInner(el, base.slice(4));
  const sx = to.w / fw, sy = to.h / fh;
  // Turned a quarter, the box's width runs along the frame's height.
  const quarter = Math.abs(((el.rotation % 180) + 180) % 180 - 90) < 1;
  const vw = Math.max(1e-3, quarter ? el.h : el.w), vh = Math.max(1e-3, quarter ? el.w : el.h);
  const wide = vw >= fw * 0.9, tall = vh >= fh * 0.9;
  // Even scale by the smaller change: places follow the frame on each axis, so a stack of type
  // grown with the width while its spacing shrank with the height ran together.
  const s = Math.min(sx, sy);
  const text = el.type === 'text';
  // A band across the frame keeps spanning it; its depth follows the frame (a colour band) or, for
  // type, the type.
  const kx = wide ? sx : tall && !text ? sx : s;
  const ky = tall ? sy : wide && !text ? sy : s;
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
  const w = el.w * (quarter ? ky : kx), h = el.h * (quarter ? kx : ky);
  el.x = to.x + cx * sx - w / 2;
  el.y = to.y + cy * sy - h / 2;
  el.w = w; el.h = h;
  // A ground stretched to cover keeps its pattern scale and strokes; everything else scales evenly.
  if (!(wide && tall)) setInner(el, base.slice(4).map((v) => v * s));
  el.refit = { fw, fh, base, out: layout(el) };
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
