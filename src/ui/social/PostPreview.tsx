import React, { useMemo } from 'react';
import type { Product, Project } from '../../model/types';
import { dielineOf } from '../../products';
import { useFontStore } from '../../engine/fonts';
import { surfaceMarkup } from '../thumbs';
import type { SocialFormat } from '../../products/social';

/** Fit a w × h format into a box (true aspect). */
export function fitInto(w: number, h: number, maxW: number, maxH: number) {
  const k = Math.min(maxW / w, maxH / h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), k };
}

/** A live preview of a post at its true aspect, with the platform's safe zones over it. */
export function PostPreview({ project, product, format, width, height, zones }: {
  project: Project; product: Product; format: SocialFormat; width: number; height: number; zones: boolean;
}) {
  const version = useFontStore((s) => s.version);
  const surface = dielineOf(product).surfaces[0];
  const m = useMemo(() => (surface ? surfaceMarkup(project, product, surface.id, false, version) : null), [project, product, surface, version]);
  if (!surface || !m) return <div style={{ width, height }} />;
  const k = width / surface.w;
  return (
    <div className="relative" style={{ width, height }}>
      <svg width={width} height={height} viewBox={`0 0 ${surface.w} ${surface.h}`} preserveAspectRatio="xMidYMid meet" className="block">
        <g dangerouslySetInnerHTML={{ __html: m.html }} />
      </svg>
      {zones && (format.safe ?? []).map((z, i) => {
        const w = z.w * k, h = z.h * k;
        // A tall, narrow band (a cover's sides, cropped on phones) runs its label up the band.
        const upright = h > w * 1.6 && w < 70 && w > 15 && h > 54;
        const show = upright || (w > 54 && h > 15);
        return (
          <div key={i} title={z.label} className="absolute flex items-center justify-center overflow-hidden border border-dashed border-[#ff5a8a]/80"
            style={{
              left: z.x * k, top: z.y * k, width: w, height: h,
              background: 'repeating-linear-gradient(135deg, rgba(255,64,120,0.30) 0 1.5px, rgba(255,64,120,0.10) 1.5px 6px)',
            }}>
            {show && (upright
              ? <span className="max-h-full truncate rounded-sm bg-[#1b1a1f]/85 py-1 text-[8.5px] font-medium leading-[13px] text-[#ffc1d3]" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>{z.label}</span>
              : <span className="max-w-full truncate rounded-sm bg-[#1b1a1f]/85 px-1 text-[8.5px] font-medium leading-[13px] text-[#ffc1d3]">{z.label}</span>)}
          </div>
        );
      })}
    </div>
  );
}

/** A small glyph of a format's proportions. */
export function AspectGlyph({ w, h, size = 22, active }: { w: number; h: number; size?: number; active?: boolean }) {
  const f = fitInto(w, h, size, size * 0.8);
  return (
    <span className="inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size * 0.8 }}>
      <span className={active ? 'rounded-[2px] border border-rubric bg-rubric/25' : 'rounded-[2px] border border-ink-400/80 bg-ink-600/60'} style={{ width: Math.max(3, f.w), height: Math.max(3, f.h) }} />
    </span>
  );
}
