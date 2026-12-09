/**
 * The brand's icon set as files: SVG in the brand's colours and in black and white (the shapes
 * kept as circles and paths, so they stay editable), a 256 px PNG of each, and one SVG sprite
 * for the web, with a README on the line weight, the looks and the licence.
 */
import type { Project } from '../model/types';
import { brandIconSet, iconSprite, iconStyle, iconSvg, ICON_LOOKS } from '../engine/icons';
import { canvasPng, type PackFile } from './logoPack';
// Lucide's ISC licence asks for its notice in every copy of the icons.
import LUCIDE_LICENSE from '../../node_modules/lucide-react/LICENSE?raw';

const PNG = 256;

/** Files the icon pack writes. */
export const iconPackCount = (project: Project) => brandIconSet(project).length * 4 + 3;

async function svgPng(svg: string, size: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(size, size);
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d')!.drawImage(img, 0, 0, size, size);
    return await canvasPng(c);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function writeIconPack(project: Project, emit: (f: PackFile) => Promise<void>, o: { signal?: AbortSignal; onProgress?: (f: number, label: string) => void } = {}): Promise<void> {
  const set = brandIconSet(project);
  const st = iconStyle(project.brand);
  const dir = 'Brand icons';
  for (const [i, d] of set.entries()) {
    if (o.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const colour = iconSvg(d, st, { title: d.label });
    await emit({ path: `${dir}/SVG/${d.id}.svg`, data: colour });
    await emit({ path: `${dir}/SVG black/${d.id}.svg`, data: iconSvg(d, st, { color: '#000000', title: d.label }) });
    await emit({ path: `${dir}/SVG white/${d.id}.svg`, data: iconSvg(d, st, { color: '#ffffff', title: d.label }) });
    await emit({ path: `${dir}/PNG/${d.id}-${PNG}px.png`, data: await svgPng(iconSvg(d, st, { size: PNG }), PNG) });
    o.onProgress?.((i + 1) / (set.length + 1), d.label);
    await new Promise((r) => setTimeout(r, 0));
  }
  await emit({ path: `${dir}/brand-icons.svg`, data: iconSprite(set, st) });
  const look = ICON_LOOKS.find((l) => l.id === st.look)?.label ?? st.look;
  const name = project.brand.name || 'The brand';
  await emit({
    path: `${dir}/README.txt`,
    data: [
      `${name} icons`,
      '',
      `${set.length} icons on a 24 × 24 grid, ${st.stroke}-unit line, ${st.corners === 'round' ? 'round ends and corners' : 'square ends and sharp corners'}, ${look.toLowerCase()} look.`,
      '',
      'SVG/          in the brand colours',
      'SVG black/    one colour, for print and documents',
      'SVG white/    one colour, for dark grounds and photos',
      `PNG/          ${PNG} × ${PNG} px, transparent`,
      'brand-icons.svg  every icon as a <symbol>, for websites:',
      '              <svg width="24" height="24"><use href="brand-icons.svg#truck"/></svg>',
      '',
      'Draw new icons the same way: 2 units clear on every side, the one line weight, no fills.',
      'Never below 16 px on screen or 4 mm in print.',
      '',
      'Based on Lucide (https://lucide.dev): free to use, change and ship, including commercially;',
      'keep LICENSE-lucide.txt with the icons.',
      '',
    ].join('\n'),
  });
  await emit({ path: `${dir}/LICENSE-lucide.txt`, data: LUCIDE_LICENSE });
  o.onProgress?.(1, 'Sprite');
}
