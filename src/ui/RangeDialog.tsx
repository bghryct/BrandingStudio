import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Box, Image as ImageIcon, LoaderCircle, Lock, Plus, X } from 'lucide-react';
import { useStore } from '../store/store';
import { brandCopy } from '../model/brands';
import type { Product } from '../model/types';
import { dielineOf, getTemplate } from '../products';
import {
  contentsColour, flavourProductName, leadColour, makeFlavour, nameOnPack, packColours, rangeNoun, suggestColor,
} from '../engine/flavours';
import { Button, ColorField, Segmented, Toggle } from './controls';
import { SurfaceThumb } from './thumbs';
import { useScene3D } from './scene3d';

const MAX = 8;

interface Row { key: number; name: string; color: string; /** The colour follows the name until it is picked by hand. */ auto: boolean }

/**
 * Make a range: this pack in several flavours (scents, colourways), each with its own name and
 * colour, previewed flat and as a 3D line-up before the products are added.
 */
export function RangeDialog({ productId, onClose }: { productId: string; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const src = project.products.find((p) => p.id === productId);
  const noun = rangeNoun(src?.template ?? '');
  const copy = useMemo(() => brandCopy(project.brand), [project.brand]);
  const colours = useMemo(() => (src ? packColours(src) : []), [src]);
  const choices = useMemo(() => {
    const total = colours.reduce((s, c) => s + c.weight, 0) || 1;
    return colours.filter((c) => c.weight > total * 0.01).slice(0, 6);
  }, [colours]);
  const [lead, setLead] = useState(() => leadColour(colours) ?? '#888888');
  const fromName = useMemo(() => (src ? nameOnPack(src, copy.variants) : ''), [src, copy.variants]);
  // A name's own descriptor (from "Pils — Czech-style pilsner"), else the brand's.
  const descriptorOf = (name: string) => {
    const i = copy.variants.findIndex((v) => v.toLowerCase() === name.toLowerCase());
    return (i >= 0 ? copy.variantDescriptors?.[i] : '') || copy.descriptor;
  };
  const keyRef = useRef(1);
  const [rows, setRows] = useState<Row[]>(() => {
    const names = copy.variants.filter((n) => n && n !== fromName).slice(0, 3);
    const taken = [lead];
    const out: Row[] = [{ key: 0, name: fromName, color: lead, auto: false }];
    names.forEach((name, i) => {
      const color = suggestColor(name, lead, i + 1, taken);
      taken.push(color);
      out.push({ key: keyRef.current++, name, color, auto: true });
    });
    return out;
  });
  const hasContents = !!src && getTemplate(src.template).options.some((o) => o.kind === 'color' && o.group === 'Contents');
  const [contents, setContents] = useState(true);
  const [view, setView] = useState<'flat' | '3d'>('flat');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The source row follows the colour that changes.
  useEffect(() => { setRows((r) => r.map((x, i) => (i === 0 ? { ...x, color: lead } : x))); }, [lead]);

  const range = useMemo<Product[]>(() => {
    if (!src) return [];
    return rows.map((r, i) => {
      const name = i === 0 ? rows[0].name.trim() : r.name.trim();
      const p = makeFlavour(src, { kit: project.brand, lead, fromName: rows[0].name.trim(), name, fromDescriptor: descriptorOf(rows[0].name.trim()), descriptor: descriptorOf(name), color: i === 0 ? lead : r.color, index: i, contents: hasContents && contents });
      if (i === 0) { p.id = src.id; p.name = flavourProductName(src.name, '', r.name.trim()); }
      return p;
    });
  }, [src, rows, lead, contents, hasContents, project.brand]);

  // The 3D line-up, rendered on request (and again when asked after a change).
  const [shot, setShot] = useState<{ url: string; sig: string } | null>(null);
  const [rendering, setRendering] = useState(false);
  const sig = JSON.stringify([rows.map((r) => [r.name, r.color]), lead, contents]);
  const render3d = async () => {
    setRendering(true);
    try {
      const { OffscreenStudio } = await import('../three/offscreen');
      const studio = await OffscreenStudio.create();
      try {
        await studio.show(useStore.getState().project, range.slice(0, 7), { maxPx: 1100 });
        const c = studio.still(1240, 700);
        setShot({ url: c.toDataURL('image/png'), sig });
      } finally {
        studio.dispose();
      }
    } catch (e) {
      useStore.getState().notify(`The 3D preview could not be made: ${(e as Error).message}`, 'error');
    } finally {
      setRendering(false);
    }
  };
  useEffect(() => { if (view === '3d' && !rendering && (!shot || shot.sig !== sig)) void render3d(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [view]);

  if (!src) return null;
  const tpl = getTemplate(src.template);
  const surfaceId = dielineOf(src).surfaces[0]?.id;
  const box = dielineOf(src).surfaces[0];
  const aspect = box ? box.w / box.h : 1;
  const thumbH = aspect > 1.6 ? 92 : 150;
  const thumbW = Math.round(Math.min(230, thumbH * aspect));

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const rename = (key: number, name: string) => setRows((rs) => rs.map((r, i) => {
    if (r.key !== key) return r;
    if (!r.auto || i === 0) return { ...r, name };
    const taken = rs.filter((x) => x.key !== key).map((x) => x.color);
    return { ...r, name, color: suggestColor(name, lead, i, taken) };
  }));
  const add = () => setRows((rs) => {
    if (rs.length >= MAX) return rs;
    const used = new Set(rs.map((r) => r.name));
    const name = copy.variants.find((n) => n && !used.has(n)) ?? '';
    const color = suggestColor(name, lead, rs.length, rs.map((r) => r.color));
    return [...rs, { key: keyRef.current++, name, color, auto: true }];
  });
  const remove = (key: number) => setRows((rs) => rs.filter((r) => r.key !== key));
  const fresh = rows.slice(1);
  const blank = fresh.some((r) => !r.name.trim());

  const make = () => {
    const s = useStore.getState();
    const made = range.slice(1);
    const first = range[0];
    s.update((d) => {
      const i = d.products.findIndex((p) => p.id === src.id);
      if (i < 0) return;
      d.products[i].name = first.name;
      if (hasContents && contents) d.products[i].options = first.options;
      d.products.splice(i + 1, 0, ...made);
    });
    useScene3D.getState().set({ lineup: true, lineupKind: 'same' });
    s.notify(`${made.length} ${made.length === 1 ? noun.one : noun.many} added after “${first.name}”. 3D Mockup shows the range side by side.`);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[94vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-850 shadow-2xl">
        <header className="flex items-center gap-3 border-b border-ink-700 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold text-ink-100">Make a range of {noun.many}</h2>
            <p className="text-[11px] text-ink-400">“{src.name}” in several {noun.many}, each with its own name and colour. The design stays; its colour, with every tint and mix of it, becomes each {noun.one}’s.</p>
          </div>
          <button type="button" title="Close (Esc)" onClick={onClose} className="rounded p-1 text-ink-400 hover:bg-ink-700 hover:text-ink-100"><X size={16} /></button>
        </header>
        <div className="scroll-thin grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[1fr_320px]">
          <div className="flex min-h-[360px] flex-col gap-2.5 rounded-xl border border-ink-700 bg-[#1d1c21] p-3">
            <div className="flex items-center gap-2">
              <Segmented size="sm" value={view} onChange={(v) => setView(v)} options={[
                { value: 'flat', label: <span className="inline-flex items-center gap-1 whitespace-nowrap"><ImageIcon size={11} /> Flat</span>, title: 'The printed artwork of each' },
                { value: '3d', label: <span className="inline-flex items-center gap-1 whitespace-nowrap"><Box size={11} /> 3D line-up</span>, title: 'The range side by side, in your 3D lighting' },
              ]} />
              {view === '3d' && shot && shot.sig !== sig && !rendering && (
                <button type="button" onClick={() => void render3d()} className="ml-auto rounded-full bg-rubric px-2.5 py-1 text-[10.5px] font-medium text-white hover:brightness-110">Changed: render again</button>
              )}
            </div>
            {view === 'flat' ? (
              <div className="flex flex-1 flex-wrap content-center items-end justify-center gap-x-4 gap-y-5 py-2">
                {range.map((p, i) => (
                  <figure key={rows[i]?.key ?? i} className="flex flex-col items-center gap-1.5">
                    <div className="overflow-hidden rounded-[3px] shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
                      <SurfaceThumb project={project} product={p} surfaceId={surfaceId} width={thumbW} height={thumbH} />
                    </div>
                    <figcaption className="flex max-w-[180px] items-center gap-1.5 truncate text-[11px] text-ink-200">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20" style={{ background: i === 0 ? lead : rows[i].color }} />
                      <span className="truncate">{rows[i]?.name.trim() || (i === 0 ? 'This pack' : `Untitled ${noun.one}`)}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg">
                {shot && <img src={shot.url} alt="The range in 3D" className={clsx('max-h-full max-w-full rounded-lg', rendering && 'opacity-40')} />}
                {rendering && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[11.5px] text-ink-300">
                    <LoaderCircle size={20} className="animate-spin text-rubric" />
                    Setting up the line-up…
                  </div>
                )}
                {range.length > 7 && <p className="absolute bottom-2 text-[10.5px] text-ink-400">The first seven are shown.</p>}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3.5">
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Colour that changes</div>
              <div className="flex flex-wrap gap-1.5">
                {choices.map((c) => (
                  <button key={c.hex} type="button" title={`${c.hex}: each ${noun.one} prints its own colour here`} onClick={() => setLead(c.hex)}
                    className={clsx('h-7 w-7 rounded-full border-2 transition', c.hex === lead ? 'border-rubric ring-2 ring-rubric/30' : 'border-ink-600 hover:border-ink-400')}
                    style={{ background: c.hex }} />
                ))}
              </div>
              <p className="mt-1 text-[10px] leading-snug text-ink-500">The pack’s colours, most used first. The one picked is replaced in each {noun.one}, with its tints and mixes.</p>
            </div>
            <div>
              <div className="mb-1.5 flex items-baseline text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                <span className="flex-1">{noun.many[0].toUpperCase() + noun.many.slice(1)}</span>
                <span className="font-mono text-[10px] normal-case tracking-normal text-ink-500">{rows.length} / {MAX}</span>
              </div>
              <div className="space-y-1.5">
                {rows.map((r, i) => (
                  <div key={r.key} className="flex items-center gap-1.5">
                    {i === 0 ? (
                      <span title="This pack keeps its colour" className="flex h-7 w-[104px] shrink-0 items-center gap-2 rounded-[5px] border border-ink-700 bg-ink-900 px-1.5 text-[11.5px] text-ink-300">
                        <span className="h-4 w-4 shrink-0 rounded-[3px] border border-white/15" style={{ background: lead }} />
                        <Lock size={11} className="text-ink-500" />
                      </span>
                    ) : (
                      <div className="w-[104px] shrink-0 [&>div>button]:mt-0">
                        <ColorField value={r.color} onChange={(v) => v && setRow(r.key, { color: v, auto: false })} hint={`The ${noun.one}’s colour`} />
                      </div>
                    )}
                    <input value={r.name} onChange={(e) => rename(r.key, e.target.value)}
                      placeholder={i === 0 ? 'The name on this pack' : `${noun.one[0].toUpperCase() + noun.one.slice(1)} name`}
                      title={i === 0 ? 'The name printed on this pack: each new one prints its own name in its place' : `Type a ${noun.one}: its colour follows the name (Raspberry, Yuzu, Vanilla…) until you pick one`}
                      className="h-7 min-w-0 flex-1 rounded-[5px] border border-ink-700 bg-ink-900 px-2 text-[11.5px] text-ink-100 outline-none focus:border-ink-400" />
                    {i === 0
                      ? <span className="w-6 shrink-0" />
                      : <button type="button" title="Remove" onClick={() => remove(r.key)} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-400 hover:bg-ink-700 hover:text-ink-100"><X size={13} /></button>}
                  </div>
                ))}
              </div>
              <button type="button" disabled={rows.length >= MAX} onClick={add}
                className="mt-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-ink-300 hover:bg-ink-700 hover:text-ink-100 disabled:opacity-35">
                <Plus size={12} /> Add a {noun.one}
              </button>
              {!fromName && (
                <p className="mt-1 text-[10px] leading-snug text-ink-500">Type the name printed on this pack in the first row and each {noun.one} prints its own name in its place.</p>
              )}
            </div>
            {hasContents && (
              <div>
                <Toggle label={`The ${tpl.id === 'jar' ? 'contents' : 'drink'} takes each ${noun.one}’s colour`} checked={contents} onChange={setContents} />
                {contents && <p className="mt-1 flex items-center gap-1.5 text-[10px] text-ink-500">
                  {rows.slice(0, 8).map((r, i) => <span key={r.key} className="h-2.5 w-2.5 rounded-full border border-white/15" style={{ background: contentsColour(i === 0 ? lead : r.color) }} />)}
                  <span>a little deeper than the pack</span>
                </p>}
              </div>
            )}
            <div className="mt-auto border-t border-ink-700 pt-3">
              <Button variant="primary" className="w-full" disabled={!fresh.length || blank} onClick={make}
                title={blank ? `Name every ${noun.one} first` : undefined}>
                Make {fresh.length} {fresh.length === 1 ? noun.one : noun.many}
              </Button>
              <p className="mt-1.5 text-[10.5px] leading-snug text-ink-500">
                Each is added after this pack as its own product, with the next barcode number. ⌘Z takes them away again. 3D Mockup’s line-up shows the range side by side.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
