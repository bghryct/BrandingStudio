import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';

/**
 * A button that opens a panel in a portal (fixed, next to the button and kept in the viewport, so
 * scrolling lists and cards never clip it). Closes on an outside click or Escape.
 */
export function Popover({ button, children, width = 260, align = 'left', className }: {
  button: (p: { open: boolean; toggle: () => void; ref: React.Ref<HTMLButtonElement> }) => ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
  align?: 'left' | 'right';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number } | null>(null);
  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const b = btn.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, m = 8;
    const h = pop.current?.offsetHeight ?? 320;
    const left = Math.max(m, Math.min(align === 'right' ? r.right - width : r.left, vw - width - m));
    let top = r.bottom + 6;
    if (top + h > vh - m) top = r.top - 6 - h >= m ? r.top - 6 - h : Math.max(m, vh - m - h);
    setPos((o) => (o && o.left === left && o.top === top ? o : { left, top, maxH: vh - 2 * m }));
  }, [align, width]);

  useLayoutEffect(() => { if (open) place(); else setPos(null); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btn.current?.contains(t) || pop.current?.contains(t)) return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const ro = typeof ResizeObserver !== 'undefined' && pop.current ? new ResizeObserver(place) : null;
    if (ro && pop.current) ro.observe(pop.current);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      ro?.disconnect();
    };
  }, [open, place]);

  return (
    <>
      {button({ open, toggle: () => setOpen((o) => !o), ref: btn })}
      {open && createPortal(
        <div
          ref={pop}
          role="dialog"
          className={clsx('scroll-thin fixed z-[300] overflow-y-auto rounded-lg border border-ink-600 bg-ink-800 p-1.5 text-ink-100 shadow-2xl', className)}
          style={{ width, left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxHeight: pos?.maxH, visibility: pos ? 'visible' : 'hidden' }}
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  );
}

export function MenuItem({ children, onClick, hint, disabled }: { children: ReactNode; onClick: () => void; hint?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[12px] text-ink-200 hover:bg-ink-700 hover:text-ink-100 disabled:pointer-events-none disabled:opacity-40">
      {children}
      {hint != null && <span className="ml-auto shrink-0 pl-2 text-[10.5px] tabular-nums text-ink-500">{hint}</span>}
    </button>
  );
}

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <div className="px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-500">{children}</div>
);
