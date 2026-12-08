import React from 'react';
import clsx from 'clsx';
import { Box, Copy, Download, LoaderCircle, PenTool, Shuffle, Trash } from 'lucide-react';
import type { Product, Project } from '../../model/types';
import { SOCIAL_FORMATS } from '../../products/social';
import { dielineOf } from '../../products';
import { Select } from '../controls';
import { SurfaceThumb } from '../thumbs';
import { PostPreview, fitInto } from './PostPreview';
import { Popover, MenuItem, MenuLabel } from './Popover';
import { familyLabel, formatOf, shotSources } from './actions';

export const WELL_H = 228;
const FORMAT_OPTIONS = SOCIAL_FORMATS.map((f) => ({ value: f.id, label: `${f.label} · ${f.w} × ${f.h}`, group: f.group }));

/** Card width for a format: its true aspect at the well height, within limits. */
export const cardWidth = (w: number, h: number) => Math.round(Math.max(204, Math.min(472, (WELL_H * w) / h + 24)));

export interface CardActions {
  edit: (id: string) => void;
  select: (id: string) => void;
  shuffle: (id: string) => void;
  setFormat: (id: string, format: string) => void;
  exportOne: (id: string, format: 'png' | 'jpg', scale: 1 | 2) => void;
  shot: (id: string, sourceId: string) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
}

const iconBtn = 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100 disabled:opacity-35';

export function SocialCard({ project, product, active, zones, busy, look, act }: {
  project: Project; product: Product; active: boolean; zones: boolean; busy?: string; look: string; act: CardActions;
}) {
  const f = formatOf(product);
  const width = cardWidth(f.w, f.h);
  const fit = fitInto(f.w, f.h, width - 24, WELL_H - 24);
  const sources = shotSources(project);
  return (
    <div data-post={product.id} className={clsx('group/card flex shrink-0 flex-col rounded-lg border bg-ink-850 shadow-lg transition-colors', active ? 'border-rubric/80 ring-1 ring-rubric/40' : 'border-ink-700 hover:border-ink-500')} style={{ width }}>
      <div
        className="relative flex cursor-pointer items-center justify-center overflow-hidden rounded-t-lg bg-[#232227]"
        style={{ height: WELL_H }}
        onClick={() => act.select(product.id)}
        onDoubleClick={() => act.edit(product.id)}
        title="Click to select · double-click to edit in Design"
      >
        <div className="shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
          <PostPreview project={project} product={product} format={f} width={fit.w} height={fit.h} zones={zones} />
        </div>
        {!busy && (
          <button type="button" onClick={(e) => { e.stopPropagation(); act.edit(product.id); }}
            className="absolute bottom-2 right-2 inline-flex h-7 items-center gap-1.5 rounded-full bg-ink-950/85 px-3 text-[11px] font-medium text-ink-100 opacity-0 shadow-lg backdrop-blur transition-opacity hover:bg-rubric group-hover/card:opacity-100">
            <PenTool size={12} /> Edit in Design
          </button>
        )}
        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink-950/70 text-[11.5px] text-ink-100 backdrop-blur-[2px]">
            <LoaderCircle size={20} className="animate-spin text-rubric" />
            {busy}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1.5 border-t border-ink-700 p-2.5">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink-100" title={product.name}>{product.name}</span>
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink-400">{f.w} × {f.h}</span>
        </div>
        <Select className="-mt-0.5" value={f.id} options={FORMAT_OPTIONS} onChange={(v) => act.setFormat(product.id, v)} hint="Switch the format: the post is laid out again for the new size" />
        <div className="flex items-center gap-0.5">
          <span className="mr-auto truncate pr-1 text-[10.5px] text-ink-400" title="Layout family">{width >= 262 ? familyLabel(product, look) : ''}</span>
          <button type="button" className={iconBtn} title="Edit in Design" disabled={!!busy} onClick={() => act.edit(product.id)}><PenTool size={14} /></button>
          <button type="button" className={iconBtn} title="Try another layout" disabled={!!busy} onClick={() => act.shuffle(product.id)}><Shuffle size={14} /></button>
          <Popover width={250} align="right" button={({ toggle, ref, open }) => (
            <button ref={ref} type="button" className={clsx(iconBtn, open && 'bg-ink-700 text-ink-100')} title="Add a 3D product shot" disabled={!!busy} onClick={toggle}><Box size={14} /></button>
          )}>
            {(close) => (
              <div>
                <MenuLabel>Add a 3D shot of</MenuLabel>
                {sources.length ? sources.map((p) => (
                  <button key={p.id} type="button" onClick={() => { close(); act.shot(product.id, p.id); }}
                    className="flex w-full items-center gap-2 rounded-[5px] px-1.5 py-1 text-left hover:bg-ink-700">
                    <span className="flex h-8 w-11 shrink-0 items-center justify-center overflow-hidden rounded bg-[#2f2e34]">
                      <SurfaceThumb project={project} product={p} surfaceId={dielineOf(p).surfaces[0]?.id} width={44} height={32} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-ink-200">{p.name}</span>
                  </button>
                )) : <p className="px-2 py-2 text-[11px] leading-snug text-ink-400">Add a product (a can, bottle, box, bag…) to place a transparent 3D shot of it here.</p>}
                <p className="border-t border-ink-700 px-2 pb-1 pt-2 text-[10.5px] leading-snug text-ink-500">Rendered with your 3D view’s lighting, cut out, and placed on the layout’s stage.</p>
              </div>
            )}
          </Popover>
          <Popover width={210} align="right" button={({ toggle, ref, open }) => (
            <button ref={ref} type="button" className={clsx(iconBtn, open && 'bg-ink-700 text-ink-100')} title="Export" disabled={!!busy} onClick={toggle}><Download size={14} /></button>
          )}>
            {(close) => (
              <div>
                <MenuLabel>Export image</MenuLabel>
                {([['png', 1], ['png', 2], ['jpg', 1], ['jpg', 2]] as const).map(([fmt, sc]) => (
                  <MenuItem key={fmt + sc} onClick={() => { close(); act.exportOne(product.id, fmt, sc); }} hint={`${f.w * sc} × ${f.h * sc}`}>
                    <span className="w-8 font-medium uppercase">{fmt}</span><span className="text-ink-400">{sc}×</span>
                  </MenuItem>
                ))}
              </div>
            )}
          </Popover>
          <button type="button" className={iconBtn} title="Duplicate" disabled={!!busy} onClick={() => act.duplicate(product.id)}><Copy size={14} /></button>
          <button type="button" className={clsx(iconBtn, 'hover:text-[#f08a73]')} title="Delete" disabled={!!busy} onClick={() => act.remove(product.id)}><Trash size={14} /></button>
        </div>
      </div>
    </div>
  );
}
