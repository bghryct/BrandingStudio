import { copyForVariant } from '../model/variants';
import React, { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowRight, Check, Plus, RotateCcw, Shuffle, Stamp, Trash, Upload, Wand2, X } from 'lucide-react';
import { useStore, activeSurfaceKey } from '../store/store';
import type { BrandKit, ColorRole, LogoMark, LogoVariant, Swatch } from '../model/types';
import { Button, ColorField, NumberField, Select, Slider, TextInput, Toggle } from './controls';
import { LOGO_MARKS } from '../engine/generators/logo';
import { compileElementLocal } from '../render/compile';
import { primsToSvg } from '../render/svgString';
import { makeLogo } from '../model/factory';
import { capsLabels, cssFamily, ensureFamily, familyOptions, familyValue, getFamily, useFontStore } from '../engine/fonts';
import { importFiles } from './importFiles';
import { applyKit, renameKit, setKitFont, setPaletteColor } from '../model/brandOps';
import { nearestSpot } from '../lib/spots';
import { luminance, parseColor, rgbToCmyk, toHex } from '../lib/color';
import { uid } from '../lib/random';
import { BRAND_PRESETS, brandCopy, suggestedBrandCopy, type BrandCopy } from '../model/brands';
import { redesignAllProducts } from './redesign';
import { LogoMotionCard } from './LogoMotionCard';
import { SonicLogoCard } from './SonicLogoCard';
import { PatternCard } from './PatternCard';
import { IconsCard } from './IconsCard';
import { NamingCard } from './NamingCard';
import { StrategyCard } from './StrategyCard';
import { ResearchCard } from './ResearchCard';

/*
 * The identity workspace: the decisions everything else is built from — name, logo, colour and
 * type — each with room to see it large, compare options and apply them to every design at once.
 */

const ROLES: { value: ColorRole; label: string }[] = [
  { value: 'primary', label: 'Primary' }, { value: 'secondary', label: 'Secondary' }, { value: 'accent', label: 'Accent' }, { value: 'neutral', label: 'Neutral / ink' }, { value: 'background', label: 'Background' },
];
const VARIANTS: { value: LogoVariant; label: string; w: number; h: number }[] = [
  { value: 'lockup', label: 'Lockup', w: 300, h: 90 }, { value: 'stacked', label: 'Stacked', w: 220, h: 170 }, { value: 'wordmark', label: 'Wordmark', w: 300, h: 80 },
  { value: 'mark', label: 'Mark', w: 160, h: 160 }, { value: 'badge', label: 'Badge', w: 170, h: 170 }, { value: 'monogram', label: 'Monogram', w: 160, h: 160 },
];

/** A logo of the kit as SVG markup. */
function LogoArt({ kit, variant, color, color2, className }: { kit: BrandKit; variant: LogoVariant; color?: string | null; color2?: string | null; className?: string }) {
  const project = useStore((s) => s.project);
  const version = useFontStore((s) => s.version);
  const v = VARIANTS.find((x) => x.value === variant) ?? VARIANTS[0];
  const html = useMemo(() => {
    try {
      const el = makeLogo({ variant, w: v.w, h: v.h, color: color ?? null, color2: color2 ?? null });
      return primsToSvg(compileElementLocal(el, { project: { ...project, brand: kit }, product: null, surface: null }), { pxPerPt: 2, idPrefix: `id${variant}${kit.logo.mark}${(color ?? '').slice(1)}` });
    } catch { return ''; }
  }, [variant, kit, project.assets, color, color2, version]); // eslint-disable-line react-hooks/exhaustive-deps
  return <svg viewBox={`0 0 ${v.w} ${v.h}`} className={className}><g dangerouslySetInnerHTML={{ __html: html }} /></svg>;
}

const roleHex = (kit: BrandKit, r: ColorRole, d: string) => kit.palette.find((s) => s.role === r)?.hex ?? d;
const onColour = (bg: string) => (luminance(bg) > 0.45 ? '#16151a' : '#ffffff');
const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

function Card({ title, subtitle, children, right }: { title: string; subtitle?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[11.5px] text-ink-400">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Logo                                                                        */
/* -------------------------------------------------------------------------- */

function LogoCard({ kit }: { kit: BrandKit }) {
  const s = useStore.getState;
  const assets = useStore((st) => st.project.assets);
  const [variant, setVariant] = useState<LogoVariant>('lockup');
  const fileRef = useRef<HTMLInputElement>(null);
  const setKit = (fn: (k: BrandKit) => void, history = true) => s().update((d) => { fn(d.brand as BrandKit); }, { history });
  const primary = roleHex(kit, 'primary', '#16151a'), bg = roleHex(kit, 'background', '#ffffff'), ink = roleHex(kit, 'neutral', '#16151a');
  const logoAsset = kit.logo.assetId ? assets[kit.logo.assetId] : null;
  const place = () => {
    const key = activeSurfaceKey();
    if (!key || key === '/') { s().notify('Open a product in Design first.', 'error'); return; }
    const v = VARIANTS.find((x) => x.value === variant)!;
    s().addElement(key, makeLogo({ variant, x: 20, y: 20, w: v.w * 0.6, h: v.h * 0.6 }));
    s().setView('design');
  };
  return (
    <Card title="Logo" subtitle="Your mark and wordmark in every layout. Everything that uses the logo follows these settings." right={
      <div className="flex gap-1.5">
        <Button onClick={place} title="Place this logo layout on the surface open in Design"><Stamp size={12} /> Place on design</Button>
        {logoAsset
          ? <Button onClick={() => setKit((k) => { k.logo.assetId = null; })}><X size={12} /> Remove upload</Button>
          : <Button onClick={() => fileRef.current?.click()}><Upload size={12} /> Upload your logo</Button>}
      </div>
    }>
      <input ref={fileRef} type="file" accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
        const r = await importFiles(e.target.files ? [...e.target.files].slice(0, 1) : [], { asLogo: true });
        s().notify(r.errors[0] ?? r.messages[0] ?? 'Logo uploaded.', r.errors.length ? 'error' : 'info');
        e.target.value = '';
      }} />
      {/* The chosen layout large, on the three grounds it will most often meet. */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        {[{ bg, color: null as string | null, label: 'On light' }, { bg: primary, color: onColour(primary), label: 'On brand colour' }, { bg: ink, color: '#ffffff', label: 'Reversed' }].map((g) => (
          <div key={g.label} className="relative flex h-44 items-center justify-center rounded-xl border border-ink-700 px-7 pb-9 pt-6" style={{ background: g.bg }}>
            <LogoArt kit={kit} variant={variant} color={g.color} className="max-h-full w-full" />
            <span className="absolute bottom-2 left-3 text-[10px] uppercase tracking-[0.12em]" style={{ color: onColour(g.bg), opacity: 0.55 }}>{g.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {VARIANTS.map((v) => (
          <button key={v.value} type="button" onClick={() => setVariant(v.value)} className={clsx('flex flex-col items-center gap-1 rounded-lg border p-2 transition', variant === v.value ? 'border-rubric bg-rubric/10' : 'border-ink-700 hover:border-ink-500')}>
            <span className="flex h-12 w-full items-center justify-center rounded bg-[#f4f1ec] p-1.5"><LogoArt kit={kit} variant={v.value} className="max-h-full w-full" /></span>
            <span className="text-[10.5px] text-ink-300">{v.label}</span>
          </button>
        ))}
      </div>
      {!logoAsset && (
        <>
          <div className="mt-5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Mark</div>
          <div className="mt-2 grid grid-cols-5 gap-1.5 lg:grid-cols-10">
            {LOGO_MARKS.map((m) => (
              <button key={m.value} type="button" title={m.label} onClick={() => setKit((k) => { k.logo.mark = m.value as LogoMark; })} className={clsx('flex flex-col items-center gap-1 rounded-lg border p-1.5 transition', kit.logo.mark === m.value ? 'border-rubric bg-rubric/10' : 'border-ink-700 hover:border-ink-500')}>
                <span className="flex h-11 w-full items-center justify-center rounded" style={{ background: primary }}>
                  <LogoArt kit={{ ...kit, logo: { ...kit.logo, mark: m.value as LogoMark } }} variant={m.value === 'none' ? 'monogram' : 'mark'} color={onColour(primary)} className="h-9 w-9" />
                </span>
                <span className="truncate text-[9.5px] text-ink-400">{m.label}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <TextInput label="Monogram" value={kit.logo.monogram} onChange={(v) => setKit((k) => { k.logo.monogram = v.slice(0, 2); }, false)} />
            <div className="flex items-end pb-1"><Toggle label="Wordmark in capitals" checked={kit.logo.uppercase} onChange={(v) => setKit((k) => { k.logo.uppercase = v; })} /></div>
            <Slider label="Wordmark weight" value={kit.logo.weight} min={100} max={900} step={10} onChange={(v) => setKit((k) => { k.logo.weight = Math.round(v); }, false)} format={(v) => String(Math.round(v))} />
            <Slider label="Letter spacing" value={kit.logo.tracking} min={-80} max={400} step={5} onChange={(v) => setKit((k) => { k.logo.tracking = Math.round(v); }, false)} format={(v) => `${Math.round(v)} ‰`} />
          </div>
        </>
      )}
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

function toHsl(hex: string): [number, number, number] {
  const { r, g, b } = parseColor(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 });
}

type Scheme = 'complementary' | 'analogous' | 'triadic' | 'split' | 'monochrome';
const SCHEMES: { value: Scheme; label: string }[] = [
  { value: 'complementary', label: 'Complementary' }, { value: 'analogous', label: 'Analogous' }, { value: 'triadic', label: 'Triadic' },
  { value: 'split', label: 'Split complementary' }, { value: 'monochrome', label: 'Monochrome' },
];

/** A five-role palette around a base colour: primary, secondary, accent, a dark neutral and a light ground. */
function harmony(base: string, scheme: Scheme, jitter = 0): Record<ColorRole, string> {
  const [h, s, l] = toHsl(base);
  const sat = Math.max(0.35, s);
  const off = { complementary: [180, 30], analogous: [30, -30], triadic: [120, 240], split: [150, 210], monochrome: [0, 0] }[scheme];
  const j = jitter * 12;
  const secondary = scheme === 'monochrome' ? fromHsl(h, sat * 0.7, Math.min(0.85, l + 0.28)) : fromHsl(h + off[0] + j, sat * 0.85, Math.min(0.72, Math.max(0.45, l + 0.12)));
  const accent = scheme === 'monochrome' ? fromHsl(h, Math.min(1, sat * 1.1), Math.max(0.18, l - 0.22)) : fromHsl(h + off[1] - j, Math.min(1, sat * 1.05), Math.min(0.6, Math.max(0.35, l)));
  return { primary: base, secondary, accent, neutral: fromHsl(h, Math.min(0.18, s), 0.11), background: fromHsl(h, Math.min(0.5, s * 0.6), 0.965) };
}

function ColourCard({ kit }: { kit: BrandKit }) {
  const s = useStore.getState;
  const [scheme, setScheme] = useState<Scheme>('complementary');
  const [jitter, setJitter] = useState(0);
  const primary = roleHex(kit, 'primary', kit.palette[0]?.hex ?? '#e8483b');
  const proposal = harmony(primary, scheme, jitter);
  const setKit = (fn: (k: BrandKit) => void, history = true) => s().update((d) => { fn(d.brand as BrandKit); }, { history });
  const applyHarmony = () => {
    s().checkpoint();
    for (const r of ROLES) {
      const sw = kit.palette.find((x) => x.role === r.value);
      if (sw) setPaletteColor(sw.id, proposal[r.value], { history: false });
      else s().update((d) => { d.brand.palette.push({ id: uid('sw'), name: r.label, hex: proposal[r.value], cmyk: rgbToCmyk(proposal[r.value]), role: r.value }); }, { history: false });
    }
    s().update((d) => { for (const sw of d.brand.palette) if (sw.role) sw.cmyk = rgbToCmyk(sw.hex); }, { history: false });
    s().notify('Palette applied to the kit and every design — ⌘Z to undo.');
  };
  // Any palette colour can be text, light ones too: Linen reads on Espresso as reversed type.
  const texts = kit.palette;
  const grounds = kit.palette;
  return (
    <Card title="Colour" subtitle="Screen colours with their CMYK builds and spot references. Changing one updates every design that uses it." right={
      <Button onClick={() => setKit((k) => { k.palette.push({ id: uid('sw'), name: 'New colour', hex: '#7a8f9a', cmyk: rgbToCmyk('#7a8f9a'), role: undefined }); })}><Plus size={12} /> Add colour</Button>
    }>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {kit.palette.map((sw) => <SwatchCard key={sw.id} sw={sw} />)}
      </div>
      <div className="mt-3"><Toggle label="Update every design when a kit colour or typeface changes" checked={kit.propagate} onChange={(v) => setKit((k) => { k.propagate = v; })} /></div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-[12px] font-semibold text-ink-100">Palette from your primary</span>
            <span className="ml-auto flex gap-1">
              <button type="button" title="Another variation" onClick={() => setJitter((v) => (v + 1) % 5)} className="rounded p-1 text-ink-400 hover:bg-ink-700 hover:text-ink-100"><Shuffle size={13} /></button>
            </span>
          </div>
          <Select<Scheme> value={scheme} options={SCHEMES} onChange={(v) => { setScheme(v); setJitter(0); }} />
          <div className="mt-3 flex h-16 overflow-hidden rounded-lg border border-ink-700">
            {ROLES.map((r) => <div key={r.value} className="flex flex-1 items-end p-1.5 text-[9px] font-medium" style={{ background: proposal[r.value], color: onColour(proposal[r.value]) }}>{r.label}</div>)}
          </div>
          <Button variant="primary" className="mt-3 w-full" onClick={applyHarmony}><Wand2 size={12} /> Use this palette</Button>
        </div>
        <div className="rounded-xl border border-ink-700 bg-ink-900 p-4">
          <div className="mb-2 text-[12px] font-semibold text-ink-100">Text contrast (WCAG)</div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(5, grounds.length)}, minmax(0, 1fr))` }}>
            {grounds.slice(0, 5).map((g) => {
              const best = texts.filter((x) => x.id !== g.id).sort((a, b) => contrast(b.hex, g.hex) - contrast(a.hex, g.hex))[0];
              // When nothing in the palette reaches AA, plain white or black does.
              const plain = { hex: onColour(g.hex), name: luminance(g.hex) > 0.45 ? 'Black' : 'White' };
              const t = best && contrast(best.hex, g.hex) >= 4.5 ? best : contrast(plain.hex, g.hex) > (best ? contrast(best.hex, g.hex) : 0) ? plain : best;
              const c = contrast(t.hex, g.hex);
              return (
                <div key={g.id} className="rounded-md p-2 text-center" style={{ background: g.hex, color: t.hex }} title={`${t.name} on ${g.name}`}>
                  <div className="text-[18px] font-semibold leading-none">Aa</div>
                  <div className="mt-1 text-[9.5px] font-semibold">{c.toFixed(1)}:1</div>
                  <div className="text-[8.5px] opacity-80">{c >= 7 ? 'AAA' : c >= 4.5 ? 'AA' : c >= 3 ? 'AA large' : 'Avoid'}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[10.5px] leading-snug text-ink-500">The best text colour from the palette on each colour (white or black where none reaches AA). Body text needs AA (4.5:1); headlines can use AA large (3:1).</p>
        </div>
      </div>
    </Card>
  );
}

function SwatchCard({ sw }: { sw: Swatch }) {
  const s = useStore.getState;
  const set = (fn: (x: Swatch) => void, history = true) => s().update((d) => { const x = d.brand.palette.find((q) => q.id === sw.id); if (x) fn(x as Swatch); }, { history });
  const cmyk = sw.cmyk ?? rgbToCmyk(sw.hex);
  const near = nearestSpot(sw.hex);
  const { r, g, b } = parseColor(sw.hex);
  return (
    <div className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900">
      <div className="relative h-24 p-2.5" style={{ background: sw.hex, color: onColour(sw.hex) }}>
        <div className="text-[12px] font-semibold">{sw.name}</div>
        <div className="font-mono text-[10px] opacity-80">{sw.hex.toUpperCase()}</div>
        <button type="button" title="Remove colour" className="absolute right-1.5 top-1.5 rounded p-1 opacity-60 hover:bg-black/15 hover:opacity-100" onClick={() => s().update((d) => { d.brand.palette = d.brand.palette.filter((q) => q.id !== sw.id); })}><Trash size={12} /></button>
      </div>
      <div className="space-y-1.5 p-2">
        <ColorField hex value={sw.hex} onChange={(v) => v && setPaletteColor(sw.id, v)} />
        <TextInput value={sw.name} onChange={(v) => set((x) => { x.name = v; }, false)} />
        <Select label="Role" value={sw.role ?? ''} options={[{ value: '', label: '—' }, ...ROLES]} onChange={(v) => set((x) => { x.role = (v || undefined) as ColorRole | undefined; })} />
        <div className="grid grid-cols-4 gap-1">
          {(['c', 'm', 'y', 'k'] as const).map((ch) => <NumberField key={ch} label={ch.toUpperCase()} value={cmyk[ch]} min={0} max={100} decimals={0} onChange={(v) => set((x) => { x.cmyk = { ...cmyk, [ch]: Math.round(v) }; })} />)}
        </div>
        <TextInput label="Spot" value={sw.spot ?? ''} placeholder={`≈ ${near.name}`} onChange={(v) => set((x) => { x.spot = v || undefined; }, false)} />
        <div className="font-mono text-[9.5px] text-ink-500">RGB {r} {g} {b}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Typography                                                                  */
/* -------------------------------------------------------------------------- */

const PAIRINGS: { headline: string; body: string; label: string }[] = [
  { headline: 'syne', body: 'inter', label: 'Expressive & clean' },
  { headline: 'fraunces', body: 'inter', label: 'Warm & modern' },
  { headline: 'eb-garamond', body: 'inter', label: 'Classic & clear' },
  { headline: 'cinzel', body: 'eb-garamond', label: 'Luxury' },
  { headline: 'space-grotesk', body: 'ibm-plex-mono', label: 'Tech' },
  { headline: 'red-hat-display', body: 'inter', label: 'Friendly' },
  { headline: 'oswald', body: 'inter', label: 'Condensed & bold' },
  { headline: 'bungee', body: 'red-hat-display', label: 'Loud & playful' },
  { headline: 'madimi-one', body: 'inter', label: 'Soft & sweet' },
  { headline: 'unifraktur', body: 'eb-garamond', label: 'Heritage' },
];

function TypeCard({ kit }: { kit: BrandKit }) {
  useFontStore((st) => st.version);
  for (const p of PAIRINGS) { void ensureFamily(p.headline); void ensureFamily(p.body); }
  const slots = [
    { slot: 'headline' as const, label: 'Headline & logo', sample: kit.name || 'Brand name', size: 40, weight: Math.max(600, kit.logo.weight) },
    { slot: 'body' as const, label: 'Body & small print', sample: 'Good things take time. Ingredients, care and legal copy read easily at small sizes — 0123456789.', size: 15, weight: 400 },
    { slot: 'accent' as const, label: 'Accent', sample: kit.tagline || 'Tagline and accents', size: 22, weight: 500 },
  ];
  return (
    <Card title="Typography" subtitle="Three roles. Changing a typeface re-types every design that uses it.">
      <div className="grid gap-2 lg:grid-cols-3">
        {slots.map((x) => (
          <div key={x.slot} className="rounded-xl border border-ink-700 bg-[#f4f1ec] p-4 text-[#16151a]">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6b6670]">{x.label} · {getFamily(kit.fonts[x.slot]).name}</div>
            <div className="min-h-[86px] leading-tight" style={{ fontFamily: cssFamily(kit.fonts[x.slot]), fontSize: x.size, fontWeight: x.weight }}>{x.sample}</div>
            <div className="mt-2"><Select value={familyValue(kit.fonts[x.slot])} options={familyOptions(kit.fonts[x.slot])} onChange={(v) => setKitFont(x.slot, v)} /></div>
          </div>
        ))}
      </div>
      <div className="mt-5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Pairings</div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 md:grid-cols-5">
        {PAIRINGS.map((p) => {
          const on = kit.fonts.headline === p.headline && kit.fonts.body === p.body;
          return (
            <button key={p.label} type="button" onClick={() => { setKitFont('headline', p.headline); setKitFont('body', p.body); }} className={clsx('rounded-lg border p-2.5 text-left transition', on ? 'border-rubric bg-rubric/10' : 'border-ink-700 hover:border-ink-500')}>
              <div className="truncate text-[19px] leading-tight text-ink-100" style={{ fontFamily: cssFamily(p.headline), fontWeight: 700 }}>{kit.name.split(' ')[0] || 'Brand'}</div>
              <div className="mt-0.5 truncate text-[11px] text-ink-300" style={{ fontFamily: cssFamily(p.body) }}>Body copy reads like this.</div>
              <div className="mt-1.5 flex items-center gap-1 text-[9.5px] text-ink-500">{on && <Check size={10} className="text-rubric" />}{p.label}</div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Copy & voice                                                                */
/* -------------------------------------------------------------------------- */

type CopyText = 'descriptor' | 'claim' | 'web' | 'blurb' | 'ingredients';
type ContactKey = keyof BrandCopy['contact'];
const NO_CONTACT: BrandCopy['contact'] = { name: '', title: '', phone: '', email: '', address: '' };

/** A pack back in the brand's colours and type: how the copy reads on a design. */
function CopyPreview({ kit, copy }: { kit: BrandKit; copy: BrandCopy }) {
  const bg = roleHex(kit, 'background', '#ffffff');
  const ink = onColour(bg) === '#ffffff' ? '#ffffff' : roleHex(kit, 'neutral', '#16151a');
  const hi = roleHex(kit, 'primary', ink);
  const head = cssFamily(kit.fonts.headline), body = cssFamily(kit.fonts.body), accent = cssFamily(kit.fonts.accent);
  return (
    <div className="flex h-full min-h-[300px] flex-col rounded-xl border border-ink-700 p-5" style={{ background: bg, color: ink }}>
      <div className="text-[9.5px] uppercase tracking-[0.22em] opacity-70" style={{ fontFamily: body }}>{copyForVariant(copy, 0).descriptor}</div>
      <div className="mt-1 text-[28px] font-bold leading-[1.05] tracking-tight" style={{ fontFamily: head, color: luminance(hi) > 0.8 ? ink : hi }}>{copy.variants[0] ?? kit.name}</div>
      <div className="mt-1 text-[10.5px] opacity-70" style={{ fontFamily: body }}>{copy.variants.slice(1, 4).join('  ·  ')}</div>
      {/* Blackletter and script capitals don't run together: those faces set the claim as written. */}
      <div className={`mt-4 font-semibold ${capsLabels(kit.fonts.accent) ? 'text-[12.5px] uppercase tracking-[0.1em]' : 'text-[16px]'}`} style={{ fontFamily: accent }}>{copy.claim}</div>
      <p className="mt-2 text-[11.5px] leading-[1.45]" style={{ fontFamily: body }}>{copy.blurb}</p>
      <p className="mt-3 line-clamp-3 text-[8.5px] leading-[1.35] opacity-75" style={{ fontFamily: body }}>{copy.ingredients}</p>
      <div className="mt-auto flex items-end justify-between gap-3 border-t pt-3 text-[9.5px]" style={{ fontFamily: body, borderColor: `${ink}33` }}>
        <span className="font-semibold">{copy.web}</span>
        <span className="text-right opacity-70">{copy.contact.email}</span>
      </div>
    </div>
  );
}

function CopyCard({ kit, onRedesign, productCount }: { kit: BrandKit; onRedesign: () => void; productCount: number }) {
  const s = useStore.getState;
  const own = kit.copy ?? {};
  const sug = suggestedBrandCopy(kit);
  const copy = brandCopy(kit);
  // One undo step per field: a checkpoint when a field is focused, then typing without history.
  const set = (fn: (c: Partial<BrandCopy>) => void) => s().update((d) => { fn((d.brand.copy ??= {}) as Partial<BrandCopy>); }, { history: false });
  const text = (k: CopyText) => ({ value: own[k] ?? '', placeholder: sug[k], onChange: (v: string) => set((c) => { c[k] = v; }) });
  const contact = (k: ContactKey) => ({ value: own.contact?.[k] ?? '', placeholder: sug.contact[k], onChange: (v: string) => set((c) => { c.contact = { ...NO_CONTACT, ...c.contact, [k]: v }; }) });
  const written = Object.values(own).some((v) => (Array.isArray(v) ? v.some((x) => x.trim()) : typeof v === 'string' ? v.trim() : v && Object.values(v).some((x) => x.trim())));
  return (
    <Card title="Copy & voice" subtitle="The words every design is written with: product names, claim, story, small print and contact details. Leave a field empty to use the suggestion in grey." right={
      <div className="flex gap-1.5">
        {written && <Button variant="ghost" title="Go back to the suggested copy" onClick={() => { s().update((d) => { delete d.brand.copy; }); s().notify('Copy reset to the suggestions — ⌘Z to undo.'); }}><RotateCcw size={12} /> Reset</Button>}
        <Button onClick={onRedesign} title="Lay out every product again with this copy"><Wand2 size={12} /> Use on all {productCount} designs</Button>
      </div>
    }>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr_300px]" onFocusCapture={() => s().checkpoint()}>
        <div className="space-y-2.5">
          <TextInput label="Product names · one per line" hint="Add what one is after a dash: “Pils — Czech-style lager”" multiline rows={4} value={(own.variants ?? []).join('\n')} placeholder={sug.variants.join('\n')} onChange={(v) => set((c) => { c.variants = v.split('\n'); })} />
          <TextInput label="What it is" hint={copy.variantDescriptors?.some(Boolean) ? 'For the brand, and any product without its own above.' : undefined} {...text('descriptor')} />
          <TextInput label="Claim or slogan" {...text('claim')} />
          <TextInput label="Story" multiline rows={4} {...text('blurb')} />
        </div>
        <div className="space-y-2.5">
          <TextInput label="Ingredients, materials or small print" multiline rows={4} {...text('ingredients')} />
          <TextInput label="Website" {...text('web')} />
          <div className="grid grid-cols-2 gap-2">
            <TextInput label="Contact name" {...contact('name')} />
            <TextInput label="Job title" {...contact('title')} />
            <TextInput label="Email" {...contact('email')} />
            <TextInput label="Phone" {...contact('phone')} />
          </div>
          <TextInput label="Address" {...contact('address')} />
          <p className="text-[10.5px] leading-snug text-ink-500">Business cards, letterheads, flyers, posters and posts use the contact details; the brand book and the email signature too.</p>
        </div>
        <CopyPreview kit={kit} copy={copy} />
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* View                                                                        */
/* -------------------------------------------------------------------------- */

export default function IdentityView() {
  const kit = useStore((st) => st.project.brand);
  const productCount = useStore((st) => st.project.products.length);
  const s = useStore.getState;
  const setKit = (fn: (k: BrandKit) => void, history = true) => s().update((d) => { fn(d.brand as BrandKit); }, { history });
  const primary = roleHex(kit, 'primary', '#16151a');
  const redesignAll = () => { void redesignAllProducts().then(() => s().notify('Every product redesigned from the kit — ⌘Z to undo.')); };
  return (
    <div className="pasteboard h-full overflow-y-auto scroll-thin">
      <div className="mx-auto max-w-[1180px] space-y-4 px-6 py-6">
        {/* Name and voice, with the brand's own colour behind them. */}
        <div className="overflow-hidden rounded-2xl border border-ink-700" style={{ background: primary }}>
          <div className="grid gap-4 p-6 md:grid-cols-[1fr_320px]" style={{ color: onColour(primary) }}>
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] opacity-70">Brand identity</div>
              <input value={kit.name} onChange={(e) => setKit((k) => { renameKit(k, e.target.value); }, false)} className="mt-1 w-full bg-transparent text-[38px] font-semibold leading-tight outline-none placeholder:opacity-40" style={{ fontFamily: cssFamily(kit.fonts.headline), color: 'inherit' }} placeholder="Brand name" />
              <input value={kit.tagline} onChange={(e) => setKit((k) => { k.tagline = e.target.value; }, false)} className="mt-1 w-full bg-transparent text-[16px] outline-none placeholder:opacity-40" style={{ fontFamily: cssFamily(kit.fonts.body), color: 'inherit' }} placeholder="Tagline" />
              <p className="mt-3 text-[11px] opacity-70">Logos and text frames follow the name and tagline ({'{brand}'} and {'{tagline}'} in any text).</p>
            </div>
            {/* On the brand's own colour: a solid pill in its ink, and an outlined one. */}
            <div className="flex flex-col justify-end gap-2">
              {productCount > 0 && (
                <button type="button" onClick={redesignAll} title="Lay out every product again from the brand kit" className="inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-[12.5px] font-semibold transition-opacity hover:opacity-90" style={{ background: onColour(primary), color: primary }}>
                  <Wand2 size={14} /> Redesign {productCount === 1 ? 'the product' : `all ${productCount} products`}
                </button>
              )}
              <button type="button" onClick={() => s().setView('book')} className="inline-flex h-9 items-center justify-center gap-2 rounded-full border px-4 text-[12.5px] font-medium transition-colors hover:bg-black/10" style={{ borderColor: `color-mix(in srgb, ${onColour(primary)} 45%, transparent)`, color: 'inherit' }}>
                Open the brand book <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
        <NamingCard />
        <StrategyCard />
        <ResearchCard />
        <LogoCard kit={kit} />
        <LogoMotionCard />
        <SonicLogoCard />
        <ColourCard kit={kit} />
        <TypeCard kit={kit} />
        <PatternCard />
        <IconsCard />
        <CopyCard kit={kit} onRedesign={redesignAll} productCount={productCount} />
        <Card title="Starting points" subtitle="Try another starter's colours and type on your designs (your name stays), or load the whole starter brand.">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
            {BRAND_PRESETS.map((b) => (
              <div key={b.id} className="rounded-xl border border-ink-700 p-2.5">
                <div className="flex h-8 overflow-hidden rounded-md">{b.kit.palette.map((c) => <span key={c.id} className="flex-1" style={{ background: c.hex }} />)}</div>
                <div className="mt-1.5 truncate text-[11.5px] font-medium text-ink-100" style={{ fontFamily: cssFamily(b.kit.fonts.headline) }}>{b.label}</div>
                <Button className="mt-1.5 w-full" title="Recolour and re-type every design with this kit" onClick={() => { applyKit(b.kit, { keepName: true }); s().notify(`${b.label} kit applied — ⌘Z to undo.`); }}><Stamp size={12} /> Apply</Button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
