/**
 * How far the brand has come: the steps a studio takes a brand through (name, logo, colour, type,
 * words, products, 3D, posts, the book, the hand-over), each ticked from the project itself or from
 * what was exported, with a button to the next one. Lives in the top bar as a progress ring.
 */
import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowRight, Check } from 'lucide-react';
import { create } from 'zustand';
import { useStore, type View } from '../store/store';
import type { Project } from '../model/types';
import { ownCopy, presetOfKit } from '../model/brands';

/** Things only an export proves (per project, kept in this browser). */
type Milestone = '3d' | 'book' | 'deliver';
const KEY = 'brs.milestones';

function load(): Record<string, Milestone[]> {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export const useMilestones = create<{ done: Record<string, Milestone[]> }>(() => ({ done: load() }));

/** Record that a project reached a milestone (a 3D export, the book PDF, the package). */
export function markMilestone(m: Milestone, projectId = useStore.getState().project.id) {
  const cur = useMilestones.getState().done;
  if (cur[projectId]?.includes(m)) return;
  const next = { ...cur, [projectId]: [...(cur[projectId] ?? []), m] };
  // Keep the last 40 projects.
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete next[k];
  useMilestones.setState({ done: next });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
}

const NONE: Milestone[] = [];
const BLANK_HEX = ['#16151a', '#e8483b', '#c9c2b6', '#2c2b2f', '#ffffff'];

interface Step { id: string; title: string; hint: string; done: boolean; view: View; action?: () => void }

function steps(p: Project, marks: Milestone[]): Step[] {
  const k = p.brand;
  const starter = !!presetOfKit(k);
  const named = !!k.name.trim() && k.name !== 'Your Brand' && !!k.tagline.trim() && k.tagline !== 'Your tagline here';
  const physical = p.products.filter((x) => x.template !== 'social');
  const designed = physical.some((x) => Object.values(x.surfaces ?? {}).some((s) => (s?.elements?.length ?? 0) > 0));
  const posts = p.products.some((x) => x.template === 'social');
  const s = useStore.getState;
  return [
    { id: 'name', title: 'Name & tagline', hint: 'What the brand is called and what it promises', done: named, view: 'identity' },
    { id: 'logo', title: 'Logo', hint: 'Upload yours, or pick a mark and tune the wordmark', done: !!k.logo.assetId || k.logo.mark !== 'circle' || starter, view: 'identity' },
    { id: 'colour', title: 'Colour', hint: 'A palette with print builds; try the harmony generator', done: starter || k.palette.some((c, i) => c.hex.toLowerCase() !== BLANK_HEX[i]), view: 'identity' },
    { id: 'type', title: 'Typography', hint: 'Headline, body and accent faces, or a curated pairing', done: starter || k.fonts.headline !== 'red-hat-display' || k.fonts.body !== 'inter' || k.fonts.accent !== 'fraunces', view: 'identity' },
    { id: 'copy', title: 'Copy & voice', hint: 'Product names, claim, story, contact details', done: Object.keys(ownCopy(k)).length > 0, view: 'identity' },
    { id: 'products', title: 'Products', hint: 'Packaging, apparel and print on real dielines', done: designed, view: 'design', action: designed ? undefined : () => s().setGalleryOpen(true) },
    { id: '3d', title: '3D mockups', hint: 'A still, photo or video of a product', done: marks.includes('3d'), view: '3d' },
    { id: 'social', title: 'Social posts', hint: 'A kit of posts, stories and banners with captions', done: posts, view: 'social' },
    { id: 'film', title: 'Brand film', hint: 'A reel from the logo, the products in 3D, posts and footage', done: !!p.reel?.clips.length, view: 'film' },
    { id: 'book', title: 'Brand book', hint: 'The guidelines as a PDF', done: marks.includes('book') || Object.keys(p.book ?? {}).some((k) => k !== 'boardMockups'), view: 'book' },
    { id: 'deliver', title: 'Hand-over', hint: 'One download with everything, website included', done: marks.includes('deliver'), view: 'deliver' },
  ];
}

function Ring({ value, size = 20 }: { value: number; size?: number }) {
  const r = size / 2 - 2.5, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.18} strokeWidth={2.5} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8573a" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} />
    </svg>
  );
}

export function BrandChecklist() {
  const project = useStore((s) => s.project);
  const marks = useMilestones((m) => m.done[project.id] ?? NONE);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', esc); };
  }, [open]);
  const list = steps(project, marks);
  const n = list.filter((x) => x.done).length;
  const next = list.find((x) => !x.done);
  const go = (st: Step) => { useStore.getState().setView(st.view); st.action?.(); setOpen(false); };
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} title={next ? `Brand progress: ${n} of ${list.length}. Next: ${next.title}` : 'Every step done'}
        className={clsx('inline-flex h-7 items-center gap-1.5 rounded-[5px] px-1.5 text-[11.5px] tabular-nums text-ink-300 hover:bg-ink-700 hover:text-ink-100', open && 'bg-ink-700 text-ink-100')}>
        <Ring value={n / list.length} />
        <span className="hidden md:inline">{n}/{list.length}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-[120] w-[320px] overflow-hidden rounded-xl border border-ink-700 bg-ink-850 shadow-2xl">
          <div className="flex items-center gap-3 border-b border-ink-700 px-4 py-3">
            <Ring value={n / list.length} size={34} />
            <div>
              <div className="text-[13px] font-semibold text-ink-100">{n === list.length ? 'The whole brand is done' : `${n} of ${list.length} steps done`}</div>
              <div className="text-[11px] text-ink-400">{next ? <>Next: {next.title}</> : 'Deliver again whenever something changes.'}</div>
            </div>
          </div>
          <ol className="max-h-[60vh] overflow-y-auto py-1 scroll-thin">
            {list.map((st) => (
              <li key={st.id}>
                <button type="button" onClick={() => go(st)} className={clsx('group flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-ink-800', st === next && 'bg-rubric/[0.07]')}>
                  <span className={clsx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', st.done ? 'border-transparent bg-rubric text-white' : st === next ? 'border-rubric' : 'border-ink-600')}>{st.done && <Check size={12} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className={clsx('block text-[12.5px]', st.done ? 'text-ink-300' : 'font-medium text-ink-100')}>{st.title}</span>
                    <span className="block truncate text-[10.5px] text-ink-500">{st.hint}</span>
                  </span>
                  <ArrowRight size={13} className="shrink-0 text-ink-500 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
