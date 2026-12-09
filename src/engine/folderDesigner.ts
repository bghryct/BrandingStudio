/**
 * Starter designs for the presentation folder (the letterhead insert and the business card in its
 * pocket take the letterhead's and the business card's own layouts, in designer.ts).
 *
 * Outside, three schemes (the variants cycle them):
 *  0. Brand colour all over with the pattern: the stacked logo and the claim on the front, the
 *     mark and the website on the back.
 *  1. The paper, with a band of the brand colour across the foot of both covers: the lockup at the
 *     top of the front, the claim large above the band.
 *  2. Brand colour with the mark large, cropped off the front's fore-edge; the lockup small above.
 * Kraft and uncoated cotton stay unprinted outside the band (the stock is the look).
 *
 * Inside: the story on the inside front (kicker, the mission, the blurb, the contact at the foot),
 * and the brand colour behind the pocket on the inside back; the pocket in the brand colour with
 * the lockup and website, the business card held in its slits on the right.
 */
import type { Product, SurfaceArt } from '../model/types';
import type { DielinePanel, DielineSurface } from '../products/types';
import type { DesignInput } from './designer';
import { optionsOf } from '../products';
import { folderGeometry } from '../products/folder';
import { suggestedCopy } from '../render/book/settings';
import { makeCanvas, logo, logoIn, shape, stack, text, texture, contrast, clamp, type Box } from './promo/kit';

export function designFolder(product: Product, surface: DielineSurface, input: DesignInput): SurfaceArt {
  const g = folderGeometry(optionsOf(product));
  const pc = makeCanvas(input, { W: surface.w, H: surface.h, bleed: surface.bleed, print: true, safe: surface.panels[0]?.safe ?? 0 });
  const { pal, look } = pc;
  const paper = surface.substrate;
  // The stock is the look on kraft and cotton: those keep the paper, with a band of the brand colour.
  const bare = g.stock.value === 'kraft' || g.stock.value === 'uncoated';
  const scheme = bare ? 1 : input.variant % 3;
  const brand = pal.role(look.ground, pal.primary) === pal.background ? pal.primary : pal.role(look.ground, pal.primary);
  const P = g.W;
  const body = clamp(P * 0.026, 7.5, 11);
  const head = clamp(P * 0.075, 18, 40);
  const at = (id: string) => surface.panels.find((p) => p.id === id)!;
  /** A panel's whole area, out to the bleed on the sheet's own edges. */
  const full = (p: DielinePanel, y0 = -pc.bleed, y1 = pc.H + pc.bleed): Box => {
    const l = p.x <= 0.5 ? pc.bleed : 0, r = p.x + p.w >= pc.W - 0.5 ? pc.bleed : 0;
    return { x: p.x - l, y: y0, w: p.w + l + r, h: y1 - y0 };
  };
  const all: Box = { x: -pc.bleed, y: -pc.bleed, w: pc.W + 2 * pc.bleed, h: pc.H + 2 * pc.bleed };
  // What the company does, under the logo: its tagline, not one product's descriptor.
  const what = pc.kit.tagline.trim() || pc.copy.descriptor;
  const claim = (() => { const c = (pc.copy.claim || pc.kit.tagline || '').trim(); return c && !/[.!?]$/.test(c) ? `${c}.` : c; })();

  if (surface.id === 'outside') {
    const front = at('front'), back = at('back');
    const m = Math.max(front.safe, P * 0.1);
    const fb: Box = { x: front.x + m, y: m, w: front.w - 2 * m, h: front.h - 2 * m };
    const bb: Box = { x: back.x + m, y: m, w: back.w - 2 * m, h: back.h - 2 * m };
    let ground = paper;
    if (scheme === 0 || scheme === 2) {
      ground = brand;
      shape(pc, 'rect', all, ground, { name: 'Ground' });
      texture(pc, ground, pal.ink(ground), scheme === 0 ? 0.9 : 0.5, all);
    }
    const ink = pal.ink(ground), pop = pal.pop(ground);
    if (scheme === 0) {
      text(pc, what, { x: fb.x, y: fb.y, w: fb.w, h: body * 2.6 }, { name: 'Descriptor', font: pc.bodyFont, weight: 700, size: body * 0.86, lead: body * 1.1, color: pop, align: 'center', caps: true, tracking: 220 });
      const lh = Math.min(fb.w * 0.8, front.h * 0.28);
      logo(pc, 'stacked', { x: fb.x, y: front.h * 0.27, w: fb.w, h: lh }, ink, pop, { name: 'Logo', finish: look.foil ?? 'none' });
      if (claim) stack(pc, { x: fb.x, y: front.h * 0.27 + lh + head, w: fb.w, h: fb.y + fb.h - body * 3 - (front.h * 0.27 + lh + head) }, [
        { kind: 'text', name: 'Claim', text: claim, font: pc.head, weight: pc.headWeight, size: head * 0.62, min: body, lead: head * 0.68, maxLines: 3, color: ink, caps: pc.caps, flex: true },
      ], { align: 'center', anchor: 'bottom' });
      text(pc, pc.copy.web, { x: fb.x, y: fb.y + fb.h - body * 1.6, w: fb.w, h: body * 1.8 }, { name: 'Web', font: pc.bodyFont, weight: 500, size: body * 0.9, lead: body, color: ink, align: 'center', tracking: 80, autoFit: false });
    } else if (scheme === 1) {
      // A band of the brand colour across the foot of both covers (and the spine).
      const split = pc.H * 0.72;
      const band: Box = { x: -pc.bleed, y: split, w: pc.W + 2 * pc.bleed, h: pc.H + pc.bleed - split };
      shape(pc, 'rect', band, brand, { name: 'Band' });
      texture(pc, brand, pal.ink(brand), 0.8, band);
      const lh = Math.min(fb.w * 0.5, mm2(14, P));
      logoIn(pc, 'lockup', { x: fb.x, y: fb.y, w: fb.w, h: lh }, lh, 'left', ink, pop);
      if (claim) stack(pc, { x: fb.x, y: fb.y + lh + head, w: fb.w * 0.92, h: split - m * 0.8 - (fb.y + lh + head) }, [
        { kind: 'text', name: 'Claim', text: claim, font: pc.head, weight: pc.headWeight, size: head, min: body * 1.4, lead: head * 1.04, maxLines: 4, color: ink, caps: pc.caps, flex: true },
      ], { align: 'left', anchor: 'bottom' });
      const bInk = pal.ink(brand);
      text(pc, pc.copy.web, { x: fb.x, y: split + (pc.H - split) / 2 - body, w: fb.w, h: body * 2 }, { name: 'Web', font: pc.bodyFont, weight: 600, size: body, lead: body * 1.1, color: bInk, align: 'left', tracking: 80, autoFit: false });
      const ms = (pc.H - split) * 0.42;
      logo(pc, 'mark', { x: bb.x + (bb.w - ms) / 2, y: split + (pc.H - split - ms) / 2, w: ms, h: ms }, bInk, pal.pop(brand), { name: 'Mark', finish: look.foil ?? 'none' });
    } else {
      // The mark, large, cropped off the front's fore-edge and foot.
      const s = front.h * 0.78;
      logo(pc, 'mark', { x: front.x + front.w - s * 0.62, y: front.h - s * 0.74, w: s, h: s }, pop, null, { name: 'Big mark', opacity: contrast(pop, ground) > 1.6 ? 0.9 : 0.35 });
      const lh = Math.min(fb.w * 0.55, mm2(15, P));
      logoIn(pc, 'lockup', { x: fb.x, y: fb.y, w: fb.w, h: lh }, lh, 'left', ink, pop, { name: 'Lockup' });
      text(pc, what, { x: fb.x, y: fb.y + lh + body * 1.6, w: fb.w * 0.7, h: body * 2.6 }, { name: 'Descriptor', font: pc.bodyFont, weight: 700, size: body * 0.86, lead: body * 1.15, color: ink, caps: true, tracking: 200, opacity: 0.85 });
    }
    // The back: the mark and the way to get in touch (scheme 1 has the mark in its band).
    if (scheme !== 1) {
      const ms = Math.min(bb.w * 0.22, mm2(22, P));
      logo(pc, 'mark', { x: bb.x + (bb.w - ms) / 2, y: back.h * 0.62, w: ms, h: ms }, ink, pop, { name: 'Back mark', finish: look.foil ?? 'none' });
    }
    const backInk = scheme === 1 ? pal.ink(brand) : ink;
    const ct = pc.copy.contact;
    const lines = [pc.copy.web, [ct.phone, ct.email].filter((s) => s?.trim()).join('   ·   ')].filter((s) => s.trim()).join('\n');
    text(pc, lines, { x: bb.x, y: bb.y + bb.h - body * 2.6, w: bb.w, h: body * 3 }, { name: 'Back contact', font: pc.bodyFont, weight: 500, size: body * 0.8, lead: body * 1.2, color: backInk, align: 'center', tracking: 60, autoFit: true, valign: 'bottom', opacity: 0.9 });
    // The spine: the name, reading down it.
    const spine = surface.panels.find((p) => p.role === 'side');
    if (spine && spine.w >= 9) {
      const fs = spine.w * 0.5;
      const len = pc.H * 0.5;
      const el = text(pc, pc.kit.name, { x: spine.x + spine.w / 2 - len / 2, y: pc.H * 0.25 + len / 2 - fs * 0.65, w: len, h: fs * 1.3 }, { name: 'Spine', font: pc.head, weight: pc.headWeight, size: fs, lead: fs * 1.1, color: ink, align: 'center', caps: pc.caps, tracking: 120, autoFit: true });
      el.rotation = 90;
    }
    return { elements: pc.els, background: scheme === 1 || bare ? null : ground };
  }

  if (surface.id === 'inside') {
    const left = at('inside-front'), right = at('inside-back');
    const story = input.story ?? suggestedCopy(input.kit);
    // The inside front: the story, on the paper (or a tint of the brand colour over a white stock).
    const ground = paper;
    const ink = pal.ink(ground), pop = pal.pop(ground);
    const m = Math.max(left.safe, P * 0.11);
    const b: Box = { x: left.x + m, y: m * 1.1, w: left.w - 2 * m, h: left.h - 2.2 * m };
    const ct = pc.copy.contact;
    const contact = [ct.phone, ct.email, pc.copy.web].filter((s) => s?.trim()).join('\n');
    stack(pc, { ...b, h: b.h - body * 7 }, [
      { kind: 'text', name: 'Kicker', text: pc.kit.name ? `Welcome to ${pc.kit.name}` : 'Welcome', font: pc.bodyFont, weight: 700, size: body * 0.82, lead: body, maxLines: 1, color: pop, caps: true, tracking: 200 },
      { kind: 'gap', h: body * 1.4 },
      { kind: 'text', name: 'Mission', text: story.mission, font: pc.head, weight: pc.headWeight, size: head * 0.62, min: body * 1.2, lead: head * 0.68, maxLines: 6, color: ink, caps: pc.caps, flex: true },
      { kind: 'gap', h: body * 1.8 },
      { kind: 'rule', w: b.w * 0.16, t: Math.max(0.75, body * 0.12), color: pop },
      { kind: 'gap', h: body * 1.6 },
      { kind: 'text', name: 'Story', text: pc.copy.blurb, font: pc.bodyFont, weight: 400, size: body, min: Math.min(body, 6.5), lead: body * 1.5, maxLines: 12, color: ink },
    ], { align: 'left', anchor: 'top' });
    const lh = body * 2.2;
    logoIn(pc, 'lockup', { x: b.x, y: b.y + b.h - body * 4.2 - lh, w: b.w * 0.5, h: lh }, lh, 'left', ink, pop, { name: 'Lockup' });
    text(pc, contact, { x: b.x, y: b.y + b.h - body * 3.8, w: b.w, h: body * 3.9 }, { name: 'Contact', font: pc.bodyFont, weight: 500, size: body * 0.8, lead: body * 1.2, color: ink, valign: 'bottom', opacity: 0.85 });
    // The inside back: the brand colour behind the pocket and the insert.
    const blk = full(right);
    shape(pc, 'rect', blk, brand, { name: 'Inside back' });
    texture(pc, brand, pal.ink(brand), 0.6, blk);
    const ms = Math.min(right.w * 0.2, mm2(30, P));
    logo(pc, 'mark', { x: right.x + (right.w - ms) / 2, y: (right.h - g.P) * 0.42 - ms / 2, w: ms, h: ms }, pal.ink(brand), pal.pop(brand), { name: 'Mark', opacity: 0.9 });
    return { elements: pc.els, background: ground };
  }

  // The pocket: a second brand colour (a step from the inside back behind it), the lockup and the
  // website on the left, clear of the card in its slits on the right.
  const pocketGround = [pal.secondary, pal.accent].find((c) => contrast(c, brand) >= 1.3 && contrast(c, paper) >= 1.3) ?? brand;
  const ground = pocketGround;
  shape(pc, 'rect', all, ground, { name: 'Ground' });
  texture(pc, ground, pal.ink(ground), 0.7, all);
  const ink = pal.ink(ground), pop = pal.pop(ground);
  const m = Math.max(surface.panels[0].safe, mm2(12, P));
  const room: Box = { x: m, y: m, w: g.slot.x - m * 1.8, h: surface.h - 2 * m };
  stack(pc, room, [
    { kind: 'logo', variant: 'lockup', h: Math.min(room.h * 0.26, room.w * 0.2), color: ink, color2: pop },
    { kind: 'gap', h: body * 1.6 },
    { kind: 'text', name: 'Claim', text: claim || pc.copy.descriptor, font: pc.head, weight: pc.headWeight, size: head * 0.5, min: body, lead: head * 0.55, maxLines: 2, color: ink, caps: pc.caps, flex: true },
    { kind: 'gap', h: body * 1.2 },
    { kind: 'text', name: 'Web', text: pc.copy.web, font: pc.bodyFont, weight: 600, size: body * 0.9, lead: body, maxLines: 1, color: pop, tracking: 80 },
  ], { align: 'left', anchor: 'middle' });
  return { elements: pc.els, background: ground };
}

/** Millimetres in pt, scaled with the folder (the US Letter folder is a touch wider than A4's). */
function mm2(v: number, P: number): number {
  return (v * 72) / 25.4 * (P / ((220 * 72) / 25.4));
}

