/**
 * Brand book: photography direction. The light, the colour grade, the framing and the subjects
 * (read from the brand in engine/photo.ts), each with a small diagram, and what to do and avoid.
 * With pictures to hand (the mood board's references, else the 3D shots) a second page shows the
 * grade on a real picture and the logo and claim set in its calm area.
 */
import type { Prim } from '../primitives';
import { circlePath, rectPath } from '../primitives';
import { mix } from '../../lib/color';
import { onColor } from '../../engine/generators/logo';
import { photoDirection, type PhotoDirection } from '../../engine/photo';
import { ICONS, iconPrims, iconStyle, brandIconSet, type IconDef } from '../../engine/icons';
import { brandCopy } from '../../model/brands';
import { moodImages } from '../moodboard';
import { applicationProducts } from './system';
import { MOCKUP_SIZE } from './mockups';
import { type Book, type Box, type Draft, Page, CT, col, contentBottom, header, styles, textWidth } from './kit';

interface Pic { href: string; w: number; h: number; assetId?: string }

/** Pictures for the page: the client's references first, then the 3D shots. */
function pictures(b: Book, mock: Record<string, string> | undefined): Pic[] {
  const p = b.project;
  const refs: Pic[] = moodImages(p).map((id) => p.assets[id]).map((a) => ({ href: a.src, w: a.width, h: a.height, assetId: a.id }));
  const shots: Pic[] = mock ? applicationProducts(p).filter((q) => mock[q.id]).map((q) => ({ href: mock[q.id], w: MOCKUP_SIZE.w, h: MOCKUP_SIZE.h })) : [];
  return [...refs, ...shots];
}

function caption(pg: Page, x: number, y: number, w: number, title: string, text: string, h = 60) {
  const st = styles(pg.b, pg.sc);
  pg.text(title, x, y, w, st.label, { fit: true });
  pg.text(text, x, y + 13, w, st.small, { h });
}

/** A picture cropped to fill a box (focus a little above centre, where subjects usually sit). */
function fill(to: Prim[], pic: Pic, box: Box) {
  const s = Math.max(box.w / pic.w, box.h / pic.h);
  const w = pic.w * s, h = pic.h * s;
  to.push({ t: 'image', href: pic.href, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) * 0.42, w, h, clip: { ...box }, assetId: pic.assetId });
}

/** The brand grade over a picture: lifted, tinted blacks, tinted whites and the brand colour in the mids. */
function grade(to: Prim[], d: PhotoDirection, box: Box) {
  const r = rectPath(box.x, box.y, box.w, box.h);
  to.push({ t: 'path', d: r, fill: d.grade.shadows, blend: 'lighten', opacity: d.vivid ? 0.35 : 0.6 });
  to.push({ t: 'path', d: r, fill: d.grade.highlights, blend: 'darken', opacity: 0.45 });
  to.push({ t: 'path', d: r, fill: d.grade.mids, blend: 'soft-light', opacity: d.vivid ? 0.3 : 0.42 });
}

/** A heavy "preset": teal and orange, crushed and vignetted (what not to do). */
function preset(to: Prim[], box: Box) {
  const r = rectPath(box.x, box.y, box.w, box.h);
  to.push({ t: 'path', d: r, fill: '#0e7c86', blend: 'overlay', opacity: 0.7 });
  to.push({ t: 'path', d: r, fill: '#ff8a1f', blend: 'soft-light', opacity: 0.55 });
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, rr = Math.hypot(box.w, box.h) / 2;
  to.push({ t: 'path', d: r, fill: { kind: 'radial', cx, cy, r: rr, stops: [{ offset: 0.45, color: '#000000', opacity: 0 }, { offset: 1, color: '#000000', opacity: 0.75 }] } });
}

const iconById = (id: string): IconDef | undefined => ICONS.find((i) => i.id === id);
const KIND_ICON: Record<string, string[]> = {
  drink: ['glass-water', 'snowflake', 'citrus', 'hand-heart'],
  food: ['wheat', 'flame', 'utensils', 'hand-heart'],
  beauty: ['sparkles', 'droplets', 'flower-2', 'moon'],
  apparel: ['wind', 'shirt', 'map-pin', 'scissors'],
  service: ['package', 'hand-heart', 'map-pin', 'sparkles'],
  values: ['leaf', 'hand-heart', 'earth', 'package'],
};

export function photographyPages(b: Book, no: string, mock: Record<string, string> | undefined): Draft[] {
  const d = photoDirection(b.project);
  const pics = pictures(b, mock);
  const out: Draft[] = [];

  /* ---------------------------------------------------------------------- */
  /* Page 1: the direction                                                   */
  /* ---------------------------------------------------------------------- */
  {
    const pg = new Page(b, b.light);
    const sc = pg.sc, st = styles(b, sc);
    header(pg, no, 'Photography', 'Photography direction', d.summary);
    const bottom = contentBottom(b);
    const tileH = Math.min(150, (bottom - CT) * 0.37);
    const capY = CT + tileH + 12;
    const capH = 58;
    const panel = (i: number) => { const c = col(b, i * 3, 3); pg.rect(c.x, CT, c.w, tileH, sc.tile, { r: 6 }); return c; };

    // Light: a sphere on a ground plane, lit from the key's side, its shadow hard or soft.
    {
      const c = panel(0);
      const kids = pg.clipped({ x: c.x, y: CT, w: c.w, h: tileH }, 6);
      const low = d.light === 'low-key';
      const warm = d.light === 'golden' || (d.warm && d.light !== 'clean');
      const sky = low ? '#26252b' : d.light === 'high-key' ? '#fbf7ee' : '#efece6';
      const floor = low ? '#1a191e' : mix(sky, '#000000', 0.07);
      const horizon = CT + tileH * 0.64;
      kids.push({ t: 'path', d: rectPath(c.x, CT, c.w, tileH), fill: sky });
      kids.push({ t: 'path', d: rectPath(c.x, horizon, c.w, CT + tileH - horizon), fill: floor });
      const a = (d.keyAngle * Math.PI) / 180;
      const R = Math.min(c.w, tileH) * 0.2;
      const cx = c.x + c.w / 2, cy = horizon - R * 0.55;
      const lx = cx + Math.sin(a) * c.w * 0.5, ly = CT + tileH * 0.12;
      // The light: a glow where the key sits.
      const glow = warm ? '#ffd38a' : '#ffffff';
      kids.push({ t: 'path', d: rectPath(c.x, CT, c.w, tileH), fill: { kind: 'radial', cx: lx, cy: ly, r: c.w * (0.45 + (1 - d.hardness) * 0.35), stops: [{ offset: 0, color: glow, opacity: low ? 0.45 : 0.75 }, { offset: 1, color: glow, opacity: 0 }] } });
      // The shadow, thrown away from the light: long and crisp for hard light, short and wide for soft.
      const sl = R * (1.2 + d.hardness * 1.6), sx = cx - Math.sin(a) * sl * 0.7;
      const blur = 1 - d.hardness;
      kids.push({ t: 'path', d: ellipse(sx, horizon + R * 0.3, sl * (0.9 + blur * 0.5), R * (0.22 + blur * 0.18)), fill: { kind: 'radial', cx: sx, cy: horizon + R * 0.3, r: sl * (0.9 + blur * 0.5), stops: [{ offset: 0, color: '#000000', opacity: low ? 0.7 : 0.34 }, { offset: 0.55 + d.hardness * 0.4, color: '#000000', opacity: low ? 0.45 : 0.18 }, { offset: 1, color: '#000000', opacity: 0 }] } });
      // The sphere: lit side towards the key.
      const hx = cx + Math.sin(a) * R * 0.45, hy = cy - R * 0.45;
      const body = mix(b.pal.primary, low ? '#000000' : '#ffffff', low ? 0.2 : 0.1);
      kids.push({ t: 'path', d: circlePath(cx, cy, R), fill: { kind: 'radial', cx: hx, cy: hy, r: R * 1.6, stops: [{ offset: 0, color: mix(body, glow, 0.55) }, { offset: 0.45 - d.hardness * 0.15, color: body }, { offset: 1, color: mix(body, '#000000', low ? 0.85 : 0.55) }] } });
      // The key itself: a small sun or softbox mark.
      if (d.hardness > 0.5) kids.push({ t: 'path', d: circlePath(lx, ly, 5), fill: glow, stroke: mix(glow, '#000000', 0.25), strokeWidth: 0.5 });
      else kids.push({ t: 'path', d: rectPath(lx - 13, ly - 6, 26, 12, 2), fill: glow, stroke: mix(glow, '#000000', 0.25), strokeWidth: 0.5 });
      caption(pg, c.x, capY, c.w, `Light · ${{ 'high-key': 'high-key daylight', soft: 'soft window light', 'low-key': 'low-key', golden: 'golden hour', clean: 'clean and even' }[d.light]}`, d.lightText, capH);
    }

    // Colour: the grade's three tones, and the brand colours that belong in the frame.
    {
      const c = panel(1);
      const pad = 12, gx = c.x + pad, gw = c.w - 2 * pad;
      const bandH = tileH - 2 * pad - 40;
      const tones: [string, string][] = [['Shadows', d.grade.shadows], ['Mid-tones', d.grade.mids], ['Highlights', d.grade.highlights]];
      const bw = gw / 3;
      tones.forEach(([label, hex], i) => {
        pg.swatch(gx + i * bw, CT + pad, bw, bandH, hex, sc.tile);
        const ink = onColor(hex);
        pg.text(label.toUpperCase(), gx + i * bw + 6, CT + pad + 8, bw - 12, { ...st.eyebrow, size: 5.4, color: ink }, { fit: true });
        pg.text(hex.toUpperCase(), gx + i * bw + 6, CT + pad + bandH - 12, bw - 12, { ...st.mono, size: 5.8, color: ink }, { fit: true });
      });
      const ry = CT + pad + bandH + 12;
      pg.text('IN THE FRAME', gx, ry, gw * 0.5, { ...st.eyebrow, size: 5.4 }, { fit: true });
      const inFrame = [b.pal.primary, b.pal.secondary, b.pal.accent].filter((x, i, a) => a.indexOf(x) === i);
      inFrame.forEach((hex, i) => pg.add({ t: 'path', d: circlePath(gx + 6 + i * 16, ry + 16, 6), fill: hex, stroke: mix(sc.ink, sc.tile, 0.8), strokeWidth: 0.5 }));
      pg.text(d.vivid ? 'Saturated' : 'Muted', gx + gw * 0.5, ry, gw * 0.5, { ...st.eyebrow, size: 5.4, align: 'right' }, { fit: true });
      pg.text(d.warm ? 'Warm' : 'Cool', gx + gw * 0.5, ry + 13, gw * 0.5, { ...st.label, size: 7, align: 'right' }, { fit: true });
      caption(pg, c.x, capY, c.w, `Colour · ${d.vivid ? 'true colour' : 'natural colour'}, graded ${d.warm ? 'warm' : 'cool'}`, d.colourText, capH);
    }

    // Composition: a 3:2 frame on thirds, the subject where it sits and the calm area for the logo.
    {
      const c = panel(2);
      const fw = Math.min(c.w - 24, (tileH - 24) * 1.5), fh = fw / 1.5;
      const fx = c.x + (c.w - fw) / 2, fy = CT + (tileH - fh) / 2;
      pg.rect(fx, fy, fw, fh, sc.ground, { stroke: mix(sc.ink, sc.tile, 0.6), sw: 0.6 });
      const third = mix(sc.ink, sc.ground, 0.75);
      for (const t of [1 / 3, 2 / 3]) { pg.line(fx + fw * t, fy, fx + fw * t, fy + fh, third, 0.4, [2, 2]); pg.line(fx, fy + fh * t, fx + fw, fy + fh * t, third, 0.4, [2, 2]); }
      const subj = mix(b.pal.primary, sc.ground, 0.15);
      const kids = pg.clipped({ x: fx, y: fy, w: fw, h: fh });
      let logoBox: Box;
      if (d.framing === 'centre') {
        const r = fh * 0.2;
        kids.push({ t: 'path', d: circlePath(fx + fw / 2, fy + fh * 0.55, r), fill: subj });
        logoBox = { x: fx + fw / 2 - fw * 0.13, y: fy + fh * 0.16, w: fw * 0.26, h: fh * 0.12 };
      } else if (d.framing === 'tight') {
        const r = fh * 0.62;
        kids.push({ t: 'path', d: circlePath(fx + fw * 0.7, fy + fh * 0.62, r), fill: subj });
        logoBox = { x: fx + fw * 0.06, y: fy + fh * 0.1, w: fw * 0.3, h: fh * 0.14 };
      } else if (d.framing === 'above') {
        const s = fh * 0.22;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) kids.push({ t: 'path', d: rectPath(fx + fw * (0.42 + i * 0.18), fy + fh * (0.2 + j * 0.36), s, s, 2), fill: mix(subj, sc.ground, (i + j) * 0.18) });
        logoBox = { x: fx + fw * 0.07, y: fy + fh * 0.12, w: fw * 0.26, h: fh * 0.12 };
      } else {
        const r = fh * 0.17;
        kids.push({ t: 'path', d: circlePath(fx + fw * 2 / 3, fy + fh * 2 / 3 - r * 0.3, r), fill: subj });
        logoBox = { x: fx + fw * 0.08, y: fy + fh * 0.12, w: fw * 0.26, h: fh * 0.12 };
      }
      pg.rect(logoBox.x - 4, logoBox.y - 4, logoBox.w + 8, logoBox.h + 8, null, { stroke: sc.hi, sw: 0.6 });
      pg.logo('lockup', logoBox, { color: sc.ink, color2: sc.ink, align: 'left' });
      const tag = { ...st.eyebrow, size: 4.6, color: sc.hi };
      const tw = textWidth(tag, 'LOGO AND TYPE') + 4;
      pg.rect(logoBox.x - 5, logoBox.y - 13, tw + 2, 9, sc.ground);
      pg.text('LOGO AND TYPE', logoBox.x - 4, logoBox.y - 11, tw, tag, { fit: true });
      const name = { centre: 'centred, in space', third: 'on a third', tight: 'tight crops', above: 'from above' }[d.framing];
      caption(pg, c.x, capY, c.w, `Framing · ${name}`, `${d.compositionText} Keep one calm area for the logo and a line of type.`, capH);
    }

    // Subjects: four briefs with the brand's icons.
    {
      const c = panel(3);
      const ist = iconStyle(b.brand, sc.tile);
      const ids = KIND_ICON[d.kinds[0]] ?? KIND_ICON.service;
      const own = new Set(brandIconSet(b.project).map((i) => i.id));
      const rowH = (tileH - 20) / d.subjects.length;
      d.subjects.forEach((s, i) => {
        const y = CT + 10 + i * rowH;
        const ic = iconById(ids[i] ?? '') ?? [...own].map(iconById).find(Boolean);
        const sz = Math.min(16, rowH * 0.55);
        if (ic) pg.add(...iconPrims(ic, ist, c.x + 12, y + (rowH - sz) / 2, sz, 'line'));
        pg.text(s, c.x + 12 + sz + 10, y + rowH / 2 - 3.5, c.w - sz - 34, { ...st.label, size: 7.2 }, { fit: true });
        if (i) pg.line(c.x + 12, y, c.x + c.w - 12, y, sc.faint, 0.4);
      });
      caption(pg, c.x, capY, c.w, 'Subjects', d.subjectText, capH);
    }

    // Do and don't: with pictures, the same picture done well and badly beside each list.
    const ly = capY + capH + 26;
    const listH = bottom - ly;
    const list = (x: number, w: number, kind: 'do' | 'dont', items: string[]) => {
      pg.text(kind === 'do' ? 'Do' : "Don't", x, ly, w, st.sub, { fit: true });
      const step = Math.min(22, (listH - 24) / items.length);
      items.forEach((t, i) => {
        const y = ly + 24 + i * step;
        pg.verdict(kind, x + 6, y + 2.5, 5.2);
        pg.text(t, x + 18, y, w - 18, st.body, { fit: true });
      });
    };
    if (pics.length) {
      const pic = pics[0];
      const doBox: Box = { ...col(b, 0, 3), y: ly, h: listH } as Box;
      const dontBox: Box = { ...col(b, 6, 3), y: ly, h: listH } as Box;
      const good = pg.clipped(doBox, 4);
      fill(good, pic, doBox);
      grade(good, d, doBox);
      // The logo small in the calm top corner, over a soft scrim so it reads on any picture.
      const shade = d.light === 'low-key' ? '#000000' : d.grade.shadows;
      good.push({ t: 'path', d: rectPath(doBox.x, doBox.y, doBox.w, doBox.h), fill: { kind: 'linear', x1: doBox.x, y1: doBox.y, x2: doBox.x, y2: doBox.y + doBox.h * 0.4, stops: [{ offset: 0, color: shade, opacity: 0.55 }, { offset: 1, color: shade, opacity: 0 }] } });
      const lb = { x: doBox.x + 10, y: doBox.y + 10, w: doBox.w * 0.34, h: doBox.h * 0.1 };
      const inner = pg.layer();
      inner.logo('lockup', lb, { color: '#ffffff', color2: '#ffffff', align: 'left', valign: 'top' });
      good.push(...inner.out);
      const bad = pg.clipped(dontBox, 4);
      fill(bad, pic, dontBox);
      preset(bad, dontBox);
      const inner2 = pg.layer();
      inner2.logo('lockup', { x: dontBox.x + dontBox.w * 0.25, y: dontBox.y + dontBox.h * 0.42, w: dontBox.w * 0.5, h: dontBox.h * 0.16 }, { color: '#ffffff', color2: '#ffffff' });
      bad.push(...inner2.out);
      pg.verdict('do', doBox.x + doBox.w - 12, doBox.y + 12, 6);
      pg.verdict('dont', dontBox.x + dontBox.w - 12, dontBox.y + 12, 6);
      const a = col(b, 3, 3), z = col(b, 9, 3);
      list(a.x + 4, a.w - 4, 'do', d.dos);
      list(z.x + 4, z.w - 4, 'dont', d.donts);
    } else {
      const a = col(b, 0, 4), z = col(b, 4, 4), t = col(b, 8, 4);
      list(a.x, a.w - 8, 'do', d.dos);
      list(z.x, z.w - 8, 'dont', d.donts);
      // What to ask the photographer for.
      pg.text('Crops and delivery', t.x, ly, t.w, st.sub, { fit: true });
      const spec: [string, string][] = [
        ['Crops', 'Shoot loose: every frame crops to 3:2, 4:5 and 9:16'],
        ['Size', '4000 px on the long edge or more; 300 ppi at print size'],
        ['Colour', 'Graded; sRGB for screens, Adobe RGB for print'],
        ['Files', 'JPEG at quality 90 or above, with the raw files'],
      ];
      const step = Math.min(22, (listH - 24) / spec.length);
      spec.forEach(([k, v], i) => {
        const y = ly + 24 + i * step;
        pg.text(k.toUpperCase(), t.x, y + 1, 44, { ...st.eyebrow, size: 5.6 }, { fit: true });
        pg.text(v, t.x + 48, y, t.w - 48, st.small, { fit: true });
      });
    }
    out.push(pg.draft('Photography direction'));
  }

  /* ---------------------------------------------------------------------- */
  /* Page 2: the grade on a real picture, and type on pictures               */
  /* ---------------------------------------------------------------------- */
  if (pics.length) {
    const pg = new Page(b, b.light);
    const sc = pg.sc, st = styles(b, sc);
    header(pg, no, 'Photography', 'The grade, and type on pictures', `Every picture gets the brand grade before it is used: ${d.vivid ? 'blacks lifted a touch' : 'blacks lifted and softened'}, whites ${d.warm ? 'warmed' : 'cooled'} slightly and the mid-tones nudged towards the brand colour. Set type only in the picture's calm area, with a soft scrim if it needs one.`);
    const bottom = contentBottom(b);
    const L = col(b, 0, 8), R = col(b, 8, 4);
    const capH = 34;
    // The lead: graded, with the logo and the claim in its calm area over a scrim.
    const lead: Box = { x: L.x, y: CT, w: L.w, h: bottom - CT - capH };
    const kids = pg.clipped(lead, 4);
    fill(kids, pics[0], lead);
    grade(kids, d, lead);
    const shade = d.light === 'low-key' ? '#000000' : d.grade.shadows;
    kids.push({ t: 'path', d: rectPath(lead.x, lead.y, lead.w, lead.h), fill: { kind: 'linear', x1: lead.x, y1: lead.y + lead.h, x2: lead.x, y2: lead.y + lead.h * 0.45, stops: [{ offset: 0, color: shade, opacity: 0.72 }, { offset: 1, color: shade, opacity: 0 }] } });
    const ink = '#ffffff';
    const layer = pg.layer();
    const claim = brandCopy(b.brand).claim || b.brand.tagline;
    layer.logo('lockup', { x: lead.x + 22, y: lead.y + lead.h - 96, w: lead.w * 0.32, h: 30 }, { color: ink, color2: ink, align: 'left', valign: 'bottom' });
    layer.text(claim, lead.x + 22, lead.y + lead.h - 52, lead.w * 0.62, { ...st.title, size: 20, leading: 23, color: ink }, { h: 40 });
    kids.push(...layer.out);
    caption(pg, lead.x, lead.y + lead.h + 10, lead.w, 'Type on pictures', 'The logo and claim sit in the calm lower third, over a scrim in the grade’s shadow colour.', 18);
    // As shot and graded, stacked.
    const pic = pics[1] ?? pics[0];
    const h = (bottom - CT - 2 * capH - 12) / 2;
    const raw: Box = { x: R.x, y: CT, w: R.w, h };
    const gr: Box = { x: R.x, y: CT + h + capH + 12, w: R.w, h };
    fill(pg.clipped(raw, 4), pic, raw);
    const g2 = pg.clipped(gr, 4);
    fill(g2, pic, gr);
    grade(g2, d, gr);
    caption(pg, raw.x, raw.y + raw.h + 10, raw.w, 'As shot', 'Straight from the camera.', 14);
    caption(pg, gr.x, gr.y + gr.h + 10, gr.w, 'Graded', `Shadows ${d.grade.shadows.toUpperCase()}, highlights ${d.grade.highlights.toUpperCase()}.`, 14);
    out.push(pg.draft('The grade, and type on pictures'));
  }
  return out;
}

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  const k = 0.5523;
  return `M${cx - rx} ${cy}C${cx - rx} ${cy - ry * k} ${cx - rx * k} ${cy - ry} ${cx} ${cy - ry}C${cx + rx * k} ${cy - ry} ${cx + rx} ${cy - ry * k} ${cx + rx} ${cy}C${cx + rx} ${cy + ry * k} ${cx + rx * k} ${cy + ry} ${cx} ${cy + ry}C${cx - rx * k} ${cy + ry} ${cx - rx} ${cy + ry * k} ${cx - rx} ${cy}Z`;
}
