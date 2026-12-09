import React, { useEffect, useState } from 'react';
import { X, Keyboard } from 'lucide-react';

const GROUPS: { title: string; keys: [string, string][] }[] = [
  { title: 'Views', keys: [['⌘1 … ⌘8', 'Identity · Design · 3D · Board · Brand book · Social · Film · Deliver'], ['?', 'This list']] },
  { title: 'Edit', keys: [['⌘Z / ⇧⌘Z', 'Undo / redo'], ['⌘C / ⌘V / ⌘D', 'Copy / paste / duplicate'], ['⌫', 'Delete the selection'], ['← → ↑ ↓', 'Nudge 1 pt (⇧ 10 pt)'], ['⌘] / ⌘[', 'Bring forward / send backward (⇧ to front / back)'], ['⌘A', 'Select all on the surface']] },
  { title: 'Tools', keys: [['V', 'Select'], ['A', 'Direct selection'], ['T', 'Text'], ['R / E / L', 'Rectangle / ellipse / line'], ['P', 'Pen'], ['B / X', 'Brush / eraser'], ['I', 'Image frame'], ['O', 'Brand logo'], ['K / G', 'Pattern / mesh gradient'], ['H or Space', 'Hand'], ['Z', 'Zoom']] },
  { title: 'View', keys: [['⌘0', 'Fit the artwork'], ['⌘+ / ⌘−', 'Zoom in / out'], ['⌘;', 'Show / hide guides']] },
  { title: 'Text', keys: [['Double-click', 'Edit a text frame'], ['⌥← / ⌥→', 'Kern a pair (⇧ ×5)'], ['⌘I / ⌘B', 'Italic / bold markup']] },
];

/** Keyboard shortcuts, opened with "?" anywhere outside a text field. */
export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === '?') { e.preventDefault(); setOpen((v) => !v); }
      if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('brs:shortcuts', onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('brs:shortcuts', onOpen); };
  }, []);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[240] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="w-[min(760px,96vw)] rounded-2xl border border-ink-600 bg-ink-850 p-5 shadow-2xl">
        <div className="mb-4 flex items-center gap-2">
          <Keyboard size={16} className="text-rubric" />
          <h2 className="text-[15px] font-semibold text-ink-100">Keyboard shortcuts</h2>
          <button type="button" className="ml-auto rounded p-1 text-ink-400 hover:bg-ink-700 hover:text-ink-100" onClick={() => setOpen(false)} title="Close (Esc)"><X size={16} /></button>
        </div>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">{g.title}</div>
              {g.keys.map(([k, v]) => (
                <div key={k} className="flex items-baseline gap-3 py-0.5 text-[11.5px]">
                  <kbd className="min-w-[92px] shrink-0 rounded bg-ink-700 px-1.5 py-0.5 text-center font-mono text-[10.5px] text-ink-100">{k}</kbd>
                  <span className="text-ink-300">{v}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-4 text-[10.5px] text-ink-500">On Windows and Linux, use Ctrl for ⌘.</p>
      </div>
    </div>
  );
}
