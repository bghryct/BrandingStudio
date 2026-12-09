/**
 * The brand board: one composition with the logo, palette (HEX / CMYK / spot), typefaces and
 * every product, as flat artwork or as 3D mockups. Built as display-list primitives, so the same
 * board shows on screen and exports as SVG or PNG.
 */
import type { Project, Element } from '../model/types';
import type { Prim } from './primitives';
import { rectPath, translate, multiply, scale } from './primitives';
import { compileElementLocal, compileSurface, elementMatrix, type CompileContext } from './compile';
import { makeLogo, makeText, textStyle } from '../model/factory';
import { dielineOf, getTemplate, surfaceOf } from '../products';
import { luminance, rgbToCmyk } from '../lib/color';
import { getFamily } from '../engine/fonts';
import { MOCKUP_SIZE } from './book/mockups';
import { shownAs } from '../engine/flavours';
import { brandCopy } from '../model/brands';

export const BOARD = { w: 1600, h: 1000 };

const ink = (bg: string) => (luminance(bg) > 0.45 ? '#16151a' : '#ffffff');

/** The products the board shows in its range (the first eight). */
export const boardProducts = (project: Project) => project.products.slice(0, 8);

/** `mockups`: 3D stills by product id (1200 × 900), shown in place of the flat artwork. */
export function boardPrims(project: Project, o: { mockups?: Record<string, string> } = {}): Prim[] {
  const k = project.brand;
  const ctx: CompileContext = { project, product: null, surface: null };
  const out: Prim[] = [];
  const role = (r: string, d: string) => k.palette.find((s) => s.role === r)?.hex ?? d;
  const primary = role('primary', '#16151a'), bgc = role('background', '#ffffff');
  const place = (el: Element) => { out.push({ t: 'group', matrix: elementMatrix(el), opacity: el.opacity, children: compileElementLocal(el, ctx) }); };
  const text = (t: string, x: number, y: number, w: number, h: number, st: Parameters<typeof textStyle>[0], fit = false) => place(makeText({ text: t, x, y, w, h, autoFit: fit, style: textStyle({ hyphenate: false, ...st }) }));

  out.push({ t: 'path', d: rectPath(0, 0, BOARD.w, BOARD.h), fill: '#f4f2ee' });
  // Brand panel.
  out.push({ t: 'path', d: rectPath(0, 0, 520, BOARD.h), fill: primary });
  const on = ink(primary);
  place(makeLogo({ variant: 'stacked', x: 90, y: 230, w: 340, h: 300, color: on, color2: role('accent', '#e8483b') }));
  text(k.tagline, 60, 580, 400, 40, { fontFamily: k.fonts.body, fontSize: 15, leading: 18, weight: 600, tracking: 200, textTransform: 'uppercase', align: 'center', color: on });
  text('Brand board', 60, 930, 400, 20, { fontFamily: k.fonts.body, fontSize: 10, leading: 12, tracking: 120, textTransform: 'uppercase', align: 'center', color: on });

  // Palette.
  const x0 = 580, pw = (BOARD.w - x0 - 60) / Math.max(1, k.palette.length);
  text('Colour', x0, 50, 300, 20, { fontFamily: k.fonts.body, fontSize: 11, leading: 13, weight: 700, tracking: 160, textTransform: 'uppercase', color: '#16151a' });
  k.palette.forEach((s, i) => {
    const x = x0 + i * pw;
    out.push({ t: 'path', d: rectPath(x, 80, pw - 12, 150, 6), fill: s.hex, stroke: luminance(s.hex) > 0.85 ? '#d8d4cc' : null, strokeWidth: 1 });
    const c = s.cmyk ?? rgbToCmyk(s.hex);
    const lab = ink(s.hex);
    text(s.name, x + 12, 92, pw - 36, 20, { fontFamily: k.fonts.body, fontSize: 12, leading: 14, weight: 700, color: lab });
    text(`${s.hex.toUpperCase()}\nC${Math.round(c.c)} M${Math.round(c.m)} Y${Math.round(c.y)} K${Math.round(c.k)}${s.spot ? `\n${s.spot}` : ''}`, x + 12, 170, pw - 36, 54, { fontFamily: 'ibm-plex-mono', fontSize: 8.5, leading: 11, color: lab });
  });

  // Type.
  text('Typography', x0, 270, 300, 20, { fontFamily: k.fonts.body, fontSize: 11, leading: 13, weight: 700, tracking: 160, textTransform: 'uppercase', color: '#16151a' });
  // Each face in its column: the headline, the body and, when it is a third face, the accent.
  const faces: { id: string; use: string; weight: number; color: string }[] = [
    { id: k.fonts.headline, use: 'Headlines & logo', weight: Math.max(600, k.logo.weight), color: primary },
    { id: k.fonts.body, use: 'Body, legal & small print', weight: 400, color: '#16151a' },
  ];
  if (k.fonts.accent !== k.fonts.headline && k.fonts.accent !== k.fonts.body) faces.push({ id: k.fonts.accent, use: 'Accents & details', weight: 400, color: '#16151a' });
  const colW = (BOARD.w - x0 - 60) / faces.length, aw = Math.min(190, colW * 0.44);
  faces.forEach((f, i) => {
    const x = x0 + i * colW;
    text('Aa', x, 300, aw, 120, { fontFamily: f.id, fontSize: 110, leading: 112, weight: f.weight, color: f.color }, true);
    text(`${getFamily(f.id).name}\n${f.use}`, x + aw + 14, 330, colW - aw - 30, 60, { fontFamily: k.fonts.body, fontSize: 12, leading: 16, color: '#16151a' });
  });
  text('ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 &!?', x0 + aw + 14, 400, BOARD.w - x0 - aw - 74, 40, { fontFamily: k.fonts.headline, fontSize: 13, leading: 18, color: '#3a3940' });

  // Products.
  text('Range', x0, 470, 300, 20, { fontFamily: k.fonts.body, fontSize: 11, leading: 13, weight: 700, tracking: 160, textTransform: 'uppercase', color: '#16151a' });
  const products = boardProducts(project);
  // Each product by the name on its pack ("West Coast IPA"), as the client will know it.
  const named = shownAs(products, brandCopy(project.brand));
  const cols = 4, gap = 16;
  const cw = (BOARD.w - x0 - 60 - gap * (cols - 1)) / cols, ch = 220;
  products.forEach((p, i) => {
    const cx = x0 + (i % cols) * (cw + gap), cy = 500 + Math.floor(i / cols) * (ch + gap);
    out.push({ t: 'path', d: rectPath(cx, cy, cw, ch, 6), fill: '#e7e4de' });
    const shot = o.mockups?.[p.id];
    const s = dielineOf(p).surfaces[0];
    if (shot) {
      // The still fills the tile above the caption, cropped to it.
      const tw = cw, th = ch - 46;
      const k2 = Math.max(tw / MOCKUP_SIZE.w, th / MOCKUP_SIZE.h);
      const dw = MOCKUP_SIZE.w * k2, dh = MOCKUP_SIZE.h * k2;
      out.push({ t: 'group', clip: rectPath(cx, cy, cw, ch, 6), children: [{ t: 'image', href: shot, x: cx + (tw - dw) / 2, y: cy + (th - dh) / 2, w: dw, h: dh, clip: { x: cx, y: cy, w: tw, h: th } }] });
    } else if (s) {
      const sf = surfaceOf(p, s.id)!;
      const b = sf.bleed;
      const bw = sf.w + 2 * b, bh = sf.h + 2 * b;
      const sc = Math.min((cw - 28) / bw, (ch - 58) / bh);
      const ox = cx + (cw - bw * sc) / 2 + b * sc, oy = cy + 12 + ((ch - 58) - bh * sc) / 2 + b * sc;
      out.push({ t: 'group', matrix: multiply(translate(ox, oy), scale(sc)), children: compileSurface(project, p, s.id, { substrate: true }) });
    }
    text(named.get(p.id)?.title ?? p.name, cx + 12, cy + ch - 40, cw - 24, 16, { fontFamily: k.fonts.body, fontSize: 11, leading: 13, weight: 700, color: '#16151a' });
    text(getTemplate(p.template).name, cx + 12, cy + ch - 23, cw - 24, 14, { fontFamily: k.fonts.body, fontSize: 9, leading: 11, color: '#6b6870' });
  });
  void bgc;
  return out;
}
