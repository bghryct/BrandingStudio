/**
 * Start › Start from your idea: a name, what it is, a category and one or two personality words
 * give three brand directions to choose from; the chosen one becomes a whole project (the
 * category's product range, designed in the new kit).
 */
import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowRight, Shuffle, Sparkles } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandKit } from '../model/types';
import { createBlankProject, createStarterProject } from '../model/defaults';
import { makeLogo } from '../model/factory';
import { compileElementLocal } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { cssFamily, ensureFamily, useFontStore } from '../engine/fonts';
import { luminance } from '../lib/color';
import { CATEGORIES, PERSONALITIES, brandDirections, type Direction, type Personality } from '../engine/directions';
import { launchRange } from '../engine/launchRange';
import { NAME_KINDS, nameIdeas } from '../engine/naming';
import { Button } from './controls';

/** The layout style each personality designs the products in (a starter's look). */
const LOOK: Record<Personality, string> = {
  bold: 'hopline', calm: 'roastery', playful: 'citrus', luxurious: 'lumiere', natural: 'botanics', technical: 'hopline', retro: 'citrus', minimal: 'roastery',
};

function DirectionCard({ d, onPick, busy }: { d: Direction; onPick: () => void; busy: boolean }) {
  const version = useFontStore((s) => s.version);
  const kit = d.kit;
  const primary = kit.palette.find((s) => s.role === 'primary')!.hex;
  const accent = kit.palette.find((s) => s.role === 'accent')!.hex;
  const on = luminance(primary) > 0.45 ? '#16151a' : '#ffffff';
  useEffect(() => { for (const f of Object.values(kit.fonts)) void ensureFamily(f); }, [kit.fonts]);
  const logo = useMemo(() => {
    const project = { ...createBlankProject(), brand: kit };
    const el = makeLogo({ variant: kit.logo.mark === 'none' ? 'wordmark' : 'stacked', x: 0, y: 0, w: 300, h: 180, color: on, color2: luminance(accent) > 0.08 && Math.abs(luminance(accent) - luminance(primary)) > 0.08 ? accent : on });
    try { return primsToSvg(compileElementLocal(el, { project, product: null, surface: null }), { pxPerPt: 1, idPrefix: `dir${d.id}` }); } catch { return ''; }
  }, [kit, on, accent, primary, d.id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-ink-700 bg-ink-850">
      <div className="relative flex h-40 items-center justify-center" style={{ background: primary }}>
        <svg viewBox="0 0 300 180" className="h-[80%] w-[80%]"><g dangerouslySetInnerHTML={{ __html: logo }} /></svg>
      </div>
      <div className="flex h-6">{kit.palette.map((s) => <span key={s.id} title={`${s.name} ${s.hex}`} className="flex-1" style={{ background: s.hex }} />)}</div>
      <div className="flex flex-1 flex-col p-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-rubric">{d.mood}</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-[14px] font-semibold text-ink-100">{d.title}</span>
          <span className="truncate text-[10.5px] text-ink-500">{kit.palette.slice(0, 3).map((s) => s.name).join(' · ')}</span>
        </div>
        <div className="mt-2 flex items-baseline gap-2 text-ink-200">
          <span className="text-[24px] leading-none" style={{ fontFamily: cssFamily(kit.fonts.headline), fontWeight: kit.logo.weight }}>Aa</span>
          <span className="text-[12px]" style={{ fontFamily: cssFamily(kit.fonts.body) }}>{kit.tagline}</span>
        </div>
        <p className="mt-2 flex-1 text-[11px] leading-snug text-ink-400">{d.why}</p>
        <Button variant="primary" className="mt-3 w-full" disabled={busy} onClick={onPick}>Use this direction <ArrowRight size={12} /></Button>
      </div>
    </div>
  );
}

export function DirectionsFlow({ onDone }: { onDone: () => void }) {
  // A brief handed over in the link (lib/incomingBrief) fills the answers and shows the directions at once.
  const brief = useStore((s) => s.incomingBrief);
  const [name, setName] = useState(brief?.name ?? '');
  const [what, setWhat] = useState(brief?.what ?? '');
  const [category, setCategory] = useState<string>(brief?.category ?? 'drinks');
  const [traits, setTraits] = useState<Personality[]>((brief?.personalities ?? []) as Personality[]);
  const [seed, setSeed] = useState(0);
  const [shown, setShown] = useState(!!brief?.name);
  const [busy, setBusy] = useState(false);
  /** Name suggestions: hidden until asked for, then a round per click of "More". */
  const [nameSeed, setNameSeed] = useState<number | null>(null);
  const names = useMemo(() => {
    if (nameSeed === null) return [];
    const ideas = nameIdeas({ what, category, personalities: traits, seed: nameSeed });
    // A few of each kind, in turn, so the row shows the range.
    const byKind = NAME_KINDS.map((k) => ideas.filter((n) => n.kind === k.id));
    return [0, 1].flatMap((i) => byKind.map((g) => g[i])).filter(Boolean).slice(0, 12);
  }, [nameSeed, what, category, traits]);
  const directions = useMemo(() => (shown ? brandDirections({ name, about: what, personalities: traits, seed }) : []), [shown, name, what, traits, seed]);

  const toggle = (p: Personality) => setTraits((t) => (t.includes(p) ? t.filter((x) => x !== p) : [...t, p].slice(-2)));

  const build = async (d: Direction) => {
    setBusy(true);
    try {
      const s = useStore.getState();
      const cat = CATEGORIES.find((c) => c.id === category);
      // What it is picks the range when it names one ("hot sauce": a sauce bottle, a jar, a gift
      // box), else the category's starter range.
      const range = launchRange(what);
      const project = cat ? createStarterProject(cat.starter, range ?? undefined) : range ? createStarterProject(CATEGORIES[0].starter, range) : createBlankProject();
      const kit: BrandKit = JSON.parse(JSON.stringify(d.kit));
      if (what.trim()) kit.copy = { descriptor: what.trim() };
      project.name = kit.name;
      project.brand = kit;
      // The brief goes along, so Identity › Naming starts from the same answers.
      project.naming = { what: what.trim() || undefined, category, personalities: traits };
      // Findings that came with a brief (an audit, say) start Identity › Research and the book's strategy pages.
      if (brief?.research?.length) {
        project.research = { notes: brief.research.map((n, i) => ({ id: `brief-${i}`, kind: 'desk' as const, source: n.source ?? brief.from ?? 'Brief', text: n.text, quote: false, theme: n.theme ?? '' })) };
      }
      s.replaceProject(project, { undoable: true });
      // Every product of the range laid out again in the new kit.
      const { redesignAllProducts } = await import('./redesign');
      const trait = (d.id.split('-')[0] as Personality) || 'bold';
      await redesignAllProducts(LOOK[trait] ?? 'citrus');
      s.setView(brief?.open ?? 'identity');
      s.notify(`${kit.name}: the “${d.title}” direction (${d.mood.toLowerCase()}), with ${project.products.length} products designed. Refine anything here.`);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-rubric/40 bg-gradient-to-br from-rubric/[0.08] to-transparent p-5">
      <div className="flex items-start gap-3">
        <Sparkles size={18} className="mt-0.5 shrink-0 text-rubric" />
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold text-ink-100">Start from your idea</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">Name it, say what it is and how it should feel: you get three brand directions, the way a studio would present them. Pick one and its products are designed for you.</p>
          {brief && (
            <p className="mt-1.5 text-[11.5px] text-ink-200">Brief{brief.from ? ` from ${brief.from}` : ''}: <span className="font-semibold">{brief.name}</span>{brief.research?.length ? `, with ${brief.research.length} audit note${brief.research.length === 1 ? '' : 's'} for Research` : ''}. Pick a direction{brief.open === 'book' ? ' to open its brand book' : ''}.</p>
          )}
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-[1.1fr_1fr]">
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Brand name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lumen Tea" maxLength={40}
            className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-[15px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric" />
          {nameSeed === null && (
            <button type="button" onClick={(e) => { e.preventDefault(); setNameSeed(0); }} className="mt-1.5 text-[11px] text-ink-400 underline decoration-ink-600 underline-offset-2 hover:text-ink-100">
              No name yet? Suggest some
            </button>
          )}
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">What is it? <span className="normal-case tracking-normal text-ink-500">optional</span></span>
          <input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="e.g. Sparkling green tea" maxLength={60}
            className="w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-[15px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric" />
        </label>
      </div>
      {nameSeed !== null && (
        <div className="mt-3 rounded-xl border border-ink-700 bg-ink-900/50 p-3">
          <div className="mb-2 flex items-center gap-2">
            <span className="flex-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Name ideas <span className="normal-case tracking-normal text-ink-500">from what it is, the category and personality below; click one to use it</span></span>
            <Button variant="ghost" className="!h-6" onClick={() => setNameSeed((v) => (v ?? 0) + 1)} title="Another round of names"><Shuffle size={11} /> More</Button>
            <Button variant="ghost" className="!h-6" onClick={() => setNameSeed(null)}>Hide</Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {names.map((n) => (
              <button key={n.name} type="button" title={n.why} onClick={() => setName(n.name)}
                className={clsx('rounded-full border px-3 py-1 text-[13px] transition', name === n.name ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-200 hover:border-ink-400')}>
                {n.name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] text-ink-500">Hover a name to see why it might work. More ideas, a shortlist and the reasoning live in Identity › Naming. Check trademarks before you commit.</p>
        </div>
      )}
      <div className="mt-3">
        <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Category <span className="normal-case tracking-normal text-ink-500">(sets the products it launches with)</span></span>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={clsx('rounded-full border px-3 py-1 text-[12px] transition', category === c.id ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-300 hover:border-ink-400')}>{c.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-3">
        <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Personality <span className="normal-case tracking-normal text-ink-500">(pick one or two)</span></span>
        <div className="flex flex-wrap gap-1.5">
          {PERSONALITIES.map((p) => (
            <button key={p.id} type="button" title={p.hint} onClick={() => toggle(p.id)} className={clsx('rounded-full border px-3 py-1 text-[12px] transition', traits.includes(p.id) ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-300 hover:border-ink-400')}>{p.label}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        {!shown
          ? <Button variant="primary" disabled={!name.trim()} onClick={() => setShown(true)}><Sparkles size={12} /> Show me three directions</Button>
          : <Button onClick={() => setSeed((v) => v + 1)} title="Three new directions from the same answers"><Shuffle size={12} /> Three more</Button>}
        {!name.trim() && <span className="text-[11px] text-ink-500">Start with a name.</span>}
        {shown && <span className="text-[11px] text-ink-500">They follow your answers as you change them.</span>}
      </div>
      {shown && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {directions.map((d) => <DirectionCard key={`${d.id}-${seed}`} d={d} busy={busy} onPick={() => void build(d)} />)}
        </div>
      )}
    </section>
  );
}
