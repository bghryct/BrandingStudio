/**
 * The brand's letter template (.docx, for Word, Pages and Google Docs): the brand facts and logo
 * gathered here in the browser, the file written by docx.ts.
 */
import type { Project } from '../model/types';
import { docxFiles, type LetterFile } from './docx';
import { canvasPng, logoArt, logoArtCanvas, logoVariantsOf } from './logoPack';
import { brandColors } from '../engine/generators/logo';
import { ensureProjectFonts, getFamily } from '../engine/fonts';
import { brandCopy } from '../model/brands';
import { luminance, mix } from '../lib/color';
import { zipFiles } from '../lib/zip';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** The template's files (before zipping). */
export async function brandLetterFiles(project: Project): Promise<LetterFile[]> {
  await ensureProjectFonts(project);
  const k = project.brand;
  const c = brandColors(k);
  const copy = brandCopy(k);
  const lock = logoVariantsOf(project)[0];
  const canvas = logoArtCanvas(logoArt(project, lock.id, lock.w, lock.h, 'full-colour'), { long: 1200 });
  const png = new Uint8Array(await (await canvasPng(canvas)).arrayBuffer());
  const ink = luminance(c.neutral) < 0.08 ? c.neutral : '#16151a';
  // The brand colour that reads as type on paper, for headings; the rule may be paler.
  const heading = [c.primary, c.accent, c.secondary].find((x) => contrast(x, '#ffffff') >= 2.6) ?? ink;
  const rule = contrast(c.primary, '#ffffff') >= 1.4 ? c.primary : heading;
  // The paper size of the project's letterhead, when it has one.
  const sheet = project.products.find((p) => p.template === 'letterhead');
  const page = sheet?.options?.size === 'letter' ? 'letter' : 'a4';
  return docxFiles({
    name: k.name || 'Brand',
    colors: { ink, rule, heading, muted: mix(ink, '#ffffff', 0.45) },
    fonts: { headline: getFamily(k.fonts.headline).name, body: getFamily(k.fonts.body).name },
    contact: { ...copy.contact, web: copy.web },
    page,
    logo: { png, w: canvas.width, h: canvas.height },
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  });
}

/** The template as a .docx file. */
export async function brandLetterTemplate(project: Project): Promise<Blob> {
  const zip = await zipFiles((await brandLetterFiles(project)).map((f) => ({ name: f.name, data: f.data })));
  return new Blob([zip], { type: DOCX_TYPE });
}
