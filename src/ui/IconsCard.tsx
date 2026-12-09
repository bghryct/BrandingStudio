/**
 * Identity › Icons: the brand's icon set. The line weight follows the logo, the ends follow the
 * mark and the colours the palette; the user picks the icons from a library of about a hundred,
 * chooses a look (line, duotone, badge), and places any icon on the design open in Design.
 */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, Plus, RotateCcw, Stamp, X } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandIcons, BrandKit, Element, IconLook, Project } from '../model/types';
import { makePath, makeShape } from '../model/factory';
import { dielineOf, surfaceKey } from '../products';
import { surfaceElementsDraft } from '../model/surfaces';
import { mix } from '../lib/color';
import {
  ICONS, ICON_GROUPS, ICON_LOOKS, brandIconSet, brandKinds, iconPaper, iconPath, iconStyle, iconSvg, strokeForWeight, suggestedIcons,
  type IconDef, type IconGroup, type IconStyle,
} from '../engine/icons';
import { Button, Segmented, Slider } from './controls';

function Glyph({ d, st, size, look }: { d: IconDef; st: IconStyle; size: number; look?: IconLook }) {
  const html = useMemo(() => iconSvg(d, st, { size, look }), [d, st, size, look]);
  return <span className="block shrink-0" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** The icon as elements of a design, centred on the surface open in Design. */
function iconElements(d: IconDef, st: IconStyle, x: number, y: number, size: number): Element[] {
  const k = size / 24;
  const name = `Icon · ${d.label}`;
  const cap = st.corners === 'round' ? 'round' : 'square';
  const join = st.corners === 'round' ? 'round' : 'miter';
  const line = (ix: number, iy: number, s: number, color: string) =>
    makePath({ name, d: iconPath(d), vw: 24, vh: 24, x: ix, y: iy, w: s, h: s, fill: null, stroke: color, strokeWidth: st.stroke * (s / 24), cap, join });
  if (st.look === 'badge') {
    const s = size * 0.58;
    return [
      makeShape({ name: `${name} disc`, shape: 'ellipse', x, y, w: size, h: size, fill: st.disc, stroke: null }),
      line(x + (size - s) / 2, y + (size - s) / 2, s, st.onDisc),
    ];
  }
  if (st.look === 'duotone') {
    return [
      makeShape({ name: `${name} disc`, shape: 'ellipse', x: x + 6.6 * k, y: y + 6.2 * k, w: 15.2 * k, h: 15.2 * k, fill: st.tint, stroke: null }),
      line(x, y, size, st.line),
    ];
  }
  return [line(x, y, size, st.line)];
}

export function IconsCard() {
  const project = useStore((s) => s.project);
  const brand = project.brand;
  const st = useMemo(() => iconStyle(brand), [brand]);
  const paper = iconPaper(brand);
  const set = useMemo(() => brandIconSet(project), [project.brand, project.products]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = set.map((d) => d.id);
  const custom = !!brand.icons?.picks?.length;
  const kinds = useMemo(() => brandKinds(project), [project.products, project.brand]); // eslint-disable-line react-hooks/exhaustive-deps
  const [browse, setBrowse] = useState(false);
  const [group, setGroup] = useState<IconGroup>(kinds[0] ?? 'service');

  const s = useStore.getState;
  const setIcons = (fn: (i: BrandIcons) => void, history = true) => s().update((d) => {
    const b = d.brand as BrandKit;
    b.icons = b.icons ?? {};
    fn(b.icons);
  }, { history });

  const toggle = (id: string) => {
    if (ids.includes(id) && ids.length <= 1) return;
    setIcons((i) => { i.picks = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]; });
  };

  const place = (d: IconDef) => {
    const st0 = s();
    const product = st0.project.products.find((p) => p.id === st0.product);
    if (!product) { st0.notify('Open a product in Design first.', 'error'); return; }
    const surfaces = dielineOf(product).surfaces;
    const sf = surfaces.find((x) => x.id === st0.surface) ?? surfaces[0];
    if (!sf) return;
    const ground = product.surfaces[sf.id]?.background ?? undefined;
    const style = iconStyle(st0.project.brand, ground ?? undefined);
    const size = Math.max(18, Math.min(120, Math.round(Math.min(sf.w, sf.h) * 0.16)));
    const els = iconElements(d, style, (sf.w - size) / 2, (sf.h - size) / 2, size);
    st0.update((dr) => { surfaceElementsDraft(dr as Project, surfaceKey(product.id, sf.id))?.push(...els); });
    st0.setView('design');
    s().select(els.map((e) => e.id));
    st0.notify(`${d.label} icon placed on ${product.name} · ${sf.label} — ⌘Z to undo.`);
  };

  const logoStroke = strokeForWeight(brand.logo.weight);
  const library = ICONS.filter((d) => d.group === group);
  const muted = mix('#16151a', paper, 0.45);

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Icons</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">
            A set drawn to match the logo: the line follows the wordmark's weight, the ends follow the mark, the colours come from the palette.
            Hover an icon to place it on the design open in Design. The brand book shows the set on its Iconography page; Deliver exports it as SVG, PNG and a sprite.
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {custom && (
            <Button onClick={() => { setIcons((i) => { delete i.picks; }); s().notify('Icon set suggested again from your products — ⌘Z to undo.'); }} title="Go back to the set suggested from your products">
              <RotateCcw size={12} /> Suggest again
            </Button>
          )}
          <Button variant={browse ? 'primary' : 'default'} onClick={() => setBrowse((v) => !v)} title="Add icons from the library, or take them out">
            {browse ? <><Check size={12} /> Done</> : <><Plus size={12} /> Add icons</>}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_1fr]">
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.12em] text-ink-500">Look</div>
          <Segmented<IconLook> value={st.look} onChange={(v) => setIcons((i) => { i.look = v; })}
            options={ICON_LOOKS.map((l) => ({ value: l.id, label: l.label, title: l.hint }))} />
        </div>
        <div>
          <Slider label="Line weight" value={st.stroke} min={1} max={3} step={0.25} onStart={() => s().checkpoint()}
            onChange={(v) => setIcons((i) => { const r = Math.round(v * 4) / 4; if (r === logoStroke) delete i.stroke; else i.stroke = r; }, false)}
            format={(v) => `${(Math.round(v * 4) / 4).toFixed(2)}${Math.round(v * 4) / 4 === logoStroke ? ' · as the logo' : ''}`} />
        </div>
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.12em] text-ink-500">Ends and corners</div>
          <Segmented<'round' | 'square'> value={st.corners} onChange={(v) => setIcons((i) => { i.corners = v; })}
            options={[{ value: 'round', label: 'Round' }, { value: 'square', label: 'Square' }]} />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9">
        {set.map((d) => (
          <div key={d.id} className="group relative flex flex-col items-center gap-1.5 rounded-xl px-1.5 pb-2 pt-3" style={{ background: paper }}>
            <Glyph d={d} st={st} size={32} />
            <span className="w-full truncate text-center text-[10px]" style={{ color: muted }}>{d.label}</span>
            <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <button type="button" onClick={() => place(d)} title={`Place the ${d.label.toLowerCase()} icon on the design open in Design`}
                className="flex h-5 w-5 items-center justify-center rounded-md bg-ink-900/80 text-ink-100 hover:bg-rubric"><Stamp size={11} /></button>
              <button type="button" onClick={() => toggle(d.id)} title="Take it out of the set" disabled={ids.length <= 1}
                className="flex h-5 w-5 items-center justify-center rounded-md bg-ink-900/80 text-ink-100 hover:bg-ink-700 disabled:opacity-40"><X size={11} /></button>
            </div>
          </div>
        ))}
      </div>

      {browse && (
        <div className="mt-3 rounded-xl border border-ink-700 bg-ink-900 p-3">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {ICON_GROUPS.map((g) => (
              <button key={g.id} type="button" onClick={() => setGroup(g.id)}
                className={clsx('rounded-full border px-2.5 py-1 text-[11px] transition-colors', group === g.id ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-700 text-ink-400 hover:text-ink-200')}>
                {g.label}{kinds.includes(g.id) ? ' ·' : ''}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
            {library.map((d) => {
              const on = ids.includes(d.id);
              return (
                <button key={d.id} type="button" onClick={() => toggle(d.id)} title={on ? `${d.label}: in the set (click to take out)` : `Add ${d.label.toLowerCase()} to the set`}
                  className={clsx('relative flex flex-col items-center gap-1 rounded-lg border-2 px-1 pb-1.5 pt-2 transition', on ? 'border-rubric' : 'border-transparent hover:border-ink-500')}
                  style={{ background: paper }}>
                  <Glyph d={d} st={st} size={24} look="line" />
                  <span className="w-full truncate text-center text-[9.5px]" style={{ color: muted }}>{d.label}</span>
                  {on && <span className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rubric text-white"><Check size={9} /></span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10.5px] text-ink-500">Icons from Lucide (ISC licence), redrawn in your brand's line and colours. {suggestedIcons(project).length} are suggested from what you make; · marks the kinds found in your products.</p>
        </div>
      )}
    </section>
  );
}
