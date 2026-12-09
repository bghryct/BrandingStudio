/**
 * A one-page brand website, ready to publish: a sticky header with the logo, a hero with the
 * claim and a 3D shot of the hero product, a band of product names, the range as cards with
 * cut-out 3D shots, the story and values (from the brand book), contact details and a footer.
 * Written from the brand kit and its copy, in the brand's colours and its own typefaces (the font
 * files ship with the site), as plain HTML and CSS any host can serve.
 *
 * The same page builds two ways: as files for the package (relative paths), and as a live preview
 * (assets as blob URLs, the stylesheet inline).
 */
import type { Product, Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { brandColors } from '../engine/generators/logo';
import { capsLabels, ensureFamily, getFace, getFamily } from '../engine/fonts';
import { luminance } from '../lib/color';
import { getTemplate } from '../products';
import { resolveBook } from '../render/book/settings';
import { cropToContent } from '../lib/crop';
import { canvasPng, logoArt, logoArtCanvas, logoArtSvg, logoVariantsOf } from './logoPack';
import { safeName } from '../ui/projectIO';
import type { OffscreenStudio } from '../three/offscreen';
import { newsletterHtml, type NewsletterInput } from './newsletter';
import { nameOnPack } from '../engine/flavours';
import type { BrandCopy } from '../model/types';

/**
 * How a product is named to customers: the name on its pack and what it is ("West Coast IPA",
 * "India pale ale · 6.4% abv"), or, with no product name on it (a tee, a tote), its own name and
 * kind. Two packs of one product (a jar and its gift tube) say which is which.
 */
export function shownAs(products: Product[], copy: BrandCopy): Map<string, { title: string; sub: string }> {
  const out = new Map<string, { title: string; sub: string }>();
  for (const p of products) {
    const kind = getTemplate(p.template).name;
    const onPack = nameOnPack(p, copy.variants);
    const i = onPack ? copy.variants.indexOf(onPack) : -1;
    out.set(p.id, onPack ? { title: onPack, sub: (i >= 0 ? copy.variantDescriptors?.[i] : '') || copy.descriptor || kind } : { title: p.name, sub: kind });
  }
  const seen = new Map<string, number>();
  for (const v of out.values()) seen.set(v.title, (seen.get(v.title) ?? 0) + 1);
  for (const p of products) {
    const v = out.get(p.id)!;
    if ((seen.get(v.title) ?? 0) > 1 && v.sub !== getTemplate(p.template).name) v.sub = `${v.sub} · ${getTemplate(p.template).name}`;
  }
  return out;
}

export interface SiteFile { path: string; data: Blob | string }

export interface WebsiteOptions {
  /** Render cut-out 3D shots of the products (otherwise the logo carries the hero). */
  shots?: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
  /** A 3D studio to share (the package's); otherwise one is made and disposed. */
  studio?: () => Promise<OffscreenStudio>;
}

/** Categories a brand sells (stationery, signage and posts aren't products on a shop page). */
const SOLD = new Set(['Cans', 'Bottles', 'Beauty', 'Boxes', 'Packaging', 'Bags', 'Apparel', 'Drinkware']);
const MAX_PRODUCTS = 8;

export const siteProducts = (project: Project): Product[] =>
  project.products.filter((p) => SOLD.has(getTemplate(p.template).category)).slice(0, MAX_PRODUCTS);

/** Files the site will have (for the package estimate): page, styles, logos, fonts and licences, shots. */
export function siteFileCount(project: Project, shots: boolean): number {
  const k = project.brand.fonts;
  const fams = [...new Map([k.headline, k.body, k.accent].map((id) => getFamily(id)).filter((d) => !d.system).map((d) => [d.id, d])).values()];
  const fonts = fams.reduce((n, d) => n + d.faces.length + (d.builtin ? 1 : 0), 0);
  return 11 + fonts + (shots ? siteProducts(project).length : 0);
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const firstSentence = (t: string) => (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim();
const webHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);
const webShown = (w: string) => w.replace(/^https?:\/\//i, '').replace(/\/$/, '');
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'font';
const aborted = (s?: AbortSignal) => { if (s?.aborted) throw new DOMException('Cancelled', 'AbortError'); };

/** WCAG contrast of two colours. */
function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const onColour = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#16151a') ? '#ffffff' : '#16151a');

/* -------------------------------------------------------------------------- */
/* Assets                                                                      */
/* -------------------------------------------------------------------------- */

export interface FontFile { path: string; bytes: Uint8Array; family: string; weight: string; italic: boolean; format: string }

/** The brand's typefaces as files with their @font-face rules (system fonts need none). */
export async function fontFiles(ids: string[]): Promise<{ files: FontFile[]; licences: SiteFile[]; uploaded: string[] }> {
  const files: FontFile[] = [];
  const licences: SiteFile[] = [];
  const uploaded: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const def = getFamily(id);
    if (def.system || seen.has(def.id)) continue;
    seen.add(def.id);
    await ensureFamily(def.id).catch(() => undefined);
    for (const f of def.faces) {
      const st = getFace(f.key);
      if (!st?.bytes) continue;
      const otf = String.fromCharCode(...st.bytes.subarray(0, 4)) === 'OTTO';
      const weight = Array.isArray(f.weight) ? `${f.weight[0]} ${f.weight[1]}` : String(f.weight);
      const name = `${slug(def.name)}-${Array.isArray(f.weight) ? 'variable' : f.weight}${f.italic ? '-italic' : ''}.${otf ? 'otf' : 'ttf'}`;
      files.push({ path: `fonts/${name}`, bytes: st.bytes, family: def.name, weight, italic: f.italic, format: otf ? 'opentype' : 'truetype' });
    }
    if (!def.builtin) uploaded.push(def.name);
    else {
      // The SIL Open Font License travels with the font files.
      const stem = def.faces.find((f) => f.file)?.file?.split(/[-.]/)[0]?.toLowerCase();
      if (stem) {
        try {
          const res = await fetch(`${import.meta.env.BASE_URL}fonts/OFL-${stem}.txt`);
          const text = res.ok ? await res.text() : '';
          if (text && !/^\s*<!doctype/i.test(text)) licences.push({ path: `fonts/OFL-${slug(def.name)}.txt`, data: text });
        } catch { /* the licence is optional */ }
      }
    }
  }
  return { files, licences, uploaded };
}

/** A family as a CSS stack: the shipped face, then its fallbacks. */
export const stack = (id: string) => { const d = getFamily(id); return `'${d.name.replace(/'/g, '')}'${d.fallback}`; };

async function svgLogo(project: Project, variant: 'lockup' | 'stacked' | 'mark', colourway: 'full-colour' | 'white'): Promise<string> {
  const vs = logoVariantsOf(project);
  const v = vs.find((x) => x.id === variant) ?? vs[0];
  return logoArtSvg(logoArt(project, v.id, v.w, v.h, colourway), project.brand.name || 'Logo', `logo-${variant}-${colourway}`);
}

/** Cut-out 3D shots of the products, rendered in one studio (transparent, a little turned). */
async function productShots(project: Project, products: Product[], o: WebsiteOptions): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>();
  if (!products.length) return out;
  const shared = !!o.studio;
  const studio = o.studio ? await o.studio() : await (await import('../three/offscreen')).OffscreenStudio.create();
  try {
    await studio.applySettings({ transparent: true });
    for (let i = 0; i < products.length; i++) {
      aborted(o.signal);
      const p = products[i];
      o.onProgress?.(0.1 + (0.75 * i) / products.length, `3D shot of ${p.name}`);
      try {
        await studio.show(project, [p], { maxPx: 1600, signal: o.signal });
        const still = studio.still(1000, 1250, { angle: 18 });
        out.set(p.id, await canvasPng(cropToContent(still)));
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
        console.warn('Website: no 3D shot of', p.name, e);
      }
      // Let the page breathe (progress, Cancel).
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    if (shared) await studio.applySettings({ transparent: false }).catch(() => undefined);
    else studio.dispose();
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

interface SiteModel {
  project: Project;
  fonts: FontFile[];
  shots: Map<string, string>;
  products: Product[];
  uploadedFonts: string[];
}

function css(m: SiteModel, url: (p: string) => string): string {
  const kit = m.project.brand;
  const c = brandColors(kit);
  const bg = c.background;
  const ink = contrast(c.neutral, bg) >= 7 ? c.neutral : onColour(bg);
  // The colour for headings and details: the primary where it reads on the background.
  const pop = contrast(c.primary, bg) >= 3 ? c.primary : contrast(c.accent, bg) >= 3 ? c.accent : ink;
  const deep = luminance(c.neutral) < 0.06 ? c.neutral : '#151418';
  // Buttons in the first brand colour that stands out from what they sit on (a black primary on
  // the dark contact panel, or a pale one on a light page, would all but vanish).
  const standout = (ground: string) => [c.primary, c.accent, c.secondary].find((x) => contrast(x, ground) >= 3) ?? onColour(ground);
  const btn = standout(bg), cta = standout(deep);
  const faces = m.fonts.map((f) => `@font-face { font-family: '${f.family.replace(/'/g, '')}'; src: url('${url(f.path)}') format('${f.format}'); font-weight: ${f.weight}; font-style: ${f.italic ? 'italic' : 'normal'}; font-display: swap; }`).join('\n');
  return `${faces}
:root {
  --bg: ${bg}; --ink: ${ink}; --pop: ${pop};
  --primary: ${c.primary}; --on-primary: ${onColour(c.primary)};
  --accent: ${c.accent}; --on-accent: ${onColour(c.accent)};
  --secondary: ${c.secondary};
  --deep: ${deep}; --on-deep: ${onColour(deep)};
  --btn: ${btn}; --on-btn: ${onColour(btn)};
  --cta: ${cta}; --on-cta: ${onColour(cta)};
  --muted: color-mix(in srgb, var(--ink) 66%, var(--bg));
  --line: color-mix(in srgb, var(--ink) 14%, transparent);
  --tint: color-mix(in srgb, var(--primary) 8%, var(--bg));
  --head: ${stack(kit.fonts.headline)};
  --body: ${stack(kit.fonts.body)};
  /* A headline face of capitals only (inscriptional, signage) sets headings; a sentence-long
     statement in it reads as shouting, so statements take the body face. */
  --quote: ${/capitals/i.test(getFamily(kit.fonts.headline).classification ?? '') ? 'var(--body)' : 'var(--head)'};
  --accent-font: ${stack(capsLabels(kit.fonts.accent) ? kit.fonts.accent : kit.fonts.body)};
  --radius: 20px; --max: 1180px;
}
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 var(--body); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
img { max-width: 100%; display: block; }
a { color: inherit; }
.wrap { max-width: var(--max); margin: 0 auto; padding: 0 28px; }
.skip { position: absolute; left: -999px; } .skip:focus { left: 12px; top: 12px; z-index: 20; background: var(--bg); padding: 8px 12px; border-radius: 8px; }

header.site { position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: saturate(1.4) blur(14px); -webkit-backdrop-filter: saturate(1.4) blur(14px); border-bottom: 1px solid var(--line); }
header.site .wrap { display: flex; align-items: center; gap: 32px; height: 74px; }
header.site .logo img { height: 42px; width: auto; }
header.site nav { display: flex; gap: 30px; margin-left: auto; font-size: 15px; }
header.site nav a { text-decoration: none; opacity: .78; transition: opacity .2s; }
header.site nav a:hover { opacity: 1; }

.btn { display: inline-flex; align-items: center; gap: 10px; padding: 14px 24px; border-radius: 999px; background: var(--btn); color: var(--on-btn); font-weight: 600; font-size: 15px; text-decoration: none; transition: transform .2s, box-shadow .2s; }
.btn:hover { transform: translateY(-2px); box-shadow: 0 14px 28px -14px var(--btn); }
.btn.ghost { background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1.5px var(--line); }
.btn.small { padding: 10px 18px; font-size: 14px; }

.eyebrow { font-family: var(--accent-font); font-size: 13px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; color: var(--pop); }
h1, h2, h3 { font-family: var(--head); font-weight: 700; color: var(--ink); }
h1 { font-size: clamp(46px, 6.6vw, 96px); line-height: .98; letter-spacing: -.028em; margin: 18px 0 24px; text-wrap: balance; }
h2 { font-size: clamp(34px, 4.2vw, 56px); line-height: 1.04; letter-spacing: -.02em; margin: 12px 0 18px; text-wrap: balance; }
.lead { font-size: 20px; line-height: 1.55; color: var(--muted); max-width: 36ch; }

.hero { padding: 64px 0 104px; overflow: hidden; }
.hero .wrap { display: grid; grid-template-columns: 1.05fr .95fr; gap: 56px; align-items: center; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 36px; }
.stage { position: relative; aspect-ratio: 1; display: grid; place-items: center; }
.stage::before { content: ''; position: absolute; inset: 5%; border-radius: 50%; background: var(--primary); }
.stage::after { content: ''; position: absolute; width: 22%; aspect-ratio: 1; right: 2%; top: 6%; border-radius: 50%; background: var(--accent); opacity: .9; }
.stage img { position: absolute; z-index: 1; left: 13%; top: 8%; width: 74%; height: 84%; object-fit: contain; filter: drop-shadow(0 34px 38px rgba(0,0,0,.28)); animation: float 7s ease-in-out infinite; }
.stage img.logo-hero { left: 21%; top: 21%; width: 58%; height: 58%; filter: none; animation: none; }
@keyframes float { 50% { transform: translateY(-12px); } }

.band { background: var(--primary); color: var(--on-primary); overflow: hidden; white-space: nowrap; padding: 20px 0; font-family: var(--head); font-size: clamp(22px, 2.6vw, 32px); font-weight: 700; letter-spacing: -.01em; }
.band .track { display: inline-flex; gap: 56px; padding-left: 56px; animation: slide 36s linear infinite; }
.band .track span::after { content: '✦'; margin-left: 56px; color: var(--accent); }
@keyframes slide { to { transform: translateX(-50%); } }

section { padding: 104px 0; }
.intro { max-width: 640px; }
/* The range: a short last row is centred rather than left hanging (5 products: 3 + 2). */
.grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 22px; margin-top: 44px; }
.grid > .card { flex: 0 0 calc((100% - (var(--cols, 4) - 1) * 22px) / var(--cols, 4)); min-width: 0; }
.card { background: var(--tint); border-radius: var(--radius); padding: 22px 22px 26px; display: flex; flex-direction: column; gap: 4px; transition: transform .3s; }
.card:hover { transform: translateY(-5px); }
/* Absolutely placed: a percentage height on a grid item doesn't resolve, so a tall bottle drew at its
   own height and the box cut it off at the shoulder. */
.card .shot { position: relative; aspect-ratio: 4 / 5; display: grid; place-items: center; margin-bottom: 14px; }
.card .shot > img { position: absolute; left: 6%; top: 4%; width: 88%; height: 92%; object-fit: contain; filter: drop-shadow(0 18px 20px rgba(0,0,0,.2)); }
.card .shot .ph { width: 58%; aspect-ratio: 1; border-radius: 50%; background: var(--primary); display: grid; place-items: center; }
.card .shot .ph img { width: 62%; height: 62%; object-fit: contain; }
.card h3 { font-size: 21px; line-height: 1.2; margin: 0; letter-spacing: -.01em; }
.card p { margin: 0; color: var(--muted); font-size: 14px; }

.story { background: var(--tint); }
.story .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 72px; align-items: start; }
.story blockquote { margin: 18px 0 0; font-family: var(--quote); font-size: clamp(26px, 3vw, 40px); line-height: 1.18; letter-spacing: -.012em; color: var(--ink); }
.story .mission { font-size: 18px; color: var(--muted); margin-top: 8px; }
.values { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 30px; margin-top: 56px; }
.value { border-top: 2px solid var(--pop); padding-top: 18px; }
.value h3 { font-size: 20px; margin: 0 0 8px; }
.value p { margin: 0; color: var(--muted); font-size: 15px; }

.contact .panel { background: var(--deep); color: var(--on-deep); border-radius: 32px; padding: clamp(36px, 6vw, 72px); display: grid; grid-template-columns: 1.1fr .9fr; gap: 48px; align-items: end; }
.contact h2 { color: var(--on-deep); }
.contact .lead { color: color-mix(in srgb, var(--on-deep) 72%, var(--deep)); }
.contact dl { display: grid; grid-template-columns: auto 1fr; gap: 12px 28px; margin: 0; font-size: 16px; }
.contact dt { color: color-mix(in srgb, var(--on-deep) 60%, var(--deep)); }
.contact dd { margin: 0; }
.contact a { text-decoration: none; border-bottom: 1px solid color-mix(in srgb, var(--on-deep) 35%, transparent); }
.contact .btn { background: var(--cta); color: var(--on-cta); border-bottom: 0; }
.contact .btn:hover { box-shadow: 0 14px 28px -14px var(--cta); }

footer.site { padding: 44px 0 56px; font-size: 14px; color: var(--muted); }
footer.site .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 24px; }
footer.site img { height: 30px; width: auto; }

@media (max-width: 880px) {
  .hero .wrap, .story .cols, .contact .panel { grid-template-columns: 1fr; }
  header.site nav { display: none; }
  .hero { padding-top: 32px; }
  section { padding: 76px 0; }
  .stage { max-width: 480px; margin: 0 auto; width: 100%; }
  .grid > .card { flex-basis: calc((100% - 22px) / 2); }
}
@media (max-width: 520px) {
  .grid > .card { flex-basis: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .band .track, .stage img { animation: none; }
  .card, .btn { transition: none; }
}
`;
}

function html(m: SiteModel, url: (p: string) => string, styles: string): string {
  const kit = m.project.brand;
  const copy = brandCopy(kit);
  const book = resolveBook(m.project);
  const name = kit.name.trim() || 'Brand';
  const tagline = kit.tagline.trim();
  const claim = copy.claim.trim() || tagline || name;
  const desc = firstSentence(copy.blurb);
  const hero = m.products.find((p) => m.shots.has(p.id));
  const year = new Date().getFullYear();
  const ct = copy.contact;
  const variants = copy.variants.length ? copy.variants : [name];
  const band = [...variants, ...variants, ...variants, ...variants].map((v) => `<span>${esc(v)}</span>`).join('');
  const named = shownAs(m.products, copy);
  const cards = m.products.map((p) => {
    const shot = m.shots.get(p.id);
    const { title, sub } = named.get(p.id)!;
    const img = shot ? `<img src="${url(shot)}" alt="${esc(title)}" loading="lazy">` : `<div class="ph"><img src="${url('assets/logo-mark-white.svg')}" alt=""></div>`;
    return `      <article class="card"><div class="shot">${img}</div><h3>${esc(title)}</h3><p>${esc(sub)}</p></article>`;
  }).join('\n');
  const values = book.values.slice(0, 4).map((v) => `        <div class="value"><h3>${esc(v.title)}</h3><p>${esc(v.text)}</p></div>`).join('\n');
  const contactRows = [
    ct.email && `<dt>Email</dt><dd><a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a></dd>`,
    ct.phone && `<dt>Phone</dt><dd><a href="tel:${esc(ct.phone.replace(/[^\d+]/g, ''))}">${esc(ct.phone)}</a></dd>`,
    ct.address && `<dt>Visit</dt><dd>${esc(ct.address)}</dd>`,
    copy.web && `<dt>Web</dt><dd>${esc(webShown(copy.web))}</dd>`,
  ].filter(Boolean).join('\n          ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}${tagline ? ` · ${esc(tagline)}` : ''}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${brandColors(kit).primary}">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
${copy.web ? `<meta property="og:url" content="${esc(webHref(copy.web))}">\n` : ''}<meta property="og:image" content="${url('assets/og.png')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${url('assets/favicon.svg')}" type="image/svg+xml">
${styles}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site">
  <div class="wrap">
    <a class="logo" href="#top" aria-label="${esc(name)} home"><img src="${url('assets/logo.svg')}" alt="${esc(name)}"></a>
    <nav aria-label="Main">
      ${m.products.length ? '<a href="#range">Range</a>' : ''}
      <a href="#story">Story</a>
      <a href="#contact">Contact</a>
    </nav>
    <a class="btn small" href="${m.products.length ? '#range' : '#contact'}">${m.products.length ? 'Shop now' : 'Get in touch'}</a>
  </div>
</header>
<main id="main">
  <section class="hero" id="top">
    <div class="wrap">
      <div>
        <div class="eyebrow">${esc(copy.descriptor)}</div>
        <h1>${esc(claim)}</h1>
        <p class="lead">${esc(desc)}</p>
        <div class="actions">
          <a class="btn" href="${m.products.length ? '#range' : '#contact'}">${m.products.length ? `Discover the range` : 'Get in touch'} <span aria-hidden="true">→</span></a>
          <a class="btn ghost" href="#story">Our story</a>
        </div>
      </div>
      <div class="stage">${hero ? `<img src="${url(m.shots.get(hero.id)!)}" alt="${esc(hero.name)}">` : `<img class="logo-hero" src="${url('assets/logo-stacked-white.svg')}" alt="">`}</div>
    </div>
  </section>
  <div class="band" aria-hidden="true"><div class="track">${band}</div></div>
${m.products.length ? `  <section id="range">
    <div class="wrap">
      <div class="intro"><div class="eyebrow">The range</div><h2>${esc(tagline || `Made by ${name}`)}</h2></div>
      <div class="grid" style="--cols: ${m.products.length <= 3 ? 3 : m.products.length === 4 ? 4 : m.products.length <= 6 ? 3 : 4}">
${cards}
      </div>
    </div>
  </section>
` : ''}  <section class="story" id="story">
    <div class="wrap cols">
      <div><div class="eyebrow">Our story</div><blockquote>${esc(copy.blurb)}</blockquote></div>
      <div><h2>Why we do it</h2><p class="mission">${esc(book.mission)}</p></div>
    </div>
    <div class="wrap">
      <div class="values">
${values}
      </div>
    </div>
  </section>
  <section class="contact" id="contact">
    <div class="wrap">
      <div class="panel">
        <div><div class="eyebrow" style="color: var(--accent)">Say hello</div><h2>${esc(ct.name ? `Talk to ${ct.name.split(' ')[0]}` : `Talk to ${name}`)}</h2><p class="lead">${esc(ct.title ? `${ct.title} at ${name.replace(/\.+$/, '')}. ` : '')}Questions, wholesale, collaborations: we read everything.</p>${ct.email ? `<div class="actions"><a class="btn" href="mailto:${esc(ct.email)}">Write to us</a></div>` : ''}</div>
        <dl>
          ${contactRows}
        </dl>
      </div>
    </div>
  </section>
</main>
<footer class="site">
  <div class="wrap">
    <img src="${url('assets/logo.svg')}" alt="${esc(name)}">
    <span>${tagline ? `${esc(tagline)} · ` : ''}© ${year} ${esc(name)}</span>
  </div>
</footer>
</body>
</html>
`;
}

/* -------------------------------------------------------------------------- */
/* Build                                                                       */
/* -------------------------------------------------------------------------- */

interface Built { model: SiteModel; assets: SiteFile[]; notes: string[]; mail: { logo: NewsletterInput['logo']; products: { name: string; kind: string; path: string | null; w?: number; h?: number }[] } }

async function build(project: Project, o: WebsiteOptions): Promise<Built> {
  const kit = project.brand;
  o.onProgress?.(0.02, 'Typefaces');
  // The accent face sets the labels only; one that can't (blackletter, script) isn't shipped.
  const { files: fonts, licences, uploaded } = await fontFiles([kit.fonts.headline, kit.fonts.body, ...(capsLabels(kit.fonts.accent) ? [kit.fonts.accent] : [])]);
  aborted(o.signal);
  o.onProgress?.(0.06, 'Logos');
  const assets: SiteFile[] = [
    { path: 'assets/logo.svg', data: await svgLogo(project, 'lockup', 'full-colour') },
    { path: 'assets/logo-white.svg', data: await svgLogo(project, 'lockup', 'white') },
    { path: 'assets/logo-stacked-white.svg', data: await svgLogo(project, 'stacked', 'white') },
    { path: 'assets/logo-mark-white.svg', data: await svgLogo(project, 'mark', 'white') },
    { path: 'assets/favicon.svg', data: await svgLogo(project, 'mark', 'full-colour') },
  ];
  // The link preview: the logo reversed on the primary colour.
  const v = logoVariantsOf(project)[0];
  const og = logoArtCanvas(logoArt(project, v.id, v.w, v.h, 'on-primary'), { w: 1200, h: 630, inset: 0.24 });
  assets.push({ path: 'assets/og.png', data: await canvasPng(og) });
  const products = siteProducts(project);
  const shots = new Map<string, string>();
  const sizes = new Map<string, { w: number; h: number }>();
  if (o.shots !== false && products.length) {
    const blobs = await productShots(project, products, o);
    for (const p of products) {
      const b = blobs.get(p.id);
      if (!b) continue;
      const path = `assets/products/${safeName(p.name)}.png`;
      assets.push({ path, data: b });
      shots.set(p.id, path);
      try { const bm = await createImageBitmap(b); sizes.set(p.id, { w: bm.width, h: bm.height }); bm.close(); } catch { /* the email falls back to a square */ }
    }
  }
  // The newsletter's logo: a PNG (mail apps don't show SVG), about 40 px tall, drawn at 2×.
  const lv = logoVariantsOf(project)[0];
  const lart = logoArt(project, lv.id, lv.w, lv.h, 'full-colour');
  const lr = lart.box.w / Math.max(1e-6, lart.box.h);
  let lh = 40, lw = Math.round(lh * lr);
  if (lw > 220) { lw = 220; lh = Math.max(16, Math.round(lw / lr)); }
  assets.push({ path: 'email/logo.png', data: await canvasPng(logoArtCanvas(lart, { long: Math.max(lw, lh) * 2 })) });
  const named = shownAs(products, brandCopy(project.brand));
  const mail = { logo: { src: 'email/logo.png', w: lw, h: lh }, products: products.map((p) => ({ name: named.get(p.id)!.title, kind: named.get(p.id)!.sub, path: shots.get(p.id) ?? null, ...sizes.get(p.id) })) };
  for (const f of fonts) assets.push({ path: f.path, data: new Blob([f.bytes as BlobPart], { type: `font/${f.format === 'opentype' ? 'otf' : 'ttf'}` }) });
  assets.push(...licences);
  const notes = uploaded.length ? [`Your own typefaces (${uploaded.join(', ')}) are included as files: check that their licences allow use on a website.`] : [];
  return { model: { project, fonts, shots, products, uploadedFonts: uploaded }, assets, notes, mail };
}

function readme(project: Project, notes: string[]): string {
  const name = project.brand.name || 'Brand';
  return [
    `${name} website`,
    '='.repeat(name.length + 8),
    '',
    'A one-page website for the brand: plain HTML and CSS, no build step.',
    '',
    'Preview: open index.html in a browser.',
    'Publish: upload this whole folder to any static host (Netlify Drop, Cloudflare Pages, GitHub Pages,',
    'or your web space) and point your domain at it.',
    '',
    'index.html   the page; edit the words directly',
    'styles.css   colours, type and layout (brand colours are custom properties at the top)',
    'assets/      logo SVGs, favicon, link-preview image, product shots',
    'fonts/       the brand typefaces and their licences',
    'email/       newsletter.html, an email template (600 px, tables and inline styles), and its PNG logo.',
    '             Host the images (or upload them to your email platform) and use their full URLs before',
    '             sending, and swap the unsubscribe link for your platform\'s tag.',
    '',
    'Set og:image to the full address of assets/og.png once the site is live (some platforms need an absolute URL).',
    ...(notes.length ? ['', ...notes] : []),
    '',
  ].join('\n');
}

/** The website as files (for the package, under a folder of the caller's choosing). */
export async function buildWebsite(project: Project, o: WebsiteOptions = {}): Promise<{ files: SiteFile[]; notes: string[] }> {
  const b = await build(project, o);
  aborted(o.signal);
  o.onProgress?.(0.95, 'Page');
  const rel = (p: string) => p;
  const files: SiteFile[] = [
    { path: 'index.html', data: html(b.model, rel, '<link rel="stylesheet" href="styles.css">') },
    { path: 'styles.css', data: css(b.model, (p) => p) },
    // The newsletter sits in email/, so its images are one folder up (or next to it).
    { path: 'email/newsletter.html', data: newsletterHtml(project, { logo: { ...b.mail.logo, src: 'logo.png' }, products: b.mail.products.map((p) => ({ ...p, src: p.path ? `../${p.path}` : null })) }) },
    ...b.assets,
    { path: 'README.txt', data: readme(project, b.notes) },
  ];
  o.onProgress?.(1, 'Done');
  return { files, notes: b.notes };
}

/** A live preview: the page with its assets as blob URLs (revoke when done). */
export async function previewWebsite(project: Project, o: WebsiteOptions = {}): Promise<{ html: string; url: string; emailUrl: string; revoke: () => void }> {
  const b = await build(project, o);
  const urls = new Map<string, string>();
  for (const a of b.assets) {
    const blob = typeof a.data === 'string' ? new Blob([a.data], { type: a.path.endsWith('.svg') ? 'image/svg+xml' : 'text/plain' }) : a.data;
    urls.set(a.path, URL.createObjectURL(blob));
  }
  const url = (p: string) => urls.get(p) ?? p;
  const page = html(b.model, url, `<style>\n${css(b.model, url)}</style>`);
  const pageUrl = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
  const mail = newsletterHtml(project, { logo: { ...b.mail.logo, src: url(b.mail.logo.src) }, products: b.mail.products.map((p) => ({ ...p, src: p.path ? url(p.path) : null })) });
  const emailUrl = URL.createObjectURL(new Blob([mail], { type: 'text/html' }));
  return { html: page, url: pageUrl, emailUrl, revoke: () => { for (const u of urls.values()) URL.revokeObjectURL(u); URL.revokeObjectURL(pageUrl); URL.revokeObjectURL(emailUrl); } };
}
