import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, Download, LayoutGrid, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { MotionDialog, useMotionPrefs } from './social/MotionDialog';
import { MOTION_STYLES } from '../export/logoMotion';
import { useStore } from '../store/store';
import { BRAND_PRESETS } from '../model/brands';
import { SOCIAL_KIT } from '../products/social';
import { Button, Segmented, Select, Toggle } from './controls';
import { LaunchPlan } from './social/LaunchPlan';
import { useDesignStyle } from './panels/ProductPanel';
import { SocialCard, type CardActions } from './social/SocialCard';
import { EmptyState } from './social/EmptyState';
import { FormatPicker, GROUPS } from './social/FormatPicker';
import { Popover, MenuItem, MenuLabel } from './social/Popover';
import {
  addFormats, addProductShot, defaultLook, downloadAll, downloadPost, formatOf, isSocial, openInDesign, redesign, restyleAll, stageCasting, variantOf,
} from './social/actions';

const LOOKS = BRAND_PRESETS.map((b) => ({ value: b.id, label: `Look: ${b.label}` }));

function useStoredFlag(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s == null ? initial : s === '1'; } catch { return initial; }
  });
  return [v, (n) => { setV(n); try { localStorage.setItem(key, n ? '1' : '0'); } catch { /* storage unavailable */ } }];
}

/** Every social and digital format of the brand in one place: add a kit, open one to edit, export. */
export default function SocialView() {
  const project = useStore((s) => s.project);
  const active = useStore((s) => s.product);
  const s = useStore.getState;
  const posts = useMemo(() => project.products.filter(isSocial), [project.products]);
  const [zones, setZones] = useStoredFlag('brs.social.zones', true);
  const [planning, setPlanning] = useStoredFlag('brs.social.plan', false);
  const [look, setLookState] = useState(() => defaultLook(project));
  const setLook = (v: string) => { setLookState(v); useDesignStyle.setState({ style: v }); };
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<string | null>(null);
  const [animating, setAnimating] = useState<string | null>(null);
  const motion = useMotionPrefs();
  const scroller = useRef<HTMLDivElement>(null);

  // A post picked in the products panel scrolls into view.
  useEffect(() => {
    const el = scroller.current?.querySelector(`[data-post="${CSS.escape(active)}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active]);

  const mark = (id: string, text: string | null) => setBusy((b) => { const n = { ...b }; if (text) n[id] = text; else delete n[id]; return n; });
  const fail = (what: string, e: unknown) => s().notify(`${what}: ${(e as Error)?.message ?? e}`, 'error');

  const addKit = async () => {
    try {
      const ids = await addFormats(SOCIAL_KIT, look);
      // Posts built round a product stage get the brand's own products on it, in 3D.
      const cast = stageCasting(s().project, ids);
      s().notify(`Social media kit added: ${ids.length} formats designed from your brand kit${cast.length ? `; ${cast.length === 1 ? 'one gets' : `${cast.length} get`} a 3D shot of your products` : ''}. ⌘Z to undo.`);
      for (const c of cast) {
        mark(c.postId, 'Rendering the 3D shot…');
        try { await addProductShot(c.postId, c.sourceId, { history: false }); } catch (e) { fail('The 3D shot could not be rendered', e); } finally { mark(c.postId, null); }
      }
    } catch (e) { fail('The kit could not be added', e); }
  };
  const addOne = async (id: string) => {
    try { await addFormats([id], look); } catch (e) { fail('The format could not be added', e); }
  };

  const act: CardActions = {
    edit: openInDesign,
    select: (id) => s().setProduct(id),
    shuffle: (id) => {
      const p = s().project.products.find((x) => x.id === id);
      if (p) void redesign(id, look, { variant: variantOf(p) + 1 }).catch((e) => fail('The layout could not be changed', e));
    },
    setFormat: (id, format) => void redesign(id, look, { format }).catch((e) => fail('The format could not be changed', e)),
    exportOne: async (id, format, scale) => {
      mark(id, 'Exporting…');
      try { const name = await downloadPost(id, format, scale); if (name) s().notify(`Exported ${name}.`); } catch (e) { fail('Export failed', e); } finally { mark(id, null); }
    },
    animate: (id) => { s().setProduct(id); setAnimating(id); },
    shot: async (id, sourceId) => {
      mark(id, 'Rendering the 3D shot…');
      try {
        await addProductShot(id, sourceId);
        s().notify('3D product shot placed — move or resize it in Design. ⌘Z to undo.');
      } catch (e) { fail('The 3D shot could not be rendered', e); } finally { mark(id, null); }
    },
    duplicate: (id) => s().duplicateProduct(id),
    remove: (id) => {
      const p = s().project.products.find((x) => x.id === id);
      if (p && confirm(`Delete “${p.name}” and its artwork?`)) s().deleteProduct(id);
    },
  };

  const exportAll = async (format: 'png' | 'jpg', scale: 1 | 2) => {
    setWorking(`Exporting 0 of ${posts.length}…`);
    try {
      const n = await downloadAll(format, scale, (d, t) => setWorking(`Exporting ${d} of ${t}…`));
      s().notify(`Exported ${n} image${n === 1 ? '' : 's'} (${format.toUpperCase()} ${scale}×).`);
    } catch (e) { fail('Export failed', e); } finally { setWorking(null); }
  };

  /** Every post as a video, one after the other, with the motion last chosen in Animate. */
  const animateAll = async () => {
    const { exportPostMotion } = await import('../export/postMotion');
    const { downloadBlob, getVideoSupport } = await import('../export/video');
    const support = await getVideoSupport();
    const format = motion.format === 'mp4' && !support.mp4 ? (support.webm ? 'webm' : 'gif') : motion.format === 'webm' && !support.webm ? (support.mp4 ? 'mp4' : 'gif') : motion.format;
    const list = s().project.products.filter(isSocial);
    let done = 0;
    setWorking(`Animating 1 of ${list.length}…`);
    try {
      for (const p of list) {
        setWorking(`Animating ${done + 1} of ${list.length}…`);
        const out = await exportPostMotion(s().project, p, { style: motion.style, seconds: motion.seconds, ending: motion.ending, format });
        downloadBlob(out.blob, out.name);
        done++;
        await new Promise((r) => setTimeout(r, 350));
      }
      s().notify(`Downloaded ${done} motion post${done === 1 ? '' : 's'} (${format.toUpperCase()}).`);
    } catch (e) { fail('The motion posts could not be made', e); } finally { setWorking(null); }
  };

  if (!posts.length) {
    return (
      <div className="pasteboard relative h-full">
        <EmptyState project={project} look={look} onKit={addKit} onAdd={addOne} />
        <div className="absolute right-4 top-4 w-56"><Select value={look} options={LOOKS} onChange={setLook} hint="The copy (product names, claims) and layout style the designs start from" /></div>
      </div>
    );
  }

  const have = new Set(posts.map((p) => formatOf(p).id));
  const groups = GROUPS.map((g) => ({ g, items: posts.filter((p) => formatOf(p).group === g) })).filter((x) => x.items.length);
  const missingKit = SOCIAL_KIT.filter((id) => !have.has(id));

  return (
    <div className="pasteboard flex h-full flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink-700 bg-ink-900/85 px-5 py-3 backdrop-blur">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink-100">Social media</h2>
          <p className="text-[11px] text-ink-400">{planning
            ? 'What goes out where and when, from the teaser week to the weeks after launch.'
            : `${posts.length} format${posts.length === 1 ? '' : 's'} at each platform’s exact size. Double-click a post to edit it in Design.`}</p>
        </div>
        <div className="w-[214px]">
          <Segmented value={planning ? 'plan' : 'posts'} onChange={(v) => setPlanning(v === 'plan')} options={[
            { value: 'posts', label: <><LayoutGrid size={12} /> Posts</>, title: 'Every format, to design and export' },
            { value: 'plan', label: <><CalendarDays size={12} /> Launch plan</>, title: 'The posts on a calendar: what goes out where and when' },
          ]} />
        </div>
        {!planning && <div className="ml-auto flex flex-wrap items-center gap-2">
          <Toggle label="Safe zones" checked={zones} onChange={setZones} hint="Shade the areas each platform covers with its own interface" />
          <div className="w-44"><Select value={look} options={LOOKS} onChange={setLook} hint="The copy and layout style used when posts are designed" /></div>
          <Button title="Lay out every post again with this copy and look (⌘Z to undo)" onClick={() => { void restyleAll(look).then(() => s().notify('Every post was laid out again. ⌘Z to undo.')).catch((e) => fail('Restyle failed', e)); }}>
            <RefreshCw size={13} /> Restyle all
          </Button>
          <Popover width={300} align="right" button={({ toggle, ref, open }) => (
            <button ref={ref} type="button" onClick={toggle} className={`inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11.5px] font-medium text-ink-100 ${open ? 'border-ink-400 bg-ink-700' : 'border-ink-600 bg-ink-750 hover:border-ink-500 hover:bg-ink-700'}`}>
              <Plus size={13} /> Add format <ChevronDown size={12} className="text-ink-400" />
            </button>
          )}>
            {(close) => <FormatPicker have={have} onPick={(id) => { close(); void addOne(id); }} />}
          </Popover>
          <Button variant="primary" onClick={() => void addKit()} title={missingKit.length ? `Adds ${SOCIAL_KIT.length} formats, designed` : 'Adds another full kit, designed'}>
            <Sparkles size={13} /> Add social media kit
          </Button>
          <Popover width={230} align="right" button={({ toggle, ref }) => (
            <button ref={ref} type="button" onClick={toggle} disabled={!!working} className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-ink-600 bg-ink-750 px-2.5 text-[11.5px] font-medium text-ink-100 hover:border-ink-500 hover:bg-ink-700 disabled:opacity-60">
              <Download size={13} /> {working ?? 'Export all'} {!working && <ChevronDown size={12} className="text-ink-400" />}
            </button>
          )}>
            {(close) => (
              <div>
                <MenuLabel>Every post, one file each</MenuLabel>
                <MenuItem onClick={() => { close(); void exportAll('png', 1); }} hint="platform size">PNG 1×</MenuItem>
                <MenuItem onClick={() => { close(); void exportAll('png', 2); }} hint="retina">PNG 2×</MenuItem>
                <MenuItem onClick={() => { close(); void exportAll('jpg', 1); }} hint="platform size">JPG 1×</MenuItem>
                <MenuItem onClick={() => { close(); void exportAll('jpg', 2); }} hint="retina">JPG 2×</MenuItem>
                <MenuLabel>Every post, animated</MenuLabel>
                <MenuItem onClick={() => { close(); void animateAll(); }} hint={`${MOTION_STYLES.find((m) => m.id === motion.style)?.label ?? ''} · ${motion.seconds} s`}>{motion.format === 'gif' ? 'GIF' : motion.format === 'webm' ? 'WebM' : 'MP4'} video</MenuItem>
                <p className="border-t border-ink-700 px-2 pb-1 pt-2 text-[10.5px] leading-snug text-ink-500">Videos use the style, length and ending last chosen in Animate (the clapperboard on a post). A single ZIP with everything is in Deliver.</p>
              </div>
            )}
          </Popover>
        </div>}
      </header>
      {animating && <MotionDialog productId={animating} onClose={() => setAnimating(null)} />}
      {planning ? <LaunchPlan project={project} /> : <div ref={scroller} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 pb-12 pt-4">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-7">
        {groups.map(({ g, items }) => (
          <section key={g} className="min-w-0 max-w-full">
            <div className="mb-2.5 flex items-center gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-300">{g}</h3>
              <span className="rounded-full bg-ink-750 px-1.5 text-[10px] tabular-nums text-ink-400">{items.length}</span>
              <div className="h-px flex-1 bg-ink-700/80" />
            </div>
            <div className="flex flex-wrap items-start gap-4">
              {items.map((p) => (
                <SocialCard key={p.id} project={project} product={p} active={p.id === active} zones={zones} busy={busy[p.id]} look={look} act={act} />
              ))}
            </div>
          </section>
        ))}
        </div>
        {missingKit.length > 0 && missingKit.length < SOCIAL_KIT.length && (
          <div className="mt-8 flex max-w-[720px] items-center gap-3 rounded-lg border border-dashed border-ink-600 px-4 py-3 text-[11.5px] text-ink-400">
            <Sparkles size={14} className="shrink-0 text-rubric" />
            <span className="flex-1">{missingKit.length} format{missingKit.length === 1 ? '' : 's'} of the kit {missingKit.length === 1 ? 'is' : 'are'} not here yet.</span>
            <Button onClick={() => void addFormats(missingKit, look).catch((e) => fail('The formats could not be added', e))}><Plus size={12} /> Add the missing ones</Button>
          </div>
        )}
      </div>}
    </div>
  );
}
