/**
 * The brand's illustrations as files: the scene at three shapes (landscape, portrait post and web
 * banner) and every motif on its own, each as an editable SVG and a PNG, with a README that briefs
 * an illustrator in the brand book's words.
 */
import type { Project } from '../model/types';
import type { Prim } from '../render/primitives';
import { primsToSvg } from '../render/svgString';
import { renderToCanvas } from '../render/canvasBackend';
import { illustrationDirection, illustrationScene, illustrationSpot, MOTIF_NAMES } from '../engine/illustration';
import { canvasPng, type PackFile } from './logoPack';

/** The scene's shapes (pt; the PNG is twice the size). */
export const SCENES: { id: string; label: string; w: number; h: number }[] = [
  { id: 'scene-landscape', label: '3:2, for covers, packs and slides', w: 1200, h: 800 },
  { id: 'scene-portrait', label: '4:5, for posts', w: 800, h: 1000 },
  { id: 'scene-banner', label: '16:9, for web headers and video', w: 1280, h: 720 },
];
const MOTIF = 512;

export const illustrationPackCount = (project: Project) => SCENES.length * 2 + illustrationDirection(project).motifs.length * 2 + 1;

function svgDoc(prims: Prim[], w: number, h: number, id: string, title: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
${primsToSvg(prims, { pxPerPt: 1, idPrefix: id })}
</svg>
`;
}

export async function writeIllustrationPack(project: Project, emit: (f: PackFile) => Promise<void>, o: { signal?: AbortSignal; onProgress?: (f: number, label: string) => void } = {}): Promise<void> {
  const d = illustrationDirection(project);
  const dir = 'Illustrations';
  const name = project.brand.name || 'The brand';
  const steps = SCENES.length + d.motifs.length;
  let done = 0;
  const tick = async (label: string) => {
    if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    o.onProgress?.(++done / steps, label);
    await new Promise((r) => setTimeout(r, 0));
  };
  for (const s of SCENES) {
    const box = { x: 0, y: 0, w: s.w, h: s.h };
    const prims = illustrationScene(d, box, { seed: 11 });
    await emit({ path: `${dir}/Scenes/${s.id}.svg`, data: svgDoc(prims, s.w, s.h, s.id, `${name}: scene, ${s.label}`) });
    await emit({ path: `${dir}/Scenes/${s.id}-${s.w * 2}px.png`, data: await canvasPng(renderToCanvas(prims, box, 2)) });
    await tick(s.id);
  }
  for (const [i, id] of d.motifs.entries()) {
    const box = { x: 0, y: 0, w: MOTIF, h: MOTIF };
    const prims = illustrationSpot(d, box, id, { disc: false, seed: 20 + i });
    const stem = `${String(i + 1).padStart(2, '0')}-${id}`;
    await emit({ path: `${dir}/Motifs/${stem}.svg`, data: svgDoc(prims, MOTIF, MOTIF, stem, `${name}: ${MOTIF_NAMES[id]}`) });
    await emit({ path: `${dir}/Motifs/${stem}-${MOTIF * 2}px.png`, data: await canvasPng(renderToCanvas(prims, box, 2)) });
    await tick(MOTIF_NAMES[id]);
  }
  await emit({
    path: `${dir}/README.txt`,
    data: [
      `${name} illustrations`,
      '',
      `Style: ${d.name}. ${d.styleText}`,
      '',
      `Line: ${d.lineText}`,
      `Colour: ${d.colourText}`,
      `Shape: ${d.shapeText}`,
      `Texture: ${d.textureText}`,
      '',
      'Scenes/   the brand scene, as SVG (editable shapes) and PNG at twice the size:',
      ...SCENES.map((s) => `          ${s.id}  ${s.label}`),
      `Motifs/   ${d.motifs.map((m) => MOTIF_NAMES[m].toLowerCase()).join(', ')}: one each, on a transparent ground`,
      '',
      `Do: ${d.dos.join('; ')}.`,
      `Don't: ${d.donts.join('; ')}.`,
      '',
      'The brand book’s Illustration pages show the style, the motifs and how they are used.',
      '',
    ].join('\n'),
  });
}
