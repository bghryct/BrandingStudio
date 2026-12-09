/**
 * Starter designs for the brand out in the world: shop signs (a hanging sign's two faces, a
 * fascia), the back of a pavement sign (what is on today) and menus (a folded menu's cover, inside and back; a single card's two sides), laid out
 * from the brand kit. A menu's dishes, drinks or treatments are written for what the brand is (a
 * café, a bar, a kitchen, a spa or a shop) with the brand's own product names among them; every
 * line is a text frame to edit.
 */
import type { BrandCopy } from '../model/brands';
import type { Element, Product, ShapeElement, SurfaceArt } from '../model/types';
import type { DielinePanel, DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { mm } from '../model/units';
import { makeCanvas, logo, logoIn, qrCode, shape, stack, text, texture, contrast, firstSentence, isDark, type Box, type PC } from './promo/kit';
import { blockHeight, capHeight, textWidth, wrap } from './promo/measure';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* -------------------------------------------------------------------------- */
/* Shop sign                                                                   */
/* -------------------------------------------------------------------------- */

export function designSign(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const o = optionsOf(product);
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal, look } = pc;
  const lit = o.finish === 'lit';
  // The brand colour as the ground; a lit sign glows best on a light ground with dark type.
  const ground = lit ? pal.background : pal.role(look.ground, pal.primary) === pal.background ? pal.primary : pal.role(look.ground, pal.primary);
  const ink = pal.ink(ground), pop = pal.pop(ground);
  pc.background = ground;
  if (o.kind === 'fascia') {
    const L = pc.live;
    if (input.variant % 2 === 1 && L.w > L.h * 4) {
      // The name at the left, what it is at the right.
      const lg = logoIn(pc, 'lockup', { x: L.x, y: L.y, w: L.w * 0.62, h: L.h }, L.h * 0.78, 'left', ink, pop);
      const size = clamp(L.h * 0.2, 9, L.h * 0.3);
      const restX = lg.x + lg.w + L.w * 0.04;
      text(pc, input.copy.descriptor, { x: restX, y: L.y + (L.h - size * 1.2) / 2, w: L.x + L.w - restX, h: size * 1.4 }, { name: 'Descriptor', font: pc.bodyFont, weight: 600, size, lead: size * 1.2, color: ink, align: 'right', caps: true, tracking: 160 });
    } else {
      logoIn(pc, 'lockup', L, L.h * 0.86, 'center', ink, pop);
    }
    return { elements: pc.els, background: pc.background };
  }
  // A hanging sign: the mark and name, centred; a round sign keeps to the circle's square.
  const round = o.kind !== 'blade-rect';
  const inner = round ? W * 0.64 : W * 0.78;
  const box: Box = { x: (W - inner) / 2, y: (H - inner * (round ? 1 : 1.15)) / 2, w: inner, h: inner * (round ? 1 : 1.15) };
  if (!round) texture(pc, ground, ink, 0.6);
  if (round && input.variant % 2 === 0) {
    // A ring just inside the edge, like a painted pub sign.
    const r = W * 0.035;
    shape(pc, 'ellipse', { x: r * 2, y: r * 2, w: W - r * 4, h: H - r * 4 }, null, { name: 'Ring', stroke: pop, strokeWidth: Math.max(1.5, W * 0.012) });
  }
  logo(pc, 'stacked', box, ink, pop, { name: 'Logo', finish: look.foil ?? 'none' });
  return { elements: pc.els, background: pc.background };
}

/* -------------------------------------------------------------------------- */
/* Menu content                                                                */
/* -------------------------------------------------------------------------- */

export type MenuKind = 'cafe' | 'bar' | 'drinks' | 'kitchen' | 'spa' | 'shop';

interface MenuItem { name: string; desc: string; price: string }
interface MenuSection { title: string; items: MenuItem[] }

/** What kind of place the menu is for, from how the brand describes itself. */
export function menuKind(copy: BrandCopy): MenuKind {
  const t = `${copy.descriptor} ${copy.blurb}`.toLowerCase();
  if (/coffee|espresso|roast|caf[eé]|bakery|bread|\btea\b/.test(t)) return 'cafe';
  if (/beer|\bale\b|lager|\bipa\b|stout|brew|spirit|\bgin\b|whisk|\brum\b|wine|cocktail/.test(t)) return 'bar';
  if (/skin|serum|balm|beauty|\bspa\b|parfum|perfume|fragrance|facial|massage|cosmetic/.test(t)) return 'spa';
  if (/noodle|ramen|kitchen|food|restaurant|bowl|pizza|burger|taco|snack|sauce|bake/.test(t)) return 'kitchen';
  if (/soda|water|juice|lemonade|tonic|kombucha|drink|sparkling|citrus/.test(t)) return 'drinks';
  return 'shop';
}

const P = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const items = (rows: [string, string, number | string][]): MenuItem[] => rows.map(([name, desc, price]) => ({ name, desc, price: typeof price === 'number' ? P(price) : price }));

const MENU_TITLE: Record<MenuKind, string> = { cafe: 'Menu', bar: 'Drinks & snacks', drinks: 'Drinks', kitchen: 'Menu', spa: 'Treatments', shop: 'Price list' };
const HOURS: Record<MenuKind, string> = {
  cafe: 'Mon–Fri 7–17 · Sat–Sun 8–16', bar: 'Daily from 16:00', drinks: 'Daily 11–23', kitchen: 'Lunch 12–15 · Dinner 17–22', spa: 'Tue–Sat 10–19', shop: 'Mon–Sat 10–18',
};
const SMALL_PRINT: Record<MenuKind, string> = {
  cafe: 'Oat, almond or whole milk at no extra cost. Please tell us about any allergies.',
  bar: 'Please drink responsibly. Ask us about allergens; we are happy to help.',
  drinks: 'Every drink can be made without alcohol. Ask us about allergens.',
  kitchen: 'Please tell us about any allergies or dietary needs before you order.',
  spa: 'Please arrive ten minutes early. Gift vouchers for every treatment.',
  shop: 'Prices include tax. Gift wrapping on request.',
};

/** The menu's sections, written for the kind of place, the brand's own range among them. */
export function menuContent(copy: BrandCopy, brandName: string): { kind: MenuKind; title: string; sections: MenuSection[]; hours: string; small: string } {
  const kind = menuKind(copy);
  const range = (copy.variants.length ? copy.variants : [brandName]).slice(0, 5);
  const own = (desc: string, from: number, step = 0.4) => range.map((v, i) => ({ name: v, desc, price: P(Math.round((from + i * step) * 10) / 10) }));
  const sections: MenuSection[] = (() => {
    switch (kind) {
      case 'cafe': return [
        { title: 'Espresso bar', items: items([['Espresso', 'A double shot, short and sweet', 3], ['Macchiato', 'Espresso marked with foam', 3.2], ['Flat white', 'Velvet milk, a double ristretto', 3.8], ['Cappuccino', 'Deep foam, cocoa if you like', 3.8]]) },
        { title: 'Brewed by the cup', items: own('From our roastery, as filter or pour-over', 4.2) },
        { title: 'From the oven', items: items([['Butter croissant', 'Laminated over three days', 3.2], ['Cardamom bun', 'Knotted, pearl sugar on top', 3.6], ['Sourdough toast', 'Cultured butter, house jam', 5.5], ['Banana bread', 'Toasted, with brown butter', 3.8]]) },
      ];
      case 'bar': return [
        { title: 'On tap', items: own('Ours, poured fresh', 6.2, 0.3) },
        { title: 'Also pouring', items: items([['House wine', 'Red, white or orange, by the glass', 7], ['Dry cider', 'From an orchard down the road', 6], ['Alcohol-free', 'Ask what is on this week', 4.5], ['Soft drinks', 'Cola, lemonade, ginger beer', 3.5]]) },
        { title: 'Snacks', items: items([['Salted pretzel', 'With mustard butter', 5], ['Fries', 'Rosemary salt, aioli', 5], ['House pickles', 'Whatever is in season', 4], ['Cheese board', 'Three cheeses, chutney, crackers', 14]]) },
      ];
      case 'drinks': return [
        { title: 'By the bottle', items: own('Ice cold, with a wedge', 3.8, 0) },
        { title: 'Mixed', items: items([['Spritz', 'Our soda, prosecco, an orange wheel', 8], ['Highball', 'Gin or whisky, our soda, lots of ice', 9], ['Float', 'Vanilla ice cream, your pick of soda', 5.5], ['Jug for the table', 'Any flavour, a litre, fresh fruit', 12]]) },
        { title: 'Bites', items: items([['Salted almonds', 'Roasted in house', 4], ['Focaccia', 'Olive oil, sea salt', 5], ['Fries', 'Skin on, with a dip', 5], ['Ice cream', 'Two scoops, a wafer', 4]]) },
      ];
      case 'kitchen': return [
        { title: 'Bowls', items: own('Noodles made daily, broth simmered overnight', 12.5, 0.5) },
        { title: 'Small plates', items: items([['Gyoza', 'Pork or mushroom, crisp bottoms', 7], ['Edamame', 'Sea salt and chilli', 5], ['Karaage', 'Fried chicken, lemon mayo', 8], ['Smashed cucumber', 'Sesame, black vinegar', 5]]) },
        { title: 'To drink', items: items([['Iced barley tea', 'Unsweetened, refilled', 3.5], ['Yuzu soda', 'Made in house', 4], ['Lager', 'Crisp, on tap', 6], ['Sake', 'Junmai, cold or warm', 8]]) },
      ];
      case 'spa': return [
        { title: 'Facials', items: items([['Signature facial', '60 min · cleanse, mask, massage', 85], ['Deep cleanse', '45 min · for congested skin', 65], ['Express glow', '30 min · before an evening out', 45]]) },
        { title: 'Body', items: items([['Full massage', '60 min · warm oils, slow pressure', 80], ['Back and shoulders', '30 min · where the tension sits', 45], ['Hand ritual', '30 min · scrub, mask, balm', 35]]) },
        { title: 'Take home', items: own(copy.descriptor, 28, 6) },
      ];
      default: return [
        { title: 'Our range', items: own(copy.descriptor, 35, 10) },
        { title: 'Services', items: items([['Gift wrapping', 'Paper, ribbon and a card', 3], ['Alterations', 'Hems and sleeves, in a week', 'from 12'], ['Personalising', 'Initials or a short name', 'from 15'], ['Delivery', 'Free over 60', 5]]) },
        { title: 'Care', items: items([['Repairs', 'Buttons, seams, small tears', 'from 8'], ['Cleaning', 'Gentle, by hand', 'from 10']]) },
      ];
    }
  })();
  return { kind, title: MENU_TITLE[kind], sections, hours: HOURS[kind], small: SMALL_PRINT[kind] };
}

/* -------------------------------------------------------------------------- */
/* Menu layout                                                                 */
/* -------------------------------------------------------------------------- */

interface Type { head: number; body: number; small: number }

/** Set sections into a column; returns the height used (`dry` measures only). */
function sectionsInto(pc: PC, col: Box, secs: MenuSection[], t: Type, ink: string, pop: string, dry: boolean, descInk = ink): number {
  let y = col.y;
  const nameSpec = { family: pc.head, weight: Math.max(500, pc.headWeight - 100), size: t.head };
  const descSpec = { family: pc.bodyFont, weight: 400, size: t.small };
  const capN = capHeight(nameSpec), capD = capHeight(descSpec);
  secs.forEach((sec, si) => {
    if (si) y += t.head * 1.6;
    const titleH = blockHeight(1, t.small, t.small * 1.2, capHeight({ family: pc.bodyFont, weight: 700 }));
    if (!dry) {
      text(pc, sec.title, { x: col.x, y, w: col.w, h: titleH + 2 }, { name: 'Section', font: pc.bodyFont, weight: 700, size: t.small, lead: t.small * 1.2, color: pop, caps: true, tracking: 170, autoFit: false });
      shape(pc, 'rect', { x: col.x, y: y + titleH + t.small * 0.55, w: col.w, h: Math.max(0.4, t.small * 0.06) }, ink, { name: 'Rule', opacity: 0.35 });
    }
    y += titleH + t.small * 1.5;
    sec.items.forEach((it, ii) => {
      if (ii) y += t.head * 0.75;
      const priceW = textWidth(it.price, nameSpec) + t.head * 0.6;
      const nameW = col.w - priceW;
      const nameLines = wrap(it.name, nameSpec, nameW).length;
      const nh = blockHeight(nameLines, t.head, t.head * 1.15, capN);
      const descLines = Math.min(2, wrap(it.desc, descSpec, col.w * 0.86).length);
      const dh = it.desc ? blockHeight(descLines, t.small, t.small * 1.35, capD) : 0;
      if (!dry) {
        text(pc, it.name, { x: col.x, y, w: nameW, h: nh + 2 }, { name: 'Item', font: pc.head, weight: nameSpec.weight, size: t.head, lead: t.head * 1.15, color: ink, autoFit: false, caps: pc.caps, tracking: pc.caps ? 30 : 0 });
        text(pc, it.price, { x: col.x + nameW, y, w: priceW, h: nh + 2 }, { name: 'Price', font: pc.head, weight: nameSpec.weight, size: t.head, lead: t.head * 1.15, color: ink, align: 'right', autoFit: false });
        if (it.desc) text(pc, it.desc, { x: col.x, y: y + nh + t.small * 0.3, w: col.w * 0.86, h: dh + 2 }, { name: 'Description', font: pc.bodyFont, weight: 400, size: t.small, lead: t.small * 1.35, color: descInk, opacity: 0.75, autoFit: false });
      }
      y += nh + (it.desc ? t.small * 0.3 + dh : 0);
    });
  });
  return y - col.y;
}

/** The largest type (up to `max`) at which the sections fit the column's height. */
function fitType(pc: PC, col: Box, secs: MenuSection[], max: number): Type {
  const at = (h: number): Type => ({ head: h, body: h * 0.9, small: Math.max(5.5, h * 0.72) });
  let lo = 5, hi = max;
  if (sectionsInto(pc, col, secs, at(hi), '', '', true) <= col.h) return at(hi);
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (sectionsInto(pc, col, secs, at(mid), '', '', true) <= col.h) lo = mid; else hi = mid;
  }
  return at(lo);
}

/** A block of the brand colour with the claim, a line of the story and the mark, for space the dishes leave. */
function feature(pc: PC, b: Box, ground: string) {
  const ink = pc.pal.ink(ground), pop = pc.pal.pop(ground);
  shape(pc, 'rect', b, ground, { name: 'Feature', radius: Math.min(b.w, b.h) * 0.06 } as Partial<ShapeElement>);
  const pad = Math.min(b.w, b.h) * 0.12;
  const inner: Box = { x: b.x + pad, y: b.y + pad, w: b.w - 2 * pad, h: b.h - 2 * pad };
  const head = clamp(inner.w * 0.11, 9, 40);
  stack(pc, inner, [
    { kind: 'logo', variant: 'mark', h: clamp(inner.h * 0.2, head * 1.2, head * 2.4), color: pop, color2: pop },
    { kind: 'gap', h: head * 0.8 },
    { kind: 'text', name: 'Claim', text: `${pc.copy.claim}.`, font: pc.head, weight: pc.headWeight, size: head, min: 7, lead: head * 1.04, maxLines: 3, color: ink, caps: pc.caps, flex: true, balance: true },
    { kind: 'gap', h: head * 0.6 },
    { kind: 'text', name: 'Story', text: firstSentence(pc.copy.blurb), font: pc.bodyFont, weight: 400, size: clamp(head * 0.36, 6, 12), lead: clamp(head * 0.36, 6, 12) * 1.45, maxLines: 4, color: ink, drop: 1 },
  ], { anchor: 'middle', align: 'left' });
}

/** The cover: the brand colour, its pattern, the logo, what the menu is. */
function cover(pc: PC, p: DielinePanel, title: string, ground: string) {
  const ink = pc.pal.ink(ground), pop = pc.pal.pop(ground);
  const b0 = pc.bleed;
  const left = p.x === 0, right = p.x + p.w >= pc.W - 0.5;
  shape(pc, 'rect', { x: p.x - (left ? b0 : 0), y: -b0, w: p.w + (left ? b0 : 0) + (right ? b0 : 0), h: pc.H + 2 * b0 }, ground, { name: 'Cover ground' });
  texture(pc, ground, ink, 0.9, { x: p.x - (left ? b0 : 0), y: -b0, w: p.w + (left ? b0 : 0) + (right ? b0 : 0), h: pc.H + 2 * b0 });
  const m = Math.max(p.safe, p.w * 0.12);
  const lw = p.w - 2 * m;
  const lh = Math.min(lw * 0.8, p.h * 0.34);
  logo(pc, 'stacked', { x: p.x + m, y: p.h * 0.3, w: lw, h: lh }, ink, pop, { name: 'Logo', finish: pc.look.foil ?? 'none' });
  const size = clamp(p.w * 0.032, 7, 14);
  text(pc, title, { x: p.x + m, y: p.h * 0.3 + lh + size * 2.4, w: lw, h: size * 1.6 }, { name: 'Menu title', font: pc.bodyFont, weight: 700, size, lead: size * 1.2, color: pop, align: 'center', caps: true, tracking: 260, autoFit: false });
  const small = clamp(p.w * 0.022, 6, 9);
  text(pc, pc.copy.web, { x: p.x + m, y: p.h - m - small * 1.4, w: lw, h: small * 1.6 }, { name: 'Web', font: pc.bodyFont, weight: 500, size: small, lead: small * 1.2, color: ink, align: 'center', tracking: 80, autoFit: false });
}

/** The back: the claim, the story, where and when. */
function backPage(pc: PC, p: DielinePanel, ground: string | null, hours: string, small: string) {
  const g = ground ?? pc.pal.background;
  const ink = pc.pal.ink(g), pop = pc.pal.pop(g);
  const m = Math.max(p.safe, p.w * 0.1);
  const x = p.x + m, w = p.w - 2 * m;
  const s = clamp(p.w * 0.024, 6.5, 10);
  const ct = pc.copy.contact;
  let y = p.h * 0.16;
  const head = clamp(p.w * 0.06, 12, 30);
  const claim = `${pc.copy.claim}.`;
  const headSpec = { family: pc.head, weight: pc.headWeight, size: head };
  const hl = Math.min(3, wrap(claim, headSpec, w).length);
  const hh = blockHeight(hl, head, head * 1.05, capHeight(headSpec));
  text(pc, claim, { x, y, w, h: hh + 4 }, { name: 'Claim', font: pc.head, weight: pc.headWeight, size: head, lead: head * 1.05, color: ink, caps: pc.caps });
  y += hh + s * 2;
  const story = wrap(pc.copy.blurb, { family: pc.bodyFont, weight: 400, size: s * 1.1 }, w).length;
  const sh = blockHeight(Math.min(story, 7), s * 1.1, s * 1.55, capHeight({ family: pc.bodyFont, weight: 400 }));
  text(pc, pc.copy.blurb, { x, y, w, h: sh + 4 }, { name: 'Story', font: pc.bodyFont, weight: 400, size: s * 1.1, lead: s * 1.55, color: ink });
  // Where and when, at the foot, beside a QR code to the website (the mark in its middle): at least
  // 18 mm, so a phone reads it across a table.
  const lines = [hours, ct.address, ct.phone, pc.copy.web];
  const blockH = lines.length * s * 1.5;
  const foot = p.h - m - blockH - s * 4;
  const top = foot - s * 2.2;
  const qs = Math.min(w * 0.36, Math.max(mm(18), blockH + s * 2.2));
  const tw = w - qs - s * 1.5;
  text(pc, 'Visit', { x, y: top, w: tw, h: s * 1.4 }, { name: 'Visit', font: pc.bodyFont, weight: 700, size: s * 0.9, lead: s * 1.1, color: pop, caps: true, tracking: 170, autoFit: false });
  text(pc, lines.join('\n'), { x, y: foot, w: tw, h: blockH + 2 }, { name: 'Contact', font: pc.bodyFont, weight: 400, size: s, lead: s * 1.5, color: ink, autoFit: false });
  text(pc, small, { x, y: p.h - m - s * 2.6, w, h: s * 2.8 }, { name: 'Small print', font: pc.bodyFont, weight: 400, size: s * 0.8, lead: s * 1.1, color: ink, opacity: 0.6, autoFit: false });
  qrCode(pc, p.x + p.w - m - qs, top + (blockH + s * 2.2 - qs) / 2, qs, g);
}

export function designMenu(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const W = surface.w, H = surface.h;
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal, look } = pc;
  const menu = menuContent(input.copy, input.kit.name);
  const paper = surface.substrate;
  const kraft = isDark(paper) || /^#b/i.test(paper);
  // Inside pages print on the paper itself (kraft or cream shows); covers take the brand colour.
  const brand = pal.role(look.ground, pal.primary) === pal.background ? pal.primary : pal.role(look.ground, pal.primary);
  const insideInk = kraft ? '#1d1a17' : contrast(pal.primary, paper) >= 3 ? pal.primary : pal.neutral;
  const insidePop = contrast(pal.accent, paper) >= 2 ? pal.accent : insideInk;
  const descInk = kraft ? insideInk : pal.ink(paper);
  const pagesOf = (ids: string[]) => surface.panels.filter((p) => ids.includes(p.id));

  const inside = (panels: DielinePanel[], secs: MenuSection[][], withHeader: boolean) => {
    const m = Math.max(panels[0].safe, panels[0].w * 0.1);
    let maxType = clamp(panels[0].w * 0.03, 7, 17);
    const last = panels[panels.length - 1];
    // The small print's size; the last column stops a clear line above it.
    const s = clamp(last.w * 0.02, 5.5, 8);
    const cols: { box: Box; secs: MenuSection[] }[] = [];
    panels.forEach((p, i) => {
      let top = p.y + m;
      if (withHeader && i === 0) {
        // A header: the lockup and the menu's title.
        const lh = clamp(p.w * 0.07, 14, 40);
        logoIn(pc, 'lockup', { x: p.x + m, y: top, w: p.w - 2 * m, h: lh }, lh, 'left', insideInk, insidePop);
        const ts = clamp(p.w * 0.022, 6.5, 10);
        text(pc, menu.title, { x: p.x + m, y: top + (lh - ts) / 2, w: p.w - 2 * m, h: ts * 1.5 }, { name: 'Menu title', font: pc.bodyFont, weight: 700, size: ts, lead: ts * 1.2, color: insidePop, align: 'right', caps: true, tracking: 220, autoFit: false });
        top += lh + m * 0.6;
      }
      const foot = p.y + p.h - m - (i === panels.length - 1 ? s * 5 : 0);
      cols.push({ box: { x: p.x + m, y: top, w: p.w - 2 * m, h: foot - top }, secs: secs[i] ?? [] });
    });
    // One type size across the spread: the largest every column takes.
    for (const c of cols) maxType = Math.min(maxType, fitType(pc, c.box, c.secs, maxType).head);
    const t: Type = { head: maxType, body: maxType * 0.9, small: Math.max(5.5, maxType * 0.72) };
    cols.forEach((c, i) => {
      const used = sectionsInto(pc, c.box, c.secs, t, insideInk, insidePop, true);
      sectionsInto(pc, c.box, c.secs, t, insideInk, insidePop, false, descInk);
      // What the dishes leave at the foot of the last page becomes a feature on the brand colour.
      const free = c.box.h - used - t.head * 2.5;
      if (i === cols.length - 1 && free > c.box.h * 0.28) {
        const fh = Math.min(free, c.box.w * 0.9);
        feature(pc, { x: c.box.x, y: c.box.y + c.box.h - fh, w: c.box.w, h: fh }, brand);
      }
    });
    text(pc, menu.small, { x: last.x + m, y: last.y + last.h - m - s * 2.6, w: last.w - 2 * m, h: s * 2.8 }, { name: 'Small print', font: pc.bodyFont, weight: 400, size: s, lead: s * 1.3, color: insideInk, opacity: 0.6, autoFit: false });
  };

  const [a, b, c] = menu.sections;
  if (surface.id === 'outside') {
    pc.background = null;
    const [back] = pagesOf(['back']), [front] = pagesOf(['front']);
    cover(pc, front, menu.title, brand);
    // The back on the paper, or the brand colour on kraft (dark type would sink into it).
    backPage(pc, back, paper, menu.hours, menu.small);
    return { elements: pc.els, background: null };
  }
  if (surface.id === 'inside') {
    pc.background = null;
    inside(pagesOf(['inside-left', 'inside-right']), [[a, b].filter(Boolean), [c].filter(Boolean)], true);
    return { elements: pc.els, background: null };
  }
  if (surface.id === 'front') {
    pc.background = null;
    const p = surface.panels[0];
    // Wide cards set the sections in two columns.
    if (p.w > mm(180)) {
      const m = Math.max(p.safe, p.w * 0.08), gutter = m * 0.6;
      const half: DielinePanel = { ...p, w: p.w / 2 };
      const lh = clamp(p.w * 0.045, 16, 44);
      logoIn(pc, 'lockup', { x: m, y: m, w: p.w - 2 * m, h: lh }, lh, 'center', insideInk, insidePop);
      const ts = clamp(p.w * 0.016, 6.5, 10);
      text(pc, menu.title, { x: m, y: m + lh + ts * 1.4, w: p.w - 2 * m, h: ts * 1.5 }, { name: 'Menu title', font: pc.bodyFont, weight: 700, size: ts, lead: ts * 1.2, color: insidePop, align: 'center', caps: true, tracking: 260, autoFit: false });
      const top = m + lh + ts * 5;
      const colsH = p.h - m - top - ts * 3;
      const boxes: Box[] = [{ x: m, y: top, w: half.w - m - gutter / 2, h: colsH }, { x: half.w + gutter / 2, y: top, w: half.w - m - gutter / 2, h: colsH }];
      const secs = [[a, b].filter(Boolean), [c].filter(Boolean)];
      let size = clamp(p.w * 0.024, 7, 16);
      boxes.forEach((bx, i) => { size = Math.min(size, fitType(pc, bx, secs[i], size).head); });
      const t: Type = { head: size, body: size * 0.9, small: Math.max(5.5, size * 0.72) };
      const used = Math.max(...boxes.map((bx, i) => sectionsInto(pc, bx, secs[i], t, insideInk, insidePop, true)));
      boxes.forEach((bx, i) => sectionsInto(pc, bx, secs[i], t, insideInk, insidePop, false, descInk));
      const free = colsH - used - t.head * 2.5;
      if (free > colsH * 0.24) {
        const fh = Math.min(free, p.h * 0.3);
        feature(pc, { x: m, y: top + colsH - fh, w: p.w - 2 * m, h: fh }, brand);
      }
      const s = clamp(p.w * 0.014, 5.5, 8);
      text(pc, menu.small, { x: m, y: p.h - m - s * 1.6, w: p.w - 2 * m, h: s * 2 }, { name: 'Small print', font: pc.bodyFont, weight: 400, size: s, lead: s * 1.3, color: insideInk, opacity: 0.6, align: 'center', autoFit: false });
      return { elements: pc.els, background: null };
    }
    inside([p], [[a, b, c].filter(Boolean)], true);
    return { elements: pc.els, background: null };
  }
  // A single card's back: the cover on the brand colour, with where and when below the logo.
  const p = surface.panels[0];
  pc.background = brand;
  cover(pc, p, menu.title, brand);
  const ink = pal.ink(brand);
  const s = clamp(p.w * 0.022, 6.5, 9);
  text(pc, [menu.hours, input.copy.contact.address].join('\n'), { x: p.w * 0.12, y: p.h * 0.78, w: p.w * 0.76, h: s * 3.4 }, { name: 'Visit', font: pc.bodyFont, weight: 400, size: s, lead: s * 1.5, color: ink, align: 'center', autoFit: false });
  return { elements: pc.els as Element[], background: pc.background };
}

/* -------------------------------------------------------------------------- */
/* Pavement sign (A-board)                                                     */
/* -------------------------------------------------------------------------- */

const BOARD_TITLE: Record<MenuKind, string> = { cafe: 'On today', bar: 'Pouring today', drinks: 'On today', kitchen: 'On today', spa: 'Treatments', shop: 'In store now' };

/**
 * A pavement sign's back: the lockup, what is on today with prices (two of the menu's sections, at
 * the largest size that fits), and the opening hours on the brand colour at the foot with a line
 * that asks people in. Read from a few metres, so few words and big type.
 */
export function designBoardBack(surface: DielineSurface, input: DesignInput): SurfaceArt {
  const W = surface.w, H = surface.h;
  const p = surface.panels[0];
  const pc = makeCanvas(input, { W, H, bleed: surface.bleed, print: true, safe: p.safe });
  const { pal, look } = pc;
  const menu = menuContent(input.copy, input.kit.name);
  const brand = pal.role(look.ground, pal.primary) === pal.background ? pal.primary : pal.role(look.ground, pal.primary);
  const ground = pal.background;
  pc.background = ground;
  const ink = contrast(pal.primary, ground) >= 3 ? pal.primary : pal.ink(ground);
  const pop = contrast(pal.accent, ground) >= 2 ? pal.accent : ink;
  const m = Math.max(p.safe, W * 0.09);
  const w = W - 2 * m;
  // The lockup and the board's title.
  const lh = Math.min(W * 0.12, H * 0.08);
  logoIn(pc, 'lockup', { x: m, y: m, w, h: lh }, lh, 'center', ink, pop);
  const ts = clamp(W * 0.026, 12, 60);
  const title = BOARD_TITLE[menu.kind];
  text(pc, title, { x: m, y: m + lh + ts * 1.8, w, h: ts * 1.5 }, { name: 'Board title', font: pc.bodyFont, weight: 700, size: ts, lead: ts * 1.2, color: pop, align: 'center', caps: true, tracking: 260, autoFit: false });
  // The hours on the brand colour, out to the edge (the frame covers the outer strip).
  const bandH = H * 0.2;
  const band: Box = { x: -pc.bleed, y: H - bandH, w: W + 2 * pc.bleed, h: bandH + pc.bleed };
  shape(pc, 'rect', band, brand, { name: 'Hours band' });
  texture(pc, brand, pal.ink(brand), 0.6, band);
  const bi = pal.ink(brand), bp = pal.pop(brand);
  stack(pc, { x: m, y: H - bandH + bandH * 0.14, w, h: bandH * 0.72 - Math.max(0, p.safe - (bandH * 0.14)) }, [
    { kind: 'text', name: 'Hours', text: menu.hours, font: pc.head, weight: pc.headWeight, size: clamp(W * 0.05, 14, 110), min: 10, lead: clamp(W * 0.05, 14, 110) * 1.1, maxLines: 2, color: bi, caps: pc.caps, flex: true },
    { kind: 'gap', h: ts * 0.9 },
    { kind: 'text', name: 'Address', text: input.copy.contact.address || input.copy.web, font: pc.bodyFont, weight: 500, size: ts * 0.95, lead: ts * 1.2, maxLines: 2, color: bi },
    { kind: 'gap', h: ts * 0.9 },
    { kind: 'text', name: 'Come in', text: 'Come on in →', font: pc.bodyFont, weight: 700, size: ts, lead: ts * 1.2, maxLines: 1, color: bp, caps: true, tracking: 180 },
  ], { align: 'center', anchor: 'middle' });
  // What is on, in the room between: two sections, a few lines each, as large as they fit.
  const top = m + lh + ts * 5;
  const col: Box = { x: m + w * 0.04, y: top, w: w * 0.92, h: H - bandH - ts * 2.5 - top };
  const secs = menu.sections.slice(0, 2).map((s) => ({ ...s, items: s.items.slice(0, 3) }));
  const t = fitType(pc, col, secs, clamp(W * 0.045, 14, 90));
  const used = sectionsInto(pc, col, secs, t, ink, pop, true);
  // Centred in the room it leaves.
  sectionsInto(pc, { ...col, y: col.y + Math.max(0, (col.h - used) / 2) }, secs, t, ink, pop, false, pal.ink(ground));
  return { elements: pc.els, background: ground };
}
