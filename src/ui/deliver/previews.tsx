import React, { useMemo } from 'react';
import clsx from 'clsx';
import type { Project } from '../../model/types';
import { useFontStore } from '../../engine/fonts';
import { logoPreviewSvg, logoVariantsOf, LOGO_COLOURWAYS, type LogoColourway } from '../../export/logoPack';
import { paletteColors } from '../../export/palette';
import { luminance } from '../../lib/color';

const PAPER = '#f4f2ee';
const DARK = '#2a292e';

function LogoTile({ project, variant, colourway, className, ground }: { project: Project; variant: Parameters<typeof logoPreviewSvg>[1]; colourway: LogoColourway; className?: string; ground: string }) {
  const version = useFontStore((s) => s.version);
  const pv = useMemo(() => {
    try { return logoPreviewSvg(project, variant, colourway); } catch { return null; }
  }, [project.brand, project.assets, variant, colourway, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const bg = pv?.background ?? ground;
  return (
    <div className={clsx('flex items-center justify-center overflow-hidden rounded-lg', className)} style={{ background: bg }}>
      {pv && (
        <svg viewBox={`${pv.box.x} ${pv.box.y} ${pv.box.w} ${pv.box.h}`} className="h-[62%] w-[78%]" preserveAspectRatio="xMidYMid meet" aria-hidden>
          <g dangerouslySetInnerHTML={{ __html: pv.markup }} />
        </svg>
      )}
    </div>
  );
}

/** Every logo variant in full colour on paper. */
export function LogoVariants({ project }: { project: Project }) {
  const variants = logoVariantsOf(project);
  return (
    <div className={clsx('grid gap-2', variants.length > 3 ? 'grid-cols-3 lg:grid-cols-6' : 'grid-cols-2')}>
      {variants.map((v) => (
        <figure key={v.id} className="min-w-0">
          <LogoTile project={project} variant={v.id} colourway="full-colour" ground={PAPER} className="aspect-[4/3] ring-1 ring-black/5" />
          <figcaption className="mt-1 truncate text-center text-[10px] text-ink-400">{v.label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** The lockup in each colourway, on the ground it is meant for. */
export function LogoColourways({ project }: { project: Project }) {
  const lead = logoVariantsOf(project)[0].id;
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {LOGO_COLOURWAYS.map((c) => (
        <figure key={c.id} className="min-w-0" title={c.hint}>
          <LogoTile project={project} variant={lead} colourway={c.id} ground={c.id === 'white' ? DARK : PAPER} className={clsx('aspect-[5/2]', c.id === 'white' ? 'ring-1 ring-white/10' : 'ring-1 ring-black/5')} />
          <figcaption className="mt-1 truncate text-center text-[10px] text-ink-400">{c.label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** The palette as a strip of swatches with name and HEX. */
export function PaletteStrip({ project }: { project: Project }) {
  const colors = paletteColors(project.brand.palette);
  if (!colors.length) return <div className="text-[11px] text-ink-500">The palette is empty: add colours in the Brand tab.</div>;
  return (
    <div className="flex h-[76px] overflow-hidden rounded-lg ring-1 ring-white/5">
      {colors.map((c) => {
        const on = luminance(c.hex) > 0.45 ? 'rgba(22,21,26,0.85)' : 'rgba(255,255,255,0.92)';
        return (
          <div key={c.slug} className="flex min-w-0 flex-1 flex-col justify-end p-2" style={{ background: c.hex, color: on }} title={`${c.name} · ${c.hex.toUpperCase()}${c.spot ? ` · ${c.spot}` : ''}`}>
            <div className="truncate text-[11px] font-semibold leading-tight">{c.name}</div>
            <div className="truncate font-mono text-[9.5px] leading-tight opacity-80">{c.hex.toUpperCase()}{c.role ? ` · ${c.role}` : ''}</div>
          </div>
        );
      })}
    </div>
  );
}

/** A few dots of the palette (header). */
export function PaletteDots({ project }: { project: Project }) {
  return (
    <div className="flex -space-x-1.5">
      {project.brand.palette.slice(0, 6).map((s) => <span key={s.id} className="h-5 w-5 rounded-full border-2 border-ink-900" style={{ background: s.hex }} title={s.name} />)}
    </div>
  );
}
