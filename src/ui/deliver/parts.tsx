import React, { type ReactNode } from 'react';
import clsx from 'clsx';
import { Check, Circle, CircleCheck, CircleAlert, CircleX, CircleMinus, LoaderCircle } from 'lucide-react';
import type { Product, Project } from '../../model/types';
import type { ItemStatus } from '../../export/package';
import { getTemplate } from '../../products';
import { SurfaceThumb } from '../thumbs';
import { Toggle } from '../controls';

/** One group of the package: folder number, title, what it holds, its file count and an on/off switch. */
export function Card({ n, icon, title, desc, files, on, onToggle, children, disabledNote }: {
  n: string; icon: ReactNode; title: string; desc: ReactNode; files: number; on: boolean; onToggle?: (v: boolean) => void; children?: ReactNode; disabledNote?: ReactNode;
}) {
  return (
    <section className={clsx('rounded-xl border bg-ink-850 transition-colors', on ? 'border-ink-700 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]' : 'border-ink-700/60 bg-ink-900/60')}>
      <header className="flex items-start gap-3 px-4 py-3.5">
        <div className={clsx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', on ? 'border-rubric/30 bg-rubric/10 text-rubric' : 'border-ink-700 bg-ink-850 text-ink-500')}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[10px] tabular-nums text-ink-500">{n}</span>
            <h3 className={clsx('text-[13.5px] font-semibold tracking-[-0.005em]', on ? 'text-ink-100' : 'text-ink-300')}>{title}</h3>
          </div>
          <p className="mt-0.5 text-[11.5px] leading-snug text-ink-400">{desc}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3 pt-1">
          <span className={clsx('rounded-full px-2 py-0.5 text-[10.5px] tabular-nums', on && files ? 'bg-ink-700 text-ink-200' : 'bg-ink-800 text-ink-500')}>{files} file{files === 1 ? '' : 's'}</span>
          {onToggle && <Toggle label="" checked={on} onChange={onToggle} hint={on ? 'Leave out of the package' : 'Include in the package'} />}
        </div>
      </header>
      {on && children && <div className="space-y-3.5 border-t border-ink-700/70 px-4 pb-4 pt-3.5">{children}</div>}
      {!on && disabledNote && <div className="px-4 pb-3.5 text-[11px] text-ink-500">{disabledNote}</div>}
    </section>
  );
}

/** A labelled row of options inside a card. */
export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={clsx('min-w-0', className)}>
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">{label}</span>
        {hint && <span className="truncate text-[10.5px] text-ink-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** A toggle chip (several can be on). */
export function Chip({ on, onClick, children, title, disabled, icon }: { on: boolean; onClick: () => void; children: ReactNode; title?: string; disabled?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-35',
        on ? 'border-ink-500 bg-ink-700 text-ink-100' : 'border-ink-700 bg-ink-900 text-ink-400 hover:border-ink-600 hover:text-ink-200',
      )}
    >
      {icon ?? <span className={clsx('flex h-3 w-3 items-center justify-center rounded-[3px] border', on ? 'border-rubric bg-rubric text-white' : 'border-ink-500')}>{on && <Check size={9} strokeWidth={3.5} />}</span>}
      {children}
    </button>
  );
}

/** Several chips; at least one stays on when `atLeastOne`. */
export function ChipGroup<T extends string | number>({ options, values, onChange, atLeastOne = true }: {
  options: { value: T; label: ReactNode; title?: string; icon?: (on: boolean) => ReactNode; disabled?: boolean }[]; values: T[]; onChange: (v: T[]) => void; atLeastOne?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = values.includes(o.value);
        return (
          <Chip key={String(o.value)} on={on} title={o.title} disabled={o.disabled} icon={o.icon?.(on)} onClick={() => {
            if (on && atLeastOne && values.length <= 1) return;
            onChange(on ? values.filter((v) => v !== o.value) : options.map((x) => x.value).filter((v) => v === o.value || values.includes(v)));
          }}>{o.label}</Chip>
        );
      })}
    </div>
  );
}

/** One of several (like Segmented, with disabled choices and a reason). */
export function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-[6px] border border-ink-700 bg-ink-900 p-[2px]">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={clsx(
            'flex h-6 items-center justify-center gap-1 rounded-[4px] px-2.5 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-35',
            value === o.value ? 'bg-ink-600 text-ink-100' : 'text-ink-400 hover:text-ink-200',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Products to include, as tiles with a thumbnail. */
export function ProductPicker({ project, products, isOn, onToggle, onAll, empty, extra }: {
  project: Project; products: Product[]; isOn: (p: Product) => boolean; onToggle: (p: Product, on: boolean) => void; onAll: (on: boolean) => void;
  empty?: ReactNode; extra?: (p: Product) => ReactNode;
}) {
  if (!products.length) return <div className="rounded-lg border border-dashed border-ink-700 px-3 py-4 text-center text-[11.5px] text-ink-400">{empty ?? 'No products yet.'}</div>;
  const n = products.filter(isOn).length;
  return (
    <Field label="Products" hint={`${n} of ${products.length}`}>
      <div className="-mt-6 mb-1.5 flex justify-end gap-2 text-[10.5px]">
        <button type="button" className="text-ink-400 hover:text-ink-100" onClick={() => onAll(true)}>All</button>
        <span className="text-ink-600">·</span>
        <button type="button" className="text-ink-400 hover:text-ink-100" onClick={() => onAll(false)}>None</button>
      </div>
      <div className={clsx('grid gap-1.5', extra ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-2 xl:grid-cols-3')}>
        {products.map((p) => {
          const on = isOn(p);
          return (
            <div key={p.id} className={clsx('flex min-w-0 items-center gap-2 rounded-lg border p-1.5 pr-2 transition-colors', on ? 'border-ink-600 bg-ink-800' : 'border-ink-700/70 bg-transparent hover:border-ink-600')}>
              <button type="button" aria-pressed={on} onClick={() => onToggle(p, !on)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-ink-950/60 transition-opacity', !on && 'opacity-45')}>
                  <SurfaceThumb project={project} product={p} width={34} height={34} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={clsx('block truncate text-[11.5px]', on ? 'text-ink-100' : 'text-ink-400')}>{p.name}</span>
                  <span className="block truncate text-[10px] text-ink-500">{getTemplate(p.template).name}</span>
                </span>
                <span className={clsx('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors', on ? 'border-rubric bg-rubric text-white' : 'border-ink-500')}>{on && <Check size={10} strokeWidth={3.5} />}</span>
              </button>
              {extra && on && <div className="w-[150px] shrink-0">{extra(p)}</div>}
            </div>
          );
        })}
      </div>
    </Field>
  );
}

/** A small dial showing a turntable angle seen from above (the camera at the bottom). */
export function AngleDial({ deg, on }: { deg: number; on: boolean }) {
  // The product's front faces the camera (down) at 0° and turns with the turntable.
  const a = (deg * Math.PI) / 180;
  const x = 7 - Math.sin(a) * 4.6, y = 7 + Math.cos(a) * 4.6;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="shrink-0">
      <circle cx="7" cy="7" r="5.6" fill="none" stroke={on ? 'var(--color-rubric)' : 'var(--color-ink-500)'} strokeWidth="1.1" />
      <line x1="7" y1="7" x2={x} y2={y} stroke={on ? 'var(--color-ink-100)' : 'var(--color-ink-400)'} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="7" cy="7" r="1.3" fill={on ? 'var(--color-ink-100)' : 'var(--color-ink-400)'} />
    </svg>
  );
}

/** A small frame-shape glyph (square, portrait, story, landscape). */
export function FrameGlyph({ w, h, on }: { w: number; h: number; on: boolean }) {
  const k = 11 / Math.max(w, h);
  const fw = w * k, fh = h * k;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="shrink-0">
      <rect x={7 - fw / 2} y={7 - fh / 2} width={fw} height={fh} rx="1.3" fill={on ? 'color-mix(in srgb, var(--color-rubric) 25%, transparent)' : 'none'} stroke={on ? 'var(--color-rubric)' : 'var(--color-ink-500)'} strokeWidth="1.1" />
    </svg>
  );
}

export function StatusIcon({ status, size = 14 }: { status: ItemStatus; size?: number }) {
  switch (status) {
    case 'running': return <LoaderCircle size={size} className="shrink-0 animate-spin text-rubric" />;
    case 'done': return <CircleCheck size={size} className="shrink-0 text-teal" />;
    case 'warning': return <CircleAlert size={size} className="shrink-0 text-gold" />;
    case 'error': return <CircleX size={size} className="shrink-0 text-[#f08a73]" />;
    case 'unavailable': case 'skipped': return <CircleMinus size={size} className="shrink-0 text-ink-400" />;
    default: return <Circle size={size} className="shrink-0 text-ink-600" />;
  }
}

/** Seconds as "45 s", "3 min", "1 h 10 min". */
export function formatDuration(s: number, approx = true): string {
  if (s < 1) return approx ? 'a moment' : '0 s';
  if (s < 60) return `${approx ? Math.max(5, Math.round(s / 5) * 5) : Math.round(s)} s`;
  const m = approx ? Math.round(s / 60) : Math.floor(s / 60);
  if (m < 60) return approx ? `${m} min` : `${m} min ${Math.round(s - m * 60)} s`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
