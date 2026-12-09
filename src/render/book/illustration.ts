/**
 * Brand book: illustration direction. The style (read from the tone, or chosen), drawn as a scene
 * of the brand's own motifs, then its line, colour, shape and texture, each with a diagram, and
 * what to do and avoid beside the same drawing done well and badly. A second page shows the motif
 * library, the three sizes an illustration comes in (hero, spot, icon) and a post that uses it.
 */
import type { Prim } from '../primitives';
import { circlePath, rectPath } from '../primitives';
import { luminance, mix } from '../../lib/color';
import { onColor } from '../../engine/generators/logo';
import { grainRaster } from '../../engine/generators/sato';
import { illustrationDirection, illustrationScene, illustrationSpot, MOTIF_NAMES, type IllustrationDirection } from '../../engine/illustration';
import { brandIconSet, iconPrims, iconStyle } from '../../engine/icons';
import { brandCopy } from '../../model/brands';
import { type Book, type Box, type Draft, Page, CT, col, contentBottom, contrast, header, styles, textWidth } from './kit';

function caption(pg: Page, x: number, y: number, w: number, title: string, text: string, h = 60) {
  const st = styles(pg.b, pg.sc);
  pg.text(title, x, y, w, st.label, { fit: true });
  pg.text(text, x, y + 13, w, st.small, { h });
}

/** A rounded tile with art clipped into it. */
function tile(pg: Page, box: Box, fill: string, r = 6): Prim[] {
  pg.rect(box.x, box.y, box.w, box.h, fill, { r });
  const kids = pg.clipped(box, r);
  // A hairline edge, over the art, when the tile is the page's own colour.
  if (contrast(fill, pg.sc.ground) < 1.06) pg.rect(box.x, box.y, box.w, box.h, null, { r, stroke: pg.sc.faint, sw: 0.5 });
  return kids;
}

export function illustrationPages(b: Book, no: string): Draft[] {
  const d = illustrationDirection(b.project);
  return [directionPage(b, no, d), motifPage(b, no, d)];
}

/* -------------------------------------------------------------------------- */
/* Page 1: the direction                                                       */
/* -------------------------------------------------------------------------- */

function directionPage(b: Book, no: string, d: IllustrationDirection): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  header(pg, no, 'Illustration', 'Illustration direction', d.summary);
  const bottom = contentBottom(b);

  // The scene, and the style beside it.
  // The page is landscape: about 400 units from the header to the footer.
  const avail = bottom - CT;
  const heroH = Math.round(avail * 0.37);
  const L = col(b, 0, 8), R = col(b, 8, 4);
  const hero: Box = { x: L.x, y: CT, w: L.w, h: heroH };
  tile(pg, hero, d.pal.ground).push(...illustrationScene(d, hero, { seed: 11 }));
  pg.text('STYLE', R.x, CT + 2, R.w, st.eyebrow, { fit: true });
  pg.text(d.name, R.x, CT + 18, R.w, { ...st.sub, size: 17, leading: 20 }, { h: 44 });
  const nameH = pg.measure(d.name, R.w, { ...st.sub, size: 17, leading: 20 });
  let y = CT + 18 + nameH + 10;
  y += pg.text(d.styleText, R.x, y, R.w, st.body, { h: heroH * 0.52 }).bottom + 12;
  let px = R.x;
  for (const w of d.words) {
    const wd = textWidth({ font: b.font.body, size: 6, weight: 700, color: sc.ink, tracking: 60, caps: true }, w) + 11;
    if (px + wd > R.x + R.w) { px = R.x; y += 15; }
    pg.pill(w, px, y, { stroke: mix(sc.ink, sc.ground, 0.7), color: sc.ink });
    px += wd + 5;
  }
  pg.text(d.chosen ? 'Chosen for the brand.' : 'Read from the tone of voice; choose another style in the book’s settings.', R.x, CT + heroH - 18, R.w, { ...st.small, size: 6.4 }, { h: 20 });

  // Line, colour, shape and texture.
  const tY = CT + heroH + 14;
  const tileH = Math.round(avail * 0.18);
  const capY = tY + tileH + 9, capH = 50;
  const cell = (i: number): Box => { const c = col(b, i * 3, 3); return { x: c.x, y: tY, w: c.w, h: tileH }; };

  // Line: the leaf drawn in the style, magnified, with its weight.
  {
    const c = cell(0);
    const kids = tile(pg, c, d.pal.ground);
    kids.push(...illustrationSpot(d, { x: c.x + c.w * 0.08, y: c.y + 6, w: c.w * 0.55, h: c.h - 12 }, 'leaf', { disc: false, seed: 5 }));
    const lx = c.x + c.w * 0.66, lw = c.w * 0.3;
    const ink = contrast(sc.ink, d.pal.ground) >= 3 ? sc.ink : onColor(d.pal.ground);
    if (d.outline) {
      const w = Math.max(0.35, Math.min(c.w, c.h) * d.line);
      pg.add({ t: 'path', d: `M${lx} ${c.y + c.h * 0.3}L${lx + lw} ${c.y + c.h * 0.3}`, stroke: d.pal.ink, strokeWidth: w * 3, cap: d.corners === 'round' ? 'round' : 'square', fill: null });
      pg.text('ONE WEIGHT', lx, c.y + c.h * 0.42, lw, { ...st.eyebrow, size: 5, color: ink }, { fit: true });
      pg.text(d.corners === 'round' ? 'Round ends' : 'Square ends', lx, c.y + c.h * 0.42 + 10, lw, { ...st.small, size: 6.2, color: ink }, { fit: true });
    } else {
      pg.add({ t: 'path', d: circlePath(lx + 9, c.y + c.h * 0.32, 8), fill: d.pal.main }, { t: 'path', d: circlePath(lx + 19, c.y + c.h * 0.32, 8), fill: d.pal.second, opacity: 0.9 });
      pg.text('NO OUTLINES', lx, c.y + c.h * 0.48, lw, { ...st.eyebrow, size: 5, color: ink }, { fit: true });
      pg.text('Edges where colours meet', lx, c.y + c.h * 0.48 + 10, lw, { ...st.small, size: 6.2, color: ink }, { h: 20 });
    }
    caption(pg, c.x, capY, c.w, `Line · ${d.outline ? 'one fine weight' : 'no outlines'}`, d.lineText, capH);
  }

  // Colour: the palette in the proportions a picture uses it.
  {
    const c = cell(1);
    pg.rect(c.x, c.y, c.w, c.h, sc.tile, { r: 6 });
    const pad = 12, gx = c.x + pad, gw = c.w - 2 * pad;
    const barH = c.h - 2 * pad - 28;
    let x = gx;
    d.colours.forEach((k, i) => {
      const w = gw * k.share;
      pg.swatch(x, c.y + pad, w, barH, k.hex, sc.tile);
      if (w > 22) {
        const ink = onColor(k.hex);
        pg.text(`${Math.round(k.share * 100)}%`, x + 4, c.y + pad + barH - 11, w - 6, { ...st.mono, size: 5.6, color: ink }, { fit: true });
      }
      if (i < 3 || w > 30) pg.text(k.label.toUpperCase(), x, c.y + pad + barH + 8, Math.max(w, 30), { ...st.eyebrow, size: 4.8 }, { fit: true });
      x += w;
    });
    pg.text(d.colours.map((k) => k.hex.toUpperCase()).slice(1, 4).join('  '), gx, c.y + c.h - pad - 4, gw, { ...st.mono, size: 5.2, color: sc.muted }, { fit: true });
    caption(pg, c.x, capY, c.w, `Colour · ${d.style === 'line' ? 'line and one spot' : 'the palette only'}`, d.colourText, capH);
  }

  // Shape: a motif on its construction (grid, circle and tangents).
  {
    const c = cell(2);
    const kids = tile(pg, c, d.pal.ground);
    const grid = mix(sc.ink, d.pal.ground, 0.86);
    const step = c.h / 8;
    const lines: string[] = [];
    for (let gx = c.x + ((c.w / 2) % step); gx < c.x + c.w; gx += step) lines.push(`M${gx} ${c.y}L${gx} ${c.y + c.h}`);
    for (let gy = c.y + step; gy < c.y + c.h; gy += step) lines.push(`M${c.x} ${gy}L${c.x + c.w} ${gy}`);
    kids.push({ t: 'path', d: lines.join(''), stroke: grid, strokeWidth: 0.4, fill: null });
    const s = c.h * 0.86, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    const motif = d.style === 'geometric' || d.scene === 'landscape' ? 'arch' : 'drop';
    kids.push(...illustrationSpot(d, { x: cx - s / 2, y: cy - s / 2, w: s, h: s }, motif, { disc: false, seed: 2 }));
    // The construction, in the motif's 100-unit space scaled to the drawing (the spot draws at 78 %).
    const k = (s * 0.78) / 100;
    const P = (x: number, yy: number) => [cx + (x - 50) * k, cy + (yy - 50) * k] as const;
    // The construction in ink, reaching past the drawing so it reads on top of it.
    const hi = contrast(sc.ink, d.pal.ground) >= 3 ? sc.ink : onColor(d.pal.ground);
    const guide = { stroke: hi, strokeWidth: 0.55, dash: [2.2, 1.8], fill: null, opacity: 0.7 };
    const cross = (ox: number, oy: number) => kids.push({ t: 'path', d: `M${ox - 4} ${oy}L${ox + 4} ${oy}M${ox} ${oy - 4}L${ox} ${oy + 4}`, stroke: hi, strokeWidth: 0.6, fill: null });
    if (motif === 'drop') {
      const [ox, oy] = P(50, 64);
      kids.push({ t: 'path', d: circlePath(ox, oy, 30 * k), ...guide });
      const [tx, ty] = P(50, -4);
      kids.push({ t: 'path', d: `M${tx} ${ty}L${P(86, 62).join(' ')}M${tx} ${ty}L${P(14, 62).join(' ')}M${P(50, -4).join(' ')}L${P(50, 104).join(' ')}`, ...guide });
      cross(ox, oy);
    } else {
      const [ox, oy] = P(50, 47);
      kids.push({ t: 'path', d: `${circlePath(ox, oy, 32 * k)}M${P(4, 47).join(' ')}L${P(96, 47).join(' ')}`, ...guide });
      cross(ox, oy);
    }
    caption(pg, c.x, capY, c.w, `Shape · ${d.style === 'geometric' ? 'built on a grid' : d.corners === 'round' ? 'soft corners' : 'crisp corners'}`, d.shapeText, capH);
  }

  // Texture: the ground at 1× and magnified.
  {
    const c = cell(3);
    const kids = tile(pg, c, d.pal.ground);
    const half: Box = { x: c.x, y: c.y, w: c.w / 2, h: c.h };
    kids.push({ t: 'path', d: rectPath(half.x, half.y, half.w, half.h), fill: d.style === 'line' ? d.pal.ground : d.pal.main });
    const zoom: Box = { x: c.x + c.w / 2, y: c.y, w: c.w / 2, h: c.h };
    kids.push({ t: 'path', d: rectPath(zoom.x, zoom.y, zoom.w, zoom.h), fill: d.style === 'line' ? d.pal.ground : d.pal.main });
    if (d.grain > 0) {
      kids.push({ t: 'group', matrix: [1, 0, 0, 1, half.x, half.y], children: [grainRaster(half.w, half.h, d.grain)] });
      kids.push({ t: 'group', clip: rectPath(zoom.x, zoom.y, zoom.w, zoom.h), children: [{ t: 'group', matrix: [4, 0, 0, 4, zoom.x, zoom.y], children: [grainRaster(zoom.w / 4 + 1, zoom.h / 4 + 1, d.grain)] }] });
    } else if (d.style === 'line') {
      const ink = d.pal.ink, lw = 0.6;
      const hl: string[] = [];
      for (let t = 0; t < c.w + c.h; t += lw * 3.4) hl.push(`M${c.x + t} ${c.y}L${c.x + t - c.h} ${c.y + c.h}`);
      kids.push({ t: 'group', clip: rectPath(half.x, half.y + half.h * 0.5, half.w, half.h * 0.5), children: [{ t: 'path', d: hl.join(''), stroke: ink, strokeWidth: lw * 0.8, fill: null }] });
      const hz: string[] = [];
      for (let t = 0; t < c.w + c.h; t += lw * 3.4 * 4) hz.push(`M${zoom.x + t} ${c.y}L${zoom.x + t - c.h} ${c.y + c.h}`);
      kids.push({ t: 'group', clip: rectPath(zoom.x, zoom.y + zoom.h * 0.5, zoom.w, zoom.h * 0.5), children: [{ t: 'path', d: hz.join(''), stroke: ink, strokeWidth: lw * 0.8 * 4, fill: null }] });
    }
    kids.push({ t: 'path', d: `M${zoom.x} ${zoom.y}L${zoom.x} ${zoom.y + zoom.h}`, stroke: d.pal.ground, strokeWidth: 1.5, fill: null });
    const tag = (label: string, box: Box) => {
      const s = { ...st.eyebrow, size: 4.8, color: sc.ink };
      const w = textWidth(s, label) + 8;
      pg.rect(box.x + 6, box.y + box.h - 16, w, 10, sc.ground, { r: 5 });
      pg.text(label, box.x + 10, box.y + box.h - 13.5, w, s, { fit: true });
    };
    tag('ACTUAL SIZE', half);
    tag('× 4', zoom);
    caption(pg, c.x, capY, c.w, `Texture · ${d.grain > 0 ? 'paper grain' : d.style === 'line' ? 'hatching' : 'none'}`, d.textureText, capH);
  }

  // Do and don't: the same spot illustration drawn well and badly, beside each list.
  const ly = capY + capH + 14;
  const listH = bottom - ly;
  const list = (x: number, w: number, kind: 'do' | 'dont', items: string[]) => {
    pg.text(kind === 'do' ? 'Do' : "Don't", x, ly, w, st.sub, { fit: true });
    const step = Math.min(20, (listH - 22) / items.length);
    items.forEach((t, i) => {
      const yy = ly + 22 + i * step;
      pg.verdict(kind, x + 6, yy + 2.5, 5.2);
      pg.text(t, x + 18, yy, w - 18, st.body, { fit: true });
    });
  };
  const motif = d.motifs[0];
  const doBox: Box = { ...col(b, 0, 3), y: ly, h: listH } as Box;
  const dontBox: Box = { ...col(b, 6, 3), y: ly, h: listH } as Box;
  tile(pg, doBox, d.pal.ground, 4).push(...illustrationSpot(d, { x: doBox.x, y: doBox.y + 4, w: doBox.w, h: doBox.h - 8 }, motif, { seed: 4 }));
  tile(pg, dontBox, '#ffffff', 4).push(...illustrationSpot(d, { x: dontBox.x, y: dontBox.y + 4, w: dontBox.w, h: dontBox.h - 8 }, motif, { seed: 4, off: true }));
  pg.verdict('do', doBox.x + doBox.w - 12, doBox.y + 12, 6);
  pg.verdict('dont', dontBox.x + dontBox.w - 12, dontBox.y + 12, 6);
  const a = col(b, 3, 3), z = col(b, 9, 3);
  list(a.x + 4, a.w - 4, 'do', d.dos);
  list(z.x + 4, z.w - 4, 'dont', d.donts);
  return pg.draft('Illustration direction');
}

/* -------------------------------------------------------------------------- */
/* Page 2: motifs, sizes and a post                                            */
/* -------------------------------------------------------------------------- */

function motifPage(b: Book, no: string, d: IllustrationDirection): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  header(pg, no, 'Illustration', 'Motifs, sizes and use', `The brand's motifs, drawn once and reused: combine them into scenes, use one alone as a spot illustration, and let the icons take over at the smallest sizes. New motifs follow the same ${d.style === 'line' ? 'line' : 'shapes and colours'}.`);
  const bottom = contentBottom(b);

  // The library: eight motifs, four to a row.
  const rowH = Math.round((bottom - CT) * 0.17);
  const labelH = 16;
  d.motifs.slice(0, 8).forEach((id, i) => {
    const c = col(b, (i % 4) * 3, 3);
    const y = CT + Math.floor(i / 4) * (rowH + labelH + 8);
    const box: Box = { x: c.x, y, w: c.w, h: rowH };
    tile(pg, box, d.pal.ground).push(...illustrationSpot(d, { x: box.x, y: box.y + 6, w: box.w, h: box.h - 12 }, id, { seed: 20 + i, disc: false }));
    pg.text(MOTIF_NAMES[id], c.x, y + rowH + 6, c.w * 0.7, st.label, { fit: true });
    pg.text(String(i + 1).padStart(2, '0'), c.x + c.w * 0.7, y + rowH + 6, c.w * 0.3, { ...st.mono, size: 6, color: sc.muted, align: 'right' }, { fit: true });
  });

  const top = CT + 2 * (rowH + labelH + 8) + 8;
  // In use: a post with the scene, the logo and the claim.
  const U = col(b, 0, 5);
  pg.text('In use', U.x, top, U.w, st.sub, { fit: true });
  const boxTop = top + 22;
  const postH = bottom - boxTop, postW = Math.min(postH * 0.8, U.w * 0.6);
  const post: Box = { x: U.x, y: boxTop, w: postW, h: postW * 1.25 };
  const kids = tile(pg, post, d.pal.ground, 4);
  const picH = post.h * 0.64;
  kids.push(...illustrationScene(d, { x: post.x, y: post.y, w: post.w, h: picH }, { seed: 31 }));
  const band = d.style === 'line' ? d.pal.ground : d.pal.main;
  kids.push({ t: 'path', d: rectPath(post.x, post.y + picH, post.w, post.h - picH), fill: band });
  const ink = luminance(band) > 0.45 ? (contrast(d.pal.ink, band) >= 4.5 ? d.pal.ink : '#16151a') : '#ffffff';
  const layer = pg.layer();
  const pad = post.w * 0.08, bandH = post.h - picH;
  layer.logo('lockup', { x: post.x + pad, y: post.y + picH + bandH * 0.16, w: post.w * 0.5, h: bandH * 0.2 }, { color: ink, color2: ink, align: 'left', valign: 'top' });
  const claim = brandCopy(b.brand).claim || b.brand.tagline || b.brand.name;
  const cs = Math.min(18, post.w * 0.085);
  layer.text(`${claim.replace(/\.$/, '')}.`, post.x + pad, post.y + picH + bandH * 0.48, post.w - 2 * pad, { font: b.font.head, size: cs, leading: cs * 1.12, weight: b.font.headWeight, color: ink }, { h: bandH * 0.44 });
  kids.push(...layer.out);
  const nx = post.x + postW + 12, nw = U.x + U.w - nx;
  if (nw > 50) {
    pg.text('A 4:5 post', nx, boxTop + 2, nw, st.label, { fit: true });
    pg.text('The scene fills the top, cropped by the frame. The logo and claim sit below it on the brand colour, never over the drawing.', nx, boxTop + 16, nw, st.small, { h: post.h - 16 });
  }

  // One hand, three sizes.
  const S = col(b, 5, 7);
  pg.text('Three sizes', S.x, top, S.w, st.sub, { fit: true });
  const gap = 12, capH = 40;
  const sizeH = bottom - boxTop - capH;
  const widths = [0.48, 0.26, 0.26].map((f) => (S.w - 2 * gap) * f);
  const sizes: { label: string; text: string }[] = [
    { label: 'Hero', text: 'Packs, covers and web headers: a whole scene.' },
    { label: 'Spot', text: 'Posts, pages and emails: one motif alone.' },
    { label: 'Icon', text: 'Interfaces and small sizes: the icon set.' },
  ];
  let x = S.x;
  sizes.forEach((s, i) => {
    const box: Box = { x, y: boxTop, w: widths[i], h: sizeH };
    if (i === 0) tile(pg, box, d.pal.ground, 4).push(...illustrationScene(d, box, { seed: 11 }));
    else if (i === 1) tile(pg, box, d.pal.ground, 4).push(...illustrationSpot(d, { x: box.x + 6, y: box.y + 6, w: box.w - 12, h: box.h - 12 }, d.motifs[1], { seed: 8 }));
    else {
      tile(pg, box, d.pal.ground, 4);
      const ist = iconStyle(b.brand, d.pal.ground);
      const icons = brandIconSet(b.project).slice(0, 4);
      const sz = Math.min(box.w / 4, box.h / 4.4);
      icons.forEach((ic, j) => {
        const cx = box.x + box.w / 2 + (j % 2 ? 0.75 : -0.75) * sz * 1.1, cy = box.y + box.h / 2 + (j < 2 ? -0.75 : 0.75) * sz * 1.1;
        pg.add(...iconPrims(ic, ist, cx - sz / 2, cy - sz / 2, sz));
      });
    }
    pg.text(s.label, x, boxTop + sizeH + 8, box.w, st.label, { fit: true });
    pg.text(s.text, x, boxTop + sizeH + 21, box.w, st.small, { h: capH - 21 });
    x += widths[i] + gap;
  });
  return pg.draft('Motifs, sizes and use');
}
