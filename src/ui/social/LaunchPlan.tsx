import React, { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Copy, Download, Info, PenLine, RotateCcw, X } from 'lucide-react';
import type { LaunchSettings, Product, Project } from '../../model/types';
import { useStore } from '../../store/store';
import { Segmented } from '../controls';
import { Popover, MenuItem, MenuLabel } from './Popover';
import { PostPreview, fitInto } from './PostPreview';
import { formatOf, openInDesign } from './actions';
import { usePostThumb } from './thumb';
import { SOCIAL_FORMATS } from '../../products/social';
import {
  CHANNELS, PHASES, addDays, artFileName, channelLabel, daysBetween, launchChannels, launchPlan, launchSettings, longDate, parseDate,
  phaseAt, phaseLabel, planCsv, planIcs, planRange, planText, shortDate, weekday, type Channel, type Phase, type Slot,
} from '../../engine/launchPlan';

const PHASE_COLOR: Record<Phase, string> = { tease: '#9b8cff', launch: '#ff5a36', products: '#f2b33d', story: '#3cc4a8', community: '#5aa9ff' };
const CHANNEL_COLOR: Record<Channel, string> = {
  website: '#9aa0a6', profiles: '#b39ddb', team: '#90a4ae', linkedin: '#3d8bfd', stories: '#fcaf45', x: '#d6d9dc', ads: '#8bc34a',
  email: '#26b5a3', instagram: '#e9447a', facebook: '#4f8ef7', youtube: '#ff4b4b', reels: '#2fe0da', pinterest: '#e8344a',
};
const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const setLaunch = (fn: (l: LaunchSettings) => void) => useStore.getState().update((d) => { d.launch ??= {}; fn(d.launch); });

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const fileBase = (p: Project) => `${(p.brand.name || 'brand').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'brand'}-launch`;

/** Social › Launch plan: the posts on a calendar, from the teaser week to the weeks after launch. */
export function LaunchPlan({ project }: { project: Project }) {
  const s = useStore.getState;
  const slots = useMemo(() => launchPlan(project), [project]);
  const channels = useMemo(() => launchChannels(project), [project]);
  const st = launchSettings(project);
  const range = planRange(project);
  const [sel, setSel] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const selected = slots.find((x) => x.id === sel) ?? null;

  // Keys: ← and → step through the slots, Esc closes the one open (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape' && sel) { setSel(null); e.preventDefault(); }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && slots.length) {
        const i = slots.findIndex((x) => x.id === sel);
        const n = e.key === 'ArrowRight' ? (i < 0 ? 0 : Math.min(slots.length - 1, i + 1)) : (i < 0 ? 0 : Math.max(0, i - 1));
        setSel(slots[n].id);
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sel, slots]);

  // The calendar: whole weeks, Monday first, around the plan.
  const firstMonday = addDays(range.first, -weekday(range.first));
  const lastSunday = addDays(range.last, 6 - weekday(range.last));
  const weeks = Math.round(daysBetween(firstMonday, lastSunday) / 7) + 1;
  const byDay = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const x of slots) m.set(x.date, [...(m.get(x.date) ?? []), x]);
    return m;
  }, [slots]);

  const exportText = (kind: 'ics' | 'csv' | 'txt') => {
    const base = fileBase(project);
    if (kind === 'ics') save(new Blob([planIcs(project, slots)], { type: 'text/calendar;charset=utf-8' }), `${base}-calendar.ics`);
    else if (kind === 'csv') save(new Blob([planCsv(project, slots)], { type: 'text/csv;charset=utf-8' }), `${base}-plan.csv`);
    else save(new Blob([planText(project, slots)], { type: 'text/plain;charset=utf-8' }), `${base}-run-sheet.txt`);
  };
  const exportKit = async () => {
    setWorking('Preparing…');
    try {
      const { launchKitZip } = await import('../../export/launchKit');
      const blob = await launchKitZip(project, slots, setWorking);
      save(blob, `${fileBase(project)}-kit.zip`);
      s().notify('Launch kit downloaded: the artwork, calendar, spreadsheet and run sheet.');
    } catch (e) {
      s().notify(`The launch kit could not be made: ${(e as Error)?.message ?? e}`, 'error');
    } finally { setWorking(null); }
  };

  const phases = useMemo(() => {
    const out: { phase: Phase; from: string; to: string }[] = [{ phase: 'tease', from: range.first, to: addDays(range.day, -1) }];
    for (let w = 0; w < range.weeks - 1; w++) {
      const from = addDays(range.day, 7 * w), to = addDays(range.day, 7 * w + 6);
      const ph = phaseAt(7 * w);
      const last = out[out.length - 1];
      if (last.phase === ph) last.to = to; else out.push({ phase: ph, from, to });
    }
    return out;
  }, [range.first, range.day, range.weeks]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Settings */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-ink-700 bg-ink-900/60 px-5 py-2.5">
        <label className="flex items-center gap-2 text-[11px] text-ink-400">
          Launch day
          <input type="date" value={st.day} onChange={(e) => { const v = e.target.value; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setLaunch((l) => { l.day = v; }); }}
            className="h-7 rounded-[5px] border border-ink-600 bg-ink-850 px-2 text-[11.5px] text-ink-100 outline-none [color-scheme:dark] focus:border-ink-400" />
        </label>
        <div className="flex items-center gap-2 text-[11px] text-ink-400">
          Length
          <div className="w-[190px]">
            <Segmented value={String(st.weeks)} onChange={(v) => setLaunch((l) => { l.weeks = Number(v); })}
              options={[{ value: '2', label: '2 weeks', title: 'The teaser week and launch week' }, { value: '4', label: '4 weeks' }, { value: '6', label: '6 weeks' }]} />
          </div>
        </div>
        <span className="text-[11px] text-ink-500">{slots.length} post{slots.length === 1 ? '' : 's'} and tasks · {shortDate(range.first)} – {shortDate(range.last)}</span>
        <div className="ml-auto">
          <Popover width={290} align="right" button={({ toggle, ref, open }) => (
            <button ref={ref} type="button" onClick={toggle} disabled={!!working || !slots.length}
              className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11.5px] font-medium text-ink-100 disabled:opacity-60', open ? 'border-ink-400 bg-ink-700' : 'border-ink-600 bg-ink-750 hover:border-ink-500 hover:bg-ink-700')}>
              <Download size={13} /> {working ?? 'Export plan'} {!working && <ChevronDown size={12} className="text-ink-400" />}
            </button>
          )}>
            {(close) => (
              <div>
                <MenuLabel>The plan</MenuLabel>
                <MenuItem onClick={() => { close(); exportText('ics'); }} hint=".ics">Calendar · Google, Apple, Outlook</MenuItem>
                <MenuItem onClick={() => { close(); exportText('csv'); }} hint=".csv">Spreadsheet · or a scheduler’s bulk upload</MenuItem>
                <MenuItem onClick={() => { close(); exportText('txt'); }} hint=".txt">Run sheet, day by day</MenuItem>
                <MenuLabel>Everything</MenuLabel>
                <MenuItem onClick={() => { close(); void exportKit(); }} hint=".zip">Launch kit · all three, every image and video</MenuItem>
                <p className="border-t border-ink-700 px-2 pb-1 pt-2 text-[10.5px] leading-snug text-ink-500">Times are local wherever the calendar is. The artwork file names in the calendar and spreadsheet are the ones in the kit.</p>
              </div>
            )}
          </Popover>
        </div>
      </div>

      {/* Channels and phases */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-5 pt-3">
        <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">Channels</span>
        {channels.map((c) => {
          const on = !st.off.has(c.id);
          const n = slots.filter((x) => x.channel === c.id).length;
          return (
            <button key={c.id} type="button" onClick={() => setLaunch((l) => { const off = new Set(l.off ?? []); if (off.has(c.id)) off.delete(c.id); else off.add(c.id); l.off = [...off]; })}
              title={on ? `Leave ${c.label} out of the plan` : `Put ${c.label} back in the plan`}
              className={clsx('inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[11px]', on ? 'border-ink-600 bg-ink-750 text-ink-100' : 'border-dashed border-ink-700 text-ink-500 line-through')}>
              <span className="h-2 w-2 rounded-full" style={{ background: on ? CHANNEL_COLOR[c.id] : 'transparent', boxShadow: on ? undefined : `inset 0 0 0 1px ${CHANNEL_COLOR[c.id]}` }} />
              {c.label}{on && <span className="tabular-nums text-ink-400">{n}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex shrink-0 gap-1 px-5 pb-2 pt-2.5">
        {phases.map((p) => {
          const info = PHASES.find((x) => x.id === p.phase)!;
          const days = daysBetween(p.from, p.to) + 1;
          return (
            <div key={p.from} title={info.what} className="min-w-0 rounded-[5px] px-2 py-1" style={{ flex: days, background: `${PHASE_COLOR[p.phase]}1f`, borderTop: `2px solid ${PHASE_COLOR[p.phase]}` }}>
              <div className="truncate text-[11px] font-semibold text-ink-100">{info.label}</div>
              <div className="truncate text-[10px] text-ink-400">{shortDate(p.from)} – {shortDate(p.to)}</div>
            </div>
          );
        })}
      </div>

      <div className="@container relative flex min-h-0 flex-1">
        {/* The calendar */}
        <div className="scroll-thin min-h-0 min-w-0 flex-1 overflow-auto px-5 pb-10">
          {!slots.length ? (
            <p className="mt-10 text-center text-[12px] text-ink-400">Every channel is switched off. Click a channel above to put it back in the plan.</p>
          ) : (
            <div className="min-w-[760px]">
              <div className="sticky top-0 z-10 grid grid-cols-7 gap-1 bg-ink-900/95 py-1.5 backdrop-blur">
                {DAYS.map((d) => <div key={d} className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-ink-500">{d}</div>)}
              </div>
              {Array.from({ length: weeks }, (_, w) => (
                <div key={w} className="mb-1 grid grid-cols-7 gap-1">
                  {Array.from({ length: 7 }, (_, d) => {
                    const date = addDays(firstMonday, w * 7 + d);
                    const off = daysBetween(range.day, date);
                    const inPlan = date >= range.first && date <= range.last;
                    const ph = phaseAt(off);
                    const list = byDay.get(date) ?? [];
                    const dd = parseDate(date);
                    const showMonth = dd.getDate() === 1 || (w === 0 && d === 0);
                    return (
                      <div key={date} className={clsx('min-h-[104px] rounded-[6px] p-1', inPlan ? 'bg-ink-850' : 'opacity-35')}
                        style={inPlan ? { boxShadow: `inset 0 2px 0 ${PHASE_COLOR[ph]}${off === 0 ? '' : '99'}${off === 0 ? `, inset 0 0 0 1px ${PHASE_COLOR.launch}66` : ''}` } : undefined}>
                        <div className="mb-0.5 flex items-center gap-1 px-1 pt-0.5 text-[10.5px]">
                          <span className={clsx('tabular-nums', off === 0 ? 'font-semibold text-rubric' : 'text-ink-300')}>{dd.getDate()}</span>
                          {showMonth && <span className="text-ink-500">{dd.toLocaleString('en-GB', { month: 'short' })}</span>}
                          {off === 0 && <span className="ml-auto rounded-[3px] bg-rubric/15 px-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-rubric">Launch</span>}
                        </div>
                        {list.map((x) => <SlotChip key={x.id} project={project} slot={x} active={x.id === sel} onClick={() => setSel(x.id === sel ? null : x.id)} />)}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* The slot open, or what the plan is */}
        <aside className={clsx('flex w-[340px] shrink-0 flex-col border-l border-ink-700 bg-ink-900',
          '@max-[1060px]:absolute @max-[1060px]:inset-y-0 @max-[1060px]:right-0 @max-[1060px]:z-20 @max-[1060px]:shadow-2xl',
          !selected && '@max-[1060px]:hidden')}>
          {selected
            ? <SlotDetail key={selected.id} project={project} slot={selected} onClose={() => setSel(null)}
                onStep={(d) => { const i = slots.findIndex((x) => x.id === selected.id); const n = slots[i + d]; if (n) setSel(n.id); }} />
            : <PlanSummary slots={slots} day={range.day} weeks={range.weeks} />}
        </aside>
      </div>
    </div>
  );
}

function SlotChip({ project, slot, active, onClick }: { project: Project; slot: Slot; active: boolean; onClick: () => void }) {
  const product = slot.productId ? project.products.find((p) => p.id === slot.productId) : null;
  const thumb = usePostThumb(project, product, 24);
  return (
    <button type="button" onClick={onClick} title={`${channelLabel(slot.channel)} · ${slot.title} · ${slot.time}`}
      className={clsx('flex w-full items-center gap-1.5 rounded-[4px] py-[3px] pl-1 pr-1.5 text-left', active ? 'bg-ink-600 ring-1 ring-rubric' : 'hover:bg-ink-750')}>
      <span className="h-[22px] w-[3px] shrink-0 rounded-full" style={{ background: CHANNEL_COLOR[slot.channel] }} />
      <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center overflow-hidden rounded-[3px] bg-ink-700">
        {thumb && <img src={thumb} alt="" className="max-h-full max-w-full object-contain" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10.5px] leading-tight text-ink-100">{channelLabel(slot.channel)}</span>
        <span className="block truncate text-[9.5px] leading-tight text-ink-400">{slot.title}</span>
      </span>
      {slot.video && <Clapperboard size={10} className="shrink-0 text-ink-400 @max-[1000px]:hidden" />}
      <span className="shrink-0 self-start pt-[1px] text-[9.5px] tabular-nums text-ink-500 @max-[1000px]:hidden">{slot.time}</span>
    </button>
  );
}

function PlanSummary({ slots, day, weeks }: { slots: Slot[]; day: string; weeks: number }) {
  const per = CHANNELS.map((c) => ({ c, n: slots.filter((x) => x.channel === c.id).length })).filter((x) => x.n);
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">Launch plan</p>
      <h3 className="mt-1 text-[16px] font-semibold leading-snug text-ink-100">{longDate(day)}</h3>
      <p className="mt-1 text-[11.5px] leading-relaxed text-ink-300">
        {weeks} weeks: a week of teasers, launch day on every channel at once, then {weeks > 2 ? 'a week each of the products, the story behind the brand and the people who buy it' : 'the range and why it exists'}. Each channel posts at its usual rhythm and time.
      </p>
      <div className="mt-4 space-y-2.5">
        {PHASES.filter((p) => slots.some((x) => x.phase === p.id)).map((p) => (
          <div key={p.id} className="flex gap-2.5">
            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PHASE_COLOR[p.id] }} />
            <div>
              <div className="text-[12px] font-medium text-ink-100">{p.label} <span className="font-normal tabular-nums text-ink-500">· {slots.filter((x) => x.phase === p.id).length}</span></div>
              <div className="text-[11px] leading-snug text-ink-400">{p.what}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 border-t border-ink-700 pt-3">
        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">By channel</p>
        {per.map(({ c, n }) => (
          <div key={c.id} className="flex items-center gap-2 py-[3px] text-[11.5px] text-ink-200">
            <span className="h-2 w-2 rounded-full" style={{ background: CHANNEL_COLOR[c.id] }} />
            <span className="flex-1">{c.label}</span>
            <span className="text-ink-500">{c.task ? 'launch day' : `${n} · ${c.time}`}</span>
          </div>
        ))}
      </div>
      <p className="mt-5 flex gap-1.5 text-[11px] leading-snug text-ink-500">
        <Info size={13} className="mt-[1px] shrink-0" />
        Click a day’s post for its artwork and words, and change either. ← and → step through the plan.
      </p>
    </div>
  );
}

function SlotDetail({ project, slot, onClose, onStep }: { project: Project; slot: Slot; onClose: () => void; onStep: (d: number) => void }) {
  const s = useStore.getState;
  const posts = project.products.filter((p) => p.template === 'social');
  const product = slot.productId ? posts.find((p) => p.id === slot.productId) ?? null : null;
  const extras = slot.extra.map((id) => posts.find((p) => p.id === id)).filter(Boolean) as Product[];
  const channel = CHANNELS.find((c) => c.id === slot.channel)!;
  const pool = posts.filter((p) => channel.formats.includes(formatOf(p).id));
  const picked = project.launch?.art?.[slot.id];
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const download = async () => {
    if (!product) return;
    setBusy(slot.video ? 'Making the video…' : 'Exporting…');
    try {
      if (slot.video) {
        const [{ exportPostMotion }, { getVideoSupport }] = await Promise.all([import('../../export/postMotion'), import('../../export/video')]);
        const sup = await getVideoSupport();
        const fmt = sup.mp4 ? 'mp4' : sup.webm ? 'webm' : 'gif';
        const r = await exportPostMotion(project, product, { style: 'rise', seconds: 6, ending: 'hold', format: fmt });
        save(r.blob, artFileName(project, product, fmt));
      } else {
        const { exportSocialImage } = await import('../../export/social');
        for (const p of [product, ...extras]) save((await exportSocialImage(project, p, { format: 'png', scale: 1 })).blob, artFileName(project, p, 'png'));
      }
    } catch (e) {
      s().notify(`Export failed: ${(e as Error)?.message ?? e}`, 'error');
    } finally { setBusy(null); }
  };

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(slot.parts.map((p) => p.text).join('\n\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch { s().notify('The words could not be copied: the browser blocked the clipboard.', 'error'); }
  };

  return (
    <>
      <header className="flex shrink-0 items-center gap-2 border-b border-ink-700 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHANNEL_COLOR[slot.channel] }} />
        <span className="text-[12px] font-semibold text-ink-100">{channelLabel(slot.channel)}</span>
        <span className="rounded-full px-1.5 text-[10px] font-medium" style={{ background: `${PHASE_COLOR[slot.phase]}26`, color: PHASE_COLOR[slot.phase] }}>{phaseLabel(slot.phase)}</span>
        <div className="ml-auto flex items-center">
          <button type="button" onClick={() => onStep(-1)} title="Previous (←)" className="rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-ink-100"><ChevronLeft size={14} /></button>
          <button type="button" onClick={() => onStep(1)} title="Next (→)" className="rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-ink-100"><ChevronRight size={14} /></button>
          <button type="button" onClick={onClose} title="Close (Esc)" className="rounded p-1 text-ink-400 hover:bg-ink-750 hover:text-ink-100"><X size={14} /></button>
        </div>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">
        <p className="text-[11px] text-ink-400">{longDate(slot.date)} · {slot.time}{slot.offset === 0 ? ' · launch day' : slot.offset < 0 ? ` · ${-slot.offset} day${slot.offset === -1 ? '' : 's'} to go` : ''}</p>
        <h3 className="mt-0.5 text-[16px] font-semibold leading-snug text-ink-100">{slot.title}</h3>
        {slot.note && <p className="mt-2 flex gap-1.5 text-[11.5px] leading-snug text-ink-300"><Info size={13} className="mt-[1px] shrink-0 text-ink-400" />{slot.note}</p>}

        {/* Artwork */}
        {product && (
          <div className="mt-3.5 space-y-2">
            {[product, ...extras].map((p, i) => {
              const f = formatOf(p);
              const box = fitInto(f.w, f.h, 308, i === 0 && !extras.length ? 300 : 120);
              return (
                <div key={p.id}>
                  <div className="relative overflow-hidden rounded-[4px] bg-white" style={{ width: box.w, height: box.h }}>
                    <PostPreview project={project} product={p} format={f} width={box.w} height={box.h} zones={false} />
                    {slot.video && i === 0 && (
                      <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white"><Clapperboard size={10} /> Motion version</span>
                    )}
                  </div>
                  {extras.length > 0 && <p className="mt-0.5 text-[10.5px] text-ink-500">{f.label}</p>}
                </div>
              );
            })}
          </div>
        )}
        {!product && <p className="mt-3 rounded border border-dashed border-ink-600 p-3 text-[11.5px] text-ink-400">No artwork for this yet: add {list(channel.formats.map((id) => SOCIAL_FORMATS.find((f) => f.id === id)?.label ?? id))} in Posts.</p>}

        {pool.length > 1 && extras.length === 0 && (
          <div className="mt-3">
            <div className="mb-1 flex items-center text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Artwork
              {picked && <button type="button" onClick={() => setLaunch((l) => { if (l.art) delete l.art[slot.id]; })} className="ml-auto text-[10.5px] font-normal normal-case tracking-normal text-ink-400 underline-offset-2 hover:text-ink-100 hover:underline">Back to the plan’s pick</button>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pool.map((p) => <PoolThumb key={p.id} project={project} product={p} active={p.id === product?.id}
                onClick={() => setLaunch((l) => { (l.art ??= {})[slot.id] = p.id; })} />)}
            </div>
          </div>
        )}

        {/* Words */}
        {slot.parts.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Words
              <button type="button" onClick={() => void copyAll()} className="ml-auto inline-flex items-center gap-1 text-[10.5px] font-normal normal-case tracking-normal text-ink-400 hover:text-ink-100">
                {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
              </button>
            </div>
            <div className="space-y-2.5">
              {slot.parts.map((p) => {
                const len = Array.from(p.text).length;
                const over = p.max != null && len > p.max;
                const lines = Math.min(12, Math.max(p.text.length > 60 || p.text.includes('\n') ? 3 : 1, p.text.split('\n').length + Math.floor(p.text.length / 44)));
                return (
                  <label key={p.key} className="block">
                    <span className="mb-0.5 flex items-center gap-2 text-[10.5px] text-ink-400">
                      {p.label}
                      {p.edited && (
                        <button type="button" title="Back to the words the plan wrote" onClick={(e) => { e.preventDefault(); setLaunch((l) => { if (l.words) delete l.words[p.key]; }); }}
                          className="inline-flex items-center gap-0.5 text-ink-500 hover:text-ink-100"><RotateCcw size={10} /> reset</button>
                      )}
                      {p.max != null && <span className={clsx('ml-auto tabular-nums', over ? 'font-medium text-rubric' : 'text-ink-500')}>{len}/{p.max}</span>}
                    </span>
                    <textarea value={p.text} rows={lines} onChange={(e) => { const v = e.target.value; setLaunch((l) => { (l.words ??= {})[p.key] = v; }); }}
                      className={clsx('w-full resize-y rounded-[5px] border bg-ink-850 px-2 py-1.5 text-[11.5px] leading-snug text-ink-100 outline-none focus:border-ink-400', over ? 'border-rubric/70' : 'border-ink-700')} />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {product && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void download()} disabled={!!busy}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-750 px-2.5 text-[11.5px] font-medium text-ink-100 hover:border-ink-500 hover:bg-ink-700 disabled:opacity-60">
              <Download size={12} /> {busy ?? (slot.video ? 'Download video' : extras.length ? `Download ${extras.length + 1} images` : 'Download image')}
            </button>
            <button type="button" onClick={() => openInDesign(product.id)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-750 px-2.5 text-[11.5px] font-medium text-ink-100 hover:border-ink-500 hover:bg-ink-700">
              <PenLine size={12} /> Edit artwork
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function PoolThumb({ project, product, active, onClick }: { project: Project; product: Product; active: boolean; onClick: () => void }) {
  const url = usePostThumb(project, product, 52);
  return (
    <button type="button" onClick={onClick} title={product.name}
      className={clsx('flex h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-[4px] bg-ink-750', active ? 'ring-2 ring-rubric' : 'ring-1 ring-ink-600 hover:ring-ink-400')}>
      {url && <img src={url} alt={product.name} className="max-h-full max-w-full object-contain" />}
    </button>
  );
}
