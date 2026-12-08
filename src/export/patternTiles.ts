/**
 * The brand pattern as seamless tiles: the brand mark repeat on the primary colour and on the
 * light ground, one repeat per tile (quarter marks in the corners, the small mark in the middle),
 * as SVG for Illustrator's Swatches panel or Figma fills and PNG for CSS backgrounds.
 */
import type { Project } from '../model/types';
import { makePattern } from '../model/factory';
import { compileElementLocal } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas } from '../render/canvasBackend';
import { brandColors } from '../engine/generators/logo';
import { ensureProjectFonts } from '../engine/fonts';
import { luminance } from '../lib/color';
import { canvasPng } from './logoPack';

/** One repeat, pt (an inch). */
const T = 72;
const PNG_PX = 1024;

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface PatternTile { name: string; svg: string; png: Blob }

export async function brandPatternTiles(project: Project): Promise<PatternTile[]> {
  await ensureProjectFonts(project);
  const c = brandColors(project.brand);
  const light = luminance(c.background) > 0.7 ? c.background : '#ffffff';
  // The second ink must differ from the first and show on the ground, or the repeat changes shape.
  const second = (ink: string, ground: string) => [c.accent, c.secondary, c.neutral, c.primary, light].find((x) => !same(x, ink) && !same(x, ground) && contrast(x, ground) >= 1.4) ?? (luminance(ground) > 0.5 ? '#16151a' : '#ffffff');
  const ways = [
    { name: 'on-primary', ground: c.primary, ink: contrast(light, c.primary) >= 2 ? light : luminance(c.primary) > 0.5 ? '#16151a' : '#ffffff' },
    { name: 'on-light', ground: light, ink: contrast(c.primary, light) >= 1.8 ? c.primary : c.neutral },
  ];
  const out: PatternTile[] = [];
  for (const w of ways) {
    const el = makePattern({ kind: 'mark-repeat', x: 0, y: 0, w: T, h: T, scale: T, density: 0.5, angle: 0, color: w.ink, color2: second(w.ink, w.ground), background: w.ground, seed: 1 });
    const prims = compileElementLocal(el, { project, product: null, surface: null });
    const body = primsToSvg(prims, { pxPerPt: 4, idPrefix: `pt${w.name.replace(/-/g, '')}`, outlineText: true });
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${T * 4}" height="${T * 4}" viewBox="0 0 ${T} ${T}">\n<title>${(project.brand.name || 'Brand').replace(/&/g, '&amp;').replace(/</g, '&lt;')} pattern, ${w.name.replace('-', ' ')}</title>\n${body}\n</svg>\n`;
    const png = await canvasPng(renderToCanvas(prims, { x: 0, y: 0, w: T, h: T }, PNG_PX / T));
    out.push({ name: w.name, svg, png });
  }
  return out;
}
