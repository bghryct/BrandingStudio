import React, { Suspense, lazy, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useStore, type View, loadAutosave, startAutosave, rawAutosave, startInSafeMode, markOpening, keepRecoveredAutosave, recoveredAutosave } from './store/store';
import { ensureFamily, preferFallbacks } from './engine/fonts';
import { ensureHyphenation } from './engine/hyphenate';
import { takeBriefFromLocation } from './lib/incomingBrief';
import { TopBar } from './ui/TopBar';
import { Toolbar } from './ui/Toolbar';
import { BrushBar } from './ui/BrushBar';
import { StatusBar } from './ui/StatusBar';
import { LeftPanel } from './ui/panels/LeftPanel';
import { RightPanel } from './ui/panels/RightPanel';
import { Editor } from './ui/canvas/Editor';
import { restoreProjectFonts, saveProjectFile, downloadBlob } from './ui/projectIO';
import { Toast } from './ui/Toast';
import { StartScreen } from './ui/StartScreen';
import { ShortcutsHelp } from './ui/ShortcutsHelp';
import { BrushPanel } from './ui/brush';
import { useScene3D } from './ui/scene3d';
import { createBlankProject } from './model/defaults';

/** Decided once per page load, before any effect marks this opening as in progress. */
const SAFE_MODE = startInSafeMode();

const Viewer3D = lazy(() => import('./ui/Viewer3D'));
const BrandBoard = lazy(() => import('./ui/BrandBoard'));
const ExportDialog = lazy(() => import('./ui/ExportDialog'));
const TemplateGallery = lazy(() => import('./ui/TemplateGallery'));
const BrandBook = lazy(() => import('./ui/BrandBook'));
const IdentityView = lazy(() => import('./ui/IdentityView'));
const SocialView = lazy(() => import('./ui/SocialView'));
const DeliverView = lazy(() => import('./ui/DeliverView'));
const FilmView = lazy(() => import('./ui/FilmView'));

/** The whole app sits inside a last-resort boundary, so no render error ever leaves a blank screen. */
export default function App() {
  // ⌘1 … ⌘8 switch views (outside text fields).
  useEffect(() => {
    const order: View[] = ['identity', 'design', '3d', 'board', 'book', 'social', 'film', 'deliver'];
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= order.length) { e.preventDefault(); useStore.getState().setView(order[n - 1]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load the autosave once, outside the boundary: recovering from a crash must not reload it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let autosave = true;
      try {
        if (SAFE_MODE) await openInSafeMode((on) => { autosave = on; });
        else {
          markOpening(true);
          const saved = await loadAutosave();
          if (cancelled) return;
          if (saved) {
            useStore.getState().replaceProject(saved);
            await restoreProjectFonts(saved);
          }
          // A first visit opens on the start screen (starter brands, blank, open a file).
          let started = false;
          try { started = !!localStorage.getItem('brs.started'); } catch { /* storage blocked */ }
          if (!saved && !started) useStore.getState().setStartOpen(true);
          // A brief in the link (from ClientGrab, say) opens the start screen on three directions for it.
          const brief = takeBriefFromLocation();
          if (brief) useStore.setState({ incomingBrief: brief, startOpen: true });
        }
      } catch (e) {
        console.error('Branding Studio could not open the autosaved project:', e);
        useStore.getState().notify('The autosaved project could not be opened; a starter project is shown instead.', 'error');
      }
      useStore.setState({ ready: true });
      if (autosave) startAutosave();
      // Opening finished once the project has been drawn: a timer runs after React's render, and only
      // if that render didn't freeze the page. (Not an animation frame: those never come in a
      // background tab, and a project opened there would look like one that never finished.)
      setTimeout(() => markOpening(false), 1000);
    })();
    // Characters a face lacks are filled in from the brand kit's typefaces first.
    const prefer = () => { const f = useStore.getState().project.brand.fonts; preferFallbacks([f.body, f.headline, f.accent]); };
    prefer();
    const unsub = useStore.subscribe((st, prev) => { if (st.project.brand.fonts !== prev.project.brand.fonts) prefer(); });
    // Warm the faces the starter brand uses and the hyphenation patterns.
    const kit = useStore.getState().project.brand;
    for (const f of [kit.fonts.headline, kit.fonts.body, kit.fonts.accent, 'inter']) void ensureFamily(f);
    void ensureHyphenation('en-us');
    // A brief that arrives while the studio is already open.
    const onHash = () => { const brief = takeBriefFromLocation(); if (brief) useStore.setState({ incomingBrief: brief, startOpen: true }); };
    window.addEventListener('hashchange', onHash);
    return () => { cancelled = true; unsub(); window.removeEventListener('hashchange', onHash); };
  }, []);

  return (
    <AppRecover>
      <Workspace />
    </AppRecover>
  );
}

/**
 * The last opening stopped the app (it crashed or froze while the autosaved project was drawn):
 * keep that project aside (File › Open the project safe mode kept) and hand it over as a file,
 * rather than open it again. Autosave stays off when it could be neither kept nor downloaded, so
 * the starter project never overwrites it.
 */
async function openInSafeMode(setAutosave: (on: boolean) => void) {
  const raw = await rawAutosave();
  if (!raw) return;
  // Asked for by the address (?safe) with a project already kept aside: that one stays (reloading
  // the address would otherwise replace it with whatever was autosaved in safe mode since).
  const kept = SAFE_MODE === 'forced' && (await recoveredAutosave()) ? true : await keepRecoveredAutosave(raw);
  let json: string | null = null;
  try { json = JSON.stringify({ format: 'branding-studio', version: 1, savedAt: new Date().toISOString(), project: raw, fonts: [] }); } catch { /* too large for one string */ }
  // Downloaded once per project and tab (an address ending in ?safe would otherwise download it on
  // every reload).
  const sig = `${(raw as { id?: unknown }).id ?? ''}:${json?.length ?? 0}`;
  let handed = false;
  try { handed = sessionStorage.getItem('brs.safeHanded') === sig; sessionStorage.setItem('brs.safeHanded', sig); } catch { /* storage blocked */ }
  let downloaded = handed;
  if (json && !handed) {
    try { downloadBlob(new Blob([json], { type: 'application/json' }), 'autosaved-project.brand.json'); downloaded = true; } catch { /* too large */ }
  }
  setAutosave(kept || downloaded);
  const where = [
    downloaded ? (handed ? 'it was downloaded as autosaved-project.brand.json' : 'it has been downloaded as autosaved-project.brand.json') : '',
    kept ? 'it is kept in this browser (File › Open the project safe mode kept)' : '',
  ].filter(Boolean).join(', and ');
  useStore.getState().notify(kept || downloaded
    ? `Safe mode: your last project stopped the app while opening, so it was not opened again. ${where.charAt(0).toUpperCase()}${where.slice(1)}.`
    : 'Safe mode: your last project stopped the app while opening, so it was not opened again. It stays in this browser’s autosave and autosave is off for now: save a project file to keep new work.', 'error');
}

function Workspace() {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const exportOpen = useStore((s) => s.exportOpen);
  const galleryOpen = useStore((s) => s.galleryOpen);
  const ready = useStore((s) => s.ready);
  const left = useStore((s) => s.leftOpen);
  const setLeft = useStore((s) => s.setLeftOpen);
  const [right, setRight] = useState(() => window.innerWidth > 700);

  const editing = view === 'design';
  const scenePanel = useScene3D((s) => s.panel);
  const leftShown = view === '3d' ? scenePanel : left;
  const toggleLeft = () => (view === '3d' ? useScene3D.getState().set({ panel: !scenePanel }) : setLeft(!left));
  return (
    <div className="flex h-full flex-col bg-ink-950 text-ink-100">
      <Guard label="top bar" className="h-11 border-b border-ink-700">
        <TopBar onToggleLeft={toggleLeft} onToggleRight={() => setRight(!right)} leftOpen={leftShown} rightOpen={right} />
      </Guard>
      <div className="relative flex min-h-0 flex-1">
        {left && (view === 'design' || view === 'board' || view === 'social') && <Guard label="left panel" className="w-[248px] border-r border-ink-700"><LeftPanel /></Guard>}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <Recover>
            {editing && (tool === 'brush' || tool === 'eraser') && <BrushBar />}
            <div className="relative flex min-h-0 flex-1">
              {editing && <Toolbar />}
              <div className="relative min-w-0 flex-1">
                {editing && <Editor />}
                {editing && (tool === 'brush' || tool === 'eraser') && <BrushPanel />}
                <Suspense fallback={<Loading />}>
                  {view === '3d' && <Viewer3D />}
                  {view === 'board' && <BrandBoard />}
                  {view === 'identity' && <IdentityView />}
                  {view === 'book' && <BrandBook />}
                  {view === 'social' && <SocialView />}
                  {view === 'film' && <FilmView />}
                  {view === 'deliver' && <DeliverView />}
                </Suspense>
              </div>
            </div>
            {(editing || view === '3d') && <StatusBar />}
          </Recover>
          {/* Until the autosave is in, edits would be lost when it replaces the starter project. */}
          {!ready && <div className="absolute inset-0 z-[70] flex items-center justify-center bg-ink-950/80 text-[12px] text-ink-300">Opening your project…</div>}
        </main>
        {right && (editing || view === '3d') && <Guard label="inspector" className="w-[296px] border-l border-ink-700"><RightPanel /></Guard>}
      </div>
      <Guard label="export dialog" className="fixed bottom-10 left-1/2 z-[90] -translate-x-1/2 rounded-md border border-ink-600 shadow-2xl" onReset={() => useStore.getState().setExportOpen(false)}>
        <Suspense fallback={null}>{exportOpen && <ExportDialog />}</Suspense>
      </Guard>
      <Guard label="template gallery" className="fixed bottom-10 left-1/2 z-[90] -translate-x-1/2 rounded-md border border-ink-600 shadow-2xl" onReset={() => useStore.getState().setGalleryOpen(false)}>
        <Suspense fallback={null}>{galleryOpen && <TemplateGallery />}</Suspense>
      </Guard>
      <StartScreen />
      <ShortcutsHelp />
      <Toast />
    </div>
  );
}

function Loading() {
  return <div className="flex h-full items-center justify-center text-ink-400">Loading…</div>;
}

const btn = 'rounded-md border border-ink-600 px-3 py-1.5 text-[12px] text-ink-100 hover:border-ink-400';

/**
 * If drawing the work area ever throws, show a way out instead of a black screen: undo the last
 * change (the usual cause), go back to the design view, or save a copy of the project first.
 */
class Recover extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Branding Studio view crashed:', error); }
  private retry = (fn?: () => void) => { fn?.(); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    const s = useStore.getState();
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="text-[15px] text-ink-100">Something in this view couldn't be drawn.</div>
        <div className="max-w-md text-[12px] text-ink-400">Your work is safe. Undo the last change (often a new font or image), or go back to the design view; save a copy first if you like.</div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={btn} onClick={() => this.retry(() => s.undo())}>Undo last change</button>
          <button type="button" className={btn} onClick={() => this.retry(() => { s.setTextEditing(null); s.setView('design'); })}>Back to the design view</button>
          <button type="button" className={btn} onClick={() => saveProjectFile(useStore.getState().project)}>Save a copy of the project</button>
        </div>
        <code className="max-w-lg truncate text-[10.5px] text-ink-500">{this.state.error.message}</code>
      </div>
    );
  }
}

/**
 * A side panel (or the top bar) that fails to draw shows a small notice in its place; the canvas
 * and the other panels keep working.
 */
class Guard extends React.Component<{ children: React.ReactNode; label: string; className?: string; onReset?: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(`Branding Studio: the ${this.props.label} crashed:`, error); }
  private retry = (fn?: () => void) => { fn?.(); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    const small = 'rounded-md border border-ink-600 px-2 py-1 text-[11px] text-ink-100 hover:border-ink-400';
    return (
      <div className={clsx('flex shrink-0 flex-col items-center justify-center gap-2 bg-ink-850 p-3 text-center', this.props.className)}>
        <div className="text-[11.5px] text-ink-200">The {this.props.label} couldn't be drawn.</div>
        <div className="flex flex-wrap justify-center gap-1.5">
          <button type="button" className={small} onClick={() => this.retry(() => useStore.getState().undo())}>Undo last change</button>
          <button type="button" className={small} onClick={() => this.retry(this.props.onReset)}>{this.props.onReset ? 'Close' : 'Try again'}</button>
        </div>
      </div>
    );
  }
}

/**
 * Last resort: if the app itself can't be drawn, offer a way out instead of a blank page — undo,
 * keep a copy of the work, or start a blank project (the broken one is autosaved, so a reload alone
 * would bring the same error back).
 */
class AppRecover extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Branding Studio crashed:', error); }
  private retry = (fn?: () => void) => { fn?.(); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    const s = useStore.getState();
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-ink-950 p-8 text-center text-ink-100">
        <div className="text-[15px]">Branding Studio couldn't be drawn.</div>
        <div className="max-w-md text-[12px] text-ink-400">Your work is autosaved in this browser. Undo the last change, or download the project to keep it, then start a blank one.</div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={btn} onClick={() => this.retry(() => { s.undo(); s.setTextEditing(null); s.setView('design'); })}>Undo last change</button>
          <button type="button" className={btn} onClick={() => saveProjectFile(useStore.getState().project)}>Download the autosaved project</button>
          <button type="button" className={btn} onClick={() => {
            if (confirm('Start a blank project? It replaces the current one — download that first to keep it.')) this.retry(() => { useStore.getState().replaceProject(createBlankProject(), { undoable: true }); useStore.getState().setView('design'); });
          }}>Start a blank project</button>
        </div>
        <code className="max-w-lg truncate text-[10.5px] text-ink-500">{this.state.error.message}</code>
      </div>
    );
  }
}
