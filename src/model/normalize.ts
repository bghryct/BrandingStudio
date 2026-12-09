/**
 * Repair a project read from a file or the autosave before the app uses it.
 *
 * Projects come from older versions, hand-edited files, half-written autosaves and other people's
 * machines. A missing field that the drawing code takes for granted (a product without options, a
 * text frame without a style, a NaN width) used to throw during render, and because the autosave
 * reopened the same project on every launch, the app stayed blank. Here every part is checked and
 * filled from the defaults; what can't be repaired is dropped. The input is changed in place (it is
 * always a fresh copy: parsed JSON or a structured clone from IndexedDB).
 */
import type { BookFormat, BookSectionId, Element, ElementType, Project, Product, SurfaceArt, TextElement, Unit } from './types';
import { makeElement, makeProduct, blankArt, textStyle } from './factory';
import { createBlankProject } from './defaults';
import { dielineOf } from '../products';
import { uid } from '../lib/random';

export interface Repairs { count: number }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const TYPES: ElementType[] = ['text', 'image', 'shape', 'rule', 'path', 'svg', 'gradient', 'pattern', 'drawing', 'logo', 'barcode', 'qr', 'nutrition'];
const FACTS = ['calories', 'fat', 'saturated', 'trans', 'cholesterol', 'sodium', 'carbs', 'fibre', 'sugars', 'addedSugars', 'protein', 'vitaminD', 'calcium', 'iron', 'potassium'];

/** A nutrition panel keeps its format, a serving and a non-negative number for every nutrient. */
function repairNutrition(el: Obj): boolean {
  let fixed = false;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : (fixed = true, d));
  if (el.format !== 'us' && el.format !== 'eu') { el.format = 'us'; fixed = true; }
  if (el.unit !== 'g' && el.unit !== 'ml') { el.unit = 'ml'; fixed = true; }
  if (typeof el.servingLabel !== 'string') { el.servingLabel = '1 serving'; fixed = true; }
  el.servingSize = num(el.servingSize, 0);
  el.servings = num(el.servings, 1);
  if (typeof el.color !== 'string') { el.color = '#000000'; fixed = true; }
  if (el.background != null && typeof el.background !== 'string') { el.background = null; fixed = true; }
  const f = isObj(el.facts) ? el.facts : (fixed = true, {} as Obj);
  el.facts = Object.fromEntries(FACTS.map((k) => [k, num(f[k], 0)]));
  return fixed;
}
/** A QR code keeps a string to encode, a level, a look and its colours. */
function repairQr(el: Obj): boolean {
  let fixed = false;
  if (typeof el.data !== 'string') { el.data = String(el.data ?? ''); fixed = true; }
  if (!['L', 'M', 'Q', 'H'].includes(el.ecc as string)) { el.ecc = 'M'; fixed = true; }
  if (!['square', 'rounded', 'dots'].includes(el.style as string)) { el.style = 'square'; fixed = true; }
  if (typeof el.color !== 'string') { el.color = '#000000'; fixed = true; }
  if (el.eyeColor != null && typeof el.eyeColor !== 'string') { el.eyeColor = null; fixed = true; }
  if (el.background != null && typeof el.background !== 'string') { el.background = null; fixed = true; }
  if (typeof el.logo !== 'boolean') { el.logo = false; fixed = true; }
  return fixed;
}
const UNITS: Unit[] = ['mm', 'cm', 'in', 'pt', 'pc', 'px'];
const SONIC_INSTRUMENTS = new Set(['bell', 'glass', 'marimba', 'piano', 'pluck', 'synth']);

/** A Branding Studio project, repaired; throws when the data isn't one at all. */
export function normalizeProject(input: unknown, repairs: Repairs = { count: 0 }): Project {
  if (!isObj(input) || input.app !== 'branding-studio') throw new Error('This is not a Branding Studio project file.');
  const fix = () => { repairs.count++; };
  const p = input as unknown as Project & Obj;
  const blank = createBlankProject();

  if (p.version !== 1) { (p as Obj).version = 1; }
  if (typeof p.id !== 'string' || !p.id) { p.id = uid('prj'); fix(); }
  if (typeof p.name !== 'string') { p.name = 'Untitled brand'; fix(); }
  if (!UNITS.includes(p.unit)) { p.unit = 'mm'; fix(); }

  // Brand kit
  if (!isObj(p.brand)) { p.brand = blank.brand; fix(); }
  const b = p.brand as unknown as Obj;
  for (const k of ['name', 'tagline'] as const) if (typeof b[k] !== 'string') { b[k] = blank.brand[k]; fix(); }
  if (!Array.isArray(b.palette)) { b.palette = blank.brand.palette; fix(); }
  const palette = (b.palette as unknown[]).filter((s): s is Obj => isObj(s) && typeof s.hex === 'string');
  if (palette.length !== (b.palette as unknown[]).length) fix();
  for (const s of palette) { if (typeof s.id !== 'string') { s.id = uid('sw'); fix(); } if (typeof s.name !== 'string') s.name = s.hex; }
  b.palette = palette;
  if (!isObj(b.fonts)) { b.fonts = { ...blank.brand.fonts }; fix(); }
  const fonts = b.fonts as Obj;
  for (const k of ['headline', 'body', 'accent'] as const) if (typeof fonts[k] !== 'string' || !fonts[k]) { fonts[k] = blank.brand.fonts[k]; fix(); }
  if (!isObj(b.logo)) { b.logo = { ...blank.brand.logo }; fix(); }
  b.logo = { ...blank.brand.logo, ...(b.logo as Obj) };
  if (typeof b.propagate !== 'boolean') b.propagate = true;
  if (b.sonic != null) {
    const so = b.sonic as Obj;
    const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
    if (!isObj(so) || !num(so.seed, 0, 2 ** 32) || !SONIC_INSTRUMENTS.has(so.instrument as string) || !num(so.key, 0, 11)
      || !num(so.tempo, 40, 240) || !num(so.space, 0, 1) || typeof so.chord !== 'boolean' || (so.silent != null && typeof so.silent !== 'boolean')) { delete b.sonic; fix(); }
    else so.key = Math.round(so.key as number);
  }
  if (b.copy !== undefined) {
    if (!isObj(b.copy)) { delete b.copy; fix(); }
    else {
      const c = b.copy as Obj;
      for (const k of ['descriptor', 'blurb', 'ingredients', 'web', 'claim']) if (k in c && typeof c[k] !== 'string') { delete c[k]; fix(); }
      if ('variants' in c) {
        if (!Array.isArray(c.variants)) { delete c.variants; fix(); }
        else c.variants = (c.variants as unknown[]).filter((v): v is string => typeof v === 'string');
      }
      if ('contact' in c) {
        if (!isObj(c.contact)) { delete c.contact; fix(); }
        else { const ct = c.contact as Obj; for (const k of ['name', 'title', 'phone', 'email', 'address']) if (typeof ct[k] !== 'string') ct[k] = ''; }
      }
    }
  }

  // Assets, fonts and styles
  if (!isObj(p.assets)) { p.assets = {}; fix(); }
  for (const [id, a] of Object.entries(p.assets)) {
    if (!isObj(a) || typeof a.src !== 'string') { delete p.assets[id]; fix(); continue; }
    if (a.id !== id) a.id = id;
    if (!(Number(a.width) > 0)) a.width = 100;
    if (!(Number(a.height) > 0)) a.height = 100;
  }
  if (!Array.isArray(p.fonts)) { p.fonts = []; fix(); }
  const fontList = (p.fonts as unknown[]).filter((f): f is Obj => isObj(f) && typeof f.id === 'string');
  if (fontList.length !== p.fonts.length) fix();
  p.fonts = fontList as unknown as Project['fonts'];
  for (const key of ['paragraphStyles', 'characterStyles'] as const) {
    const list = p[key];
    if (list == null) continue;
    if (!Array.isArray(list)) { delete p[key]; fix(); continue; }
    const ok = (list as unknown[]).filter((d): d is Obj => isObj(d) && typeof d.id === 'string' && isObj(d.props));
    if (ok.length !== list.length) fix();
    for (const d of ok) if (typeof d.name !== 'string') d.name = 'Style';
    (p as Obj)[key] = ok;
  }
  if (p.guides != null) {
    if (!isObj(p.guides)) { delete p.guides; fix(); }
    else for (const [k, g] of Object.entries(p.guides)) {
      if (!isObj(g)) { delete p.guides[k]; fix(); continue; }
      g.x = Array.isArray(g.x) ? (g.x as unknown[]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)) : [];
      g.y = Array.isArray(g.y) ? (g.y as unknown[]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)) : [];
    }
  }

  if (p.book != null) {
    if (!isObj(p.book)) { delete p.book; fix(); }
    else repairBook(p.book as unknown as Obj, fix);
  }
  if (p.naming != null) {
    if (!isObj(p.naming)) { delete p.naming; fix(); }
    else {
      const nm = p.naming as unknown as Obj;
      for (const k of ['what', 'keywords', 'category']) if (nm[k] != null && typeof nm[k] !== 'string') { delete nm[k]; fix(); }
      for (const k of ['personalities', 'shortlist']) {
        if (nm[k] == null) continue;
        if (!Array.isArray(nm[k])) { delete nm[k]; fix(); continue; }
        const ok = (nm[k] as unknown[]).filter((v): v is string => typeof v === 'string' && v.trim() !== '');
        if (ok.length !== (nm[k] as unknown[]).length) fix();
        nm[k] = ok;
      }
    }
  }

  if (p.launch != null) {
    if (!isObj(p.launch)) { delete p.launch; fix(); }
    else repairLaunch(p.launch as unknown as Obj, fix);
  }
  if (p.research != null) {
    if (!isObj(p.research)) { delete p.research; fix(); }
    else repairResearch(p.research as unknown as Obj, fix);
  }
  if (p.strategy != null) {
    if (!isObj(p.strategy)) { delete p.strategy; fix(); }
    else repairStrategy(p.strategy as unknown as Obj, fix);
  }

  if (p.media != null) {
    if (!Array.isArray(p.media)) { delete p.media; fix(); }
    else {
      const ok = (p.media as unknown[]).filter((m): m is Obj => isObj(m) && typeof m.id === 'string' && (m.kind === 'video' || m.kind === 'audio'));
      if (ok.length !== p.media.length) fix();
      for (const m of ok) {
        if (typeof m.name !== 'string') m.name = m.kind === 'video' ? 'Video' : 'Music';
        if (typeof m.mime !== 'string') m.mime = '';
        for (const k of ['duration', 'width', 'height', 'bytes']) if (typeof m[k] !== 'number' || !Number.isFinite(m[k] as number) || (m[k] as number) < 0) m[k] = 0;
      }
      p.media = ok as unknown as Project['media'];
    }
  }
  if (p.reel != null) {
    if (!isObj(p.reel)) { delete p.reel; fix(); }
    else repairReel(p.reel as unknown as Obj, fix);
  }

  // Products, their surfaces and items
  if (!Array.isArray(p.products)) { p.products = []; fix(); }
  const ids = new Set<string>();
  const products: Product[] = [];
  for (const raw of p.products as unknown[]) {
    if (!isObj(raw)) { fix(); continue; }
    const pr = raw as unknown as Product & Obj;
    if (typeof pr.template !== 'string') { fix(); continue; }
    if (typeof pr.id !== 'string' || !pr.id) { pr.id = uid('pr'); fix(); }
    if (typeof pr.name !== 'string') { pr.name = 'Product'; fix(); }
    if (!isObj(pr.options)) { pr.options = {}; fix(); }
    for (const [k, v] of Object.entries(pr.options)) {
      const ok = typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
      if (!ok) { delete pr.options[k]; fix(); }
    }
    if (!isObj(pr.surfaces)) { pr.surfaces = {}; fix(); }
    for (const [sid, art] of Object.entries(pr.surfaces)) pr.surfaces[sid] = repairArt(art, ids, fix);
    // Every surface of the dieline has artwork (an option change in an older version could leave one out).
    let surfaces: ReturnType<typeof dielineOf>['surfaces'] = [];
    try { surfaces = dielineOf(pr).surfaces; } catch { surfaces = []; }
    for (const s of surfaces) if (!pr.surfaces[s.id]) { pr.surfaces[s.id] = blankArt(s.defaultGround); fix(); }
    products.push(pr);
  }
  if (!products.length) { products.push(makeProduct('can', 'Beverage can')); fix(); }
  p.products = products;
  return p;
}

const REEL_FRAMES = ['story', 'portrait', 'square', 'landscape'];
const CLIP_KINDS = ['logo', 'title', 'product', 'post', 'image', 'video'];
const TRANSITIONS = ['cut', 'fade', 'slide', 'zoom', 'wipe'];
const MOVES = ['none', 'in', 'out', 'left', 'right'];
const FILLS = ['primary', 'secondary', 'accent', 'neutral', 'background'];

/** A film keeps a frame and clips of known kinds, each with a sensible length and transition. */
function repairReel(r: Obj, fix: () => void) {
  if (!REEL_FRAMES.includes(r.frame as string)) { r.frame = 'story'; fix(); }
  if (!Array.isArray(r.clips)) { r.clips = []; fix(); }
  const seen = new Set<string>();
  const clips = (r.clips as unknown[]).filter((c): c is Obj => isObj(c) && CLIP_KINDS.includes(c.kind as string));
  if (clips.length !== (r.clips as unknown[]).length) fix();
  for (const c of clips) {
    if (typeof c.id !== 'string' || !c.id || seen.has(c.id)) { c.id = uid('cl'); fix(); }
    seen.add(c.id as string);
    if (typeof c.seconds !== 'number' || !Number.isFinite(c.seconds)) { c.seconds = 4; fix(); }
    c.seconds = Math.min(60, Math.max(0.5, c.seconds as number));
    if (!TRANSITIONS.includes(c.transition as string)) { c.transition = 'fade'; fix(); }
    if (c.move != null && !MOVES.includes(c.move as string)) { c.move = 'none'; fix(); }
    if (c.fit != null && c.fit !== 'fill' && c.fit !== 'fit') { c.fit = 'fill'; fix(); }
    if (c.fill != null && !FILLS.includes(c.fill as string)) { c.fill = 'primary'; fix(); }
    if (c.start != null && (typeof c.start !== 'number' || !Number.isFinite(c.start) || c.start < 0)) { c.start = 0; fix(); }
    for (const k of ['caption', 'productId', 'mode', 'style', 'ground', 'assetId', 'mediaId', 'title', 'subtitle']) if (c[k] != null && typeof c[k] !== 'string') { delete c[k]; fix(); }
  }
  r.clips = clips;
  if (r.music != null && typeof r.music !== 'string') { r.music = null; fix(); }
  if (r.volume != null && (typeof r.volume !== 'number' || !Number.isFinite(r.volume))) { r.volume = 0.8; fix(); }
  if (typeof r.volume === 'number') r.volume = Math.min(1, Math.max(0, r.volume));
}

const BOOK_FORMATS: BookFormat[] = ['a4', 'letter', 'slides'];
const BOOK_SECTIONS: BookSectionId[] = ['cover', 'contents', 'story', 'strategy', 'logo', 'variations', 'clearspace', 'misuse', 'colour', 'typography', 'graphics', 'icons', 'photography', 'illustration', 'applications', 'social', 'motion', 'stationery', 'contact'];
const ILLUSTRATION_STYLES = ['flat', 'soft', 'line', 'geometric', 'cut-paper'];

const PERSONA_FIELDS = ['name', 'age', 'role', 'quote', 'needs', 'frustrations', 'where'];
const HEX = /^#[0-9a-f]{6}$/i;
const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

/** Personas and competitors keep their text fields as strings; positions stay on the map. */
const RESEARCH_KINDS = new Set(['interview', 'survey', 'shelf', 'desk']);
function repairLaunch(l: Obj, fix: () => void) {
  if (l.day != null && (typeof l.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.day) || Number.isNaN(Date.parse(l.day)))) { delete l.day; fix(); }
  if (l.weeks != null && (typeof l.weeks !== 'number' || !Number.isFinite(l.weeks) || l.weeks < 1 || l.weeks > 12)) { delete l.weeks; fix(); }
  if (l.weeks != null && !Number.isInteger(l.weeks)) { l.weeks = Math.round(l.weeks as number); fix(); }
  if (l.off != null) {
    if (!Array.isArray(l.off)) { delete l.off; fix(); }
    else if ((l.off as unknown[]).some((x) => typeof x !== 'string')) { l.off = (l.off as unknown[]).filter((x) => typeof x === 'string'); fix(); }
  }
  for (const k of ['words', 'art'] as const) {
    if (l[k] == null) continue;
    if (!isObj(l[k])) { delete l[k]; fix(); continue; }
    for (const [key, v] of Object.entries(l[k] as Obj)) if (typeof v !== 'string') { delete (l[k] as Obj)[key]; fix(); }
  }
}

function repairResearch(r: Obj, fix: () => void) {
  const raw = Array.isArray(r.notes) ? (r.notes as unknown[]) : [];
  if (!Array.isArray(r.notes)) fix();
  const seen = new Set<string>();
  const notes = raw.filter(isObj).map((o) => {
    const n = o as Obj;
    let id = typeof n.id === 'string' && n.id ? n.id : '';
    if (!id || seen.has(id)) { id = `rn_${seen.size}_${Math.random().toString(36).slice(2, 8)}`; fix(); }
    seen.add(id);
    const str = (k: string) => (typeof n[k] === 'string' ? (n[k] as string) : '');
    const kind = RESEARCH_KINDS.has(n.kind as string) ? n.kind : 'interview';
    if (kind !== n.kind || typeof n.text !== 'string' || typeof n.source !== 'string' || typeof n.theme !== 'string' || typeof n.quote !== 'boolean') fix();
    return { id, kind, source: str('source'), text: str('text'), quote: n.quote === true, theme: str('theme') };
  });
  if (notes.length !== raw.length) fix();
  r.notes = notes;
  if (r.insights != null) {
    if (!isObj(r.insights)) { delete r.insights; fix(); }
    else for (const [k, v] of Object.entries(r.insights as Obj)) if (typeof v !== 'string') { delete (r.insights as Obj)[k]; fix(); }
  }
}

function repairStrategy(st: Obj, fix: () => void) {
  if (st.personas != null) {
    if (!Array.isArray(st.personas)) { delete st.personas; fix(); }
    else {
      const ok = (st.personas as unknown[]).filter(isObj).slice(0, 4).map((raw) => {
        const o = raw as Obj;
        return Object.fromEntries(PERSONA_FIELDS.map((k) => [k, typeof o[k] === 'string' ? o[k] : ''])) as Obj;
      });
      if (ok.length !== (st.personas as unknown[]).length) fix();
      st.personas = ok;
    }
  }
  if (st.competitors != null) {
    if (!Array.isArray(st.competitors)) { delete st.competitors; fix(); }
    else {
      const ok = (st.competitors as unknown[]).filter(isObj).slice(0, 6).map((raw) => {
        const o = raw as Obj;
        return { name: typeof o.name === 'string' ? o.name : '', colour: typeof o.colour === 'string' && HEX.test(o.colour) ? o.colour : '#888888', x: unit(o.x), y: unit(o.y), note: typeof o.note === 'string' ? o.note : '' };
      });
      if (ok.length !== (st.competitors as unknown[]).length) fix();
      st.competitors = ok;
    }
  }
  for (const k of ['axisX', 'axisY']) {
    if (st[k] == null) continue;
    const a = st[k];
    if (!Array.isArray(a) || a.length !== 2 || a.some((v) => typeof v !== 'string')) { delete st[k]; fix(); }
  }
  for (const k of ['x', 'y']) if (st[k] != null && (typeof st[k] !== 'number' || !Number.isFinite(st[k] as number))) { delete st[k]; fix(); }
  if (st.statement != null && typeof st.statement !== 'string') { delete st.statement; fix(); }
  if (st.category != null && typeof st.category !== 'string') { delete st.category; fix(); }
}

/**
 * Brand book settings: every field is optional (unset copy follows the brand), so anything of the
 * wrong shape is simply dropped and the book falls back to its suggestion for it.
 */
function repairBook(bk: Obj, fix: () => void) {
  const drop = (k: string) => { delete bk[k]; fix(); };
  if (bk.format != null && !BOOK_FORMATS.includes(bk.format as BookFormat)) drop('format');
  if (bk.illustration != null && !ILLUSTRATION_STYLES.includes(bk.illustration as string)) drop('illustration');
  for (const k of ['order', 'off'] as const) {
    if (bk[k] == null) continue;
    if (!Array.isArray(bk[k])) { drop(k); continue; }
    const ok = [...new Set((bk[k] as unknown[]).filter((v): v is BookSectionId => BOOK_SECTIONS.includes(v as BookSectionId)))];
    if (ok.length !== (bk[k] as unknown[]).length) fix();
    bk[k] = ok;
  }
  for (const k of ['mission', 'vision', 'contact', 'website', 'edition'] as const) if (bk[k] != null && typeof bk[k] !== 'string') drop(k);
  for (const k of ['tone', 'voiceDo', 'voiceDont'] as const) {
    if (bk[k] == null) continue;
    if (!Array.isArray(bk[k])) { drop(k); continue; }
    const ok = (bk[k] as unknown[]).filter((v): v is string => typeof v === 'string');
    if (ok.length !== (bk[k] as unknown[]).length) fix();
    bk[k] = ok;
  }
  if (bk.values != null) {
    if (!Array.isArray(bk.values)) drop('values');
    else {
      const ok = (bk.values as unknown[]).filter((v): v is Obj => isObj(v)).map((v) => ({ title: typeof v.title === 'string' ? v.title : '', text: typeof v.text === 'string' ? v.text : '' }));
      if (ok.length !== (bk.values as unknown[]).length) fix();
      bk.values = ok;
    }
  }
  for (const k of ['mockups', 'boardMockups'] as const) if (bk[k] != null && typeof bk[k] !== 'boolean') drop(k);
}

function repairArt(raw: unknown, ids: Set<string>, fix: () => void): SurfaceArt {
  if (!isObj(raw)) { fix(); return blankArt(null); }
  if (!Array.isArray(raw.elements)) { raw.elements = []; fix(); }
  if (raw.background != null && typeof raw.background !== 'string') { raw.background = null; fix(); }
  const out: Element[] = [];
  for (const el of raw.elements as unknown[]) {
    const r = repairElement(el, ids, fix);
    if (r) out.push(r);
  }
  raw.elements = out;
  return raw as unknown as SurfaceArt;
}

const num = (v: unknown, d: number, fix: () => void, ok: (n: number) => boolean = () => true) => {
  if (typeof v === 'number' && Number.isFinite(v) && ok(v)) return v;
  fix();
  return d;
};

function repairElement(raw: unknown, ids: Set<string>, fix: () => void): Element | null {
  if (!isObj(raw) || !TYPES.includes(raw.type as ElementType)) { fix(); return null; }
  const type = raw.type as ElementType;
  // Fields an older or damaged item lacks come from a fresh item of its type.
  const def = makeElement(type) as unknown as Obj;
  for (const [k, v] of Object.entries(def)) if (!(k in raw) || (raw[k] === undefined && v !== undefined)) raw[k] = v;
  if (typeof raw.id !== 'string' || !raw.id || ids.has(raw.id)) { raw.id = uid(type.slice(0, 3)); fix(); }
  ids.add(raw.id as string);
  raw.x = num(raw.x, 0, fix);
  raw.y = num(raw.y, 0, fix);
  raw.w = num(raw.w, 100, fix, (n) => n > 0);
  raw.h = num(raw.h, 100, fix, (n) => n > 0);
  raw.rotation = num(raw.rotation, 0, fix);
  raw.opacity = Math.max(0, Math.min(1, num(raw.opacity, 1, fix)));
  if (typeof raw.name !== 'string') raw.name = def.name;
  if (type === 'text') {
    const t = raw as unknown as TextElement & Obj;
    if (typeof t.text !== 'string') { t.text = String(t.text ?? ''); fix(); }
    const st = isObj(t.style) ? t.style : (fix(), {});
    t.style = textStyle(st as Partial<TextElement['style']>);
    const s = t.style as unknown as Obj;
    if (typeof s.fontFamily !== 'string' || !s.fontFamily) { s.fontFamily = 'inter'; fix(); }
    s.fontSize = num(s.fontSize, 12, fix, (n) => n > 0 && n < 5000);
    s.leading = num(s.leading, (s.fontSize as number) * 1.25, fix, (n) => n > 0 && n < 10000);
    s.weight = num(s.weight, 400, fix, (n) => n >= 1 && n <= 1000);
    s.tracking = num(s.tracking, 0, fix);
    s.wordSpacing = num(s.wordSpacing, 0, fix);
    if (!isObj(s.axes)) { s.axes = {}; fix(); }
    for (const [k, v] of Object.entries(s.axes as Obj)) if (typeof v !== 'number' || !Number.isFinite(v)) { delete (s.axes as Obj)[k]; fix(); }
    if (!isObj(s.features)) { s.features = {}; fix(); }
    t.columns = Math.max(1, Math.min(12, Math.round(num(t.columns, 1, fix))));
    t.columnGap = num(t.columnGap, 12, fix, (n) => n >= 0);
    t.inset = num(t.inset, 0, fix, (n) => n >= 0);
  }
  if (type === 'nutrition' && repairNutrition(raw)) fix();
  if (type === 'qr' && repairQr(raw)) fix();
  return raw as unknown as Element;
}
