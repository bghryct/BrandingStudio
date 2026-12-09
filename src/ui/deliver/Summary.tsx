import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { FileArchive, Download, X, RotateCcw, CircleCheck, CircleAlert, Timer, Files, FolderTree, Box } from 'lucide-react';
import { FOLDERS, GROUP_ORDER, formatBytes, type GroupId, type ItemState, type PackageItem, type PackageResult } from '../../export/package';
import { Button, Hint } from '../controls';
import { StatusIcon, formatDuration } from './parts';

/** What a per-product item makes. */
const KIND: Partial<Record<GroupId, string>> = { print: 'print PDF', artwork: 'artwork', mockups: '3D stills', video: 'video', social: 'social' };

export interface RunState {
  phase: 'running' | 'done' | 'failed' | 'cancelled';
  items: PackageItem[];
  states: Record<string, ItemState>;
  progress: number;
  label: string;
  started: number;
  ended?: number;
  result?: PackageResult;
  error?: string;
}

interface Props {
  name: string;
  items: PackageItem[];
  est: { files: number; seconds: number; byGroup: Record<GroupId, number> };
  run: RunState | null;
  onBuild: () => void;
  onCancel: () => void;
  onDownload: () => void;
  onReset: () => void;
}

export function Summary(p: Props) {
  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-ink-700 bg-ink-900">
      <div className="flex items-center gap-3 border-b border-ink-700 px-5 py-4">
        <div className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', p.run?.phase === 'done' ? 'bg-teal/15 text-teal' : 'bg-rubric/12 text-rubric')}>
          {p.run?.phase === 'done' ? <CircleCheck size={20} /> : <FileArchive size={20} />}
        </div>
        <div className="min-w-0">
          <div className="truncate font-mono text-[12px] text-ink-100" title={p.name}>{p.name}</div>
          <div className="text-[11px] text-ink-400">
            {!p.run ? 'Ready to build' : p.run.phase === 'running' ? 'Building…' : p.run.phase === 'done' ? 'Downloaded' : p.run.phase === 'cancelled' ? 'Cancelled — nothing was downloaded' : 'The package could not be made'}
          </div>
        </div>
      </div>
      {!p.run && <Plan {...p} />}
      {p.run && <Progress {...p} run={p.run} />}
    </aside>
  );
}

function Stat({ icon, value, label, accent }: { icon: React.ReactNode; value: React.ReactNode; label: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-850 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-500">{icon}{label}</div>
      <div className={clsx('mt-1 text-[19px] font-semibold tabular-nums leading-none tracking-[-0.01em]', accent ? 'text-ink-100' : 'text-ink-200')}>{value}</div>
    </div>
  );
}

function Plan({ items, est, onBuild }: Props) {
  const heavy = items.filter((i) => i.heavy);
  return (
    <>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <div className="grid grid-cols-2 gap-2">
          <Stat icon={<Files size={11} />} label="Files" value={est.files.toLocaleString()} accent />
          <Stat icon={<Timer size={11} />} label="3D & video" value={heavy.length ? `~${formatDuration(est.seconds)}` : '—'} />
        </div>
        <p className="mt-2 text-[10.5px] leading-snug text-ink-500">
          {heavy.length
            ? `${heavy.length} 3D item${heavy.length === 1 ? '' : 's'} rendered in your browser; the time depends on your graphics card. Everything else takes seconds.`
            : 'No 3D rendering: the package builds in seconds.'}
        </p>
        <div className="mt-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400"><FolderTree size={11} /> Contents</div>
          <ul className="divide-y divide-ink-800 rounded-lg border border-ink-700 bg-ink-850">
            {GROUP_ORDER.map((g) => {
              const n = est.byGroup[g];
              return (
                <li key={g} className={clsx('flex items-center gap-2 px-3 py-[7px] text-[11.5px]', !n && 'opacity-40')}>
                  <span className="font-mono text-[10px] text-ink-500">{FOLDERS[g].slice(0, 2)}</span>
                  <span className={clsx('flex-1 truncate', n ? 'text-ink-200' : 'text-ink-400')}>{FOLDERS[g].slice(3)}</span>
                  {items.some((i) => i.group === g && i.heavy) && <Box size={11} className="text-ink-500" aria-label="3D" />}
                  <span className="tabular-nums text-ink-400">{n || '—'}</span>
                </li>
              );
            })}
            <li className="flex items-center gap-2 px-3 py-[7px] text-[11.5px]">
              <span className="w-[12px]" />
              <span className="flex-1 text-ink-200">README.txt</span>
              <span className="tabular-nums text-ink-400">1</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ink-700 px-5 py-4">
        <Button variant="primary" className="h-10 w-full text-[13px]" disabled={!items.length} onClick={onBuild}>
          <Download size={15} /> Build &amp; download
        </Button>
        <div className="mt-2.5"><Hint>Made in this browser, nothing is uploaded. Keep this tab open while it builds; 3D shots use the lighting and backdrop of the 3D view.</Hint></div>
      </div>
    </>
  );
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function Progress({ run, onCancel, onDownload, onReset }: Props & { run: RunState }) {
  const running = run.phase === 'running';
  const now = useNow(running);
  const elapsed = ((run.ended ?? now) - run.started) / 1000;
  const left = run.progress > 0.06 && running ? (elapsed / run.progress) * (1 - run.progress) : null;
  const issues = run.result?.issues ?? [];
  const size = run.result ? run.result.blob.size : 0;
  return (
    <>
      <div className="border-b border-ink-700 px-5 py-4">
        <div className="flex items-baseline justify-between text-[11px]">
          <span className="text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-ink-100">{Math.round(run.progress * 100)}<span className="text-[13px] text-ink-400">%</span></span>
          <span className="tabular-nums text-ink-400">{formatDuration(elapsed, false)}{left != null ? ` · about ${formatDuration(left)} left` : ''}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700">
          <div className={clsx('h-full rounded-full transition-[width] duration-300', run.phase === 'done' ? 'bg-teal' : run.phase === 'running' ? 'bg-rubric' : 'bg-ink-500')} style={{ width: `${Math.round(run.progress * 100)}%` }} />
        </div>
        <div className="mt-2 truncate text-[11px] text-ink-400" title={run.label}>
          {run.phase === 'done' && run.result ? `${run.result.files.length} files · ${formatBytes(size)}` : run.phase === 'running' ? run.label : run.error ?? ''}
        </div>
        {run.phase === 'done' && issues.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-gold"><CircleAlert size={12} /> {issues.length} item{issues.length === 1 ? '' : 's'} incomplete — see below and in README.txt</div>
        )}
      </div>
      <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {run.items.map((it) => {
          const s = run.states[it.id] ?? { status: 'pending', progress: 0, files: 0, warnings: [] };
          const act = s.status === 'running';
          return (
            <li key={it.id} className={clsx('rounded-md px-3 py-2', act && 'bg-ink-800')}>
              <div className="flex items-center gap-2.5">
                <StatusIcon status={s.status} />
                <span className="font-mono text-[9.5px] text-ink-500">{FOLDERS[it.group].slice(0, 2)}</span>
                <span className={clsx('min-w-0 flex-1 truncate text-[11.5px]', s.status === 'pending' ? 'text-ink-400' : 'text-ink-100')}>
                  {it.label}{it.productId && <span className="text-ink-500"> · {KIND[it.group]}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-[10.5px] text-ink-500">{s.files || it.files ? `${s.files}/${it.files}` : ''}</span>
              </div>
              {act && (
                <div className="ml-[26px] mt-1.5">
                  <div className="h-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-rubric/80 transition-[width] duration-200" style={{ width: `${Math.round(s.progress * 100)}%` }} /></div>
                  {s.label && <div className="mt-1 truncate text-[10.5px] text-ink-400">{s.label}</div>}
                </div>
              )}
              {(s.status === 'error' || s.status === 'unavailable' || s.status === 'skipped') && s.message && <div className="ml-[26px] mt-0.5 text-[10.5px] leading-snug text-ink-400">{s.message}</div>}
              {s.warnings.length > 0 && !act && <div className="ml-[26px] mt-0.5 text-[10.5px] leading-snug text-gold/90">{s.warnings.slice(0, 2).join(' · ')}{s.warnings.length > 2 ? ` · +${s.warnings.length - 2} more` : ''}</div>}
            </li>
          );
        })}
      </ul>
      <div className="flex gap-2 border-t border-ink-700 px-5 py-4">
        {running ? (
          <Button variant="danger" className="h-9 w-full" onClick={onCancel}><X size={14} /> Cancel</Button>
        ) : (
          <>
            {run.phase === 'done' && <Button variant="primary" className="h-9 flex-1" onClick={onDownload}><Download size={14} /> Download again</Button>}
            <Button className={clsx('h-9', run.phase === 'done' ? '' : 'flex-1')} onClick={onReset}><RotateCcw size={13} /> {run.phase === 'done' ? 'Done' : 'Back to the list'}</Button>
          </>
        )}
      </div>
    </>
  );
}
