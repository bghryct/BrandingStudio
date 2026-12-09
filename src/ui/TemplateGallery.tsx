import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Search, Sparkles, X } from 'lucide-react';
import { useStore } from '../store/store';
import { CATEGORIES, TEMPLATES, cutPath, dielineOf, getTemplate, templateDefaults } from '../products';
import type { ProductTemplate } from '../products/types';
import { polyToPath } from '../products/geom';
import { Toggle, useEscape } from './controls';
import { BRAND_PRESETS, brandCopy } from '../model/brands';
import { resolveBook } from '../render/book/settings';
import { designProduct } from '../engine/designer';
import { brandColors } from '../engine/generators/logo';
import { makeProduct } from '../model/factory';
import { useDesignStyle } from './panels/ProductPanel';
import { SurfaceThumb } from './thumbs';
import { SOCIAL_FORMATS, SOCIAL_KIT } from '../products/social';
import { addSocialKit, defaultLook, kitAddedNote } from './social/actions';
import type { Product, Project } from '../model/types';

/** The bare dieline (when new products start blank). */
function DielinePreview({ t }: { t: ProductTemplate }) {
  const svg = useMemo(() => {
    const d = t.dieline(templateDefaults(t));
    const s = d.surfaces[0];
    if (!s) return null;
    const ctx = s.context;
    let box = { x: -s.bleed, y: -s.bleed, w: s.w + 2 * s.bleed, h: s.h + 2 * s.bleed };
    if (ctx) {
      // Garments and bottles: frame the context drawing.
      const nums = ctx.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
      const x0 = Math.min(box.x, ...xs), y0 = Math.min(box.y, ...ys), x1 = Math.max(box.x + box.w, ...xs), y1 = Math.max(box.y + box.h, ...ys);
      box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    const pad = Math.max(box.w, box.h) * 0.06;
    return { s, box: { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad } };
  }, [t]);
  if (!svg) return null;
  const { s, box } = svg;
  const sw = Math.max(box.w, box.h) / 160;
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="h-full w-full">
      {s.context && <path d={s.context.d} fill="#3a3940" stroke="#6d6a74" strokeWidth={sw} />}
      {s.cut.map((p, i) => <path key={i} d={polyToPath(p)} fill={s.context ? 'rgba(61,220,132,0.15)' : '#ece7de'} stroke="none" />)}
      {s.cutKind !== 'none' && <path d={cutPath(s)} fill="none" stroke="#ff2d6f" strokeWidth={sw} />}
      {s.cutKind === 'none' && <rect x={0} y={0} width={s.w} height={s.h} fill="none" stroke="#3ddc84" strokeWidth={sw} strokeDasharray={`${sw * 4} ${sw * 3}`} />}
      {s.folds.map((f, i) => <polyline key={i} points={f.pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#19b5ff" strokeWidth={sw * 0.9} strokeDasharray={`${sw * 4} ${sw * 2.5}`} />)}
    </svg>
  );
}

/** The surface that shows a template best: the front, the label, the post … */
const HERO_SURFACES = ['front', 'label', 'body', 'post', 'poster', 'banner', 'sheet', 'front-label', 'wrap', 'panel'];
function heroSurface(p: Product): string {
  const ids = dielineOf(p).surfaces.map((s) => s.id);
  return HERO_SURFACES.find((id) => ids.includes(id)) ?? ids[0] ?? '';
}

/**
 * The template as it would arrive: designed with the current brand kit and starter style. Built
 * only once the card scrolls into view (designing every template up front took half a second).
 */
function DesignedPreview({ t, project, style }: { t: ProductTemplate; project: Project; style: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const product = useMemo(() => {
    if (!visible) return null;
    try {
      const preset = BRAND_PRESETS.find((b) => b.id === style) ?? BRAND_PRESETS[0];
      const p = makeProduct(t.id, t.name, t.branded?.(brandColors(project.brand)) ?? {});
      p.surfaces = designProduct(p, { kit: project.brand, copy: brandCopy(project.brand), look: preset.look, variant: 0, story: resolveBook(project) });
      return p;
    } catch {
      return null;
    }
  }, [visible, t, project.brand, project.book, style]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center">
      {product ? <SurfaceThumb project={project} product={product} surfaceId={heroSurface(product)} width={220} height={128} withCut className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]" /> : <DielinePreview t={t} />}
    </div>
  );
}

export default function TemplateGallery() {
  const [cat, setCat] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [starter, setStarter] = useState(true);
  const project = useStore((st) => st.project);
  useEscape(() => useStore.getState().setGalleryOpen(false));
  const style = useDesignStyle((st) => st.style);
  const s = useStore.getState;
  const q = query.trim().toLowerCase();
  const list = TEMPLATES.filter((t) => (cat === 'All' || t.category === cat) && (!q || `${t.name} ${t.category} ${t.description}`.toLowerCase().includes(q)));

  /** Add a product (designed from the brand kit when the switch is on); returns its id. */
  const addOne = (templateId: string, options: Record<string, string> = {}) => {
    // Designed from the brand, a product's own materials take its colours too (a bottle, a mug's inside).
    const branded = starter ? getTemplate(templateId).branded?.(brandColors(s().project.brand)) ?? {} : {};
    const id = s().addProduct(templateId, { ...branded, ...options });
    // A social product is named after its format ("Story · Reel · TikTok 9:16"), not "Social & digital 3".
    const fmt = templateId === 'social' ? SOCIAL_FORMATS.find((f) => f.id === (options.format ?? 'ig-post')) : null;
    if (fmt) s().update((d) => { const x = d.products.find((y) => y.id === id); if (x) x.name = fmt.label; }, { history: false });
    if (starter) {
      const preset = BRAND_PRESETS.find((b) => b.id === useDesignStyle.getState().style) ?? BRAND_PRESETS[0];
      const p = s().project.products.find((x) => x.id === id);
      if (p) {
        const art = designProduct(p, { kit: s().project.brand, copy: brandCopy(s().project.brand), look: preset.look, variant: s().project.products.length, story: resolveBook(s().project) });
        s().update((d) => { const x = d.products.find((y) => y.id === id); if (x) x.surfaces = art; }, { history: false });
      }
    }
    return id;
  };
  const add = (t: ProductTemplate) => {
    addOne(t.id);
    s().setGalleryOpen(false);
    s().setView('design');
    s().setRightTab('product');
    s().requestFit();
  };
  // The Social view's own kit: one undo step, the brand's matching look, fonts loaded first.
  const addKit = async () => {
    s().setGalleryOpen(false);
    s().setView('social');
    try {
      await addSocialKit(defaultLook(s().project), {
        onAdded: (ids, shots) => s().notify(kitAddedNote(ids.length, shots)),
        onError: (e) => s().notify(`The 3D shot could not be rendered: ${(e as Error)?.message ?? e}`, 'error'),
      });
    } catch (e) { s().notify(`The kit could not be added: ${(e as Error)?.message ?? e}`, 'error'); }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget) s().setGalleryOpen(false); }}>
      <div className="flex max-h-[min(880px,94vh)] w-[min(1180px,96vw)] flex-col overflow-hidden rounded-2xl border border-ink-600 bg-ink-850 shadow-2xl">
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-ink-700 px-5 py-4">
          <div className="mr-auto">
            <h2 className="text-[17px] font-semibold tracking-tight text-ink-100">Add to your brand</h2>
            <p className="text-[11.5px] text-ink-400">Packaging with real dielines, apparel, stationery, signage and every social format — designed from your brand kit.</p>
          </div>
          <label className="flex h-8 w-56 items-center gap-2 rounded-lg border border-ink-700 bg-ink-900 px-2.5 text-ink-400 focus-within:border-ink-500">
            <Search size={13} />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: can, box, poster, story…" className="h-full w-full bg-transparent text-[12px] text-ink-100 outline-none placeholder:text-ink-500" />
          </label>
          <Toggle label="Design it from the brand kit" checked={starter} onChange={setStarter} />
          <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-300 hover:bg-ink-700" onClick={() => s().setGalleryOpen(false)} title="Close (Esc)"><X size={16} /></button>
        </div>
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-ink-700 px-5 py-2.5">
          {['All', ...CATEGORIES].map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={clsx('h-7 shrink-0 rounded-full px-3 text-[11.5px] transition-colors', cat === c ? 'bg-rubric text-white' : 'bg-ink-800 text-ink-300 hover:bg-ink-750 hover:text-ink-100')}>{c}</button>
          ))}
        </div>
        <div className="scroll-thin grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto p-5 sm:grid-cols-3 lg:grid-cols-4">
          {(cat === 'All' || cat === 'Social') && !q && (
            <button type="button" onClick={() => void addKit()} className="group flex flex-col overflow-hidden rounded-xl border border-rubric/50 bg-gradient-to-br from-rubric/25 to-ink-800 text-left transition hover:border-rubric">
              <div className="flex h-36 items-center justify-center gap-1.5 p-4">
                {[[30, 54], [44, 44], [30, 38], [62, 24]].map(([w, h], i) => <span key={i} className="rounded-[4px] border border-white/25 bg-white/10" style={{ width: w, height: h }} />)}
              </div>
              <div className="p-3">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-100"><Sparkles size={13} className="text-rubric" /> Social media kit</div>
                <p className="mt-1 text-[10.5px] leading-snug text-ink-300">{SOCIAL_KIT.length} formats at once: posts, story, covers, banners, thumbnail, pin, link preview and email header.</p>
              </div>
            </button>
          )}
          {list.map((t) => (
            <button key={t.id} type="button" onClick={() => add(t)} className="group flex flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-800 text-left transition hover:-translate-y-0.5 hover:border-rubric hover:shadow-xl">
              <div className="flex h-36 items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#34333a,#232227)] p-3">
                {starter ? <DesignedPreview t={t} project={project} style={style} /> : <DielinePreview t={t} />}
              </div>
              <div className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-ink-100">{t.name}</span>
                  <span className="shrink-0 rounded-full bg-ink-700 px-2 py-0.5 text-[9.5px] uppercase tracking-wide text-ink-400">{t.category}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-ink-400">{t.description}</p>
              </div>
            </button>
          ))}
          {!list.length && <p className="col-span-full py-16 text-center text-[12px] text-ink-400">Nothing matches “{query}”.</p>}
        </div>
      </div>
    </div>
  );
}
