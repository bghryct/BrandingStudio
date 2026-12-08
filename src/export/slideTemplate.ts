/**
 * The brand's presentation template (.pptx, for PowerPoint, Keynote and Google Slides): the brand
 * facts and images gathered here in the browser, the file written by pptx.ts.
 */
import type { Project } from '../model/types';
import { pptxFiles, type DeckFile, type DeckImage } from './pptx';
import { canvasPng, logoArt, logoArtCanvas, logoVariantsOf } from './logoPack';
import { patternWays } from './patternTiles';
import { brandColors } from '../engine/generators/logo';
import { ensureProjectFonts, getFamily } from '../engine/fonts';
import { brandCopy } from '../model/brands';
import { makePattern } from '../model/factory';
import { compileElementLocal } from '../render/compile';
import { renderToCanvas } from '../render/canvasBackend';
import { zipFiles } from '../lib/zip';

export const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

async function image(c: HTMLCanvasElement): Promise<DeckImage> {
  const blob = await canvasPng(c);
  return { png: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}

/** The brand pattern on its primary colourway at slide size (16:9). */
function patternSlide(project: Project): HTMLCanvasElement {
  const w = patternWays(project)[0];
  const W = 960, H = 540;
  const el = makePattern({ kind: 'mark-repeat', x: 0, y: 0, w: W, h: H, scale: 110, density: 0.5, angle: 0, color: w.ink, color2: w.ink2, background: w.ground, seed: 1 });
  return renderToCanvas(compileElementLocal(el, { project, product: null, surface: null }), { x: 0, y: 0, w: W, h: H }, 2);
}

/** The template's files (before zipping). */
export async function brandSlideFiles(project: Project): Promise<DeckFile[]> {
  await ensureProjectFonts(project);
  const k = project.brand;
  const c = brandColors(k);
  const copy = brandCopy(k);
  const variants = logoVariantsOf(project);
  const lock = variants[0];
  const full = logoArt(project, lock.id, lock.w, lock.h, 'full-colour');
  // The reversed logo without its ground: the slide is the ground.
  const reversed = { ...logoArt(project, lock.id, lock.w, lock.h, 'on-primary', { clearSpace: 0.02 }), background: null };
  const stacked = !k.logo.assetId && k.logo.mark !== 'none' ? variants.find((v) => v.id === 'stacked') : undefined;
  const closing = stacked ? { ...logoArt(project, stacked.id, stacked.w, stacked.h, 'on-primary', { clearSpace: 0.02 }), background: null } : null;
  const ct = copy.contact;
  return pptxFiles({
    name: k.name || 'Brand',
    tagline: k.tagline,
    colors: c,
    palette: k.palette.map((s) => ({ name: s.name, hex: s.hex })),
    fonts: { headline: getFamily(k.fonts.headline).name, body: getFamily(k.fonts.body).name },
    contact: [ct.email, ct.phone, copy.web].filter((x): x is string => !!x && !!x.trim()),
    date: new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    images: {
      logo: await image(logoArtCanvas(full, { long: 1200 })),
      logoOnPrimary: await image(logoArtCanvas(reversed, { long: 1200 })),
      ...(closing ? { closing: await image(logoArtCanvas(closing, { long: 1400 })) } : {}),
      pattern: await image(patternSlide(project)),
    },
  });
}

/** The template as a .pptx file. */
export async function brandSlideTemplate(project: Project): Promise<Blob> {
  const zip = await zipFiles((await brandSlideFiles(project)).map((f) => ({ name: f.name, data: f.data })));
  return new Blob([zip], { type: PPTX_TYPE });
}
