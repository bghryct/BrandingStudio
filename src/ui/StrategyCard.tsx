/**
 * Identity › Strategy: who the brand is for and where it stands. Personas (what they do, what
 * they would say, what they need and put up with, where they meet the brand), a positioning map
 * with the competition (drag the dots), the positioning statement, and how the brand's colour
 * reads among the competitors' colours.
 *
 * Until something is edited the card shows the studio's suggestions for the brand's category:
 * archetypes to replace with real customers and competitors. Editing saves the whole strategy
 * with the project (project.strategy); the brand book's Strategy pages follow it.
 */
import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronUp, Plus, RotateCcw, Target, X } from 'lucide-react';
import { useStore } from '../store/store';
import type { Competitor, Persona } from '../model/types';
import { CATEGORIES } from '../engine/directions';
import { onColor } from '../engine/generators/logo';
import {
  MAX_COMPETITORS, MAX_PERSONAS, colourReading, positioningStatement, strategyOf, suggestedStrategy, type ResolvedStrategy,
} from '../engine/strategy';
import { Button, ColorField } from './controls';

const chip = (on: boolean) => clsx(
  'rounded-full border px-3 py-1 text-[12px] transition',
  on ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-300 hover:border-ink-400',
);
const caption = 'mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400';
/** Text that reads as text until it is edited. */
const inline = 'rounded-md border border-transparent bg-transparent px-1.5 py-1 text-ink-100 outline-none transition placeholder:text-ink-500 hover:border-ink-600 focus:border-rubric focus:bg-ink-900';
const field = 'rounded-lg border border-ink-600 bg-ink-900 px-3 py-1.5 text-[13px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric';

const roleHex = (palette: { role?: string; hex: string }[], role: string, d: string) => palette.find((c) => c.role === role)?.hex ?? d;
const clamp = (v: number) => Math.max(-0.92, Math.min(0.92, v));
const BLANK: Persona = { name: '', age: '', role: '', quote: '', needs: '', frustrations: '', where: '' };

function PersonaEditor({ p, colour, onChange, onRemove }: { p: Persona; colour: string; onChange: (patch: Partial<Persona>) => void; onRemove: () => void }) {
  const area = (k: keyof Persona, label: string, placeholder: string) => (
    <label className="block">
      <span className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-500">{label}</span>
      <textarea value={p[k]} rows={2} placeholder={placeholder} onChange={(e) => onChange({ [k]: e.target.value })}
        className={clsx(inline, 'w-full resize-none text-[12px] leading-snug')} />
    </label>
  );
  return (
    <div className="group flex flex-col gap-1 rounded-xl border border-ink-700 bg-ink-900/40 p-2.5">
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-semibold" style={{ background: colour, color: onColor(colour) }}>
          {(p.name.trim()[0] ?? '?').toUpperCase()}
        </span>
        <input value={p.name} placeholder="Name" maxLength={40} onChange={(e) => onChange({ name: e.target.value })}
          className={clsx(inline, 'min-w-0 flex-1 text-[14px] font-semibold')} />
        <input value={p.age} placeholder="Age" maxLength={8} onChange={(e) => onChange({ age: e.target.value })}
          className={clsx(inline, 'w-12 text-center text-[12px] tabular-nums')} aria-label="Age" />
        <button type="button" onClick={onRemove} title="Remove this persona (⌘Z to undo)"
          className="rounded p-1 text-ink-500 opacity-0 transition hover:bg-ink-700 hover:text-ink-200 focus:opacity-100 group-hover:opacity-100"><X size={12} /></button>
      </div>
      <textarea value={p.role} rows={2} placeholder="What they do, how they live" maxLength={120} onChange={(e) => onChange({ role: e.target.value })}
        className={clsx(inline, 'w-full resize-none text-[11.5px] leading-snug text-ink-300')} />
      <textarea value={p.quote} rows={2} placeholder="Something they would say" onChange={(e) => onChange({ quote: e.target.value })}
        className={clsx(inline, 'w-full resize-none text-[13px] italic leading-snug')} />
      {area('needs', 'Needs', 'What they want from a brand like this')}
      {area('frustrations', 'Frustrations', 'What lets them down today')}
      {area('where', 'Where they meet the brand', 'Shops, channels, people')}
    </div>
  );
}

/** The positioning map: the competitors and the brand, each dragged to where it stands. */
function PositionMap({ s, brandName, brandColour, onMove, onStart }: {
  s: ResolvedStrategy; brandName: string; brandColour: string;
  onMove: (who: number | 'brand', x: number, y: number) => void; onStart: () => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<number | 'brand' | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [clamp(((e.clientX - r.left) / r.width) * 2 - 1), clamp(1 - ((e.clientY - r.top) / r.height) * 2)] as const;
  };
  const px = (v: number) => 50 + v * 42, py = (v: number) => 50 - v * 42;
  const down = (who: number | 'brand') => (e: React.PointerEvent) => {
    e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    setDrag(who);
    onStart();
  };
  const label = (x: number, text: string, bold = false) => {
    const right = x < 0.35;
    return { x: px(x) + (right ? 4.2 : -4.2), anchor: right ? 'start' : 'end', text, bold } as const;
  };
  return (
    <svg ref={svg} viewBox="0 0 100 100" className={clsx('aspect-square w-full touch-none select-none rounded-xl border border-ink-700 bg-ink-900', drag != null && 'cursor-grabbing')}
      onPointerMove={(e) => { if (drag != null) { const [x, y] = at(e); onMove(drag, x, y); } }}
      onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      <line x1="50" y1="4" x2="50" y2="96" stroke="var(--color-ink-600)" strokeWidth="0.3" />
      <line x1="4" y1="50" x2="96" y2="50" stroke="var(--color-ink-600)" strokeWidth="0.3" />
      <g fontSize="2.6" fill="var(--color-ink-400)" style={{ letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 600 }}>
        <text x="5" y="54">{s.axisX[0]}</text>
        <text x="95" y="54" textAnchor="end">{s.axisX[1]}</text>
        <text x="52" y="7">{s.axisY[1]}</text>
        <text x="52" y="95">{s.axisY[0]}</text>
      </g>
      {s.competitors.map((c, i) => {
        const l = label(c.x, c.name);
        return (
          <g key={i} className={drag == null ? 'cursor-grab' : undefined} onPointerDown={down(i)}>
            <circle cx={px(c.x)} cy={py(c.y)} r="5" fill="transparent" />
            <circle cx={px(c.x)} cy={py(c.y)} r="2.4" fill={c.colour} stroke="var(--color-ink-400)" strokeWidth="0.25" />
            <text x={l.x} y={py(c.y) + 1} fontSize="2.9" fill="var(--color-ink-200)" textAnchor={l.anchor}>{l.text}</text>
          </g>
        );
      })}
      {(() => {
        const l = label(s.x, brandName, true);
        return (
          <g className={drag == null ? 'cursor-grab' : undefined} onPointerDown={down('brand')}>
            <circle cx={px(s.x)} cy={py(s.y)} r="6" fill="transparent" />
            <circle cx={px(s.x)} cy={py(s.y)} r="4.2" fill="none" stroke={brandColour} strokeWidth="0.6" />
            <circle cx={px(s.x)} cy={py(s.y)} r="3" fill={brandColour} />
            <text x={l.x + (l.anchor === 'start' ? 1.6 : -1.6)} y={py(s.y) + 1.2} fontSize="3.6" fontWeight="700" fill="var(--color-ink-100)" textAnchor={l.anchor}>{l.text}</text>
          </g>
        );
      })()}
    </svg>
  );
}

export function StrategyCard() {
  const project = useStore((st) => st.project);
  const s = useStore.getState;
  const [open, setOpen] = useState(false);
  const strat = useMemo(() => strategyOf(project), [project]);
  const kit = project.brand;
  const name = kit.name || 'The brand';
  const colours = [roleHex(kit.palette, 'primary', '#e8483b'), roleHex(kit.palette, 'secondary', '#16151a'), roleHex(kit.palette, 'accent', '#f2b84b')];
  const edited = !!project.strategy;

  /** Edit the strategy as shown: the suggestions become the user's own on the first edit. */
  const edit = (fn: (d: ResolvedStrategy) => void, history = true) => {
    const next = structuredClone(strategyOf(s().project));
    fn(next);
    s().update((d) => { d.strategy = next; }, { history });
  };
  const setPersona = (i: number, patch: Partial<Persona>) => edit((d) => { d.personas[i] = { ...d.personas[i], ...patch }; });
  const setCompetitor = (i: number, patch: Partial<Competitor>) => edit((d) => { d.competitors[i] = { ...d.competitors[i], ...patch }; });
  const pickCategory = (id: string) => {
    if (id === strat.category) return;
    const fresh = suggestedStrategy(s().project, id);
    s().update((d) => { d.strategy = { ...fresh, statement: d.strategy?.statement ?? '' }; });
    if (edited) s().notify('Personas, competitors and axes are the suggestions for the new category — ⌘Z to undo.');
  };
  const reset = () => {
    s().update((d) => { delete d.strategy; });
    s().notify('Back to the studio’s suggestions — ⌘Z to undo.');
  };

  const statement = positioningStatement(project, strat);
  const reading = colourReading(project, strat);

  if (!open) {
    const real = strat.personas.filter((p) => p.name.trim()).map((p) => p.name.trim());
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-ink-700 bg-ink-850 px-5 py-4">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Strategy</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">
            Who {name} is for and where it stands: personas, a positioning map of the competition and how the colour reads among theirs. They make the brand book’s Strategy pages.
            {edited && real.length > 0 && <> Personas: <span className="text-ink-200">{real.join(', ')}</span>; {strat.competitors.length} competitors.</>}
          </p>
        </div>
        <Button variant="primary" onClick={() => setOpen(true)}><Target size={12} /> {edited ? 'Edit strategy' : 'Plan strategy'}</Button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Strategy</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">
            {edited
              ? 'Your personas and positioning. The brand book’s Strategy pages follow them.'
              : 'Starting points for the category: archetypes, not research. Replace them with your own customers and competitors; the first edit makes them yours.'}
          </p>
        </div>
        {edited && <Button onClick={reset} title="Go back to the studio’s suggestions (⌘Z to undo)"><RotateCcw size={12} /> Suggestions</Button>}
        <Button variant="ghost" onClick={() => setOpen(false)} title="Fold the strategy card away"><ChevronUp size={12} /></Button>
      </div>

      <div>
        <span className={caption}>Category</span>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => <button key={c.id} type="button" className={chip(strat.category === c.id || (strat.category === 'food' && c.id === 'coffee'))} onClick={() => pickCategory(c.id)}
            title={`Suggestions for ${c.label.toLowerCase()} brands`}>{c.label}</button>)}
        </div>
      </div>

      {/* Who it's for */}
      <div className="mt-5 border-t border-ink-700 pt-4">
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-[12px] font-semibold text-ink-100">Who it’s for</span>
          <span className="text-[11px] text-ink-500">Up to {MAX_PERSONAS} personas. Every decision in the brand should make sense to them.</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {strat.personas.map((p, i) => (
            <PersonaEditor key={i} p={p} colour={colours[i % colours.length]} onChange={(patch) => setPersona(i, patch)}
              onRemove={() => edit((d) => { d.personas.splice(i, 1); })} />
          ))}
          {strat.personas.length < MAX_PERSONAS && (
            <button type="button" onClick={() => edit((d) => { d.personas.push({ ...BLANK }); })}
              className="flex min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-600 text-[12px] text-ink-400 transition hover:border-ink-400 hover:text-ink-200">
              <Plus size={14} /> Add a persona
            </button>
          )}
        </div>
      </div>

      {/* Where it stands */}
      <div className="mt-5 border-t border-ink-700 pt-4">
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-[12px] font-semibold text-ink-100">Where it stands</span>
          <span className="text-[11px] text-ink-500">Drag {name} and the competitors to where they sit.</span>
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <div>
            <PositionMap s={strat} brandName={name} brandColour={colours[0]} onStart={() => s().checkpoint()}
              onMove={(who, x, y) => edit((d) => { if (who === 'brand') { d.x = x; d.y = y; } else { d.competitors[who].x = x; d.competitors[who].y = y; } }, false)} />
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
              {([['axisX', 0, 'Left'], ['axisX', 1, 'Right'], ['axisY', 0, 'Bottom'], ['axisY', 1, 'Top']] as const).map(([k, i, where]) => (
                <label key={k + i} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 text-[10.5px] text-ink-500">{where}</span>
                  <input value={strat[k][i]} maxLength={24} onChange={(e) => edit((d) => { d[k][i] = e.target.value; })}
                    className={clsx(field, 'w-full min-w-0 !px-2 !py-1 text-[12px]')} />
                </label>
              ))}
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            <div>
              <span className={caption}>Competitors</span>
              <div className="space-y-1.5">
                {strat.competitors.map((c, i) => (
                  <div key={i} className="group flex items-center gap-2">
                    <div className="w-[92px] shrink-0"><ColorField value={c.colour} onChange={(v) => v && setCompetitor(i, { colour: v })} /></div>
                    <input value={c.name} placeholder="Name" maxLength={40} onChange={(e) => setCompetitor(i, { name: e.target.value })}
                      className={clsx(field, 'w-48 shrink-0 !px-2 !py-1 text-[12px] font-medium')} />
                    <input value={c.note} placeholder="What they stand for" maxLength={120} onChange={(e) => setCompetitor(i, { note: e.target.value })}
                      className={clsx(field, 'min-w-0 flex-1 !px-2 !py-1 text-[12px]')} />
                    <button type="button" onClick={() => edit((d) => { d.competitors.splice(i, 1); })} title="Remove (⌘Z to undo)"
                      className="rounded p-1 text-ink-500 opacity-0 transition hover:bg-ink-700 hover:text-ink-200 focus:opacity-100 group-hover:opacity-100"><X size={12} /></button>
                  </div>
                ))}
              </div>
              {strat.competitors.length < MAX_COMPETITORS && (
                <Button className="mt-2" onClick={() => edit((d) => {
                  const n = d.competitors.length;
                  d.competitors.push({ name: 'New competitor', colour: '#8a8a8a', x: [-0.5, 0.5, -0.5, 0.5, 0, 0][n % 6], y: [0.5, -0.5, -0.5, 0.5, 0.7, -0.7][n % 6], note: '' });
                })}><Plus size={12} /> Add a competitor</Button>
              )}
            </div>

            <div>
              <span className={caption}>Colour in the category</span>
              <div className="flex items-start gap-3">
                <div className="flex shrink-0 gap-1">
                  <span className="h-7 w-7 rounded-md ring-2 ring-ink-200 ring-offset-2 ring-offset-ink-850" style={{ background: reading.brand }} title={name} />
                  {strat.competitors.map((c, i) => <span key={i} className="ml-1 h-7 w-5 rounded-md border border-white/10" style={{ background: c.colour }} title={c.name} />)}
                </div>
                <p className="text-[11.5px] leading-snug text-ink-300">{reading.verdict}</p>
              </div>
            </div>

            <label className="block">
              <span className={caption}>Positioning statement <span className="normal-case tracking-normal text-ink-500">{strat.statement.trim() ? '' : '(written for you: type to replace it)'}</span></span>
              <textarea value={strat.statement} rows={3} placeholder={statement} onChange={(e) => edit((d) => { d.statement = e.target.value; })}
                className={clsx(field, 'w-full resize-y leading-snug placeholder:text-ink-400')} />
              {!strat.statement.trim() && (
                <button type="button" className="mt-1 text-[11px] text-ink-400 underline-offset-2 hover:text-ink-100 hover:underline" onClick={() => edit((d) => { d.statement = statement; })}>
                  Start from this one
                </button>
              )}
            </label>
          </div>
        </div>
      </div>
      <p className="mt-4 text-[11px] text-ink-500">Suggestions are archetypes for the category. Talk to real customers and walk the real shelf before you sign them off: Research, below, has the interview guide, survey and shelf-visit sheet.</p>
    </section>
  );
}
