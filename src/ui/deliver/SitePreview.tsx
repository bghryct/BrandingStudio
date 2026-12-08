import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ExternalLink, Globe, Mail, Monitor, RefreshCw, Smartphone } from 'lucide-react';
import type { Project } from '../../model/types';
import { Button } from '../controls';

type State = { kind: 'idle' } | { kind: 'building'; label: string; fraction: number } | { kind: 'ready'; url: string; emailUrl: string } | { kind: 'error'; message: string };

const DESKTOP = 1280, PHONE = 390, EMAIL = 680;

/** The website as it will be published, in a scaled desktop or phone frame. */
export function SitePreview({ project, shots }: { project: Project; shots: boolean }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [device, setDevice] = useState<'desktop' | 'phone' | 'email'>('desktop');
  const [width, setWidth] = useState(600);
  const box = useRef<HTMLDivElement>(null);
  const revoke = useRef<(() => void) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [built, setBuilt] = useState<{ project: Project; shots: boolean } | null>(null);

  useEffect(() => () => { abort.current?.abort(); revoke.current?.(); }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [state.kind]);

  const build = async () => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setState({ kind: 'building', label: 'Starting', fraction: 0 });
    try {
      const { previewWebsite } = await import('../../export/website');
      const site = await previewWebsite(project, { shots, signal: ac.signal, onProgress: (fraction, label) => { if (!ac.signal.aborted) setState({ kind: 'building', label, fraction }); } });
      if (ac.signal.aborted) { site.revoke(); return; }
      revoke.current?.();
      revoke.current = site.revoke;
      setBuilt({ project, shots });
      setState({ kind: 'ready', url: site.url, emailUrl: site.emailUrl });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setState({ kind: 'error', message: (e as Error).message });
    }
  };

  if (state.kind === 'idle' || state.kind === 'error') {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed border-ink-600 px-3 py-3">
        <Globe size={16} className="shrink-0 text-ink-400" />
        <p className="flex-1 text-[11px] leading-snug text-ink-400">{state.kind === 'error' ? `The preview could not be built: ${state.message}` : 'See the page before you download it: desktop and phone, with the shots rendered.'}</p>
        <Button onClick={() => void build()}>Preview the website</Button>
      </div>
    );
  }
  if (state.kind === 'building') {
    return (
      <div className="rounded-lg border border-ink-700 px-3 py-3">
        <div className="flex items-center justify-between text-[11px] text-ink-300"><span>{state.label}…</span><button type="button" className="text-ink-400 hover:text-ink-100" onClick={() => { abort.current?.abort(); setState({ kind: 'idle' }); }}>Cancel</button></div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-rubric transition-[width] duration-300" style={{ width: `${Math.round(state.fraction * 100)}%` }} /></div>
      </div>
    );
  }
  const frameW = device === 'desktop' ? DESKTOP : device === 'phone' ? PHONE : EMAIL;
  const scale = Math.min(1, width / frameW);
  const frameH = device === 'desktop' ? 800 : device === 'phone' ? 780 : 900;
  const src = device === 'email' ? state.emailUrl : state.url;
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5">
        {([['desktop', <Monitor key="d" size={13} />, 'Desktop'], ['phone', <Smartphone key="p" size={13} />, 'Phone'], ['email', <Mail key="e" size={13} />, 'Newsletter']] as const).map(([id, icon, label]) => (
          <button key={id} type="button" onClick={() => setDevice(id)} className={clsx('flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px]', device === id ? 'bg-ink-700 text-ink-100' : 'text-ink-400 hover:text-ink-100')}>{icon}{label}</button>
        ))}
        <span className="flex-1" />
        {built && (built.project !== project || built.shots !== shots) && <span className="text-[10.5px] text-gold">The project changed since this preview</span>}
        <Button variant="ghost" title="Build the preview again" onClick={() => void build()}><RefreshCw size={12} /> Refresh</Button>
        <Button variant="ghost" title="Open the page full size in a new tab" onClick={() => window.open(src, '_blank', 'noopener')}><ExternalLink size={12} /> Open</Button>
      </div>
      <div ref={box} className="w-full overflow-hidden rounded-lg border border-ink-700 bg-ink-950">
        <div className="mx-auto" style={{ width: frameW * scale, height: frameH * scale }}>
          <iframe title="Website preview" src={src} sandbox="allow-same-origin allow-popups" style={{ width: frameW, height: frameH, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block', background: '#fff' }} />
        </div>
      </div>
    </div>
  );
}
