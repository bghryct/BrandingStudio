/**
 * Brand book: strategy. Who the brand is for (personas, each with what they say, need and put up
 * with, and where they would meet the brand), then where it stands: the positioning map with the
 * competition, the positioning statement, how the brand's colour reads among the competitors'
 * colours, and what each competitor stands for.
 */
import { circlePath } from '../primitives';
import { mix } from '../../lib/color';
import { onColor } from '../../engine/generators/logo';
import { colourReading, positioningStatement, strategyOf, type ResolvedStrategy } from '../../engine/strategy';
import { type Book, type Draft, type TextSpec, Page, CT, col, contentBottom, contrast, header, styles, textWidth } from './kit';

const SECTION = 'Strategy';

export function strategyPages(b: Book, no: string): Draft[] {
  const s = strategyOf(b.project);
  const out: Draft[] = [];
  if (s.personas.some((p) => p.name.trim() || p.role.trim())) out.push(personaPage(b, no, s));
  out.push(positionPage(b, no, s));
  return out;
}

/* -------------------------------------------------------------------------- */
/* Personas                                                                    */
/* -------------------------------------------------------------------------- */

function personaPage(b: Book, no: string, s: ResolvedStrategy): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const name = b.brand.name || 'The brand';
  header(pg, no, SECTION, 'Who it’s for', `The people ${name} is made for. Every decision in this book, from the colour to the last line of copy, should make sense to them.`);
  const bottom = contentBottom(b);
  const people = s.personas.filter((p) => p.name.trim() || p.role.trim()).slice(0, 4);
  const n = people.length;
  const span = 12 / n;
  const colours = [b.pal.primary, b.pal.secondary, b.pal.accent, b.pal.primary];
  const eyebrow = { ...st.eyebrow, color: sc.hi === sc.ink ? sc.muted : sc.hi };
  const factS: TextSpec = { ...st.body, size: 8, leading: 11.6 };
  const top = CT + 4, pad = 14, r = 17, GAP = 22;
  const cols = people.map((_, i) => col(b, Math.round(i * span), Math.round(span)));
  const iw = cols[0].w - 2 * pad;

  // Needs, frustrations and where they meet the brand: measured first, so they can start at the
  // same height on every card, at its foot.
  const facts = people.map((p) => ([['Needs', p.needs], ['Frustrations', p.frustrations], [`Where they meet ${name}`, p.where]] as const)
    .filter(([, t]) => t.trim())
    .map(([title, text]) => ({ title, text, h: 13 + pg.measure(text, iw, factS) })));
  const natural = (f: { h: number }[]) => f.reduce((a, k) => a + k.h, 0) + GAP * Math.max(0, f.length - 1);
  const headBottom = top + pad + 2 * r + 26;
  const factsTop = Math.max(headBottom + 60, bottom - pad - Math.max(0, ...facts.map(natural)));

  people.forEach((p, i) => {
    const { x, w } = cols[i];
    const ix = x + pad;
    pg.rect(x, top, w, bottom - top, sc.tile, { r: 6 });
    // An initial in the brand's colours, the name and age, and what they do.
    const fill = colours[i % colours.length];
    pg.add({ t: 'path', d: circlePath(ix + r, top + pad + r, r), fill });
    const initial = (p.name.trim()[0] ?? '?').toUpperCase();
    pg.text(initial, ix, top + pad + r - 5.5, 2 * r, { font: b.font.head, size: 15, weight: b.font.headWeight, color: onColor(fill), align: 'center' }, { fit: true });
    const label = p.age.trim() ? `${p.name.trim()}, ${p.age.trim()}` : p.name.trim();
    pg.text(label, ix + 2 * r + 10, top + pad + 6, iw - 2 * r - 10, { ...st.sub, size: 13, leading: 15 }, { fit: true });
    pg.text(p.role, ix + 2 * r + 10, top + pad + 22, iw - 2 * r - 10, st.small, { h: 24 });
    // What they would say, as large as the room above the facts allows.
    if (p.quote.trim()) {
      const q = `“${p.quote.trim().replace(/^[“"]|[”"]$/g, '')}”`;
      const size = n > 3 ? 16 : 19;
      const quoteS: TextSpec = { font: b.font.head, size, leading: size * 1.27, weight: Math.max(400, b.font.headWeight - 100), color: sc.ink, tracking: -8 };
      pg.text(q, ix, headBottom, iw, quoteS, { h: factsTop - 30 - headBottom });
    }
    const f = facts[i];
    const fits = factsTop + natural(f) <= bottom - pad + 0.5;
    const each = f.length ? (bottom - pad - factsTop) / f.length : 0;
    let y = factsTop;
    for (const k of f) {
      pg.line(ix, y - 10, ix + iw, y - 10, sc.faint, 0.5);
      pg.text(k.title, ix, y, iw, eyebrow, { fit: true });
      pg.text(k.text, ix, y + 13, iw, factS, { h: fits ? k.h : Math.max(12, each - 24) });
      y += fits ? k.h + GAP : each;
    }
  });
  return pg.draft('Who it’s for');
}

/* -------------------------------------------------------------------------- */
/* Positioning                                                                 */
/* -------------------------------------------------------------------------- */

function positionPage(b: Book, no: string, s: ResolvedStrategy): Draft {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const name = b.brand.name || 'The brand';
  header(pg, no, SECTION, 'Where it stands', `The category at a glance: where the competition sits, where ${name} stands apart, and how its colour reads among theirs.`);
  const bottom = contentBottom(b);
  const avail = bottom - CT;

  // The map: a square with its axes through the middle, the ends labelled.
  const left = col(b, 0, 6);
  const S = Math.min(left.w, avail - 6);
  const mx = left.x, my = CT + 2;
  pg.rect(mx, my, S, S, sc.tile, { r: 6 });
  pg.line(mx + S / 2, my + 10, mx + S / 2, my + S - 10, mix(sc.ink, sc.tile, 0.7), 0.6);
  pg.line(mx + 10, my + S / 2, mx + S - 10, my + S / 2, mix(sc.ink, sc.tile, 0.7), 0.6);
  const axisS: TextSpec = { ...st.eyebrow, size: 6.4, color: sc.muted };
  const [xLo, xHi] = s.axisX, [yLo, yHi] = s.axisY;
  const aw = S / 2 - 24;
  pg.text(xLo, mx + 12, my + S / 2 + 8, aw, axisS, { fit: true });
  pg.text(xHi, mx + S / 2 + 12, my + S / 2 + 8, aw - 0, { ...axisS, align: 'right' }, { fit: true });
  pg.text(yHi, mx + S / 2 + 6, my + 14, aw, axisS, { fit: true });
  pg.text(yLo, mx + S / 2 + 6, my + S - 18, aw, axisS, { fit: true });
  const px = (v: number) => mx + S / 2 + v * (S / 2 - 26);
  const py = (v: number) => my + S / 2 - v * (S / 2 - 26);
  const nameS: TextSpec = { ...st.small, size: 7, leading: 9, color: sc.ink };
  for (const c of s.competitors) {
    const x = px(c.x), y = py(c.y);
    const edge = contrast(c.colour, sc.tile) < 1.3 ? mix(sc.ink, sc.tile, 0.55) : null;
    pg.add({ t: 'path', d: circlePath(x, y, 6), fill: c.colour, stroke: edge, strokeWidth: 0.6 });
    const lw = Math.min(110, textWidth(nameS, c.name) + 2);
    const right = x + 10 + lw < mx + S - 8;
    pg.text(c.name, right ? x + 10 : x - 10 - lw, y - 2.5, lw, { ...nameS, align: right ? 'left' : 'right' }, { fit: true });
  }
  // The brand: its own colour, ringed, and its name.
  {
    const x = px(s.x), y = py(s.y);
    pg.add({ t: 'path', d: circlePath(x, y, 13), fill: sc.tile, stroke: b.pal.primary, strokeWidth: 1.2 });
    pg.add({ t: 'path', d: circlePath(x, y, 9), fill: b.pal.primary });
    const ls: TextSpec = { ...st.label, size: 9, weight: 700 };
    const lw = Math.min(130, textWidth(ls, name) + 2);
    const right = x + 18 + lw < mx + S - 8;
    pg.text(name, right ? x + 18 : x - 18 - lw, y - 3.5, lw, { ...ls, align: right ? 'left' : 'right' }, { fit: true });
  }

  // Beside it: the statement, the colour reading, and the competition.
  const rc = col(b, 7, 5);
  let y = CT + 8;
  const eyebrow = { ...st.eyebrow, color: sc.hi === sc.ink ? sc.muted : sc.hi };
  pg.text('Positioning', rc.x, y, rc.w, eyebrow);
  const stmt = positioningStatement(b.project, s);
  const stS: TextSpec = { font: b.font.head, size: 13.5, leading: 18.5, weight: Math.max(400, b.font.headWeight - 100), color: sc.ink, tracking: -5 };
  const sh = Math.min(pg.measure(stmt, rc.w, stS), avail * 0.34);
  pg.text(stmt, rc.x, y + 16, rc.w, stS, { h: sh + 2 });
  y += 16 + sh + 26;

  pg.line(rc.x, y - 12, rc.x + rc.w, y - 12, sc.faint, 0.5);
  pg.text('Colour in the category', rc.x, y, rc.w, eyebrow);
  const read = colourReading(b.project, s);
  const chips = [{ name, colour: read.brand, own: true }, ...s.competitors.map((c) => ({ name: c.name, colour: c.colour, own: false }))].slice(0, 7);
  const gap = 6, cw = Math.min(46, (rc.w - gap * (chips.length - 1)) / chips.length);
  const chipY = y + 14;
  chips.forEach((c, i) => {
    const x = rc.x + i * (cw + gap);
    pg.swatch(x, chipY, cw, c.own ? 30 : 22, c.colour, sc.ground, 4);
    if (c.own) pg.rect(x - 2, chipY - 2, cw + 4, 34, null, { r: 5, stroke: sc.ink, sw: 0.8 });
    pg.text(c.name, x, chipY + 40, cw, { ...st.small, size: 5.8, leading: 7.2, color: c.own ? sc.ink : sc.muted, weight: c.own ? 600 : 400 }, { h: 16 });
  });
  y = chipY + 64;
  const vh = Math.min(pg.measure(read.verdict, rc.w, st.body), 50);
  pg.text(read.verdict, rc.x, y, rc.w, st.body, { h: vh + 2 });
  y += vh + 26;

  // The competition, one line each, in what room is left.
  const rivals = s.competitors.filter((c) => c.name.trim());
  if (rivals.length && bottom - y > 40) {
    pg.line(rc.x, y - 12, rc.x + rc.w, y - 12, sc.faint, 0.5);
    pg.text('The competition', rc.x, y, rc.w, eyebrow);
    y += 16;
    const each = Math.min(30, (bottom - y) / rivals.length);
    for (const c of rivals) {
      if (each < 14) break;
      pg.add({ t: 'path', d: circlePath(rc.x + 3.5, y + 3, 3.5), fill: c.colour, stroke: contrast(c.colour, sc.ground) < 1.3 ? sc.faint : null, strokeWidth: 0.5 });
      pg.text(c.name, rc.x + 12, y, rc.w * 0.36 - 12, { ...st.label, size: 7.2 }, { h: each - 4 });
      pg.text(c.note, rc.x + rc.w * 0.36, y, rc.w * 0.64, { ...st.small, size: 7 }, { h: each - 4 });
      y += each;
    }
  }
  return pg.draft('Where it stands');
}
