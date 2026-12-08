/**
 * The brand facts the office templates (letter, invoice) share, gathered in the browser: name,
 * type colours that read on paper, typefaces, contact details, the letterhead's paper size and the
 * full-colour logo as PNG bytes.
 */
import type { Project } from '../model/types';
import { canvasPng, logoArt, logoArtCanvas, logoVariantsOf } from './logoPack';
import { brandColors } from '../engine/generators/logo';
import { ensureProjectFonts, getFamily } from '../engine/fonts';
import { brandCopy } from '../model/brands';
import { luminance, mix } from '../lib/color';

export const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

export interface OfficeBrand {
  name: string;
  /** '#rrggbb'. `heading`: a brand colour that reads as type on white; `rule` may be paler. */
  colors: { ink: string; heading: string; rule: string; muted: string; primary: string; onPrimary: string };
  fonts: { headline: string; body: string };
  contact: { name: string; title: string; phone: string; email: string; address: string; web: string };
  page: 'a4' | 'letter';
  logo: { png: Uint8Array; w: number; h: number };
}

export async function officeBrand(project: Project): Promise<OfficeBrand> {
  await ensureProjectFonts(project);
  const k = project.brand;
  const c = brandColors(k);
  const copy = brandCopy(k);
  const lock = logoVariantsOf(project)[0];
  const canvas = logoArtCanvas(logoArt(project, lock.id, lock.w, lock.h, 'full-colour'), { long: 1200 });
  const png = new Uint8Array(await (await canvasPng(canvas)).arrayBuffer());
  const ink = luminance(c.neutral) < 0.08 ? c.neutral : '#16151a';
  const heading = [c.primary, c.accent, c.secondary].find((x) => contrast(x, '#ffffff') >= 2.6) ?? ink;
  const rule = contrast(c.primary, '#ffffff') >= 1.4 ? c.primary : heading;
  // The paper size of the project's letterhead, when it has one.
  const sheet = project.products.find((p) => p.template === 'letterhead');
  return {
    name: k.name || 'Brand',
    colors: { ink, heading, rule, muted: mix(ink, '#ffffff', 0.45), primary: c.primary, onPrimary: luminance(c.primary) > 0.45 ? '#16151a' : '#ffffff' },
    fonts: { headline: getFamily(k.fonts.headline).name, body: getFamily(k.fonts.body).name },
    contact: { ...copy.contact, web: copy.web },
    page: sheet?.options?.size === 'letter' ? 'letter' : 'a4',
    logo: { png, w: canvas.width, h: canvas.height },
  };
}
