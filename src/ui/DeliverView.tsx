import React, { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  PenTool, Palette, BookOpen, Printer, Layers, Rotate3d, Clapperboard, Megaphone, FileCode2, Boxes, Globe, Presentation, PackageCheck, Images, LoaderCircle,
} from 'lucide-react';
import { addSocialKit, defaultLook, kitAddedNote } from './social/actions';
import type { Product, Project } from '../model/types';
import type { VideoSupport } from '../export/video';
import { useStore } from '../store/store';
import {
  planItems, estimate, presetPlan, planSignature, mergePlan, picked, isSocial, animationChoices, animationOf, packageName,
  PRESETS, STILL_ANGLES, STILL_SIZES, STILL_FRAMES, VIDEO_FRAMES, VIDEO_DURATIONS, ARTWORK_DPI,
  type PackagePlan, type PresetId, type Picks,
} from '../export/package';
import { DEFAULT_LOGO_PNG_SIZES } from '../export/logoPack';
import { siteProducts } from '../export/website';
import { SitePreview } from './deliver/SitePreview';
import { brandColors } from '../engine/generators/logo';
import { paletteColors } from '../export/palette';
import { reelFrame, reelSeconds } from '../export/reel';
import { Toggle, Select, Hint, Button, Segmented } from './controls';
import { Card, Field, ChipGroup, Choice, ProductPicker, AngleDial, FrameGlyph, formatDuration } from './deliver/parts';
import { LogoVariants, LogoColourways, PaletteStrip, PaletteDots } from './deliver/previews';
import { Summary } from './deliver/Summary';
import { LibraryBody } from './deliver/Library';
import { useDeliverRun, startBuild, cancelBuild, downloadResult } from './deliver/run';

const storageKey = (projectId: string) => `brs.deliver.${projectId}`;

function loadPlan(project: Project, support: VideoSupport | null): PackagePlan {
  let stored: unknown = null;
  try { const raw = localStorage.getItem(storageKey(project.id)); stored = raw ? JSON.parse(raw) : null; } catch { /* storage blocked or damaged */ }
  return mergePlan(stored, project, support);
}

/** The plan of the open project, remembered per project in this browser. */
function usePlan(project: Project, support: VideoSupport | null): [PackagePlan, (fn: (p: PackagePlan) => PackagePlan) => void] {
  const [state, setState] = useState(() => ({ id: project.id, plan: loadPlan(project, support) }));
  // Another project was opened: its own choices.
  const plan = state.id === project.id ? state.plan : loadPlan(project, support);
  useEffect(() => { if (state.id !== project.id) setState({ id: project.id, plan }); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = useCallback((fn: (p: PackagePlan) => PackagePlan) => {
    setState((s) => {
      const next = fn(s.id === project.id ? s.plan : loadPlan(project, support));
      try { localStorage.setItem(storageKey(project.id), JSON.stringify(next)); } catch { /* storage full or blocked */ }
      return { id: project.id, plan: next };
    });
  }, [project, support]);
  return [plan, update];
}

const PRESET_ICONS: Record<PresetId, React.ReactNode> = {
  everything: <Boxes size={16} />, print: <Printer size={16} />, social: <Megaphone size={16} />, web: <Globe size={16} />, presentation: <Presentation size={16} />,
};

/** Deliverables: choose logos, colours, artwork, 3D stills, videos, social posts and the brand book; download one ZIP. */
export default function DeliverView() {
  const project = useStore((s) => s.project);
  const [support, setSupport] = useState<VideoSupport | null>(null);
  useEffect(() => {
    let live = true;
    import('../export/video').then((m) => m.getVideoSupport()).then((s) => { if (live) setSupport(s); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const [plan, update] = usePlan(project, support);
  // A format this browser can't encode (the plan was made in another browser): the best it can.
  useEffect(() => {
    if (!support) return;
    const ok = plan.video.format === 'gif' || (plan.video.format === 'mp4' ? support.mp4 : support.webm);
    if (!ok) update((p) => ({ ...p, video: { ...p.video, format: support.mp4 ? 'mp4' : support.webm ? 'webm' : 'gif' } }));
  }, [support, plan.video.format, update]);

  const items = useMemo(() => planItems(project, plan, { support }), [project, plan, support]);
  const est = useMemo(() => estimate(items), [items]);
  const preset = useMemo(() => {
    const sig = planSignature(plan, project);
    return PRESETS.find((p) => planSignature(presetPlan(p.id, project, support), project) === sig)?.id ?? null;
  }, [plan, project, support]);

  const runStore = useDeliverRun();
  const run = runStore.projectId === project.id || runStore.run?.phase === 'running' ? runStore.run : null;
  const building = run?.phase === 'running';

  const physical = project.products.filter((p) => !isSocial(p));
  const social = project.products.filter(isSocial);
  const byGroup = est.byGroup;
  const set = <K extends keyof PackagePlan>(k: K, patch: Partial<PackagePlan[K]>) => update((p) => ({ ...p, [k]: { ...p[k], ...patch } }));
  type Section = 'print' | 'artwork' | 'mockups' | 'video' | 'social';
  const picker = (section: Section, list: Product[]) => ({
    project, products: list,
    isOn: (p: Product) => picked(plan, section, project, p),
    onToggle: (p: Product, on: boolean) => update((pl) => ({ ...pl, [section]: { ...pl[section], products: { ...pl[section].products, [p.id]: on } } })),
    onAll: (on: boolean) => update((pl) => ({ ...pl, [section]: { ...pl[section], products: { ...pl[section].products, ...Object.fromEntries(list.map((p) => [p.id, on])) as Picks } } })),
  });
  const primaryName = paletteColors(project.brand.palette).find((c) => c.hex === brandColors(project.brand).primary)?.name ?? 'primary';
  const heavySecs = (group: 'mockups' | 'video') => items.filter((i) => i.group === group).reduce((s, i) => s + i.seconds, 0);

  return (
    <div className="flex h-full min-h-0 bg-ink-950">
      <div className="scroll-thin min-w-0 flex-1 overflow-y-auto" data-deliver-scroll>
        <div className={clsx('mx-auto max-w-[880px] px-8 pb-16 pt-7', building && 'pointer-events-none select-none opacity-60')}>
          {/* Header */}
          <div className="flex items-end gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-rubric"><PackageCheck size={12} /> Deliver</div>
              <h1 className="mt-1.5 truncate text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink-100" style={{ fontFamily: 'var(--font-display)' }}>{project.brand.name || 'Brand'} brand kit</h1>
              <p className="mt-1 max-w-[560px] text-[12.5px] leading-relaxed text-ink-400">Tick what goes in. Everything downloads as one ZIP, sorted into numbered folders, with a README that lists every file and the brand&rsquo;s colours and typefaces.</p>
            </div>
            <div className="ml-auto shrink-0 pb-1"><PaletteDots project={project} /></div>
          </div>

          {/* Presets */}
          <div className="mt-6">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-400">Start from</span>
              {!preset && <span className="rounded-full bg-ink-800 px-2 py-0.5 text-[10px] text-ink-400">Custom selection</span>}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {PRESETS.map((p) => {
                const on = preset === p.id;
                return (
                  <button key={p.id} type="button" title={p.description} onClick={() => update(() => presetPlan(p.id, project, support))}
                    className={clsx('group flex min-w-0 flex-col items-start gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-colors', on ? 'border-rubric/70 bg-rubric/[0.09]' : 'border-ink-700 bg-ink-900 hover:border-ink-500 hover:bg-ink-850')}>
                    <span className={clsx('flex h-7 w-7 items-center justify-center rounded-lg', on ? 'bg-rubric text-white' : 'bg-ink-800 text-ink-300 group-hover:text-ink-100')}>{PRESET_ICONS[p.id]}</span>
                    <span className={clsx('text-[12px] font-semibold', on ? 'text-ink-100' : 'text-ink-200')}>{p.label}</span>
                    <span className="line-clamp-2 text-[10.5px] leading-snug text-ink-500">{p.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-7 space-y-3">
            {/* 01 Logo */}
            <Card n="01" icon={<PenTool size={15} />} title="Logo" files={byGroup.logo} on={plan.logo.on} onToggle={(on) => set('logo', { on })}
              desc={<>Every variant in full colour, black, white and reversed on {primaryName}, as SVG and transparent PNG; favicon, app icons, a social avatar, an email signature, the logo animation, the brand's icons and its illustrations.</>}>
              <LogoVariants project={project} />
              <LogoColourways project={project} />
              <Field label="Files">
                <ChipGroup
                  values={(['svg', 'png', 'icons', 'avatar', 'signature', 'motion', 'iconSet', 'illustrations'] as const).filter((k) => (k === 'iconSet' || k === 'illustrations' ? plan.logo[k] !== false : plan.logo[k]))}
                  onChange={(v) => set('logo', { svg: v.includes('svg'), png: v.includes('png'), icons: v.includes('icons'), avatar: v.includes('avatar'), signature: v.includes('signature'), motion: v.includes('motion'), iconSet: v.includes('iconSet'), illustrations: v.includes('illustrations') })}
                  options={[
                    { value: 'svg', label: 'SVG', title: 'Vector, type as outlines' },
                    { value: 'png', label: `PNG · ${DEFAULT_LOGO_PNG_SIZES.map((s) => s.toLocaleString()).join(' & ')} px`, title: 'Transparent, trimmed to the logo' },
                    { value: 'icons', label: 'Favicon & app icons', title: 'favicon.ico (16/32/48), favicon.svg, Apple touch 180, Android 192/512, maskable, web manifest' },
                    { value: 'avatar', label: 'Social avatar 400 × 400' },
                    { value: 'signature', label: 'Email signature', title: 'HTML signature with your logo and contact details (from Identity › Copy & voice), plain text and the logo PNG' },
                    { value: 'motion', label: 'Logo animation', title: 'A 4-second sting on the brand colour: landscape, square and portrait video (other styles in Identity › Logo animation)' },
                    { value: 'iconSet', label: 'Brand icons', title: 'The icon set from Identity › Icons: SVG in colour, black and white, 256 px PNG and an SVG sprite' },
                    { value: 'illustrations', label: 'Illustrations', title: 'The brand scene at 3:2, 4:5 and 16:9 and each motif, in the brand book’s illustration style, as SVG and PNG' },
                  ]}
                />
              </Field>
            </Card>

            {/* 02 Colour */}
            <Card n="02" icon={<Palette size={15} />} title="Colour" files={byGroup.colour} on={plan.colour.on} onToggle={(on) => set('colour', { on })}
              desc="The palette for design apps, for developers and on paper: swatches with the CMYK builds and spot references, code and a swatch sheet.">
              <PaletteStrip project={project} />
              <Field label="Formats">
                <ChipGroup
                  values={(['swatches', 'code', 'sheet', 'pattern'] as const).filter((k) => plan.colour[k])}
                  onChange={(v) => set('colour', { swatches: v.includes('swatches'), code: v.includes('code'), sheet: v.includes('sheet'), pattern: v.includes('pattern') })}
                  options={[
                    { value: 'swatches', label: <>Swatches <span className="text-ink-500">ASE · GPL · CSV</span></>, title: 'Adobe Swatch Exchange (Illustrator, InDesign, Photoshop, Affinity), GIMP / Inkscape palette, CSV' },
                    { value: 'code', label: <>Code <span className="text-ink-500">CSS · SCSS · tokens · Tailwind</span></>, title: 'CSS custom properties, SCSS variables, W3C design tokens (JSON), Tailwind v3 and v4' },
                    { value: 'sheet', label: <>Swatch sheet <span className="text-ink-500">SVG · PNG</span></> },
                    { value: 'pattern', label: <>Brand pattern <span className="text-ink-500">seamless SVG · PNG</span></>, title: 'The brand mark repeat as seamless tiles, on the primary colour and on light: a swatch for Illustrator or Figma, a background for the web' },
                  ]}
                />
              </Field>
            </Card>

            {/* 03 Brand book */}
            <Card n="03" icon={<BookOpen size={15} />} title="Brand book" files={byGroup.book} on={plan.book.board || plan.book.book || !!plan.book.site || plan.book.slides !== false || plan.book.letter !== false || plan.book.invoice !== false || plan.book.mood !== false} onToggle={(on) => set('book', { board: on, book: on, site: on, slides: on, letter: on, invoice: on, mood: on })}
              desc="The brand board on one page, the guidelines as a book and as a website to share (logo use, colour, type and the products in use), and office templates for the team: slides, letters and invoices.">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className={clsx('rounded-lg border p-3', plan.book.board || plan.book.mood !== false ? 'border-ink-600 bg-ink-800/60' : 'border-ink-700')}>
                  <Toggle label={<span className="font-medium">Brand board</span>} checked={plan.book.board} onChange={(board) => set('book', { board })} />
                  <p className="mt-1.5 pl-[34px] text-[10.5px] leading-snug text-ink-400">Logo, palette, typefaces and the range{project.book?.boardMockups ? ' in 3D' : ''} · PNG + SVG</p>
                  <div className="mt-2.5">
                    <Toggle label={<span className="font-medium">Mood board</span>} checked={plan.book.mood !== false} onChange={(mood) => set('book', { mood })} />
                    <p className="mt-1.5 pl-[34px] text-[10.5px] leading-snug text-ink-400">References, colour story, textures, type and tone words · PNG + SVG</p>
                  </div>
                </div>
                <div className={clsx('rounded-lg border p-3', plan.book.book || plan.book.site ? 'border-ink-600 bg-ink-800/60' : 'border-ink-700')}>
                  <Toggle label={<span className="font-medium">Brand book PDF</span>} checked={plan.book.book} onChange={(book) => set('book', { book })} />
                  <div className="mt-2 pl-[34px]">
                    <Segmented value={plan.book.format} onChange={(format) => set('book', { format })} options={[{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }, { value: 'slides', label: 'Slides 16:9' }]} />
                  </div>
                  <div className="mt-2.5">
                    <Toggle label={<span className="font-medium">Guidelines website</span>} checked={!!plan.book.site} onChange={(site) => set('book', { site })} />
                    <p className="mt-1.5 pl-[34px] text-[10.5px] leading-snug text-ink-400">The book as a site to host for the team, every file to download beside it · HTML</p>
                  </div>
                </div>
                <div className={clsx('rounded-lg border p-3', plan.book.slides !== false || plan.book.letter !== false || plan.book.invoice !== false ? 'border-ink-600 bg-ink-800/60' : 'border-ink-700')}>
                  <p className="mb-2 text-[11px] font-medium text-ink-200">Office templates</p>
                  <div className="space-y-2.5">
                    <div>
                      <Toggle label="Presentation" hint="PowerPoint, Keynote and Google Slides" checked={plan.book.slides !== false} onChange={(slides) => set('book', { slides })} />
                      <p className="mt-1 pl-[34px] text-[10.5px] leading-snug text-ink-400">Nine layouts and sample slides · .pptx</p>
                    </div>
                    <div>
                      <Toggle label="Letter" hint="Word, Pages and Google Docs" checked={plan.book.letter !== false} onChange={(letter) => set('book', { letter })} />
                      <p className="mt-1 pl-[34px] text-[10.5px] leading-snug text-ink-400">Logo header, contact footer, styles · .docx</p>
                    </div>
                    <div>
                      <Toggle label="Invoice" hint="Excel, Numbers and Google Sheets" checked={plan.book.invoice !== false} onChange={(invoice) => set('book', { invoice })} />
                      <p className="mt-1 pl-[34px] text-[10.5px] leading-snug text-ink-400">Line items that total themselves · .xlsx</p>
                    </div>
                  </div>
                </div>
              </div>
              {plan.book.book && plan.mockups.on && <Hint>The book&rsquo;s applications pages use the 3D shots from 06 Mockups.</Hint>}
            </Card>

            {/* 04 Print */}
            <Card n="04" icon={<Printer size={15} />} title="Print" files={byGroup.print} on={plan.print.on} onToggle={(on) => set('print', { on })}
              desc="A print-ready PDF per product: CMYK with the palette's builds, 3 mm bleed, crop and registration marks, colour bars, the dieline on CutContour and Fold layers.">
              <ProductPicker {...picker('print', physical)} empty="No printed products yet: add one from the template gallery." />
            </Card>

            {/* 05 Artwork */}
            <Card n="05" icon={<Layers size={15} />} title="Artwork" files={byGroup.artwork} on={plan.artwork.on} onToggle={(on) => set('artwork', { on })}
              desc="The flat artwork of every surface, with bleed, the dieline as its own layer and type as outlines.">
              <ProductPicker {...picker('artwork', physical)} empty="No products yet." />
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                <Field label="Formats">
                  <ChipGroup values={(['svg', 'png'] as const).filter((k) => plan.artwork[k])} onChange={(v) => set('artwork', { svg: v.includes('svg'), png: v.includes('png') })}
                    options={[{ value: 'svg', label: 'SVG', title: 'Artwork, CutContour and Fold as named layers' }, { value: 'png', label: 'PNG' }]} />
                </Field>
                {plan.artwork.png && (
                  <Field label="PNG resolution">
                    <Choice value={plan.artwork.dpi} onChange={(dpi) => set('artwork', { dpi })} options={ARTWORK_DPI.map((d) => ({ value: d, label: `${d} dpi` }))} />
                  </Field>
                )}
              </div>
            </Card>

            {/* 06 Mockups */}
            <Card n="06" icon={<Rotate3d size={15} />} title="3D mockups" files={byGroup.mockups} on={plan.mockups.on} onToggle={(on) => set('mockups', { on })}
              desc={<>Photoreal stills of each product from the angles you choose, on the 3D view&rsquo;s backdrop or cut out on transparent.{plan.mockups.on && heavySecs('mockups') > 0 && <span className="text-ink-300"> About {formatDuration(heavySecs('mockups'))} of rendering.</span>}</>}>
              <ProductPicker {...picker('mockups', project.products)} empty="No products yet." />
              <Field label="Angles">
                <ChipGroup values={plan.mockups.angles} onChange={(angles) => set('mockups', { angles })}
                  options={STILL_ANGLES.map((a) => ({ value: a.value, label: a.label, icon: (on: boolean) => <AngleDial deg={a.value} on={on} /> }))} />
              </Field>
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                <Field label="Long edge">
                  <ChipGroup values={plan.mockups.sizes} onChange={(sizes) => set('mockups', { sizes })} options={STILL_SIZES.map((s) => ({ value: s, label: `${s.toLocaleString()} px` }))} />
                </Field>
                <Field label="Frame">
                  <Choice value={plan.mockups.frame} onChange={(frame) => set('mockups', { frame })} options={STILL_FRAMES.map((f) => ({ value: f.value, label: f.label }))} />
                </Field>
                <Field label="Background">
                  <Choice value={plan.mockups.background} onChange={(background) => set('mockups', { background })}
                    options={[{ value: 'backdrop', label: 'Backdrop' }, { value: 'transparent', label: 'Cut-out', title: 'Transparent PNG' }, { value: 'both', label: 'Both' }]} />
                </Field>
              </div>
              <Hint>Lighting, backdrop, environment and refreshments (dew, ice, a glass) follow your settings in the 3D view.</Hint>
            </Card>

            {/* 07 Video */}
            <Card n="07" icon={<Clapperboard size={15} />} title="Video" files={byGroup.video} on={plan.video.on} onToggle={(on) => set('video', { on })}
              desc={<>The brand film, and an animation of each product: a turntable, a hero orbit or its own move (a can rolling in, a carton folding up).{plan.video.on && heavySecs('video') > 0 && <span className="text-ink-300"> About {formatDuration(heavySecs('video'))} of rendering.</span>}</>}>
              <Field label="Brand film" hint={project.reel?.clips.length ? 'As cut in the Film view, with its music' : 'Cut one from your logo, products, posts and footage'}>
                {project.reel?.clips.length ? (
                  <Choice value={plan.video.film === false ? 'off' : 'on'} onChange={(v) => set('video', { film: v === 'on' })} options={[
                    { value: 'on', label: `Include · ${reelFrame(project.reel).ratio} · ${Math.round(reelSeconds(project.reel))} s`, title: `${project.reel.clips.length} clips, in the format below` },
                    { value: 'off', label: 'Leave out' },
                  ]} />
                ) : (
                  <Button onClick={() => useStore.getState().setView('film')}><Clapperboard size={13} /> Open Film</Button>
                )}
              </Field>
              <ProductPicker {...picker('video', project.products)} empty="No products yet."
                extra={(p) => (
                  <Select value={animationOf(plan, p)} options={animationChoices(p).map((a) => ({ value: a.id, label: a.label }))}
                    onChange={(m) => set('video', { modes: { ...plan.video.modes, [p.id]: m } })} />
                )} />
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                <Field label="Format">
                  <Choice value={plan.video.format} onChange={(format) => set('video', { format })} options={[
                    { value: 'mp4', label: 'MP4', disabled: !!support && !support.mp4, title: support && !support.mp4 ? 'This browser can’t encode MP4' : 'H.264, plays everywhere' },
                    { value: 'webm', label: 'WebM', disabled: !!support && !support.webm, title: support && !support.webm ? 'This browser can’t encode WebM' : 'VP9 / VP8, for the web' },
                    { value: 'gif', label: 'GIF', title: 'Looping, smaller and lower quality' },
                  ]} />
                </Field>
                <Field label="Duration">
                  <Choice value={plan.video.duration} onChange={(duration) => set('video', { duration })} options={VIDEO_DURATIONS.map((d) => ({ value: d, label: `${d} s` }))} />
                </Field>
                <Field label="Ending">
                  <Choice value={plan.video.endCard ? 'card' : 'none'} onChange={(e) => set('video', { endCard: e === 'card' })} options={[
                    { value: 'none', label: 'The product', title: 'The film ends on its last frame' },
                    { value: 'card', label: 'Logo end card', title: 'Crossfades into the logo animation on the brand colour (+3.2 s): ready for ads and reels' },
                  ]} />
                </Field>
              </div>
              <Field label="Frames" hint="One video per frame and product">
                <ChipGroup values={plan.video.frames} onChange={(frames) => set('video', { frames })}
                  options={VIDEO_FRAMES.map((f) => ({ value: f.value, label: <>{f.label} <span className="text-ink-500">{f.w}×{f.h}</span></>, icon: (on: boolean) => <FrameGlyph w={f.w} h={f.h} on={on} /> }))} />
              </Field>
            </Card>

            {/* 08 Social */}
            <Card n="08" icon={<Megaphone size={15} />} title="Social" files={byGroup.social} on={plan.social.on} onToggle={(on) => set('social', { on })}
              desc="Posts, stories, covers and banners at each platform's exact pixel size, double size for retina screens, and a motion version of each for stories, reels and video feeds."
              disabledNote={social.length ? undefined : <SocialKitOffer onAdded={() => set('social', { on: true })} />}>
              <ProductPicker {...picker('social', social)} empty={<SocialKitOffer onAdded={() => set('social', { on: true })} />} />
              {social.length > 0 && (
                <div className="flex flex-wrap gap-x-8 gap-y-3">
                  <Field label="Formats">
                    <ChipGroup values={(['png', 'jpg'] as const).filter((k) => plan.social[k])} onChange={(v) => set('social', { png: v.includes('png'), jpg: v.includes('jpg') })}
                      options={[{ value: 'png', label: 'PNG' }, { value: 'jpg', label: 'JPG' }]} />
                  </Field>
                  <Field label="Sizes">
                    <ChipGroup values={plan.social.scales} onChange={(scales) => set('social', { scales })}
                      options={[{ value: 1 as const, label: '1× platform size' }, { value: 2 as const, label: '2× retina' }]} />
                  </Field>
                  <Field label="Motion" hint="6 s each, MP4 where the browser can">
                    <Choice value={plan.social.motion ?? 'none'} onChange={(motion) => set('social', { motion })} options={[
                      { value: 'none', label: 'Stills only', title: 'Images only' },
                      { value: 'rise', label: 'Rise', title: 'Each line of type rises out of its own mask; pictures settle in' },
                      { value: 'pop', label: 'Pop', title: 'Everything springs into place, a beat apart' },
                      { value: 'wipe', label: 'Wipe', title: 'A block of the accent colour sweeps over each line and leaves it behind' },
                      { value: 'focus', label: 'Focus', title: 'Out of a soft blur into focus, slow and quiet' },
                    ]} />
                  </Field>
                </div>
              )}
            </Card>

            {/* 09 Website */}
            <Card n="09" icon={<Globe size={15} />} title="Website" files={byGroup.web} on={plan.web.on} onToggle={(on) => set('web', { on })}
              desc="A one-page website in the brand (the claim and a 3D hero shot, the range, the story and values, contact details) and a newsletter email template. Plain HTML and CSS with the brand's own fonts, ready for any static host.">
              <Field label="Product shots" hint={siteProducts(project).length ? `${siteProducts(project).length} product${siteProducts(project).length === 1 ? '' : 's'} from the range, rendered as cut-outs with the 3D look` : 'No packaging or apparel in the project yet: the logo carries the page'}>
                <Toggle label="Render 3D shots of the range" checked={plan.web.shots} onChange={(shots) => set('web', { shots })} />
              </Field>
              <SitePreview project={project} shots={plan.web.shots} />
            </Card>

            {/* 10 Library */}
            <Card n="10" icon={<Images size={15} />} title="Library" files={byGroup.library} on={plan.library.on} onToggle={(on) => set('library', { on })}
              desc="The client's own files, as they were uploaded: photography and pictures from Assets, the footage and music from the Film view. Nothing is re-encoded, so editors and agencies get the originals.">
              <LibraryBody project={project} plan={plan.library} set={(patch) => set('library', patch)} />
            </Card>

            {/* 11 Source */}
            <Card n="11" icon={<FileCode2 size={15} />} title="Source" files={byGroup.source} on={plan.source.on} onToggle={(on) => set('source', { on })}
              desc="The project file (.brand.json) with uploaded fonts, pictures, footage and music: open it in Branding Studio to change anything in this kit."
              disabledNote={null} />
            <p className="px-1 pt-1 text-[11px] text-ink-500">README.txt is always included: an index of every file, the colours with HEX, RGB, CMYK and spot references, the typefaces, and anything that couldn&rsquo;t be made.</p>
          </div>
        </div>
      </div>
      <Summary
        name={packageName(project)}
        items={items}
        est={est}
        run={run}
        onBuild={() => void startBuild(useStore.getState().project, plan, support)}
        onCancel={cancelBuild}
        onDownload={() => { if (run?.result) downloadResult(run.result); }}
        onReset={() => useDeliverRun.getState().set(null, null)}
      />
    </div>
  );
}

/** A brand with no posts yet: design the social media kit from here, with the products on it in 3D. */
function SocialKitOffer({ onAdded }: { onAdded: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const notify = useStore.getState().notify;
  const add = async () => {
    setBusy('Designing ten formats…');
    try {
      await addSocialKit(defaultLook(useStore.getState().project), {
        onAdded: (ids, shots) => { onAdded(); notify(kitAddedNote(ids.length, shots)); if (shots) setBusy('Rendering your products onto them…'); },
        onError: (e) => notify(`The 3D shot could not be rendered: ${(e as Error)?.message ?? e}`, 'error'),
      });
    } catch (e) { notify(`The kit could not be added: ${(e as Error)?.message ?? e}`, 'error'); }
    finally { setBusy(null); }
  };
  return (
    <div className="flex items-center gap-3 rounded-lg border border-dashed border-ink-700 px-3 py-3 text-left">
      <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-ink-400">No posts yet. The social media kit designs ten formats from the brand kit, for Instagram, TikTok, Facebook, X, LinkedIn, YouTube, Pinterest, link previews and email, with your products on them in 3D.</p>
      <Button variant="primary" onClick={() => void add()} disabled={!!busy} className="shrink-0">
        {busy ? <><LoaderCircle size={13} className="animate-spin" /> {busy}</> : <><Megaphone size={13} /> Add the social media kit</>}
      </Button>
    </div>
  );
}
