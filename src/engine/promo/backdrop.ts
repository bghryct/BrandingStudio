/**
 * Video call backgrounds (Zoom, Teams, Meet): the brand behind the person on the call. The middle
 * of the frame, where the person sits, stays free of type; the logo heads the top-left corner (as
 * the other people on the call see it: only your own preview is mirrored), the brand's graphics
 * frame the edges, and the ground is calm enough for a face to read in front of it.
 *
 *   studio   the paper ground with a quiet pattern, a brand-colour panel with the badge
 *   colour   the brand colour edge to edge, the mark cropped large off a corner
 *   evening  a dark ground with an arch of the brand colour glowing behind the person
 */
import type { PC } from './kit';
import { bestOn, clamp, contrast, isDark, label, logo, logoIn, pattern, shape, texture } from './kit';
import { mix } from '../../lib/color';

export const BACKDROPS = [
  { id: 'studio', label: 'Studio' },
  { id: 'colour', label: 'Colour wall' },
  { id: 'evening', label: 'Evening' },
] as const;

export const backdropOf = (variant: number) => BACKDROPS[((variant % BACKDROPS.length) + BACKDROPS.length) % BACKDROPS.length];

/** The corner furniture every style shares: the logo top-left, the tagline under it, the web address bottom-left. */
function corner(pc: PC, ink: string, mute: string) {
  const { W, H } = pc;
  const x = Math.round(W * 0.045), y = Math.round(H * 0.07);
  const lh = H * 0.07;
  logoIn(pc, 'lockup', { x, y, w: W * 0.24, h: lh }, lh, 'left', ink, pc.pal.pop(pc.background ?? '#ffffff'), { name: 'Logo' });
  const size = clamp(H * 0.022, 14, 40);
  const tagline = pc.kit.tagline.trim() || pc.copy.claim.trim();
  if (tagline) label(pc, tagline, { x, y: y + lh + size * 1.2, w: W * 0.26, h: size * 1.6 }, { name: 'Tagline', font: pc.bodyFont, weight: 500, size, color: mute, tracking: 10 });
  if (pc.copy.web) label(pc, pc.copy.web, { x, y: H * 0.9, w: W * 0.24, h: size * 1.6 }, { name: 'Web address', font: pc.bodyFont, weight: 600, size: size * 0.92, color: mute, tracking: 40 });
}

export function backdrop(pc: PC): void {
  const { pal, look, W, H } = pc;
  const style = backdropOf(pc.variant).id;

  if (style === 'studio') {
    const ground = pal.background;
    pc.background = ground;
    texture(pc, ground, pal.ink(ground), 0.45);
    // A brand-colour panel down the right edge, patterned, with the badge in it.
    const px = Math.round(W * 0.8);
    const panel = { x: px, y: 0, w: W - px, h: H };
    const B = pal.primary;
    shape(pc, 'rect', panel, B, { name: 'Brand panel' });
    const kind = look.pattern ?? 'stripes';
    const pcol = bestOn([B], [pal.secondary, pal.accent, pal.background, pal.neutral]);
    pattern(pc, panel, kind, mix(pcol, B, 0.5), pal.accent, 0.28, look.patternScale * clamp(H / 300, 0.5, 6), { name: 'Panel pattern' });
    const d = panel.w * 0.62;
    const badgeCol = bestOn([B], [pal.background, pal.secondary, '#ffffff', pal.neutral]);
    logo(pc, 'badge', { x: panel.x + (panel.w - d) / 2, y: H * 0.36 - d / 2, w: d, h: d }, badgeCol, pal.pop(badgeCol), { name: 'Badge', finish: look.foil ?? 'none' });
    corner(pc, pal.ink(ground), mix(pal.ink(ground), ground, 0.4));
    return;
  }

  if (style === 'colour') {
    const ground = pal.primary;
    pc.background = ground;
    const ink = pal.ink(ground);
    // The mark, large and quiet, cropped off the bottom-right corner (well right of the person).
    const s = H * 1.05;
    logo(pc, 'mark', { x: W - s * 0.62, y: H - s * 0.7, w: s, h: s }, ink, ink, { name: 'Brand mark', opacity: 0.1, locked: false });
    corner(pc, ink, mix(ink, ground, 0.3));
    return;
  }

  // Evening: a dark ground, an arch of the brand colour glowing behind the person, a fine arch around it.
  const ground = isDark(pal.neutral) ? pal.neutral : '#16151a';
  pc.background = ground;
  const tone = contrast(pal.primary, ground) >= 1.6 ? pal.primary : pal.secondary;
  const aw = W * 0.4, top = H * 0.17;
  shape(pc, 'arch', { x: (W - aw) / 2, y: top, w: aw, h: H - top + 2 }, tone, {
    name: 'Arch', gradient: { kind: 'linear', angle: 90, stops: [{ offset: 0, color: mix(tone, ground, 0.12) }, { offset: 1, color: mix(tone, ground, 0.62) }] },
  });
  const o = W * 0.024;
  shape(pc, 'arch', { x: (W - aw) / 2 - o, y: top - o, w: aw + 2 * o, h: H - top + o + 2 }, null, { name: 'Arch line', stroke: mix(tone, ground, 0.35), strokeWidth: Math.max(2, H * 0.003) });
  const ink = bestOn([ground], ['#ffffff', pal.background, pal.secondary]);
  corner(pc, ink, mix(ink, ground, 0.35));
}
