import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import type { BrushType, Element, ID, OptionValue, Project, SurfaceKey } from '../model/types';
import { createStarterProject } from '../model/defaults';
import { findElement, surfaceElementsDraft, surfaceKey } from '../model/surfaces';
import { cloneElement, makeProduct, blankArt } from '../model/factory';
import { idbGet, idbSet } from '../lib/idb';
import { dielineOf, getTemplate, optionsOf } from '../products';
import { refitArt } from '../model/refit';
import { guessJarFill } from '../products/packaging';
import { brandCopy } from '../model/brands';
import { uid } from '../lib/random';
import { normalizeProject } from '../model/normalize';
import { unlistedFaces } from '../engine/fonts';
import type { IncomingBrief } from '../lib/incomingBrief';

export type View = 'identity' | 'design' | '3d' | 'board' | 'book' | 'social' | 'film' | 'deliver';

export type Tool =
  | 'select' | 'node' | 'hand' | 'zoom'
  | 'text' | 'rect' | 'ellipse' | 'polygon' | 'line' | 'pen' | 'image'
  | 'brush' | 'eraser'
  | 'pattern' | 'gradient' | 'logo' | 'barcode' | 'qr' | 'nutrition';

export interface BrushSettings {
  type: BrushType;
  size: number;
  opacity: number;
  color: string;
  flow: number;
  hardness: number;
  grain: number;
  wetness: number;
  angle: number;
  stabilizer: number;
  pressure: boolean;
}

export type RightTab = 'item' | 'type' | 'product' | 'fonts';
export type LeftTab = 'products' | 'layers' | 'brand' | 'assets';

/** Dieline overlay switches (per browser). */
export interface Overlays {
  cut: boolean; folds: boolean; bleed: boolean; safe: boolean; panels: boolean; dims: boolean; zones: boolean; context: boolean; snap: boolean;
}

const OVERLAY_DEFAULTS: Overlays = { cut: true, folds: true, bleed: true, safe: true, panels: true, dims: true, zones: true, context: true, snap: true };

function loadOverlays(): Overlays {
  try { return { ...OVERLAY_DEFAULTS, ...JSON.parse(localStorage.getItem('brs.overlays') || '{}') }; } catch { return OVERLAY_DEFAULTS; }
}

interface State {
  project: Project;
  past: Project[];
  future: Project[];
  rev: number;

  view: View;
  product: ID;
  surface: string;
  selection: ID[];
  tool: Tool;
  zoom: number;
  fitRequest: number;
  brush: BrushSettings;
  leftTab: LeftTab;
  leftOpen: boolean;
  rightTab: RightTab;
  textEditing: ID | null;
  clipboard: Element[];
  toast: { text: string; kind: 'info' | 'error' } | null;
  exportOpen: boolean;
  galleryOpen: boolean;
  /** The start screen (first visit, or File › Start screen). */
  startOpen: boolean;
  /** A brief handed over in the link (#brief=…), waiting on the start screen until a direction is chosen. */
  incomingBrief: IncomingBrief | null;
  overlays: Overlays;
  ready: boolean;

  update: (recipe: (draft: Draft<Project>) => void, opts?: { history?: boolean }) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  /** Open another project. `undoable`: Undo brings back the one it replaced (opening a file, New). */
  replaceProject: (p: Project, opts?: { undoable?: boolean }) => void;

  setView: (v: View) => void;
  setProduct: (id: ID, surface?: string) => void;
  setSurface: (id: string) => void;
  select: (ids: ID[]) => void;
  setTool: (t: Tool) => void;
  setZoom: (z: number) => void;
  requestFit: () => void;
  setBrush: (b: Partial<BrushSettings>) => void;
  setLeftTab: (t: LeftTab) => void;
  setLeftOpen: (open: boolean) => void;
  setRightTab: (t: RightTab) => void;
  setTextEditing: (id: ID | null) => void;
  setExportOpen: (open: boolean) => void;
  setGalleryOpen: (open: boolean) => void;
  setStartOpen: (open: boolean) => void;
  setOverlay: (p: Partial<Overlays>) => void;
  notify: (text: string, kind?: 'info' | 'error') => void;

  updateElement: (id: ID, patch: Partial<Element> | ((el: Draft<Element>) => void), opts?: { history?: boolean }) => void;
  addElement: (key: SurfaceKey, el: Element, select?: boolean) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  copySelection: () => void;
  paste: (key: SurfaceKey) => void;
  arrange: (dir: 'front' | 'back' | 'forward' | 'backward') => void;
  addGuide: (key: SurfaceKey, axis: 'x' | 'y', pos: number) => void;
  moveGuide: (key: SurfaceKey, axis: 'x' | 'y', index: number, pos: number, opts?: { history?: boolean }) => void;
  removeGuide: (key: SurfaceKey, axis: 'x' | 'y', index: number) => void;
  clearGuides: (keys: SurfaceKey[]) => void;

  addProduct: (templateId: string, options?: Record<string, OptionValue>) => ID;
  duplicateProduct: (id: ID) => void;
  deleteProduct: (id: ID) => void;
  setOption: (productId: ID, key: string, value: OptionValue, opts?: { history?: boolean }) => void;
}

const HISTORY_LIMIT = 150;
let lastHistoryAt = 0;

const starter = createStarterProject();

/** Make sure every surface of a product has an art record (after option changes). */
function syncSurfaces(d: Draft<Project>, productId: ID) {
  const p = d.products.find((x) => x.id === productId);
  if (!p) return;
  for (const s of dielineOf(p as Project['products'][number]).surfaces) if (!p.surfaces[s.id]) p.surfaces[s.id] = blankArt(s.defaultGround);
}

export const useStore = create<State>((set, get) => ({
  project: starter,
  past: [],
  future: [],
  rev: 0,

  view: 'design',
  product: starter.products[0]?.id ?? '',
  surface: starter.products[0] ? dielineOf(starter.products[0]).surfaces[0]?.id ?? '' : '',
  selection: [],
  tool: 'select',
  zoom: 1,
  fitRequest: 0,
  brush: { type: 'ink', size: 6, opacity: 1, color: '#16151a', flow: 0.8, hardness: 0.7, grain: 0.3, wetness: 0.5, angle: 30, stabilizer: 0.35, pressure: true },
  leftTab: 'products',
  leftOpen: typeof window === 'undefined' ? true : window.innerWidth > 900,
  rightTab: 'item',
  textEditing: null,
  clipboard: [],
  toast: null,
  exportOpen: false,
  galleryOpen: false,
  startOpen: false,
  incomingBrief: null,
  overlays: loadOverlays(),
  ready: false,

  update: (recipe, opts) => {
    const { project, past } = get();
    const next = produce(project, recipe);
    if (next === project) return;
    const now = performance.now();
    const burst = now - lastHistoryAt < 300;
    lastHistoryAt = now;
    if (opts?.history === false || (burst && past.length)) set({ project: next, future: [], rev: get().rev + 1 });
    else set({ project: next, past: [...past.slice(-HISTORY_LIMIT), project], future: [], rev: get().rev + 1 });
  },
  checkpoint: () => {
    const { project, past } = get();
    if (past[past.length - 1] === project) return;
    set({ past: [...past.slice(-HISTORY_LIMIT), project], future: [] });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    let prev = past[past.length - 1];
    let rest = past.slice(0, -1);
    if (prev === project && rest.length) { prev = rest[rest.length - 1]; rest = rest.slice(0, -1); }
    set({ project: prev, past: rest, future: [project, ...future], rev: get().rev + 1 });
    get().setProduct(get().product, get().surface);
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], past: [...past, project], future: future.slice(1), rev: get().rev + 1 });
    get().setProduct(get().product, get().surface);
  },
  replaceProject: (p, opts) => {
    const first = p.products[0];
    const old = get().project;
    // Opening a file or starting afresh keeps the project it replaced one Undo away (and a copy in
    // this browser), instead of losing it to the next autosave.
    if (opts?.undoable) void idbSet('projects', PREVIOUS_KEY, old).catch(() => undefined);
    const past = opts?.undoable ? [...get().past, old].slice(-HISTORY_LIMIT) : [];
    set({ project: p, past, future: [], selection: [], textEditing: null, rev: get().rev + 1, product: first?.id ?? '', surface: first ? dielineOf(first).surfaces[0]?.id ?? '' : '' });
    get().requestFit();
  },

  // In 3D the inspector shows the product (its options change the model); item tabs don't apply.
  setView: (view) => set({ view, selection: [], textEditing: null, tool: 'select', ...(view === '3d' && (get().rightTab === 'item' || get().rightTab === 'type') ? { rightTab: 'product' as const } : {}) }),
  setProduct: (id, surface) => {
    const p = get().project.products.find((x) => x.id === id) ?? get().project.products[0];
    if (!p) { set({ product: '', surface: '' }); return; }
    const ids = dielineOf(p).surfaces.map((s) => s.id);
    const sid = surface && ids.includes(surface) ? surface : ids.includes(get().surface) && p.id === get().product ? get().surface : ids[0] ?? '';
    const changed = p.id !== get().product || sid !== get().surface;
    set({ product: p.id, surface: sid, ...(changed ? { selection: [], textEditing: null } : {}) });
  },
  setSurface: (surface) => set({ surface, selection: [], textEditing: null }),
  select: (selection) => set({ selection, textEditing: get().textEditing && selection.includes(get().textEditing!) ? get().textEditing : null }),
  setTool: (tool) => set({ tool }),
  setZoom: (zoom) => set({ zoom: Math.max(0.05, Math.min(32, zoom)) }),
  requestFit: () => set({ fitRequest: get().fitRequest + 1 }),
  setBrush: (b) => set({ brush: { ...get().brush, ...b } }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setLeftOpen: (leftOpen) => set({ leftOpen }),
  setRightTab: (rightTab) => set({ rightTab }),
  setTextEditing: (textEditing) => set({ textEditing }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setGalleryOpen: (galleryOpen) => set({ galleryOpen }),
  setStartOpen: (startOpen) => set({ startOpen }),
  setOverlay: (p) => {
    const overlays = { ...get().overlays, ...p };
    set({ overlays });
    try { localStorage.setItem('brs.overlays', JSON.stringify(overlays)); } catch { /* storage unavailable */ }
  },
  notify: (text, kind = 'info') => {
    set({ toast: { text, kind } });
    // Long and error messages stay up long enough to be read.
    const ms = Math.max(kind === 'error' ? 6500 : 3800, text.split(/\s+/).length * 320);
    setTimeout(() => { if (get().toast?.text === text) set({ toast: null }); }, Math.min(ms, 15000));
  },

  updateElement: (id, patch, opts) => {
    get().update((d) => {
      const loc = findElement(d as Project, id);
      if (!loc) return;
      const els = surfaceElementsDraft(d as Project, loc.key)!;
      const el = els[loc.index] as Draft<Element>;
      if (typeof patch === 'function') patch(el);
      else Object.assign(el, patch);
    }, opts);
  },
  addElement: (key, el, select = true) => {
    get().update((d) => { surfaceElementsDraft(d as Project, key)?.push(el as Draft<Element>); });
    if (select) set({ selection: [el.id] });
  },
  deleteSelection: () => {
    const ids = new Set(get().selection);
    if (!ids.size) return;
    get().update((d) => {
      for (const p of d.products) for (const art of Object.values(p.surfaces)) {
        for (let i = art.elements.length - 1; i >= 0; i--) if (ids.has(art.elements[i].id) && !art.elements[i].locked) art.elements.splice(i, 1);
      }
    });
    set({ selection: [], textEditing: null });
  },
  duplicateSelection: () => {
    const { project, selection } = get();
    const created: ID[] = [];
    get().update((d) => {
      for (const id of selection) {
        const loc = findElement(project, id);
        if (!loc) continue;
        const copy = cloneElement(loc.el, 8, 8);
        created.push(copy.id);
        surfaceElementsDraft(d as Project, loc.key)?.push(copy as Draft<Element>);
      }
    });
    set({ selection: created });
  },
  copySelection: () => {
    const { project, selection } = get();
    const els = selection.map((id) => findElement(project, id)?.el).filter(Boolean) as Element[];
    set({ clipboard: els.map((e) => JSON.parse(JSON.stringify(e))) });
  },
  paste: (key) => {
    const clip = get().clipboard;
    if (!clip.length) return;
    const copies = clip.map((e) => cloneElement(e, 8, 8));
    get().update((d) => { const els = surfaceElementsDraft(d as Project, key); if (els) els.push(...(copies as Draft<Element>[])); });
    set({ selection: copies.map((c) => c.id), clipboard: copies });
  },
  arrange: (dir) => {
    const { selection } = get();
    get().update((d) => {
      for (const id of selection) {
        const loc = findElement(d as Project, id);
        if (!loc) continue;
        const els = surfaceElementsDraft(d as Project, loc.key)!;
        const [el] = els.splice(loc.index, 1);
        const to = dir === 'front' ? els.length : dir === 'back' ? 0 : dir === 'forward' ? Math.min(els.length, loc.index + 1) : Math.max(0, loc.index - 1);
        els.splice(to, 0, el);
      }
    });
  },
  addGuide: (key, axis, pos) => {
    get().update((d) => {
      if (!d.guides) d.guides = {};
      if (!d.guides[key]) d.guides[key] = { x: [], y: [] };
      d.guides[key][axis].push(+pos.toFixed(3));
    });
  },
  moveGuide: (key, axis, index, pos, opts) => {
    get().update((d) => {
      const g = d.guides?.[key];
      if (g && index < g[axis].length) g[axis][index] = +pos.toFixed(3);
    }, opts);
  },
  removeGuide: (key, axis, index) => {
    get().update((d) => { const g = d.guides?.[key]; if (g) g[axis].splice(index, 1); });
  },
  clearGuides: (keys) => {
    get().update((d) => { for (const k of keys) if (d.guides?.[k]) delete d.guides[k]; });
  },

  addProduct: (templateId, options = {}) => {
    // A jar starts out holding what the brand sells (beans for a roaster), when its words say.
    if (templateId === 'jar' && options.fillKind === undefined) {
      const brand = get().project.brand;
      const fill = guessJarFill(`${brand.name} ${brandCopy(brand).descriptor} ${brand.tagline}`);
      if (fill) options = { ...options, fillKind: fill };
    }
    // A roaster's mug is poured: a latte with a heart.
    if (templateId === 'mug' && options.drink === undefined && guessJarFill(`${get().project.brand.name} ${brandCopy(get().project.brand).descriptor} ${get().project.brand.tagline}`) === 'beans') options = { ...options, drink: 'latte' };
    // A roaster's pouch gets the one-way valve fresh beans need.
    if (templateId === 'pouch' && options.valve === undefined && guessJarFill(`${get().project.brand.name} ${brandCopy(get().project.brand).descriptor} ${get().project.brand.tagline}`) === 'beans') options = { ...options, valve: true };
    const p = makeProduct(templateId, undefined, options);
    const count = get().project.products.filter((x) => x.template === templateId).length;
    if (count) p.name = `${p.name} ${count + 1}`;
    get().update((d) => { d.products.push(p); });
    get().setProduct(p.id);
    get().requestFit();
    return p.id;
  },
  duplicateProduct: (id) => {
    const src = get().project.products.find((p) => p.id === id);
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src)) as typeof src;
    copy.id = uid('pr');
    copy.name = `${src.name} copy`;
    for (const art of Object.values(copy.surfaces)) art.elements = art.elements.map((e) => cloneElement(e));
    get().update((d) => { d.products.splice(d.products.findIndex((p) => p.id === id) + 1, 0, copy); });
    get().setProduct(copy.id);
  },
  deleteProduct: (id) => {
    const list = get().project.products;
    const i = list.findIndex((p) => p.id === id);
    if (i < 0) return;
    get().update((d) => { d.products.splice(i, 1); });
    const next = get().project.products[Math.max(0, i - 1)];
    if (next) get().setProduct(next.id); else set({ product: '', surface: '' });
  },
  setOption: (productId, key, value, opts) => {
    get().update((d) => {
      const p = d.products.find((x) => x.id === productId);
      if (!p) return;
      const t = getTemplate(p.template);
      const before = dielineOf(p as Project['products'][number]);
      // Replace the options object so the dieline cache sees the change.
      const next = { ...p.options, [key]: value };
      const adj = t.adjust ? t.adjust(key, { ...optionsOf({ ...(p as Project['products'][number]), options: next }) }) : {};
      p.options = { ...next, ...adj };
      // A size or shape change keeps the artwork in place on the resized surfaces.
      refitArt(p.surfaces, before, dielineOf(p as Project['products'][number]));
      syncSurfaces(d, productId);
    }, opts);
    get().setProduct(productId, get().surface);
  },
}));

/* -------------------------------------------------------------------------- */
/* Persistence (IndexedDB autosave)                                            */
/* -------------------------------------------------------------------------- */

const AUTOSAVE_KEY = 'autosave';
/** The project the last Open / New replaced. */
const PREVIOUS_KEY = 'autosave-previous';
let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** The stored autosave as it is: safe mode keeps it aside instead of opening it. */
export async function rawAutosave(): Promise<unknown> {
  try { return await idbGet<unknown>('projects', AUTOSAVE_KEY); } catch { return null; }
}

/*
 * Safe mode. A project that crashes or freezes the tab while it opens would do so again on every
 * reload (it is the autosave), so opening is marked as in progress until the project is on screen.
 * If the last opening in this tab never finished (or the address ends in ?safe), the next start
 * does not open the autosave. The mark is per tab (session storage survives a reload, even of a
 * crashed tab), so another tab opening at the same moment never sets it off. A frozen tab that was
 * closed leaves its mark in local storage too: a tab started more than 30 s after an opening that
 * never finished starts in safe mode (an opening takes seconds, and a tab closed or reloaded
 * normally takes its mark away).
 */
const OPENING = 'brs.opening';
const OPENING_TABS = 'brs.openingTabs';
const TAB = Math.random().toString(36).slice(2, 10);
const MARK_LIFE = 10 * 60_000;
function openingTabs(): Record<string, number> {
  try { const v = JSON.parse(localStorage.getItem(OPENING_TABS) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, number> : {}; } catch { return {}; }
}
function setOpeningTabs(tabs: Record<string, number>) {
  try { if (Object.keys(tabs).length) localStorage.setItem(OPENING_TABS, JSON.stringify(tabs)); else localStorage.removeItem(OPENING_TABS); } catch { /* storage blocked */ }
}
/** 'crash': the last opening stopped the app; 'forced': the address asked for it (?safe). */
export function startInSafeMode(): 'crash' | 'forced' | false {
  const forced = /[?&]safe\b/.test(location.search);
  const now = Date.now();
  let safe = false;
  try {
    const t = Number(sessionStorage.getItem(OPENING));
    safe = t > 0 && now - t < MARK_LIFE;
  } catch { /* storage blocked */ }
  const tabs = openingTabs();
  for (const [tab, t] of Object.entries(tabs)) {
    const age = now - Number(t);
    if (!(age >= 0 && age < MARK_LIFE)) delete tabs[tab];
    else if (age > 30_000) { safe = true; delete tabs[tab]; }
  }
  setOpeningTabs(tabs);
  return safe ? 'crash' : forced ? 'forced' : false;
}
export function markOpening(on: boolean) {
  try { if (on) sessionStorage.setItem(OPENING, String(Date.now())); else sessionStorage.removeItem(OPENING); } catch { /* storage blocked */ }
  const tabs = openingTabs();
  if (on) tabs[TAB] = Date.now(); else delete tabs[TAB];
  setOpeningTabs(tabs);
}

const RECOVERED_KEY = 'autosave-recovered';
/** Safe mode keeps the project that would not open under its own key, so nothing overwrites it. */
export async function keepRecoveredAutosave(raw: unknown): Promise<boolean> {
  try { await idbSet('projects', RECOVERED_KEY, raw); return true; } catch { return false; }
}
/** The project safe mode kept, if any (File › Open the project safe mode kept). */
export async function recoveredAutosave(): Promise<unknown> {
  try { return await idbGet<unknown>('projects', RECOVERED_KEY); } catch { return null; }
}
/** The project the last Open / New replaced, if any. */
export async function previousProject(): Promise<unknown> {
  try { return await idbGet<unknown>('projects', PREVIOUS_KEY); } catch { return null; }
}

export async function loadAutosave(): Promise<Project | null> {
  const raw = await rawAutosave();
  if (!raw) return null;
  try {
    const repairs = { count: 0 };
    const p = normalizeProject(raw, repairs);
    if (repairs.count) useStore.getState().notify(`Repaired ${repairs.count} problem${repairs.count === 1 ? '' : 's'} in the autosaved project.`);
    return p;
  } catch {
    return null;
  }
}

/*
 * Two tabs of the app share one autosave. The tab that saves tells the others; a tab that has been
 * overtaken stops autosaving (its older copy would overwrite the newer work) and says so when it is
 * edited, until it is reloaded.
 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('brs.autosave') : null;
let overtaken = false;
let overtakenToldAt = 0;
channel?.addEventListener('message', (e: MessageEvent) => {
  if ((e.data as { tab?: string } | null)?.tab && e.data.tab !== TAB) overtaken = true;
});
function tellOvertaken() {
  if (Date.now() - overtakenToldAt < 60_000) return;
  overtakenToldAt = Date.now();
  useStore.getState().notify('This project was saved from another tab, so changes in this tab are not autosaved (they would overwrite that work). Reload this tab to carry on with the latest version, or save a project file to keep these changes.', 'error');
}

let saving = false;
function saveNow(project: Project) {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (overtaken) { tellOvertaken(); return; }
  saving = true;
  void idbSet('projects', AUTOSAVE_KEY, project)
    .then(() => { autosaveWarned.clear(); channel?.postMessage({ tab: TAB }); })
    .catch(autosaveFailed)
    .finally(() => { saving = false; });
}

let pending: Project | null = null;
export function startAutosave() {
  let last = useStore.getState().project;
  useStore.subscribe((s) => {
    if (s.project === last) return;
    last = s.project;
    pending = last;
    if (overtaken) { tellOvertaken(); return; }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      pending = null;
      // Uploaded fonts the designs use are listed in the project (that change saves in turn).
      const extra = unlistedFaces(last);
      // (Set directly: not an undo step, and the redo list is kept.)
      if (extra.length) { useStore.setState((st) => ({ project: produce(st.project, (d) => { d.fonts.push(...extra); }) })); return; }
      saveNow(last);
    }, 700);
  });
  // Closing or hiding the tab saves at once: the last edits would otherwise wait for a timer that
  // never fires. (A write started here usually completes; the page is kept alive for it.)
  // (Even while a save is in flight: IndexedDB runs writes to one store in order.)
  const flush = () => { if (pending) { const p = pending; pending = null; saveNow(p); } };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/** Autosave failures are told once per kind (storage full, unstorable data …), not on every save. */
const autosaveWarned = new Set<string>();
function autosaveFailed(err: unknown) {
  const kind = (err as Error | undefined)?.name || 'Error';
  if (autosaveWarned.has(kind)) return;
  autosaveWarned.add(kind);
  console.warn('Branding Studio autosave failed:', err);
  const why = kind === 'QuotaExceededError' ? 'this browser’s storage is full (large photos take the most room)'
    : kind === 'DataCloneError' ? 'part of the project could not be stored'
    : (err as Error | undefined)?.message || 'the browser refused to store it';
  useStore.getState().notify(`Autosave failed: ${why}. Save a project file (File › Save project file) to keep your work.`, 'error');
}

// A page closed or reloaded normally was not frozen (a frozen page runs no handlers).
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => markOpening(false));

export const getState = () => useStore.getState();
export const activeSurfaceKey = () => surfaceKey(useStore.getState().product, useStore.getState().surface);
