/**
 * The brand guidelines as a website: the brand book's chapters as one page to host for a team or
 * agency (story, voice, audience, logo, colour, type, icons, illustration, photography, pattern,
 * motion and sound, applications), with every file it talks about to download beside it: the
 * logo in every colourway, swatch and code files, the fonts, icons, illustrations, pattern tiles,
 * the logo animation, the sonic logo and the brand book PDF. Colour values copy with a click.
 *
 * Plain HTML, CSS and a few lines of script (contents, copy buttons): any static host serves it.
 * Built two ways like the website: as files (relative paths), or as a preview with blob URLs.
 */
import type { LogoVariant, Product, Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { brandColors } from '../engine/generators/logo';
import { capsLabels, getFamily } from '../engine/fonts';
import { luminance, mix, parseColor } from '../lib/color';
import { getTemplate, dielineOf } from '../products';
import { resolveBook } from '../render/book/settings';
import { tempoOf } from '../render/book/motion';
import { applicationProducts, heroSurface, socialProducts, weightsOf } from '../render/book/system';
import { positioningStatement, strategyOf } from '../engine/strategy';
import { photoDirection } from '../engine/photo';
import { illustrationDirection, MOTIF_NAMES } from '../engine/illustration';
import { brandIconSet, iconStyle, iconSvg, ICON_LOOKS } from '../engine/icons';
import { canvasPng, logoArt, logoVariantsOf, writeLogoPack, LOGO_COLOURWAYS, type LogoColourway } from './logoPack';
import { paletteAse, paletteColors, paletteCss, paletteCsv, paletteGpl, paletteScss, paletteTailwind, paletteTokens } from './palette';
import { fontFiles, stack, type FontFile } from './website';
import { SCENES, writeIllustrationPack } from './illustrationPack';
import { safeName } from '../ui/projectIO';

export interface GuidelinesOptions {
  /** Put the brand book PDF in the downloads (a few seconds). Default true. */
  pdf?: boolean;
  /** Render the logo animation (a few seconds). Default true where the browser can encode video. */
  motion?: boolean;
  /** 3D shots for the applications, by product id (default: the brand book's, where rendered). */
  mockups?: Record<string, HTMLCanvasElement | string>;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
}

export interface GuidelinesFile { path: string; data: Blob | Uint8Array | string }

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');
const aborted = (s?: AbortSignal) => { if (s?.aborted) throw new DOMException('Cancelled', 'AbortError'); };
const breathe = () => new Promise((r) => setTimeout(r, 0));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const onColour = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#16151a') ? '#ffffff' : '#16151a');
const hex6 = (hex: string) => { const { r, g, b } = parseColor(hex); return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; };

/** The logo's uses, as the brand book gives them. */
const VARIANT_USE: Record<LogoVariant, string> = {
  lockup: 'The default, wherever there is width.',
  stacked: 'Square and tall formats: packs, posters, social.',
  wordmark: 'When the mark already appears nearby.',
  mark: 'App icons, favicons, stickers, tight spaces.',
  badge: 'Seals, closures, merchandise and stamps.',
  monogram: 'Avatars, embossing, foil and details.',
};

/** Suggested share of each colour in a layout, by role (as in the brand book). */
const SHARE: Record<string, number> = { background: 48, primary: 26, secondary: 12, accent: 8, neutral: 6 };
const ROLE_LABEL: Record<string, string> = { primary: 'Primary', secondary: 'Secondary', accent: 'Accent', neutral: 'Neutral', background: 'Background' };

/* -------------------------------------------------------------------------- */
/* Model                                                                       */
/* -------------------------------------------------------------------------- */

interface Pic { path: string; name: string; label: string; flat: boolean }

interface Model {
  project: Project;
  brand: string;
  fonts: FontFile[];
  /** Files under downloads/, by what they are. */
  logo: { variant: LogoVariant; label: string; file: string }[];
  icons: boolean;
  illustration: { scenes: { path: string; label: string }[]; motifs: { path: string; label: string }[] };
  pattern: { name: string; svg: string; png: string }[];
  applications: Pic[];
  social: Pic[];
  video: string | null;
  sonic: string | null;
  pdf: string | null;
  fontLinks: { family: string; path: string; label: string }[];
  /** The sonic logo in words ("Marimba in D, …: D4 F♯4 B4 F♯5."). */
  sonicText?: string;
  /** Notes for the README and the person exporting. */
  notes: string[];
}

const LOGO_DIR = 'downloads/logo';
const logoFile = (m: Model, file: string, cw: LogoColourway, kind: 'svg' | 'png' = 'svg', px = 1000) =>
  kind === 'svg' ? `${LOGO_DIR}/SVG/${m.brand}-${file}-${cw}.svg` : `${LOGO_DIR}/PNG/${m.brand}-${file}-${cw}-${px}px.png`;

/* -------------------------------------------------------------------------- */
/* Styles                                                                      */
/* -------------------------------------------------------------------------- */

function css(m: Model, url: (p: string) => string): string {
  const kit = m.project.brand;
  const c = brandColors(kit);
  const paper = luminance(c.background) >= 0.72 ? c.background : '#fbfaf7';
  const ink = luminance(c.neutral) < 0.06 && contrast(c.neutral, paper) >= 10 ? c.neutral : '#17161b';
  const hi = [c.primary, c.accent, c.secondary].find((x) => contrast(x, paper) >= 3) ?? ink;
  const deep = luminance(c.neutral) < 0.06 ? c.neutral : '#151418';
  const headWeight = Math.max(500, Math.min(700, kit.logo.weight || 600));
  const faces = m.fonts.map((f) => `@font-face { font-family: '${f.family.replace(/'/g, '')}'; src: url('${url(f.path)}') format('${f.format}'); font-weight: ${f.weight}; font-style: ${f.italic ? 'italic' : 'normal'}; font-display: swap; }`).join('\n');
  return `${faces}
:root {
  --paper: ${paper}; --ink: ${ink}; --hi: ${hi};
  --muted: ${mix(ink, paper, 0.42)}; --faint: ${mix(ink, paper, 0.86)}; --tile: ${mix(ink, paper, 0.955)};
  --primary: ${c.primary}; --on-primary: ${onColour(c.primary)};
  --secondary: ${c.secondary}; --accent: ${c.accent};
  --deep: ${deep}; --on-deep: ${onColour(deep)};
  --head: ${stack(kit.fonts.headline)}; --body: ${stack(kit.fonts.body)}; --accent-font: ${stack(capsLabels(kit.fonts.accent) ? kit.fonts.accent : kit.fonts.body)};
  --quote: ${/capitals/i.test(getFamily(kit.fonts.headline).classification ?? '') ? 'var(--body)' : 'var(--head)'};
  --head-weight: ${headWeight};
  --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  --side: 268px; --r: 18px;
}
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 24px; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.6 var(--body); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
img, video, svg { max-width: 100%; display: block; }
a { color: inherit; }
h1, h2, h3, h4 { font-family: var(--head); font-weight: var(--head-weight); line-height: 1.08; letter-spacing: -.015em; margin: 0; }
p { margin: 0; }
.skip { position: absolute; left: -999px; } .skip:focus { left: 12px; top: 12px; z-index: 30; background: var(--paper); padding: 8px 12px; border-radius: 8px; }

/* Contents */
.side { position: fixed; inset: 0 auto 0 0; width: var(--side); display: flex; flex-direction: column; border-right: 1px solid var(--faint); background: var(--paper); z-index: 20; }
.side .brand { display: flex; align-items: center; gap: 12px; padding: 26px 26px 20px; text-decoration: none; }
.side .brand img { height: 34px; width: auto; max-width: 170px; object-fit: contain; object-position: left; }
.side .kicker { padding: 0 26px 14px; font: 600 11px/1.3 var(--accent-font); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
.side nav { flex: 1; overflow-y: auto; padding: 4px 14px 20px; }
.side nav a { display: flex; gap: 12px; align-items: baseline; padding: 7px 12px; border-radius: 9px; text-decoration: none; font-size: 14px; color: var(--muted); transition: background .15s, color .15s; }
.side nav a span { font: 500 11px/1 var(--mono); color: color-mix(in srgb, var(--muted) 70%, var(--paper)); width: 18px; }
.side nav a:hover { color: var(--ink); background: var(--tile); }
.side nav a[aria-current] { color: var(--ink); background: var(--tile); font-weight: 600; }
.side nav a[aria-current] span { color: var(--hi); }
.side .foot { padding: 16px 26px 24px; border-top: 1px solid var(--faint); display: grid; gap: 8px; }
.side .menu { display: none; }
main { margin-left: var(--side); }

/* Buttons and small parts */
.btn { display: inline-flex; align-items: center; gap: 8px; padding: 11px 18px; border-radius: 999px; background: var(--ink); color: var(--paper); font: 600 14px/1 var(--body); text-decoration: none; border: 0; cursor: pointer; transition: transform .15s, box-shadow .15s; }
.btn:hover { transform: translateY(-1px); box-shadow: 0 10px 22px -12px var(--ink); }
.btn.light { background: var(--on-primary); color: var(--primary); }
.btn.ghost { background: transparent; color: inherit; box-shadow: inset 0 0 0 1.5px currentColor; opacity: .9; }
.btn.small { padding: 8px 13px; font-size: 13px; }
.dl { display: inline-flex; align-items: center; gap: 6px; font: 500 12px/1 var(--mono); padding: 6px 9px; border-radius: 7px; background: var(--tile); color: var(--ink); text-decoration: none; border: 1px solid var(--faint); }
.dl:hover { border-color: var(--muted); }
.dl::before { content: '↓'; font-family: var(--body); color: var(--hi); }
.dls { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { display: inline-block; padding: 6px 13px; border-radius: 999px; background: var(--tile); font-size: 14px; }
.verdict { display: inline-flex; width: 22px; height: 22px; border-radius: 50%; align-items: center; justify-content: center; font: 700 12px/1 var(--body); color: #fff; flex: none; }
.verdict.do { background: #1f9d55; } .verdict.dont { background: #d63a2f; }

/* Hero */
.hero { min-height: 92vh; background: var(--primary); color: var(--on-primary); display: grid; grid-template-rows: 1fr auto; padding: clamp(28px, 5vw, 64px); position: relative; overflow: hidden; }
.hero .mark { align-self: center; justify-self: center; width: min(560px, 72%); }
.hero .mark img { width: 100%; height: auto; }
.hero .meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 24px; }
.hero h1 { font-size: clamp(40px, 6vw, 84px); letter-spacing: -.03em; }
.hero p { opacity: .82; margin-top: 8px; font-size: 17px; }
.hero .actions { display: flex; flex-wrap: wrap; gap: 10px; }

/* Chapters */
.chapter { padding: clamp(64px, 9vw, 120px) clamp(24px, 6vw, 88px); border-bottom: 1px solid var(--faint); }
.chapter > header { max-width: 760px; margin-bottom: 48px; }
.eyebrow { font: 600 12px/1 var(--accent-font); letter-spacing: .16em; text-transform: uppercase; color: var(--hi); display: flex; gap: 10px; }
.eyebrow b { font-family: var(--mono); font-weight: 500; letter-spacing: 0; }
.chapter h2 { font-size: clamp(36px, 4.4vw, 60px); margin: 16px 0 18px; text-wrap: balance; }
.lead { font-size: 19px; line-height: 1.55; color: var(--muted); max-width: 62ch; }
.chapter h3 { font-size: 22px; margin: 56px 0 18px; }
.chapter h3:first-child { margin-top: 0; }
.cols { display: grid; gap: 22px; }
.c1 { grid-template-columns: 1fr; } .c2 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .c3 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .c4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.card { background: var(--tile); border-radius: var(--r); padding: 24px; }
.card h4 { font-size: 18px; margin-bottom: 8px; }
.card p { color: var(--muted); font-size: 15px; }
.rule { border-top: 2px solid var(--hi); padding-top: 16px; }
.rule h4 { font-size: 19px; margin-bottom: 6px; }
.rule p { color: var(--muted); font-size: 15px; }
.quote { font-family: var(--quote); font-size: clamp(24px, 2.6vw, 34px); line-height: 1.25; letter-spacing: -.01em; max-width: 30ch; }
ul.list { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
ul.list li { display: flex; gap: 12px; align-items: flex-start; font-size: 15.5px; }
.note { font-size: 13px; color: var(--muted); margin-top: 14px; }

/* Logo */
.ground { border-radius: var(--r); display: grid; place-items: center; aspect-ratio: 16 / 10; padding: 12%; }
.ground img { max-height: 100%; width: auto; object-fit: contain; }
.ground.light { background: var(--tile); } .ground.brand { background: var(--primary); } .ground.dark { background: var(--deep); }
figure { margin: 0; }
figcaption { margin-top: 12px; font-size: 14px; color: var(--muted); }
figcaption b { color: var(--ink); font-weight: 600; display: block; margin-bottom: 2px; }
.scroll-x { overflow-x: auto; -webkit-overflow-scrolling: touch; }
table.files { width: 100%; min-width: 620px; border-collapse: collapse; font-size: 14px; margin-top: 8px; }
table.files th, table.files td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--faint); vertical-align: middle; }
table.files th { font: 600 11px/1 var(--accent-font); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.space { position: relative; background: var(--tile); border-radius: var(--r); padding: 6%; }
.space .zone { position: relative; outline: 1.5px dashed var(--hi); background: color-mix(in srgb, var(--hi) 7%, transparent); }
.space .zone img { position: absolute; }
.space .x { position: absolute; display: grid; place-items: center; font: italic 600 clamp(12px, 1.6vw, 20px)/1 var(--head); color: var(--hi); background: color-mix(in srgb, var(--hi) 13%, transparent); }
.mins { display: grid; gap: 14px; }
.mins .row { display: grid; grid-template-columns: 150px 1fr auto; gap: 18px; align-items: center; background: var(--tile); border-radius: 14px; padding: 18px 20px; }
.mins img { height: auto; }
.mins .v { font: 500 13px/1.6 var(--mono); color: var(--muted); text-align: right; }
.misuse .ground { position: relative; overflow: hidden; }
.misuse .ground .verdict { position: absolute; left: 14px; top: 14px; }
.misuse .busy { background: radial-gradient(circle at 20% 30%, var(--accent) 0 9%, transparent 9.5%), radial-gradient(circle at 75% 65%, var(--secondary) 0 12%, transparent 12.5%), radial-gradient(circle at 60% 20%, var(--primary) 0 6%, transparent 6.5%), repeating-linear-gradient(35deg, color-mix(in srgb, var(--secondary) 60%, white) 0 14px, color-mix(in srgb, var(--accent) 45%, white) 14px 28px); }

/* Colour */
.swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 18px; }
.swatch { border-radius: var(--r); overflow: hidden; background: var(--tile); display: flex; flex-direction: column; }
.swatch .chip-big { aspect-ratio: 5 / 3; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 9%, transparent); border-radius: var(--r) var(--r) 0 0; }
.swatch .chip-big b { font: var(--head-weight) 21px/1.1 var(--head); }
.swatch .chip-big small { font: 600 11px/1 var(--accent-font); letter-spacing: .14em; text-transform: uppercase; opacity: .85; }
.swatch .vals { padding: 8px; display: grid; }
.copy { all: unset; position: relative; cursor: pointer; display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 8px; align-items: center; padding: 7px 10px; border-radius: 8px; font: 13px/1.3 var(--mono); }
.copy span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.copy:hover, .copy:focus-visible { background: var(--paper); }
.copy i { font-style: normal; color: var(--muted); font-family: var(--body); font-size: 12px; }
.copy::after { content: 'Copy'; position: absolute; right: 8px; top: 50%; transform: translateY(-50%); padding: 3px 6px; border-radius: 5px; background: var(--paper); font: 600 11px/1 var(--body); color: var(--muted); opacity: 0; transition: opacity .15s; }
.copy:hover::after, .copy:focus-visible::after { opacity: 1; }
.copy.copied::after { content: 'Copied'; color: var(--hi); opacity: 1; }
.share { display: flex; height: 92px; border-radius: var(--r); overflow: hidden; border: 1px solid var(--faint); }
.share div { display: flex; align-items: flex-end; padding: 12px; font: 600 13px/1.2 var(--body); min-width: 0; white-space: nowrap; overflow: hidden; }
.pairs { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; }
.pair { border-radius: 14px; padding: 18px; min-height: 128px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ink) 8%, transparent); }
.pair .aa { font: var(--head-weight) 34px/1 var(--head); }
.pair small { font: 500 12px/1.4 var(--mono); display: block; opacity: .9; }

/* Type */
.face { border-top: 1px solid var(--faint); padding-top: 22px; }
.face .aa { font-size: clamp(80px, 9vw, 132px); line-height: .9; letter-spacing: -.03em; margin: 10px 0 18px; }
.face .name { font-size: 22px; }
.face .glyphs { font-size: 18px; line-height: 1.5; margin: 16px 0; word-break: break-all; }
.scale .row { display: grid; grid-template-columns: 170px 1fr; gap: 24px; align-items: baseline; padding: 20px 0; border-top: 1px solid var(--faint); }
.scale .row .spec { font: 13px/1.6 var(--mono); color: var(--muted); }
.scale .row .spec b { display: block; font: 600 14px/1.4 var(--body); color: var(--ink); }
.scale .row .sample { overflow-wrap: anywhere; }

/* Icons, illustration, pattern, pictures */
.icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 12px; }
.icon { background: var(--tile); border-radius: 14px; padding: 20px 10px 12px; display: grid; justify-items: center; gap: 12px; text-decoration: none; font-size: 12.5px; color: var(--muted); text-align: center; }
.icon svg { width: 44px; height: 44px; }
.icon:hover { color: var(--ink); }
.illus img { border-radius: var(--r); width: 100%; height: auto; background: var(--tile); }
.motifs { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }
.motifs figure { background: var(--tile); border-radius: 14px; padding: 14px; }
.motifs img { width: 100%; height: auto; }
.motifs figcaption { font-size: 12.5px; text-align: center; margin-top: 6px; }
.grade { display: flex; gap: 8px; margin-top: 14px; }
.grade span { flex: 1; height: 54px; border-radius: 10px; display: flex; align-items: flex-end; padding: 8px; font: 600 11px/1 var(--body); }
.tile-pattern { aspect-ratio: 16 / 9; border-radius: var(--r); background-size: 180px; }
.pics { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 18px; }
.pics figure { background: var(--tile); border-radius: var(--r); padding: 18px; display: flex; flex-direction: column; }
.pics .frame { aspect-ratio: 1; position: relative; }
.pics .frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 18px 18px rgba(0,0,0,.16)); }
.pics.flat .frame img { filter: drop-shadow(0 8px 14px rgba(0,0,0,.14)); }
.posts { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 18px; align-items: start; }
.posts img { border-radius: 12px; width: 100%; height: auto; box-shadow: 0 10px 30px -18px rgba(0,0,0,.5); }
video, audio { width: 100%; border-radius: var(--r); background: var(--deep); }
audio { background: transparent; }

/* Downloads */
.downloads { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 18px; }
.downloads .card h4 { display: flex; justify-content: space-between; gap: 10px; }
.downloads .card .dls { margin-top: 14px; }
footer.site { padding: 48px clamp(24px, 6vw, 88px) 64px; display: flex; flex-wrap: wrap; gap: 24px; justify-content: space-between; align-items: center; color: var(--muted); font-size: 14px; }
footer.site img { height: 28px; width: auto; }

@media (max-width: 1100px) { .c4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .c3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 900px) {
  :root { --side: 0px; }
  .side { position: sticky; top: 0; width: auto; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center; border-right: 0; border-bottom: 1px solid var(--faint); background: color-mix(in srgb, var(--paper) 92%, transparent); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
  .side .brand { padding: 14px 20px; } .side .brand img { height: 28px; }
  .side .kicker, .side .foot { display: none; }
  .side .menu { display: inline-flex; margin-left: auto; margin-right: 16px; }
  .side nav { display: none; flex-basis: 100%; max-height: 70vh; padding: 0 12px 14px; }
  .side.open nav { display: block; }
  .c2, .c3, .c4 { grid-template-columns: 1fr; }
  .mins .row { grid-template-columns: 1fr; } .mins .v { text-align: left; }
  .scale .row { grid-template-columns: 1fr; gap: 8px; }
  .hero { min-height: 74vh; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } .btn { transition: none; } }
@media print {
  .side, .menu, .dls, .dl, .actions, video, audio { display: none !important; }
  main { margin: 0; }
  .chapter { break-before: page; border: 0; }
  .hero { min-height: 100vh; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .swatch, .pair, .ground, .share, .grade span { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;
}

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

const SCRIPT = `<script>
(function () {
  var side = document.querySelector('.side');
  var menu = document.querySelector('.menu');
  if (menu) menu.addEventListener('click', function () { var o = side.classList.toggle('open'); menu.setAttribute('aria-expanded', o ? 'true' : 'false'); });
  document.querySelectorAll('.side nav a').forEach(function (a) { a.addEventListener('click', function () { side.classList.remove('open'); }); });
  function copied(el) { el.classList.add('copied'); setTimeout(function () { el.classList.remove('copied'); }, 1300); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copy]');
    if (!b) return;
    var text = b.getAttribute('data-copy');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { copied(b); }, function () { fallback(text, b); });
    else fallback(text, b);
  });
  function fallback(text, b) {
    var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); copied(b); } catch (e) {}
    document.body.removeChild(t);
  }
  var links = {};
  document.querySelectorAll('.side nav a').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        Object.keys(links).forEach(function (k) { links[k].removeAttribute('aria-current'); });
        var a = links[en.target.id]; if (a) a.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('section[id]').forEach(function (s) { io.observe(s); });
  }
})();
</script>`;

interface Chapter { id: string; title: string; body: string }

function html(m: Model, url: (p: string) => string, styles: string): string {
  const p = m.project;
  const kit = p.brand;
  const name = kit.name.trim() || 'Brand';
  const copy = brandCopy(kit);
  const book = resolveBook(p);
  const c = brandColors(kit);
  const paper = luminance(c.background) >= 0.72 ? c.background : '#fbfaf7';
  const year = new Date().getFullYear();
  const dl = (path: string, label: string, download = true) => `<a class="dl" href="${url(path)}"${download ? ` download="${esc(path.split('/').pop()!)}"` : ''}>${esc(label)}</a>`;
  const lockup = m.logo[0];
  const chapters: Chapter[] = [];
  const add = (id: string, title: string, body: string) => chapters.push({ id, title, body });
  const head = (no: number, eyebrow: string, title: string, lead?: string) =>
    `<header><div class="eyebrow"><b>${String(no).padStart(2, '0')}</b> ${esc(eyebrow)}</div><h2>${esc(title)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</header>`;
  let no = 0;

  // Story
  no++;
  add('story', 'Story', `${head(no, 'Brand story', copy.claim.trim() || kit.tagline.trim() || name, copy.blurb)}
  <div class="cols c2">
    <div class="card"><div class="eyebrow">Mission</div><p class="quote" style="margin-top:14px">${esc(book.mission)}</p></div>
    <div class="card"><div class="eyebrow">Vision</div><p class="quote" style="margin-top:14px">${esc(book.vision)}</p></div>
  </div>
  <h3>What we stand for</h3>
  <div class="cols c4">${book.values.map((v) => `<div class="rule"><h4>${esc(v.title)}</h4><p>${esc(v.text)}</p></div>`).join('')}</div>`);

  // Voice
  no++;
  add('voice', 'Voice', `${head(no, 'Voice and tone', `How ${name} sounds`, `Every word ${name} writes, from a pack to a post, sounds like one person: ${book.tone.map((t) => t.toLowerCase()).join(', ')}.`)}
  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:36px">${book.tone.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
  <div class="cols c2">
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict do">✓</span> We do</h4><ul class="list" style="margin-top:14px">${book.voiceDo.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict dont">✕</span> We don’t</h4><ul class="list" style="margin-top:14px">${book.voiceDont.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  </div>
  <h3>In our words</h3>
  <div class="cols c3">
    <div class="rule"><h4>Claim</h4><p>${esc(copy.claim || kit.tagline)}</p></div>
    <div class="rule"><h4>What it is</h4><p>${esc(copy.descriptor)}</p></div>
    <div class="rule"><h4>Tagline</h4><p>${esc(kit.tagline || copy.claim)}</p></div>
  </div>`);

  // Audience
  const strat = strategyOf(p);
  no++;
  add('audience', 'Audience', `${head(no, 'Who it is for', 'Positioning', positioningStatement(p, strat))}
  <div class="cols ${strat.personas.length >= 4 ? 'c4' : strat.personas.length === 3 ? 'c3' : 'c2'}">${strat.personas.slice(0, 4).map((x) => `<div class="card"><h4>${esc(x.name)}${x.age ? `, ${esc(x.age)}` : ''}</h4><p>${esc(x.role)}</p><p class="quote" style="font-size:19px;margin:16px 0;color:var(--ink)">“${esc(x.quote.replace(/^[“"]|[”"]$/g, ''))}”</p><p><b style="color:var(--ink)">Needs</b> ${esc(x.needs)}</p><p style="margin-top:8px"><b style="color:var(--ink)">Meets us</b> ${esc(x.where)}</p></div>`).join('')}</div>`);

  // Logo
  no++;
  const variants = m.logo;
  const mark = variants.find((v) => v.variant === 'mark');
  const v0 = logoVariantsOf(p)[0];
  const art = logoArt(p, v0.id, v0.w, v0.h, 'full-colour');
  const ar = art.box.w / Math.max(1e-6, art.box.h);
  const uploaded = !!(kit.logo.assetId && p.assets[kit.logo.assetId]);
  // Clear space x, in logo heights: the mark's height (the lockup's) when there is a mark, else
  // about a third of the logo's shorter side.
  const xRel = uploaded || kit.logo.mark === 'none' ? 0.3 * Math.min(ar, 1) : 1;
  const ow = ar + 2 * xRel, oh = 1 + 2 * xRel;
  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
  const xs = [
    [0, xRel, xRel, xRel], [xRel + ar, xRel, xRel, xRel], [xRel, 0, xRel, xRel], [xRel, xRel + 1, xRel, xRel],
  ].map(([x, y, w, h]) => `<span class="x" style="left:${pct(x, ow)};top:${pct(y, oh)};width:${pct(w, ow)};height:${pct(h, oh)}">x</span>`).join('');
  const minRows = [
    { v: 'lockup', label: 'Primary lockup', mm: 25, px: 120 },
    { v: 'stacked', label: 'Stacked', mm: 16, px: 80 },
    { v: 'mark', label: 'Mark', mm: 8, px: 24 },
  ].filter((r) => variants.some((v) => v.variant === r.v));
  const misuse: [string, string, string, string][] = [
    ['Don’t stretch or squash it', 'Scale the logo in proportion, always.', 'transform:scale(1.3,.66)', 'full-colour'],
    ['Don’t recolour it', 'Only the palette colours, as on this page.', 'filter:hue-rotate(150deg) saturate(1.6)', 'full-colour'],
    ['Don’t rotate it', 'The logo always sits level.', 'transform:rotate(-15deg)', 'full-colour'],
    ['Don’t add effects', 'No shadows, glows, bevels or gradients.', 'filter:drop-shadow(5px 7px 4px rgba(0,0,0,.45)) drop-shadow(-1px -1px 0 rgba(255,255,255,.8))', 'full-colour'],
    ['Don’t place it on busy grounds', 'Use a calm area of colour or picture.', '', 'full-colour'],
    ['Don’t outline it', 'The logo is solid, never a keyline.', `filter:drop-shadow(1.2px 0 0 ${c.primary}) drop-shadow(-1.2px 0 0 ${c.primary}) drop-shadow(0 1.2px 0 ${c.primary}) drop-shadow(0 -1.2px 0 ${c.primary})`, 'white'],
  ];
  add('logo', 'Logo', `${head(no, 'Logo', 'The logo', `The ${name} logo is the brand’s signature. Use the artwork supplied here, never redrawn or retyped, and give it room.`)}
  <div class="cols c3">
    <figure><div class="ground light"><img src="${url(logoFile(m, lockup.file, 'full-colour'))}" alt="${esc(name)} logo in full colour"></div><figcaption><b>Full colour</b>On ${esc(hex6(paper).toUpperCase())} and other light grounds.</figcaption></figure>
    <figure><div class="ground brand"><img src="${url(logoFile(m, lockup.file, 'on-primary'))}" alt="${esc(name)} logo on the primary colour"></div><figcaption><b>Reversed</b>Out of the primary colour, ${esc(c.primary.toUpperCase())}.</figcaption></figure>
    <figure><div class="ground dark"><img src="${url(logoFile(m, lockup.file, 'white'))}" alt="${esc(name)} logo in white"></div><figcaption><b>White</b>On dark grounds and photographs.</figcaption></figure>
  </div>
  ${variants.length > 1 ? `<h3>Variations</h3>
  <div class="cols c3">${variants.map((v) => `<figure><div class="ground light" style="aspect-ratio:4/3"><img src="${url(logoFile(m, v.file, 'full-colour'))}" alt="${esc(v.label)}"></div><figcaption><b>${esc(v.label)}</b>${esc(VARIANT_USE[v.variant])}</figcaption></figure>`).join('')}</div>` : ''}
  <h3>Clear space</h3>
  <div class="cols c2" style="align-items:center">
    <div class="space"><div class="zone" style="aspect-ratio:${ow.toFixed(4)} / ${oh.toFixed(4)}"><img src="${url(logoFile(m, lockup.file, 'full-colour'))}" alt="" style="left:${pct(xRel, ow)};top:${pct(xRel, oh)};width:${pct(ar, ow)};height:${pct(1, oh)}">${xs}</div></div>
    <div><p class="lead">${uploaded || kit.logo.mark === 'none' ? 'x is about a third of the logo’s height.' : 'x is the height of the mark.'} Keep at least x clear on every side: no type, picture or edge comes closer. More room is always better.</p></div>
  </div>
  ${minRows.length ? `<h3>Minimum size</h3>
  <div class="mins">${minRows.map((r) => { const v = variants.find((x) => x.variant === r.v)!; return `<div class="row"><b>${esc(r.label)}</b><img src="${url(logoFile(m, v.file, 'full-colour'))}" alt="" style="width:${r.px}px"><span class="v">Print ${r.mm} mm<br>Screen ${r.px} px</span></div>`; }).join('')}</div>
  <p class="note">Shown at its smallest screen size. Below these sizes the details close up.</p>` : ''}
  <h3>Misuse</h3>
  <div class="cols c3 misuse">${misuse.map(([t, d, style, cw], i) => `<figure><div class="ground ${i === 4 ? 'busy' : 'light'}"><span class="verdict dont">✕</span><img src="${url(logoFile(m, lockup.file, cw as LogoColourway))}" alt="" style="${style}"></div><figcaption><b>${esc(t)}</b>${esc(d)}</figcaption></figure>`).join('')}</div>
  <h3>Files</h3>
  <div class="scroll-x"><table class="files"><thead><tr><th>Logo</th>${LOGO_COLOURWAYS.map((w) => `<th title="${esc(w.hint)}">${esc(w.label)}</th>`).join('')}</tr></thead><tbody>
  ${variants.map((v) => `<tr><td>${esc(v.label)}</td>${LOGO_COLOURWAYS.map((w) => `<td><div class="dls">${dl(logoFile(m, v.file, w.id), 'SVG')}${dl(logoFile(m, v.file, w.id, 'png', 1000), '1000 px')}${dl(logoFile(m, v.file, w.id, 'png', 3000), '3000 px')}</div></td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <p class="note">SVG for print and the web; PNG at 1000 and 3000 px wide for documents and slides. ${mark ? 'Favicons, app icons and a social avatar are in Downloads.' : ''}</p>`);

  // Colour
  no++;
  const colours = paletteColors(kit.palette);
  const byRole = (r: string) => colours.find((x) => x.role === r);
  const shares = colours.map((x) => ({ x, share: x.role ? SHARE[x.role] ?? 4 : 4 })).sort((a, b) => b.share - a.share);
  const total = shares.reduce((s, v) => s + v.share, 0) || 1;
  const swatch = (x: (typeof colours)[number]) => {
    const on = onColour(x.hex);
    const rows: [string, string][] = [
      ['HEX', x.hex.toUpperCase()],
      ['RGB', x.rgb.join(', ')],
      ['CMYK', `${Math.round(x.cmyk.c)} ${Math.round(x.cmyk.m)} ${Math.round(x.cmyk.y)} ${Math.round(x.cmyk.k)}`],
      ...(x.spot ? [['Spot', x.spot] as [string, string]] : []),
      ['CSS', `var(--${x.slug})`],
    ];
    return `<div class="swatch"><div class="chip-big" style="background:${x.hex};color:${on}"><small>${esc(x.role ? ROLE_LABEL[x.role] ?? x.role : 'Supporting')}</small><b>${esc(x.name)}</b></div><div class="vals">${rows.map(([k, v]) => `<button type="button" class="copy" data-copy="${esc(v)}" title="Copy ${esc(k)}"><i>${k}</i><span>${esc(v)}</span></button>`).join('')}</div></div>`;
  };
  const grounds = colours.slice(0, 8);
  const inks = [...colours.map((x) => ({ name: x.name, hex: x.hex })), { name: 'White', hex: '#ffffff' }, { name: 'Black', hex: '#000000' }];
  const pairs = grounds.map((g) => {
    const best = inks.filter((t) => t.hex.toLowerCase() !== g.hex.toLowerCase()).map((t) => ({ ...t, r: contrast(t.hex, g.hex) })).filter((t) => t.r >= 3).sort((a, b) => b.r - a.r)[0];
    if (!best) return '';
    const level = best.r >= 7 ? 'AAA' : best.r >= 4.5 ? 'AA' : 'AA large';
    return `<div class="pair" style="background:${g.hex};color:${best.hex}"><span class="aa">Aa</span><small>${esc(best.name)} on ${esc(g.name)}<br>${best.r.toFixed(1)} : 1 · ${level}</small></div>`;
  }).join('');
  add('colour', 'Colour', `${head(no, 'Colour', 'The palette', `${byRole('primary')?.name ?? 'The primary colour'} leads; ${[byRole('secondary')?.name, byRole('accent')?.name].filter(Boolean).join(' and ') || 'the others'} support it. Click any value to copy it.`)}
  <div class="swatches">${colours.map(swatch).join('')}</div>
  <h3>In proportion</h3>
  <div class="share">${shares.map(({ x, share }) => `<div style="flex:${share};background:${x.hex};color:${onColour(x.hex)}">${share / total >= 0.07 ? `${esc(x.name)} ${Math.round((share / total) * 100)}%` : ''}</div>`).join('')}</div>
  <p class="note">A rough guide for any layout: plenty of ground, the primary colour leading, the accent used sparingly.</p>
  ${pairs ? `<h3>Text that reads</h3><div class="pairs">${pairs}</div><p class="note">The most legible text colour on each ground, with its WCAG contrast. AA needs 4.5 : 1 for body text, 3 : 1 for large type.</p>` : ''}
  <h3>Files</h3>
  <div class="dls">${dl(`downloads/colour/${m.brand}-palette.ase`, 'Adobe swatches (.ase)')}${dl(`downloads/colour/${m.brand}-palette.gpl`, 'GIMP, Inkscape (.gpl)')}${dl(`downloads/colour/${m.brand}-palette.csv`, 'Spreadsheet (.csv)')}${dl('downloads/colour/palette.css', 'CSS')}${dl('downloads/colour/_palette.scss', 'SCSS')}${dl('downloads/colour/tokens.json', 'Design tokens (.json)')}${dl('downloads/colour/tailwind.colors.js', 'Tailwind')}</div>`);

  // Typography
  no++;
  const H = getFamily(kit.fonts.headline), B = getFamily(kit.fonts.body), A = getFamily(kit.fonts.accent);
  const headWeight = Math.max(500, Math.min(700, kit.logo.weight || 600));
  const faces = [
    { role: 'Headline', fam: H, id: kit.fonts.headline, weight: headWeight, use: 'Headlines, product names and the wordmark. Set tight and confident, in sentence case.' },
    { role: 'Body', fam: B, id: kit.fonts.body, weight: 400, use: 'Body copy, captions and small print. Comfortable leading; never below 6 pt in print or 14 px on screen.' },
    ...(A.id !== H.id && A.id !== B.id ? [{ role: 'Accent', fam: A, id: kit.fonts.accent, weight: 500, use: 'Labels, details and moments of contrast. One accent per layout.' }] : []),
  ];
  const sentence = (copy.blurb || `${name}: ${kit.tagline}.`).split(/(?<=[.!?])\s/)[0];
  const scale = [
    { n: 'Display', f: 'head', w: headWeight, px: 96, lh: 100, pt: '44 / 46', s: name, t: '-.03em' },
    { n: 'Heading 1', f: 'head', w: headWeight, px: 64, lh: 72, pt: '28 / 32', s: kit.tagline || copy.claim, t: '-.02em' },
    { n: 'Heading 2', f: 'head', w: headWeight, px: 40, lh: 48, pt: '19 / 24', s: copy.descriptor || 'A heading that leads a section', t: '-.01em' },
    { n: 'Heading 3', f: 'body', w: 600, px: 28, lh: 36, pt: '13 / 18', s: copy.claim || 'Subheads and product names', t: '0' },
    { n: 'Body', f: 'body', w: 400, px: 18, lh: 28, pt: '9.5 / 14', s: sentence, t: '0' },
    { n: 'Caption', f: 'body', w: 500, px: 13, lh: 18, pt: '7 / 10', s: copy.web ? `Caption · ${copy.web}` : 'Captions, legal lines and small print', t: '.08em', caps: true },
  ];
  add('type', 'Typography', `${head(no, 'Typography', 'Typefaces', `${H.name} for headlines${B.id !== H.id ? `, ${B.name} for reading` : ''}${faces.length > 2 ? `, ${A.name} for accents` : ''}. Together they give ${name} one voice in type.`)}
  <div class="cols ${faces.length > 2 ? 'c3' : 'c2'}">${faces.map((f) => `<div class="face"><div class="eyebrow">${esc(f.role)}</div><div class="aa" style="font-family:${esc(stack(f.id))};font-weight:${f.weight}">Aa</div><div class="name" style="font-family:${esc(stack(f.id))};font-weight:${Math.max(500, f.weight)}">${esc(f.fam.name)}</div><p class="note" style="margin-top:4px">${esc(f.fam.classification)} · ${esc(weightsOf(f.id))}</p><p class="glyphs" style="font-family:${esc(stack(f.id))}">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 &amp; ! ? @ % ( ) “ ” €</p><p style="color:var(--muted);font-size:15px">${esc(f.use)}</p><div class="dls" style="margin-top:14px">${m.fontLinks.filter((l) => l.family === f.fam.name).map((l) => dl(l.path, l.label)).join('')}</div></div>`).join('')}</div>
  <h3>Type scale</h3>
  <div class="scale">${scale.map((r) => `<div class="row"><div class="spec"><b>${r.n}</b>${r.px} / ${r.lh} px<br>${r.pt} pt</div><div class="sample" style="font-family:${r.f === 'head' ? 'var(--head)' : 'var(--body)'};font-weight:${r.w};font-size:min(${r.px}px, ${(r.px / 9).toFixed(1)}vw);line-height:${(r.lh / r.px).toFixed(3)};letter-spacing:${r.t};${r.caps ? 'text-transform:uppercase;' : ''}">${esc(r.s)}</div></div>`).join('')}</div>
  ${m.fonts.length ? '<p class="note">The font files are here to download with their licences. Check the licence of any typeface you uploaded yourself before sharing it.</p>' : `<p class="note">${esc(H.name)} is a system typeface: it is already on most computers.</p>`}`);

  // Icons
  if (m.icons) {
    no++;
    const set = brandIconSet(p);
    const st = iconStyle(kit);
    const look = ICON_LOOKS.find((l) => l.id === st.look)?.label ?? st.look;
    add('icons', 'Icons', `${head(no, 'Iconography', 'Icons', `${set.length} icons on a 24 × 24 grid, drawn with a ${st.stroke}-unit line, ${st.corners === 'round' ? 'round ends and corners' : 'square ends and sharp corners'}, in a ${look.toLowerCase()} look. Click one to download it.`)}
  <div class="icons">${set.map((d) => `<a class="icon" href="${url(`downloads/icons/SVG/${d.id}.svg`)}" download="${esc(d.id)}.svg" title="Download ${esc(d.label)} (SVG)">${iconSvg(d, st, { size: 44 }).replace(/^<\?xml[^>]*>\s*/, '')}<span>${esc(d.label)}</span></a>`).join('')}</div>
  <div class="dls" style="margin-top:20px">${dl('downloads/icons/brand-icons.svg', 'Web sprite (.svg)')}${dl('downloads/icons/README.txt', 'How to use them')}</div>
  <p class="note">Every icon is in the downloads in the brand colours, black, white and as a 256 px PNG.</p>`);
  }

  // Illustration
  {
    no++;
    const d = illustrationDirection(p);
    const sc = m.illustration.scenes[0];
    add('illustration', 'Illustration', `${head(no, 'Illustration', d.name, d.summary)}
  ${sc ? `<div class="illus"><img src="${url(sc.path)}" alt="The brand scene" loading="lazy"></div>` : ''}
  <div class="cols c4" style="margin-top:36px">
    <div class="rule"><h4>Line</h4><p>${esc(d.lineText)}</p></div>
    <div class="rule"><h4>Colour</h4><p>${esc(d.colourText)}</p></div>
    <div class="rule"><h4>Shape</h4><p>${esc(d.shapeText)}</p></div>
    <div class="rule"><h4>Texture</h4><p>${esc(d.textureText)}</p></div>
  </div>
  ${m.illustration.motifs.length ? `<h3>Motifs</h3><div class="motifs">${m.illustration.motifs.map((x) => `<figure><img src="${url(x.path)}" alt="${esc(x.label)}" loading="lazy"><figcaption>${esc(x.label)}</figcaption></figure>`).join('')}</div>` : ''}
  <div class="cols c2" style="margin-top:36px">
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict do">✓</span> Do</h4><ul class="list" style="margin-top:14px">${d.dos.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict dont">✕</span> Don’t</h4><ul class="list" style="margin-top:14px">${d.donts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  </div>
  <div class="dls" style="margin-top:20px">${m.illustration.scenes.map((x) => dl(x.path, x.label)).join('')}</div>`);
  }

  // Photography
  {
    no++;
    const d = photoDirection(p);
    add('photography', 'Photography', `${head(no, 'Photography', cap(d.words.join(', ')), d.summary)}
  <div class="cols c3">
    <div class="rule"><h4>Light</h4><p>${esc(d.lightText)}</p></div>
    <div class="rule"><h4>Colour</h4><p>${esc(d.colourText)}</p><div class="grade">${([['Shadows', d.grade.shadows], ['Mid-tones', d.grade.mids], ['Highlights', d.grade.highlights]] as const).map(([k, v]) => `<span style="background:${v};color:${onColour(v)}">${k}</span>`).join('')}</div></div>
    <div class="rule"><h4>Framing</h4><p>${esc(d.compositionText)}</p></div>
  </div>
  <h3>What we shoot</h3>
  <p class="lead" style="margin-bottom:18px">${esc(d.subjectText)}</p>
  <div style="display:flex;flex-wrap:wrap;gap:8px">${d.subjects.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div>
  <div class="cols c2" style="margin-top:36px">
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict do">✓</span> Do</h4><ul class="list" style="margin-top:14px">${d.dos.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <div class="card"><h4 style="display:flex;gap:10px;align-items:center"><span class="verdict dont">✕</span> Don’t</h4><ul class="list" style="margin-top:14px">${d.donts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  </div>`);
  }

  // Pattern
  if (m.pattern.length) {
    no++;
    add('pattern', 'Pattern', `${head(no, 'Graphic elements', 'The brand pattern', 'The mark as a repeat, for backgrounds, tissue, wrapping and the insides of boxes. The tiles join seamlessly at any size.')}
  <div class="cols c2">${m.pattern.map((t) => `<figure><div class="tile-pattern" style="background-image:url('${url(t.svg)}')"></div><figcaption><b>${t.name === 'on-primary' ? 'On the primary colour' : 'On light'}</b><span class="dls" style="margin-top:8px">${dl(t.svg, 'SVG tile')}${dl(t.png, 'PNG tile')}</span></figcaption></figure>`).join('')}</div>`);
  }

  // Motion and sound
  if (m.video || m.sonic) {
    no++;
    const tempo = tempoOf(book.tone);
    const sonic = kit.sonic;
    add('motion', 'Motion & sound', `${head(no, 'Motion and sound', 'How the brand moves', `One logo sting, one tempo, a short list of transitions. ${tempo === 'quick' ? 'Quick and sure: cut every 3–5 seconds, fast in with a small overshoot.' : tempo === 'slow' ? 'Unhurried: shots hold 5–7 seconds, long soft ease-outs, nothing rushed.' : 'Steady: cut every 4–6 seconds, ease out, no bounce.'}`)}
  <div class="cols ${m.video && m.sonic ? 'c2' : 'c1'}" style="align-items:start">
    ${m.video ? `<figure><video src="${url(m.video)}" poster="${url(logoFile(m, lockup.file, 'on-primary'))}" controls loop playsinline preload="metadata"></video><figcaption><b>Logo animation</b>Four seconds, opening and closing every film. <span class="dls" style="margin-top:8px">${dl(m.video, m.video.split('.').pop()!.toUpperCase())}</span></figcaption></figure>` : ''}
    ${m.sonic && sonic ? `<figure><div class="card"><div class="eyebrow">Sonic logo</div><p class="quote" style="font-size:22px;margin:14px 0 18px">${esc(m.sonicText ?? '')}</p><audio src="${url(m.sonic)}" controls preload="metadata"></audio></div><figcaption><b>The brand’s sound</b>Plays under the logo animation and closes every film. <span class="dls" style="margin-top:8px">${dl(m.sonic, 'WAV')}</span></figcaption></figure>` : ''}
  </div>
  <div class="cols c3" style="margin-top:36px">
    <div class="rule"><h4>Transitions</h4><p>Cuts first. Fades between moods, slides between products, a wipe in the accent for big moments. No spins, flips or glitches.</p></div>
    <div class="rule"><h4>The logo</h4><p>Only the sting takes the logo apart. Everywhere else it moves as one piece.</p></div>
    <div class="rule"><h4>Sound</h4><p>Every film must make sense with the sound off: captions carry it.</p></div>
  </div>`);
  }

  // Applications
  if (m.applications.length || m.social.length) {
    no++;
    add('applications', 'Applications', `${head(no, 'Applications', 'The brand at work', `How the identity comes together on ${m.applications.length ? 'the products' : 'social'}${m.applications.length && m.social.length ? ' and on social' : ''}.`)}
  ${m.applications.length ? `<div class="pics ${m.applications.every((x) => x.flat) ? 'flat' : ''}">${m.applications.map((x) => `<figure><div class="frame"><img src="${url(x.path)}" alt="${esc(x.name)}" loading="lazy"></div><figcaption><b>${esc(x.name)}</b>${esc(x.label)}</figcaption></figure>`).join('')}</div>` : ''}
  ${m.social.length ? `<h3>Social</h3><div class="posts">${m.social.map((x) => `<figure><img src="${url(x.path)}" alt="${esc(x.name)}" loading="lazy"><figcaption>${esc(x.name)}</figcaption></figure>`).join('')}</div>` : ''}`);
  }

  // Downloads
  no++;
  const cards: string[] = [];
  const card = (title: string, text: string, links: string) => cards.push(`<div class="card"><h4>${esc(title)}</h4><p>${esc(text)}</p><div class="dls">${links}</div></div>`);
  if (m.pdf) card('Brand book', 'Every guideline as a PDF, to print or send.', dl(m.pdf, 'PDF'));
  card('Logo', `${variants.length} arrangement${variants.length === 1 ? '' : 's'} in four colourways, SVG and PNG.`, `${dl(logoFile(m, lockup.file, 'full-colour'), 'Primary SVG')}${dl(logoFile(m, lockup.file, 'full-colour', 'png', 3000), 'Primary PNG')}${dl(logoFile(m, lockup.file, 'white'), 'White SVG')}`);
  card('Favicon & app icons', 'favicon.ico, SVG, Apple and Android icons and a web manifest.', `${dl(`${LOGO_DIR}/Favicon & app icons/favicon.ico`, 'favicon.ico')}${dl(`${LOGO_DIR}/Favicon & app icons/favicon.svg`, 'favicon.svg')}${dl(`${LOGO_DIR}/Favicon & app icons/apple-touch-icon.png`, 'Apple icon')}${dl(`${LOGO_DIR}/Favicon & app icons/favicon-snippet.html`, 'HTML snippet')}`);
  card('Social avatar', 'The mark on the brand colour, 400 × 400, for every profile.', dl(`${LOGO_DIR}/Social avatar/${m.brand}-avatar-400x400.png`, 'PNG'));
  card('Colour', 'Swatches for design apps and variables for code.', `${dl(`downloads/colour/${m.brand}-palette.ase`, '.ase')}${dl('downloads/colour/palette.css', 'CSS')}${dl('downloads/colour/tokens.json', 'Tokens')}`);
  if (m.fontLinks.length) card('Typefaces', `${[...new Set(m.fontLinks.map((l) => l.family))].join(', ')}, with their licences.`, m.fontLinks.map((l) => dl(l.path, `${l.family} ${l.label.toLowerCase()}`)).join(''));
  if (m.icons) card('Icons', 'The set as SVG and PNG, and a sprite for websites.', `${dl('downloads/icons/brand-icons.svg', 'Sprite')}${dl('downloads/icons/README.txt', 'README')}`);
  if (m.illustration.scenes.length) card('Illustrations', 'The scene in three shapes and every motif.', m.illustration.scenes.map((x) => dl(x.path, x.label)).join(''));
  if (m.pattern.length) card('Pattern', 'Seamless tiles on the primary colour and on light.', m.pattern.map((t) => dl(t.svg, t.name)).join(''));
  if (m.video) card('Logo animation', 'The sting, 1920 × 1080.', dl(m.video, m.video.split('.').pop()!.toUpperCase()));
  if (m.sonic) card('Sonic logo', '48 kHz stereo WAV.', dl(m.sonic, 'WAV'));
  add('downloads', 'Downloads', `${head(no, 'Downloads', 'Everything in one place', 'Use these files rather than copies from old documents or screenshots: they are always the current versions.')}
  <div class="downloads">${cards.join('')}</div>`);

  // Contact
  const ct = copy.contact;
  const contact = [ct.name && `${ct.name}${ct.title ? `, ${ct.title}` : ''}`, ct.email && `<a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a>`, ct.phone && esc(ct.phone)].filter(Boolean);

  const nav = chapters.map((ch, i) => `<a href="#${ch.id}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(ch.title)}</a>`).join('\n      ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} brand guidelines</title>
<meta name="description" content="${esc(`The ${name} brand guidelines: logo, colour, typography, voice and the files to use.`)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${c.primary}">
<link rel="icon" href="${url(`${LOGO_DIR}/Favicon & app icons/favicon.svg`)}" type="image/svg+xml">
${styles}
</head>
<body>
<a class="skip" href="#story">Skip to the guidelines</a>
<aside class="side">
  <a class="brand" href="#top"><img src="${url(logoFile(m, lockup.file, 'full-colour'))}" alt="${esc(name)}"></a>
  <div class="kicker">Brand guidelines</div>
  <button type="button" class="btn small ghost menu" aria-expanded="false">Contents</button>
  <nav aria-label="Contents">
      ${nav}
  </nav>
  <div class="foot">${m.pdf ? `<a class="btn small" href="${url(m.pdf)}" download="${esc(m.pdf.split('/').pop()!)}">Brand book PDF</a>` : ''}<a class="btn small ghost" href="#downloads">All downloads</a></div>
</aside>
<main>
  <section class="hero" id="top">
    <div class="mark"><img src="${url(logoFile(m, (variants.find((v) => v.variant === 'stacked') ?? lockup).file, 'on-primary'))}" alt="${esc(name)}"></div>
    <div class="meta">
      <div><h1>Brand guidelines</h1><p>${esc(name)}${kit.tagline ? ` · ${esc(kit.tagline)}` : ''} · ${esc(book.edition)}</p></div>
      <div class="actions"><a class="btn light" href="#logo">The logo</a><a class="btn ghost" href="#colour">Colours</a><a class="btn ghost" href="#downloads">Downloads</a></div>
    </div>
  </section>
${chapters.map((ch) => `  <section class="chapter" id="${ch.id}">\n  ${ch.body}\n  </section>`).join('\n')}
  <footer class="site">
    <img src="${url(logoFile(m, lockup.file, 'full-colour'))}" alt="${esc(name)}">
    <span>${contact.length ? `Questions about the brand: ${contact.join(' · ')}` : `© ${year} ${esc(name)}`}</span>
  </footer>
</main>
${SCRIPT}
</body>
</html>
`;
}

/* -------------------------------------------------------------------------- */
/* Build                                                                       */
/* -------------------------------------------------------------------------- */

/** A surface's flat artwork as a PNG, about `long` px on its long side. */
async function flatPng(project: Project, product: Product, surfaceId: string, long: number, background?: string): Promise<{ blob: Blob; w: number; h: number } | null> {
  const [{ compileSurface }, { preloadImages, renderToCanvas }] = await Promise.all([import('../render/compile'), import('../render/canvasBackend')]);
  const s = dielineOf(product).surfaces.find((x) => x.id === surfaceId);
  if (!s) return null;
  const prims = compileSurface(project, product, s.id, { substrate: true, clip: true });
  await preloadImages(prims);
  const k = long / Math.max(s.w, s.h);
  const canvas = renderToCanvas(prims, { x: 0, y: 0, w: s.w, h: s.h }, k, background ? { background } : {});
  return { blob: await canvasPng(canvas, background ? 'image/jpeg' : 'image/png', 0.88), w: canvas.width, h: canvas.height };
}

async function build(project: Project, o: GuidelinesOptions, emit: (path: string, data: GuidelinesFile['data']) => Promise<void>): Promise<Model> {
  const kit = project.brand;
  const brand = safeName(kit.name || 'brand');
  const step = (f: number, label: string) => { aborted(o.signal); o.onProgress?.(f, label); };
  const notes: string[] = [];

  step(0.02, 'Typefaces');
  const { files: fonts, licences, uploaded } = await fontFiles([kit.fonts.headline, kit.fonts.body, kit.fonts.accent]);
  const fontLinks: Model['fontLinks'] = [];
  for (const f of fonts) {
    await emit(f.path, new Blob([f.bytes as BlobPart], { type: `font/${f.format === 'opentype' ? 'otf' : 'ttf'}` }));
    fontLinks.push({ family: f.family, path: f.path, label: `${f.weight.includes(' ') ? 'Variable' : f.weight}${f.italic ? ' italic' : ''}` });
  }
  for (const l of licences) await emit(l.path, l.data);
  if (uploaded.length) notes.push(`Your own typefaces (${uploaded.join(', ')}) are in the site to download: check their licences allow sharing them.`);

  step(0.05, 'Logo files');
  await writeLogoPack(project, { svg: true, png: true, pngSizes: [1000, 3000], icons: true, avatar: true, signal: o.signal, onProgress: (f, l) => o.onProgress?.(0.05 + f * 0.3, l) }, (f) => emit(`${LOGO_DIR}/${f.path}`, f.data));
  const logo = logoVariantsOf(project).map((v) => ({ variant: v.id, label: v.id === 'lockup' && v.file === 'logo' ? 'Logo' : v.label === 'Lockup' ? 'Primary lockup' : v.label, file: v.file }));

  step(0.36, 'Colour files');
  await emit(`downloads/colour/${brand}-palette.ase`, paletteAse(project));
  await emit(`downloads/colour/${brand}-palette.gpl`, paletteGpl(project));
  await emit(`downloads/colour/${brand}-palette.csv`, paletteCsv(project));
  await emit('downloads/colour/palette.css', paletteCss(project));
  await emit('downloads/colour/_palette.scss', paletteScss(project));
  await emit('downloads/colour/tokens.json', paletteTokens(project));
  await emit('downloads/colour/tailwind.colors.js', paletteTailwind(project));

  step(0.38, 'Icons');
  const icons = brandIconSet(project).length > 0;
  if (icons) {
    const { writeIconPack } = await import('./iconPack');
    await writeIconPack(project, (f) => emit(`downloads/icons/${f.path.replace(/^Brand icons\//, '')}`, f.data), { signal: o.signal, onProgress: (f, l) => o.onProgress?.(0.38 + f * 0.12, l) });
  }

  step(0.5, 'Illustrations');
  const d = illustrationDirection(project);
  await writeIllustrationPack(project, (f) => emit(`downloads/illustrations/${f.path.replace(/^Illustrations\//, '')}`, f.data), { signal: o.signal, onProgress: (f, l) => o.onProgress?.(0.5 + f * 0.1, l) });
  const illustration = {
    scenes: SCENES.map((s) => ({ path: `downloads/illustrations/Scenes/${s.id}.svg`, label: s.label.split(',')[0] })),
    motifs: d.motifs.map((id, i) => ({ path: `downloads/illustrations/Motifs/${String(i + 1).padStart(2, '0')}-${id}.svg`, label: MOTIF_NAMES[id] })),
  };

  step(0.6, 'Pattern');
  const pattern: Model['pattern'] = [];
  try {
    const { brandPatternTiles } = await import('./patternTiles');
    for (const t of await brandPatternTiles(project)) {
      const svg = `downloads/pattern/${brand}-pattern-${t.name}.svg`, png = `downloads/pattern/${brand}-pattern-${t.name}.png`;
      await emit(svg, t.svg);
      await emit(png, t.png);
      pattern.push({ name: t.name, svg, png });
    }
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; console.warn('Guidelines: no pattern', e); }

  step(0.62, 'Applications');
  const applications: Pic[] = [];
  const mock: Record<string, HTMLCanvasElement | string> = o.mockups ?? (await import('../render/brandbook')).bookMockups(project);
  for (const p of applicationProducts(project).slice(0, 9)) {
    aborted(o.signal);
    const path = `assets/applications/${safeName(p.name)}.png`;
    try {
      const shot = mock[p.id];
      if (shot) {
        const blob = typeof shot === 'string' ? await (await fetch(shot)).blob() : await canvasPng(shot);
        await emit(path, blob);
        applications.push({ path, name: p.name, label: getTemplate(p.template).name, flat: false });
      } else {
        const s = heroSurface(p);
        const r = s && await flatPng(project, p, s.id, 900);
        if (r) { await emit(path, r.blob); applications.push({ path, name: p.name, label: getTemplate(p.template).name, flat: true }); }
      }
    } catch (e) { if ((e as Error).name === 'AbortError') throw e; console.warn('Guidelines: no picture of', p.name, e); }
    o.onProgress?.(0.62 + (applications.length / 9) * 0.1, p.name);
    await breathe();
  }
  const social: Pic[] = [];
  for (const p of socialProducts(project).slice(0, 6)) {
    aborted(o.signal);
    const s = dielineOf(p).surfaces[0];
    if (!s) continue;
    try {
      const r = await flatPng(project, p, s.id, 900, '#ffffff');
      if (r) { const path = `assets/social/${safeName(p.name)}.jpg`; await emit(path, r.blob); social.push({ path, name: p.name, label: getTemplate(p.template).name, flat: true }); }
    } catch (e) { if ((e as Error).name === 'AbortError') throw e; console.warn('Guidelines: no post', p.name, e); }
    await breathe();
  }

  // The sonic logo, and the logo animation with it.
  let sonic: string | null = null, sonicText: string | undefined;
  if (kit.sonic) {
    step(0.76, 'Sonic logo');
    const so = await import('../engine/sonicLogo');
    sonic = `downloads/motion/${brand}-sonic-logo.wav`;
    await emit(sonic, so.wavBlob(await so.renderSonic(project, kit.sonic)));
    sonicText = `${so.sonicSummary(project, kit.sonic)}: ${so.noteNames(project, kit.sonic)}.`;
  }
  let video: string | null = null;
  if (o.motion !== false) {
    step(0.8, 'Logo animation');
    try {
      const { getVideoSupport } = await import('./video');
      const support = await getVideoSupport();
      const format = support.mp4 ? 'mp4' : support.webm ? 'webm' : null;
      if (format) {
        const { exportLogoMotion } = await import('./logoMotion');
        const blob = await exportLogoMotion(project, { style: 'rise', ground: 'primary', size: '16x9', format, signal: o.signal, onProgress: (f) => o.onProgress?.(0.8 + f * 0.1, 'Logo animation') });
        video = `downloads/motion/${brand}-logo-animation.${format}`;
        await emit(video, blob);
      } else notes.push('This browser can’t encode video, so the guidelines have no logo animation.');
    } catch (e) { if ((e as Error).name === 'AbortError') throw e; notes.push(`The logo animation couldn’t be made (${(e as Error).message}).`); }
  }

  let pdf: string | null = null;
  if (o.pdf !== false) {
    step(0.9, 'Brand book PDF');
    const { exportBrandBookPdf } = await import('../render/brandbook');
    const bytes = await exportBrandBookPdf(project, { ...(Object.keys(mock).length ? { mockups: mock } : {}), onProgress: (f) => o.onProgress?.(0.9 + f * 0.08, 'Brand book PDF') });
    pdf = `downloads/${brand}-brand-book.pdf`;
    await emit(pdf, new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  }

  return { project, brand, fonts, logo, icons, illustration, pattern, applications, social, video, sonic, pdf, fontLinks, notes, sonicText };
}

function readme(project: Project, notes: string[]): string {
  const name = project.brand.name || 'Brand';
  return [
    `${name} brand guidelines`,
    '='.repeat(name.length + 17),
    '',
    'The brand guidelines as a website, with every file they describe ready to download.',
    '',
    'Look: open index.html in a browser.',
    'Share: upload this whole folder to any static host (Netlify Drop, Cloudflare Pages, GitHub Pages,',
    'or your own web space) and send the link. The page asks search engines not to list it (the',
    '"robots" line in index.html); remove that line if it should be public, or add a password at your host.',
    '',
    'index.html     the guidelines: edit the words directly',
    'styles.css     colours, type and layout',
    'fonts/         the brand typefaces and their licences',
    'assets/        pictures of the brand at work',
    'downloads/     logo, colour, icons, illustrations, pattern, motion, sound and the brand book PDF',
    ...(notes.length ? ['', ...notes] : []),
    '',
  ].join('\n');
}

/** The guidelines site as files (for the package, under a folder of the caller's choosing). */
export async function buildGuidelinesSite(project: Project, o: GuidelinesOptions = {}): Promise<{ files: GuidelinesFile[]; notes: string[] }> {
  const files: GuidelinesFile[] = [];
  const m = await build(project, o, async (path, data) => { files.push({ path, data }); });
  aborted(o.signal);
  const rel = (p: string) => enc(p);
  files.unshift(
    { path: 'index.html', data: html(m, rel, '<link rel="stylesheet" href="styles.css">') },
    { path: 'styles.css', data: css(m, rel) },
    { path: 'README.txt', data: readme(project, m.notes) },
  );
  o.onProgress?.(1, 'Done');
  return { files, notes: m.notes };
}

/** The site as one ZIP, its files in a folder named for the brand. */
export async function guidelinesZip(project: Project, o: GuidelinesOptions = {}): Promise<{ blob: Blob; notes: string[] }> {
  const { files, notes } = await buildGuidelinesSite(project, o);
  const { zipFiles } = await import('../lib/zip');
  const root = `${safeName(project.brand.name || 'brand')}-brand-guidelines`;
  // Pictures, video, sound and PDFs are compressed already.
  const packed = (p: string) => /\.(png|jpe?g|mp4|webm|pdf)$/i.test(p);
  const blob = await zipFiles(files.map((f) => ({ name: `${root}/${f.path}`, data: f.data, compress: !packed(f.path) })), `${project.brand.name || 'Brand'} brand guidelines`);
  return { blob, notes };
}

/** A live preview: the page with its files as blob URLs (revoke when done). */
export async function previewGuidelinesSite(project: Project, o: GuidelinesOptions = {}): Promise<{ url: string; notes: string[]; revoke: () => void }> {
  const urls = new Map<string, string>();
  const type = (p: string) => (p.endsWith('.svg') ? 'image/svg+xml' : p.endsWith('.css') ? 'text/css' : p.endsWith('.html') ? 'text/html' : p.endsWith('.json') ? 'application/json' : 'text/plain');
  const m = await build(project, o, async (path, data) => {
    const blob = typeof data === 'string' ? new Blob([data], { type: type(path) }) : data instanceof Uint8Array ? new Blob([data as BlobPart]) : data;
    urls.set(path, URL.createObjectURL(blob));
  });
  const url = (p: string) => urls.get(p) ?? enc(p);
  const page = html(m, url, `<style>\n${css(m, url)}</style>`);
  const pageUrl = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
  return { url: pageUrl, notes: m.notes, revoke: () => { for (const u of urls.values()) URL.revokeObjectURL(u); URL.revokeObjectURL(pageUrl); } };
}
