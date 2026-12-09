/**
 * Identity › Brand pattern: the brand mark repeat in three colourways, with its scale and the
 * size of the mark, placed behind the artwork of the surface open in Design in one click.
 */
import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Stamp } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandKit, Project } from '../model/types';
import { makePattern } from '../model/factory';
import { compileElementLocal } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { useFontStore } from '../engine/fonts';
import { brandColors } from '../engine/generators/logo';
import { luminance } from '../lib/color';
import { dielineOf, surfaceKey } from '../products';
import { surfaceElementsDraft } from '../model/surfaces';
import { Button, Slider } from './controls';

const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

interface Way { id: string; label: string; ground: string; ink: string; ink2: string }

/** Three colourways from the palette: on the brand colour, on light, on dark. */
function waysOf(kit: BrandKit): Way[] {
  const c = brandColors(kit);
  const light = luminance(c.background) > 0.7 ? c.background : '#ffffff';
  const dark = luminance(c.neutral) < 0.08 ? c.neutral : '#16151a';
  const second = (ink: string, ground: string) => [c.accent, c.secondary, c.primary, light].find((x) => !same(x, ink) && !same(x, ground) && contrast(x, ground) >= 1.4) ?? ink;
  const onPrimary = contrast(light, c.primary) >= 2 ? light : luminance(c.primary) > 0.5 ? '#16151a' : '#ffffff';
  const onLight = contrast(c.primary, light) >= 1.8 ? c.primary : c.neutral;
  // The brand colour that reads best on the dark ground (white when none reads well).
  const onDark = [c.primary, c.secondary, c.accent].map((x) => [x, contrast(x, dark)] as const).sort((a, b) => b[1] - a[1]).find(([, k]) => k >= 4)?.[0] ?? '#ffffff';
  return [
    { id: 'primary', label: 'On brand colour', ground: c.primary, ink: onPrimary, ink2: second(onPrimary, c.primary) },
    { id: 'light', label: 'On light', ground: light, ink: onLight, ink2: second(onLight, light) },
    { id: 'dark', label: 'On dark', ground: dark, ink: onDark, ink2: second(onDark, dark) },
  ];
}

function Preview({ project, way, scale, density }: { project: Project; way: Way; scale: number; density: number }) {
  const version = useFontStore((s) => s.version);
  const W = 240, H = 160;
  const html = useMemo(() => {
    try {
      const el = makePattern({ kind: 'mark-repeat', w: W, h: H, scale, density, color: way.ink, color2: way.ink2, background: way.ground, angle: 0 });
      return primsToSvg(compileElementLocal(el, { project, product: null, surface: null }), { pxPerPt: 2, idPrefix: `bp${way.id}` });
    } catch { return ''; }
  }, [project.brand, project.assets, way, scale, density, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return <svg viewBox={`0 0 ${W} ${H}`} className="block h-full w-full" preserveAspectRatio="xMidYMid slice"><g dangerouslySetInnerHTML={{ __html: html }} /></svg>;
}

export function PatternCard() {
  const project = useStore((s) => s.project);
  const [way, setWay] = useState('primary');
  const [scale, setScale] = useState(36);
  const [density, setDensity] = useState(0.5);
  const ways = useMemo(() => waysOf(project.brand), [project.brand]);
  const chosen = ways.find((w) => w.id === way) ?? ways[0];

  // Behind everything on the surface open in Design, over its bleed.
  const place = () => {
    const s = useStore.getState();
    const product = s.project.products.find((p) => p.id === s.product);
    if (!product) { s.notify('Open a product in Design first.', 'error'); return; }
    const surfaces = dielineOf(product).surfaces;
    const sf = surfaces.find((x) => x.id === s.surface) ?? surfaces[0];
    if (!sf) return;
    const el = makePattern({ kind: 'mark-repeat', x: -sf.bleed, y: -sf.bleed, w: sf.w + 2 * sf.bleed, h: sf.h + 2 * sf.bleed, scale, density, color: chosen.ink, color2: chosen.ink2, background: chosen.ground, angle: 0, name: 'Brand pattern' });
    s.update((d) => { surfaceElementsDraft(d as Project, surfaceKey(product.id, sf.id))?.unshift(el); });
    s.setView('design');
    s.notify(`Brand pattern placed behind ${product.name} · ${sf.label} — ⌘Z to undo.`);
  };

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Brand pattern</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">The mark as a repeat, for tissue paper, linings, gift wrap, pack grounds and web backgrounds. It follows the logo and palette; Deliver adds it as seamless tiles.</p>
        </div>
        <Button onClick={place} title="Place the pattern behind the artwork of the surface open in Design"><Stamp size={12} /> Place on design</Button>
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        {ways.map((w) => (
          <button key={w.id} type="button" onClick={() => setWay(w.id)} className={clsx('relative h-40 overflow-hidden rounded-xl border-2 transition', way === w.id ? 'border-rubric' : 'border-transparent hover:border-ink-500')}>
            <Preview project={project} way={w} scale={scale} density={density} />
            <span className="absolute bottom-2 left-3 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em]" style={{ background: w.ground, color: w.ink }}>{w.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Slider label="Repeat" value={scale} min={16} max={90} step={1} onChange={(v) => setScale(Math.round(v))} format={(v) => `${Math.round((v / 72) * 25.4)} mm`} />
        <Slider label="Mark size" value={density} min={0.15} max={1} step={0.01} onChange={setDensity} format={(v) => `${Math.round(v * 100)} %`} />
      </div>
    </section>
  );
}
