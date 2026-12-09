/**
 * The mood board: the brand's atmosphere on one collage. The client's reference images (added in
 * Board › Mood board) take the picture tiles; without them, 3D shots of the range, the flat artwork
 * and a supergraphic of the mark stand in. Around them: the colour story in its proportions, the
 * brand pattern and a texture, a soft colour field, the headline type, the tone words, the claim
 * and the icons. Display-list primitives, so it shows on screen and exports as SVG or PNG.
 */
import type { Element, Product, Project } from '../model/types';
import type { Prim } from './primitives';
import { multiply, rectPath, scale, translate } from './primitives';
import { anchorOffsetOf, compileElementLocal, compileSurface, elementMatrix, type CompileContext } from './compile';
import { makeGradient, makeLogo, makePattern, makeText, textStyle } from '../model/factory';
import { dielineOf, surfaceOf } from '../products';
import { luminance, mix } from '../lib/color';
import { brandColors, onColor } from '../engine/generators/logo';
import { brandCopy } from '../model/brands';
import { resolveBook } from './book/settings';
import { characterIcons, iconPrims, iconStyle } from '../engine/icons';
import { boardProducts } from './board';
import { MOCKUP_SIZE } from './book/mockups';

export const MOOD = { w: 1600, h: 1000 };

const M = 40, G = 14, COLS = 6, ROWS = 4;
const CW = (MOOD.w - 2 * M - (COLS - 1) * G) / COLS;
const RH = (MOOD.h - 2 * M - (ROWS - 1) * G) / ROWS;

interface Box { x: number; y: number; w: number; h: number }
const cell = (c: number, r: number, cs = 1, rs = 1): Box => ({ x: M + c * (CW + G), y: M + r * (RH + G), w: cs * CW + (cs - 1) * G, h: rs * RH + (rs - 1) * G });

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** The reference images of the mood board that are still in the project. */
/**
 * The front of a product's first surface, for a close-up: the product with only the artwork that
 * reaches the front panel (a can's side copy and barcode left out), and the box round the front's
 * type and logo. Without a front panel, the whole surface.
 */
function frontOf(p: Product, sid: string): { product: Product; box: { x: number; y: number; w: number; h: number } } {
  const sf = surfaceOf(p, sid)!;
  const art = p.surfaces[sid];
  const face = sf.panels.find((x) => x.role === 'face');
  const area = face ?? { x: 0, y: 0, w: sf.w, h: sf.h };
  if (!art || !face) return { product: p, box: area };
  // On the surface (an item anchored to a panel is placed from that panel's corner).
  const at = (e: Element) => { const o = anchorOffsetOf(e, sf); return { x: e.x + o.x, y: e.y + o.y, w: e.w, h: e.h }; };
  const touches = (e: Element) => { const r = at(e); return r.x < area.x + area.w && r.x + r.w > area.x && r.y < area.y + area.h && r.y + r.h > area.y; };
  const elements = art.elements.filter((e) => !e.hidden && touches(e));
  const inside = (e: Element) => { const r = at(e), cx = r.x + r.w / 2, cy = r.y + r.h / 2; return cx > area.x && cx < area.x + area.w && cy > area.y && cy < area.y + area.h; };
  const content = elements.filter((e) => (e.type === 'text' || e.type === 'logo') && inside(e) && e.w * e.h < 0.6 * area.w * area.h).map(at);
  if (!content.length) return { product: { ...p, surfaces: { ...p.surfaces, [sid]: { ...art, elements } } }, box: area };
  const x0 = Math.min(...content.map((e) => e.x)), y0 = Math.min(...content.map((e) => e.y));
  const x1 = Math.max(...content.map((e) => e.x + e.w)), y1 = Math.max(...content.map((e) => e.y + e.h));
  return { product: { ...p, surfaces: { ...p.surfaces, [sid]: { ...art, elements } } }, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

export function moodImages(project: Project): string[] {
  return (project.book?.mood?.images ?? []).filter((id) => project.assets[id]?.kind === 'image');
}

/** `mockups`: 3D stills by product id, used for the picture tiles the client's images don't fill. */
export function moodPrims(project: Project, o: { mockups?: Record<string, string> } = {}): Prim[] {
  const k = project.brand;
  const c = brandColors(k);
  const ctx: CompileContext = { project, product: null, surface: null };
  const out: Prim[] = [];
  const paper = luminance(c.background) > 0.7 ? c.background : '#f6f3ee';
  const ink = luminance(c.neutral) < 0.12 ? c.neutral : '#17161b';
  const place = (to: Prim[], el: Element) => { to.push({ t: 'group', matrix: elementMatrix(el), opacity: el.opacity, children: compileElementLocal(el, ctx) }); };
  const text = (to: Prim[], t: string, b: Box, st: Parameters<typeof textStyle>[0], fit = false) =>
    place(to, makeText({ text: t, x: b.x, y: b.y, w: b.w, h: b.h, autoFit: fit, style: textStyle({ hyphenate: false, ...st }) }));
  /** A tile: rounded and clipped; returns the list to draw into. */
  const tile = (b: Box, fill: string): Prim[] => {
    const children: Prim[] = [{ t: 'path', d: rectPath(b.x, b.y, b.w, b.h), fill }];
    out.push({ t: 'group', clip: rectPath(b.x, b.y, b.w, b.h, 8), children });
    return children;
  };
  const cover = (to: Prim[], href: string, iw: number, ih: number, b: Box, assetId?: string) => {
    const s = Math.max(b.w / iw, b.h / ih);
    const w = iw * s, h = ih * s;
    to.push({ t: 'image', href, x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h, clip: { ...b }, assetId });
  };
  const label = (to: Prim[], t: string, b: Box, color: string) =>
    text(to, t, { x: b.x + 16, y: b.y + b.h - 30, w: b.w - 32, h: 16 }, { fontFamily: k.fonts.body, fontSize: 9, leading: 11, weight: 700, tracking: 160, textTransform: 'uppercase', color });

  out.push({ t: 'path', d: rectPath(0, 0, MOOD.w, MOOD.h), fill: mix(paper, ink, 0.05) });

  // The pictures: the client's references first, then 3D shots, then the flat artwork.
  const refs = moodImages(project).map((id) => project.assets[id]);
  const range = boardProducts(project);
  const shots = range.filter((p) => o.mockups?.[p.id]).map((p) => o.mockups![p.id]);
  type Pic = { kind: 'ref'; i: number } | { kind: 'shot'; href: string } | { kind: 'art'; i: number } | { kind: 'mark' };
  const pics: Pic[] = [
    ...refs.map((_, i) => ({ kind: 'ref', i }) as Pic),
    ...shots.map((href) => ({ kind: 'shot', href }) as Pic),
  ];
  const printed = range.filter((p) => dielineOf(p).surfaces.length);
  const picture = (b: Box, pic: Pic | undefined) => {
    if (!pic || pic.kind === 'mark') {
      // A supergraphic: the mark, cropped large, on the brand colour.
      const to = tile(b, c.primary);
      const s = Math.max(b.w, b.h) * 1.15;
      place(to, makeLogo({ variant: 'mark', x: b.x + b.w - s * 0.7, y: b.y + b.h - s * 0.72, w: s, h: s, color: mix(c.primary, onColor(c.primary), 0.16), color2: mix(c.primary, onColor(c.primary), 0.16) }));
      return;
    }
    if (pic.kind === 'ref') {
      const a = refs[pic.i];
      cover(tile(b, mix(paper, ink, 0.1)), a.src, a.width, a.height, b, a.id);
      return;
    }
    if (pic.kind === 'shot') {
      cover(tile(b, mix(paper, ink, 0.1)), pic.href, MOCKUP_SIZE.w, MOCKUP_SIZE.h, b);
      return;
    }
    // A close-up of the artwork: the front framed on its type and logo, with nothing from the
    // other panels at its edges.
    const p = printed[pic.i % printed.length];
    const s0 = dielineOf(p).surfaces[0];
    const sf = surfaceOf(p, s0.id)!;
    const art = p.surfaces[s0.id];
    // The tile is the artwork's own ground (its colour, else its stock), so where a wide label is
    // shown whole the margin round it reads as more of the same.
    const clear = !sf.substrate || /^#0{6}00$/i.test(sf.substrate) || sf.substrate === 'transparent';
    const to = tile(b, art?.background ?? (clear ? sf.clearOn : sf.substrate) ?? mix(paper, ink, 0.07));
    const f = frontOf(p, s0.id);
    const sc = Math.min(b.w / (f.box.w * 1.12), b.h / (f.box.h * 1.12));
    // Centred on the front's content, never past the artwork's edge; centred whole if it is smaller.
    const at = (lo: number, size: number, span: number, mid: number) =>
      size * sc <= span ? lo + (span - size * sc) / 2 : Math.min(lo, Math.max(lo + span - size * sc, lo + span / 2 - mid * sc));
    const tx = at(b.x, sf.w, b.w, f.box.x + f.box.w / 2), ty = at(b.y, sf.h, b.h, f.box.y + f.box.h / 2);
    to.push({ t: 'group', matrix: multiply(translate(tx, ty), scale(sc)), children: compileSurface(project, f.product, s0.id, { substrate: true }) });
  };

  const book = resolveBook(project);
  const copy = brandCopy(k);
  const tone = book.tone.filter((t) => t.trim()).slice(0, 4);

  // The hero is a picture or the mark as a supergraphic; the smaller tiles fall back on close-ups of the artwork.
  const art = (i: number): Pic => (printed.length ? { kind: 'art', i } : { kind: 'mark' });

  // 1. The hero picture.
  picture(cell(0, 0, 2, 3), pics[0] ?? { kind: 'mark' });

  // 2. The tone words, large, on paper.
  {
    const b = cell(2, 0, 2, 1);
    const to = tile(b, paper);
    text(to, `${k.name} · mood`, { x: b.x + 18, y: b.y + 16, w: b.w - 36, h: 14 }, { fontFamily: k.fonts.body, fontSize: 9, leading: 11, weight: 700, tracking: 160, textTransform: 'uppercase', color: mix(ink, paper, 0.4) });
    text(to, (tone.length ? tone : ['Bold', 'Warm', 'Clear']).join('\n'), { x: b.x + 18, y: b.y + 40, w: b.w - 36, h: b.h - 56 },
      { fontFamily: k.fonts.headline, fontSize: 40, leading: 40, weight: Math.max(500, k.logo.weight), color: contrast(c.primary, paper) >= 3 ? c.primary : ink, tracking: -10 }, true);
  }

  // 3. The colour story, in its proportions.
  {
    const b = cell(4, 0, 2, 1);
    const to = tile(b, paper);
    const sw = k.palette.length ? k.palette : [{ hex: c.primary, name: 'Primary', role: 'primary' as const }];
    const weight = (role?: string) => (role === 'primary' ? 4 : role === 'secondary' ? 2.4 : role === 'accent' ? 1.6 : role === 'background' ? 1.8 : 1.2);
    const total = sw.reduce((a, s) => a + weight(s.role), 0);
    let x = b.x;
    for (const s of sw) {
      const w = (b.w * weight(s.role)) / total;
      to.push({ t: 'path', d: rectPath(x, b.y, w + 0.5, b.h), fill: s.hex });
      text(to, s.name, { x: x + 10, y: b.y + b.h - 26, w: Math.max(10, w - 16), h: 14 }, { fontFamily: k.fonts.body, fontSize: 8.5, leading: 10, weight: 600, color: onColor(s.hex) }, true);
      x += w;
    }
  }

  // 4. The brand pattern, tall.
  {
    const b = cell(2, 1, 1, 2);
    const to = tile(b, c.primary);
    const accentOn = [c.accent, c.secondary, c.background].find((x) => contrast(x, c.primary) >= 1.6) ?? onColor(c.primary);
    place(to, makePattern({ kind: 'mark-repeat', x: b.x, y: b.y, w: b.w, h: b.h, scale: 46, density: 0.5, color: mix(onColor(c.primary), c.primary, 0.1), color2: accentOn, background: null, seed: 3 }));
  }

  // 5. The second picture.
  picture(cell(3, 1, 2, 2), pics[1] ?? art(0));

  // 6. A soft colour field.
  {
    const b = cell(5, 1);
    const to = tile(b, c.background);
    place(to, makeGradient({
      x: b.x, y: b.y, w: b.w, h: b.h, base: mix(c.background, c.primary, 0.25), softness: 0.8, grain: 0.18,
      points: [
        { x: 0.2, y: 0.25, color: c.primary, radius: 0.65 },
        { x: 0.85, y: 0.5, color: c.accent, radius: 0.55 },
        { x: 0.45, y: 0.95, color: c.secondary, radius: 0.5 },
      ],
    }));
  }

  // 7. The headline type.
  {
    const b = cell(5, 2);
    const ground = c.neutral && luminance(c.neutral) < 0.2 ? c.neutral : '#17161b';
    const to = tile(b, ground);
    const hi = [c.accent, c.primary, c.secondary].find((x) => contrast(x, ground) >= 3) ?? '#ffffff';
    text(to, 'Aa', { x: b.x + 16, y: b.y + 12, w: b.w - 32, h: b.h * 0.62 }, { fontFamily: k.fonts.headline, fontSize: 120, leading: 120, weight: Math.max(500, k.logo.weight), color: hi }, true);
    label(to, 'Headline type', b, mix('#ffffff', ground, 0.35));
  }

  // 8. The claim, as a pull quote.
  {
    const b = cell(0, 3, 2, 1);
    const ground = contrast(c.accent, c.primary) >= 1.4 ? c.accent : c.secondary;
    const to = tile(b, ground);
    const words = (copy.claim || k.tagline || k.name).trim();
    // A wide inset: the opening quote hangs into the margin.
    text(to, `“${words}”`, { x: b.x + 40, y: b.y + 22, w: b.w - 64, h: b.h - 60 }, { fontFamily: k.fonts.headline, fontSize: 34, leading: 36, weight: Math.max(500, k.logo.weight), color: onColor(ground), tracking: -10 }, true);
    label(to, 'In our words', b, mix(onColor(ground), ground, 0.35));
  }

  // 9. The icons.
  {
    const b = cell(2, 3, 2, 1);
    const to = tile(b, paper);
    // The brand's own icons first: a mood board shows what it is, not delivery and returns.
    const set = characterIcons(project).slice(0, 10);
    const st = iconStyle(k, paper);
    const per = 5, rows = Math.ceil(set.length / per);
    const s = Math.min(34, (b.h - 70) / Math.max(1, rows) - 8);
    const step = (b.w - 40) / per;
    set.forEach((d, i) => {
      const x = b.x + 20 + (i % per) * step + (step - s) / 2;
      const y = b.y + 24 + Math.floor(i / per) * (s + 22);
      to.push(...iconPrims(d, st, x, y, s));
    });
    label(to, 'Icons', b, mix(ink, paper, 0.45));
  }

  // 10. The third picture.
  picture(cell(4, 3), pics[2] ?? art(1));

  // 11. A texture in the palette.
  {
    const b = cell(5, 3);
    const to = tile(b, c.background);
    place(to, makePattern({ kind: 'terrazzo', x: b.x, y: b.y, w: b.w, h: b.h, scale: 40, density: 0.5, color: c.primary, color2: c.accent, background: mix(c.background, c.secondary, 0.12), seed: 7 }));
  }

  return out;
}
