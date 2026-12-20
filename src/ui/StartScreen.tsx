import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, FilePlus, FolderOpen, X, Palette, PenTool, Box, BookOpen, Megaphone, PackageCheck, Clapperboard } from 'lucide-react';
import { useStore } from '../store/store';
import { BRAND_PRESETS, type BrandPreset } from '../model/brands';
import { createBlankProject, createStarterProject } from '../model/defaults';
import { makeLogo } from '../model/factory';
import { compileElementLocal } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { ensureFamily, useFontStore } from '../engine/fonts';
import { luminance } from '../lib/color';
import { loadProjectFile } from './projectIO';
import { DirectionsFlow } from './DirectionsFlow';

/** A starter brand as a little brand card: its logo on its primary colour, and its palette. */
function PresetCard({ preset, onPick }: { preset: BrandPreset; onPick: () => void }) {
  const version = useFontStore((s) => s.version);
  const kit = preset.kit;
  const primary = kit.palette.find((s) => s.role === 'primary')?.hex ?? '#16151a';
  const on = luminance(primary) > 0.45 ? '#16151a' : '#ffffff';
  useEffect(() => { void ensureFamily(kit.fonts.headline); void ensureFamily(kit.fonts.body); }, [kit]);
  const logo = useMemo(() => {
    const project = { ...createBlankProject(), brand: kit };
    const el = makeLogo({ variant: 'stacked', x: 0, y: 0, w: 300, h: 180, color: on, color2: kit.palette.find((s) => s.role === 'accent')?.hex ?? on });
    try { return primsToSvg(compileElementLocal(el, { project, product: null, surface: null }), { pxPerPt: 1, idPrefix: `start${preset.id}` }); } catch { return ''; }
  }, [kit, on, preset.id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button type="button" onClick={onPick} className="group flex flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-850 text-left transition hover:-translate-y-0.5 hover:border-ink-400 hover:shadow-2xl">
      <div className="relative flex h-36 items-center justify-center" style={{ background: primary }}>
        <svg viewBox="0 0 300 180" className="h-[78%] w-[78%]"><g dangerouslySetInnerHTML={{ __html: logo }} /></svg>
        <div className="absolute bottom-2 right-2 flex gap-1">{kit.palette.slice(0, 5).map((s) => <span key={s.id} className="h-3 w-3 rounded-full border border-black/15" style={{ background: s.hex }} />)}</div>
      </div>
      <div className="flex items-start gap-2 p-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-ink-100">{preset.label}</div>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-400">{preset.summary}</p>
        </div>
        <ArrowRight size={15} className="mt-0.5 shrink-0 text-ink-500 transition group-hover:translate-x-0.5 group-hover:text-rubric" />
      </div>
    </button>
  );
}

const STEPS = [
  { icon: <Palette size={15} />, title: 'Brand kit', text: 'Name, logo, colours and type' },
  { icon: <PenTool size={15} />, title: 'Design', text: 'Packaging, apparel, print on real dielines' },
  { icon: <Box size={15} />, title: '3D', text: 'Photoreal mockups, stills and video' },
  { icon: <BookOpen size={15} />, title: 'Brand book', text: 'Guidelines as a PDF' },
  { icon: <Megaphone size={15} />, title: 'Social', text: 'Every platform, every size' },
  { icon: <Clapperboard size={15} />, title: 'Film', text: 'A brand reel with music' },
  { icon: <PackageCheck size={15} />, title: 'Deliver', text: 'One download with everything' },
];

/** First-run and File › Start screen: pick a starter brand, start blank or open a project. */
export function StartScreen() {
  const open = useStore((s) => s.startOpen);
  const brief = useStore((st) => st.incomingBrief);
  const fileRef = useRef<HTMLInputElement>(null);
  const s = useStore.getState;
  if (!open) return null;
  const done = () => { try { localStorage.setItem('brs.started', '1'); } catch { /* storage blocked */ } useStore.setState({ incomingBrief: null }); s().setStartOpen(false); };
  const pick = (id: string) => { s().replaceProject(createStarterProject(id), { undoable: true }); s().setView('design'); done(); };
  const blank = () => { s().replaceProject(createBlankProject(), { undoable: true }); s().setView('identity'); done(); };
  return (
    <div className="fixed inset-0 z-[250] overflow-y-auto bg-ink-950/96 backdrop-blur-md">
      <div className="mx-auto flex min-h-full max-w-[1120px] flex-col px-6 py-10">
        <div className="flex items-start gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-rubric">Branding Studio</div>
            <h1 className="mt-2 text-[34px] font-semibold leading-[1.1] tracking-tight text-ink-100" style={{ fontFamily: 'var(--font-display)' }}>Build a whole brand, from logo to launch.</h1>
            <p className="mt-2 max-w-[640px] text-[13px] leading-relaxed text-ink-300">Design the identity, put it on real packaging and products, see it in photoreal 3D, write the brand book, make every social post, cut a brand film — and hand it all over in one download. Everything runs in your browser.</p>
          </div>
          <button type="button" title="Close" onClick={done} className="rounded-lg p-2 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X size={18} /></button>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
          {STEPS.map((st, i) => (
            <div key={st.title} className="rounded-xl border border-ink-800 bg-ink-900/70 p-3">
              <div className="flex items-center gap-2 text-ink-200"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink-800 text-[10px] font-semibold text-ink-300">{i + 1}</span>{st.icon}<span className="text-[12px] font-semibold">{st.title}</span></div>
              <p className="mt-1.5 text-[11px] leading-snug text-ink-400">{st.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-8"><DirectionsFlow key={brief ? `${brief.name}|${brief.what ?? ''}|${brief.category ?? ''}|${(brief.personalities ?? []).join(',')}` : 'idea'} onDone={done} /></div>

        <h2 className="mb-3 mt-9 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-400">Or start from a finished brand</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BRAND_PRESETS.map((p) => <PresetCard key={p.id} preset={p} onPick={() => pick(p.id)} />)}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button type="button" onClick={blank} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-850 p-4 text-left hover:border-ink-400">
            <FilePlus size={20} className="text-rubric" />
            <span><span className="block text-[13px] font-semibold text-ink-100">Blank brand</span><span className="text-[11px] text-ink-400">An empty kit to build by hand</span></span>
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-850 p-4 text-left hover:border-ink-400">
            <FolderOpen size={20} className="text-ink-300" />
            <span><span className="block text-[13px] font-semibold text-ink-100">Open a project</span><span className="text-[11px] text-ink-400">A .brand.json file you saved before</span></span>
          </button>
          <button type="button" onClick={done} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-850 p-4 text-left hover:border-ink-400">
            <ArrowRight size={20} className="text-ink-300" />
            <span><span className="block text-[13px] font-semibold text-ink-100">Continue</span><span className="text-[11px] text-ink-400">Back to the project you were working on</span></span>
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { await loadProjectFile(f); s().notify(`Opened ${f.name}.`); done(); } catch (err) { s().notify((err as Error).message, 'error'); }
        }} />
        <p className="mt-auto pt-10 text-center text-[11px] text-ink-500">Your work autosaves in this browser. Save a project file (File › Save) to move it to another computer.</p>
      </div>
    </div>
  );
}
