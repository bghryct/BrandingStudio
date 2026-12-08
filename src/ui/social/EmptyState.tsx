import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Box, ImageDown, LayoutGrid, Plus, ScanLine, Sparkles } from 'lucide-react';
import type { Product, Project } from '../../model/types';
import { makeProduct } from '../../model/factory';
import { designProduct } from '../../engine/designer';
import { preparePromoFonts } from '../../engine/promoDesigner';
import { SOCIAL_FORMATS, SOCIAL_KIT } from '../../products/social';
import { Button } from '../controls';
import { PostPreview, fitInto } from './PostPreview';
import { Popover } from './Popover';
import { FormatPicker, GROUPS } from './FormatPicker';
import { presetOf } from './actions';
import { brandCopy } from '../../model/brands';

const SAMPLES: { id: string; variant: number; box: [number, number]; className: string }[] = [
  { id: 'story', variant: 0, box: [190, 338], className: '-rotate-[4deg] translate-y-3' },
  { id: 'ig-post', variant: 1, box: [282, 282], className: 'z-10' },
  { id: 'yt-thumb', variant: 2, box: [300, 169], className: 'rotate-[3deg] -translate-y-1' },
];

/** The view before any post exists: what a kit would look like, from this brand, and how to add it. */
export function EmptyState({ project, look, onKit, onAdd }: { project: Project; look: string; onKit: () => void; onAdd: (id: string) => void }) {
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    let live = true;
    void preparePromoFonts(project.brand).then(() => { if (live) setFonts((n) => n + 1); });
    return () => { live = false; };
  }, [project.brand]);
  const samples = useMemo(() => {
    const preset = presetOf(look);
    return SAMPLES.map((s) => {
      const p: Product = makeProduct('social', s.id, { format: s.id });
      p.surfaces = designProduct(p, { kit: project.brand, copy: brandCopy(project.brand), look: preset.look, variant: s.variant });
      return { ...s, p, f: SOCIAL_FORMATS.find((x) => x.id === s.id)! };
    });
  }, [project.brand, look, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  const platforms = GROUPS.length;
  const features = [
    { icon: <LayoutGrid size={15} />, title: `${SOCIAL_FORMATS.length} formats, ${platforms} platforms`, text: 'Posts, stories, covers, banners, link previews, email headers and display ads at their exact pixel size.' },
    { icon: <Sparkles size={15} />, title: 'Designed from your kit', text: 'Your logo, palette and typefaces in five layout families that adapt to every proportion.' },
    { icon: <ScanLine size={15} />, title: 'Platform safe zones', text: 'Copy stays clear of profile pictures, captions and buttons; the zones show on every preview.' },
    { icon: <Box size={15} />, title: '3D product shots', text: 'Drop a cut-out render of your can, bottle or box onto any post in one click.' },
    { icon: <ImageDown size={15} />, title: 'PNG or JPG, 1× or 2×', text: 'Export one post or all of them, ready to upload.' },
  ];
  return (
    <div className="scroll-thin flex h-full flex-col items-center overflow-y-auto px-6 py-10">
      <div className="flex w-full max-w-[980px] flex-col items-center">
        <div className="relative flex min-h-[360px] items-center justify-center gap-6">
          {samples.map((s) => {
            const fit = fitInto(s.f.w, s.f.h, s.box[0], s.box[1]);
            return (
              <div key={s.id} className={clsx('overflow-hidden rounded-md shadow-[0_18px_50px_rgba(0,0,0,0.55)] ring-1 ring-white/10 transition-transform', s.className)}>
                <PostPreview project={project} product={s.p} format={s.f} width={fit.w} height={fit.h} zones={false} />
              </div>
            );
          })}
        </div>
        <h2 className="mt-8 text-center text-[24px] font-bold tracking-[-0.01em] text-ink-100" style={{ fontFamily: 'var(--font-display)' }}>Your brand, ready for every feed</h2>
        <p className="mt-2 max-w-[600px] text-center text-[13px] leading-relaxed text-ink-300">
          One click adds a social media kit — {SOCIAL_KIT.length} posts, stories, covers and banners laid out from {project.brand.name}’s logo, colours and type. Open any of them in Design to make it yours, then export.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button variant="primary" className="h-9 px-4 text-[12.5px]" onClick={onKit}><Sparkles size={14} /> Add social media kit · {SOCIAL_KIT.length} formats</Button>
          <Popover width={300} button={({ toggle, ref }) => (
            <button ref={ref} type="button" onClick={toggle} className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-750 px-4 text-[12.5px] font-medium text-ink-100 hover:border-ink-500 hover:bg-ink-700">
              <Plus size={14} /> Add a single format
            </button>
          )}>
            {(close) => <FormatPicker have={new Set()} onPick={(id) => { close(); onAdd(id); }} />}
          </Popover>
        </div>
        <div className="mt-10 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {features.map((f) => (
            <div key={f.title} className="rounded-lg border border-ink-700 bg-ink-850/80 p-3">
              <div className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-rubric/15 text-rubric">{f.icon}</div>
              <div className="text-[12px] font-semibold text-ink-100">{f.title}</div>
              <p className="mt-0.5 text-[11px] leading-snug text-ink-400">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
