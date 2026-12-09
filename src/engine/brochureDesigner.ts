/**
 * Starter design for the trifold brochure. Outside: the cover on the brand colour, the back with how
 * to get in touch and a QR code to the website, and the flap (the first page seen when the cover
 * opens) with the brand's vision as a quote. Inside: the story, what the brand stands for and the
 * range. The words come from the brand book (mission, vision, values) and the brand's copy; every
 * line is a text frame to edit.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielinePanel, DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { suggestedCopy } from '../render/book/settings';
import { mm } from '../model/units';
import { makeCanvas, logo, logoIn, qrCode, shape, stack, text, texture, contrast, clamp, type Box, type PC, type StackItem } from './promo/kit';

export function designBrochure(_product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const pc = makeCanvas(input, { W: surface.w, H: surface.h, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal, look, copy } = pc;
  const story = input.story ?? suggestedCopy(input.kit);
  const paper = surface.substrate;
  // The brand colour for the cover and the blocks inside (a look on a white ground takes the primary).
  const brand = pal.role(look.ground, pal.primary) === pal.background ? pal.primary : pal.role(look.ground, pal.primary);
  // A second ground for the flap: the secondary colour when it stands apart from the paper and the cover.
  const feature = [pal.secondary, pal.accent, pal.neutral].find((c) => contrast(c, paper) >= 1.25 && contrast(c, brand) >= 1.25) ?? brand;
  const P = Math.max(...surface.panels.map((p) => p.w));
  const body = clamp(P * 0.031, 7.5, 12);
  const head = clamp(P * 0.085, 16, 36);

  /** A panel's whole area, out to the bleed on the sheet's own edges (never across a fold). */
  const full = (p: DielinePanel, y0 = -pc.bleed, y1 = pc.H + pc.bleed): Box => {
    const l = p.x <= 0.5 ? pc.bleed : 0, r = p.x + p.w >= pc.W - 0.5 ? pc.bleed : 0;
    return { x: p.x - l, y: y0, w: p.w + l + r, h: y1 - y0 };
  };
  const margin = (p: DielinePanel) => Math.max(p.safe, p.w * 0.11);
  const inner = (p: DielinePanel): Box => { const m = margin(p); return { x: p.x + m, y: m * 1.1, w: p.w - 2 * m, h: p.h - 2.2 * m }; };
  const kicker = (s: string, color: string): StackItem => ({ kind: 'text', name: s, text: s, font: pc.bodyFont, weight: 700, size: body * 0.82, lead: body, maxLines: 1, color, caps: true, tracking: 200 });
  const para = (name: string, s: string, color: string, maxLines: number, size = body, opacity = 1): StackItem => ({ kind: 'text', name, text: s, font: pc.bodyFont, weight: 400, size, min: Math.min(size, 6.5), lead: size * 1.5, maxLines, color, opacity });
  const headline = (name: string, s: string, color: string, size: number, maxLines: number): StackItem => ({ kind: 'text', name, text: s, font: pc.head, weight: pc.headWeight, size, min: size * 0.55, lead: size * 1.08, maxLines, color, caps: pc.caps, flex: true });

  for (const p of surface.panels) {
    const b = inner(p);
    if (p.id === 'cover') coverPanel(pc, p, full(p), brand, body, head);
    else if (p.id === 'back') {
      const ink = pal.ink(paper), pop = pal.pop(paper);
      // How to get in touch, and a QR code to the website at the foot: at least 20 mm, so a phone reads it.
      const qs = Math.max(mm(20), Math.min(b.w * 0.42, b.h * 0.24));
      const ct = copy.contact;
      const who = [ct.name, ct.title].filter(Boolean).join(', ');
      const lines = [ct.phone, ct.email, ct.address, copy.web].filter((s) => s && s.trim()).join('\n');
      stack(pc, { x: b.x, y: b.y, w: b.w, h: b.h - qs - body * 3 }, [
        { kind: 'logo', variant: 'stacked', h: Math.min(b.w * 0.5, b.h * 0.2), color: ink, color2: pop },
        { kind: 'gap', h: body * 3 },
        kicker('Get in touch', pop),
        { kind: 'gap', h: body * 0.8 },
        ...(who ? [{ ...para('Contact name', who, ink, 2), weight: 700 } as StackItem, { kind: 'gap', h: body * 0.3 } as StackItem] : []),
        para('Contact', lines, ink, 8),
      ], { align: 'center', anchor: 'middle' });
      qrCode(pc, p.x + (p.w - qs) / 2, b.y + b.h - qs, qs, paper);
    } else if (p.id === 'flap') {
      // The vision as a quote, on a ground of its own.
      const ink = pal.ink(feature), pop = pal.pop(feature);
      const g = full(p);
      shape(pc, 'rect', g, feature, { name: 'Flap ground' });
      texture(pc, feature, ink, 0.45, g);
      stack(pc, b, [
        { kind: 'text', name: 'Quote mark', text: '“', font: pc.head, weight: pc.headWeight, size: head * 2.6, lead: head * 2.6, maxLines: 1, color: pop, optical: false },
        headline('Vision', story.vision, ink, head * 0.74, 9),
        { kind: 'gap', h: body * 2 },
        { kind: 'rule', w: b.w * 0.18, t: Math.max(0.75, body * 0.12), color: pop },
        { kind: 'gap', h: body * 1.2 },
        kicker('Our vision', ink),
      ], { align: 'left', anchor: 'middle' });
    } else if (p.id === 'inside-left') {
      // The story above, the brand colour below with the mark.
      const ink = pal.ink(paper), pop = pal.pop(paper);
      const r = stack(pc, { ...b, h: p.h * 0.7 - b.y - body * 3 }, [
        kicker('Our story', pop),
        { kind: 'gap', h: body * 1.4 },
        headline('Mission', story.mission, ink, head * 0.6, 7),
        { kind: 'gap', h: body * 1.8 },
        { ...para('Story', copy.blurb, ink, 12), drop: 1 },
      ], { align: 'left', anchor: 'top' });
      // The block starts a few lines under the story (a short story leaves a bigger block).
      const split = clamp(r.y + r.h + body * 4, p.h * 0.52, p.h * 0.7);
      const blk = full(p, split, p.h + pc.bleed);
      shape(pc, 'rect', blk, brand, { name: 'Story block' });
      texture(pc, brand, pal.ink(brand), 0.7, blk);
      const mh = Math.min(p.w * 0.36, (p.h - split) * 0.42);
      logo(pc, 'mark', { x: p.x + (p.w - mh) / 2, y: split + (p.h - split - mh) / 2, w: mh, h: mh }, pal.ink(brand), pal.pop(brand), { name: 'Mark', finish: look.foil ?? 'none' });
    } else if (p.id === 'inside-middle') {
      const ink = pal.ink(paper), pop = pal.pop(paper);
      const values = story.values.slice(0, 4);
      const name = pc.kit.name.trim();
      // The values share the column: set once to measure, then again with the room spread between them.
      const items = (spread: number): StackItem[] => {
        const list: StackItem[] = [kicker('What we stand for', pop), { kind: 'gap', h: body * 1.4 }, headline('Values headline', name ? `What ${name} stands for.` : 'What we stand for.', ink, head * 0.66, 3), { kind: 'gap', h: body * 2.4 }];
        values.forEach((v, i) => list.push(
          { kind: 'rule', w: b.w, t: 0.6, color: ink },
          { kind: 'gap', h: body * 1.1 },
          { kind: 'text', name: `Value ${i + 1} number`, text: String(i + 1).padStart(2, '0'), font: pc.bodyFont, weight: 700, size: body * 0.86, lead: body, maxLines: 1, color: pop, tracking: 120 },
          { kind: 'gap', h: body * 0.5 },
          { kind: 'text', name: `Value ${i + 1}`, text: v.title, font: pc.head, weight: pc.headWeight, size: head * 0.5, min: body, lead: head * 0.54, maxLines: 2, color: ink, caps: pc.caps },
          { kind: 'gap', h: body * 0.6 },
          { ...para(`Value ${i + 1} text`, v.text, ink, 4, body, 0.85), drop: 1 },
          { kind: 'gap', h: body * 1.6 + spread },
        ));
        return list;
      };
      const mark = pc.els.length;
      const trial = stack(pc, b, items(0), { align: 'left', anchor: 'top' });
      pc.els.length = mark;
      stack(pc, b, items(clamp((b.h - trial.h) / Math.max(1, values.length), 0, body * 3)), { align: 'left', anchor: 'top' });
    } else if (p.id === 'inside-right') {
      rangePanel(pc, p, b, full(p, p.h * 0.76, p.h + pc.bleed), paper, brand, body, head);
    }
  }
  return { elements: pc.els, background: null };
}

/** The cover: the brand colour, the descriptor, the logo large and the claim. */
function coverPanel(pc: PC, p: DielinePanel, g: Box, ground: string, body: number, head: number) {
  const ink = pc.pal.ink(ground), pop = pc.pal.pop(ground);
  shape(pc, 'rect', g, ground, { name: 'Cover ground' });
  texture(pc, ground, ink, 0.9, g);
  const m = Math.max(p.safe, p.w * 0.12);
  const w = p.w - 2 * m;
  text(pc, pc.copy.descriptor, { x: p.x + m, y: m * 1.2, w, h: body * 3 }, { name: 'Descriptor', font: pc.bodyFont, weight: 700, size: body * 0.82, lead: body * 1.1, color: pop, align: 'center', caps: true, tracking: 220 });
  const lh = Math.min(w * 0.82, p.h * 0.3);
  logo(pc, 'stacked', { x: p.x + m, y: p.h * 0.26, w, h: lh }, ink, pop, { name: 'Logo', finish: pc.look.foil ?? 'none' });
  const claim = /[.!?]$/.test(pc.copy.claim.trim()) ? pc.copy.claim.trim() : `${pc.copy.claim.trim()}.`;
  stack(pc, { x: p.x + m, y: p.h * 0.26 + lh + head, w, h: p.h - m * 1.2 - body * 3 - (p.h * 0.26 + lh + head) }, [
    { kind: 'text', name: 'Claim', text: claim, font: pc.head, weight: pc.headWeight, size: head * 0.7, min: body, lead: head * 0.76, maxLines: 4, color: ink, caps: pc.caps, flex: true },
  ], { align: 'center', anchor: 'bottom' });
  text(pc, pc.copy.web, { x: p.x + m, y: p.h - m * 1.2 - body * 1.4, w, h: body * 1.8 }, { name: 'Web', font: pc.bodyFont, weight: 500, size: body * 0.86, lead: body, color: ink, align: 'center', tracking: 80, autoFit: false });
}

/** The range: each product with a dot of its colour; the lockup and website on the brand colour below. */
function rangePanel(pc: PC, p: DielinePanel, b: Box, blk: Box, paper: string, brand: string, body: number, head: number) {
  const { pal, copy } = pc;
  const ink = pal.ink(paper), pop = pal.pop(paper);
  const names = copy.variants.filter((s) => s.trim()).slice(0, 6);
  const top = stack(pc, { ...b, h: b.h * 0.4 }, [
    { kind: 'text', name: 'The range', text: names.length > 1 ? 'The range' : 'What we make', font: pc.bodyFont, weight: 700, size: body * 0.82, lead: body, maxLines: 1, color: pop, caps: true, tracking: 200 },
    { kind: 'gap', h: body * 1.4 },
    { kind: 'text', name: 'Range headline', text: copy.descriptor, font: pc.head, weight: pc.headWeight, size: head * 0.62, min: body, lead: head * 0.67, maxLines: 3, color: ink, caps: pc.caps, flex: true },
  ], { align: 'left', anchor: 'top' });
  // The rows share what is left above the block.
  const y0 = top.y + top.h + body * 2.4;
  const room = blk.y - body * 2 - y0;
  const n = Math.max(1, names.length);
  const rowH = Math.min(head * 1.45, room / n);
  const size = clamp(rowH * 0.36, Math.min(body, rowH * 0.6), head * 0.5);
  const dots = [pal.primary, pal.accent, pal.secondary, pal.neutral].filter((c) => contrast(c, paper) >= 1.3);
  names.forEach((name, i) => {
    const y = y0 + i * rowH;
    const d = size * 0.9;
    shape(pc, 'rect', { x: b.x, y: y + rowH - 0.5, w: b.w, h: 0.6 }, ink, { name: `Range rule ${i + 1}`, opacity: 0.25 });
    shape(pc, 'ellipse', { x: b.x, y: y + (rowH - d) / 2, w: d, h: d }, dots.length ? dots[i % dots.length] : ink, { name: `${name} colour` });
    text(pc, name, { x: b.x + d * 1.8, y: y + (rowH - size * 1.3) / 2, w: b.w - d * 1.8, h: size * 1.4 }, { name, font: pc.head, weight: pc.headWeight, size, lead: size * 1.1, color: ink, caps: pc.caps });
  });
  // What every one is made of, in the room the list leaves.
  const left = { x: b.x, y: y0 + n * rowH + body * 2.6, w: b.w, h: blk.y - body * 2 - (y0 + n * rowH + body * 2.6) };
  if (copy.ingredients.trim() && left.h > body * 7) {
    stack(pc, left, [
      { kind: 'text', name: 'Made with', text: names.length > 1 ? 'In every one' : 'Made with', font: pc.bodyFont, weight: 700, size: body * 0.82, lead: body, maxLines: 1, color: pop, caps: true, tracking: 200 },
      { kind: 'gap', h: body * 0.9 },
      { kind: 'text', name: 'Ingredients', text: copy.ingredients, font: pc.bodyFont, weight: 400, size: body * 0.9, min: 6.5, lead: body * 1.35, maxLines: 9, color: ink, opacity: 0.85 },
    ], { align: 'left', anchor: 'top' });
  }
  // The brand colour at the foot, with the lockup and the website.
  shape(pc, 'rect', blk, brand, { name: 'Range block' });
  texture(pc, brand, pal.ink(brand), 0.7, blk);
  const lh = Math.min(blk.h * 0.28, b.w * 0.2);
  const by = blk.y + (p.h - blk.y) / 2;
  logoIn(pc, 'lockup', { x: b.x, y: by - lh - body * 0.6, w: b.w, h: lh }, lh, 'left', pal.ink(brand), pal.pop(brand));
  text(pc, copy.web, { x: b.x, y: by + body * 0.6, w: b.w, h: body * 1.8 }, { name: 'Web', font: pc.bodyFont, weight: 500, size: body * 0.9, lead: body * 1.1, color: pal.ink(brand), tracking: 60, autoFit: false });
}
