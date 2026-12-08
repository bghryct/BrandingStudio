/**
 * The running package build, kept outside the view: switching to another view (to check a design)
 * doesn't stop it, and coming back shows where it is.
 */
import { create } from 'zustand';
import type { Project } from '../../model/types';
import type { VideoSupport } from '../../export/video';
import { buildPackage, planItems, type PackagePlan, type PackageResult } from '../../export/package';
import { downloadBlob } from '../projectIO';
import { useStore } from '../../store/store';
import type { RunState } from './Summary';
import { markMilestone } from '../BrandChecklist';

interface RunStore {
  run: RunState | null;
  /** The project the run belongs to (a run of another project isn't shown). */
  projectId: string | null;
  set: (run: RunState | null, projectId?: string | null) => void;
}

export const useDeliverRun = create<RunStore>((set) => ({
  run: null,
  projectId: null,
  set: (run, projectId) => set((s) => ({ run, projectId: projectId === undefined ? s.projectId : projectId })),
}));

if (import.meta.env.DEV) (window as unknown as { __brsDeliver: typeof useDeliverRun }).__brsDeliver = useDeliverRun;

let controller: AbortController | null = null;

export const isBuilding = () => useDeliverRun.getState().run?.phase === 'running';

export function cancelBuild() {
  controller?.abort();
}

export function downloadResult(r: PackageResult) {
  downloadBlob(r.blob, r.name);
  markMilestone('deliver');
}

/** Build and download the package of a plan. */
export async function startBuild(project: Project, plan: PackagePlan, support: VideoSupport | null) {
  if (isBuilding()) return;
  const items = planItems(project, plan, { support });
  const ac = new AbortController();
  controller = ac;
  const live: RunState = { phase: 'running', items, states: {}, progress: 0, label: 'Starting', started: performance.now() };
  const store = useDeliverRun.getState();
  store.set({ ...live }, project.id);
  // Progress arrives many times a second (video frames): show it at most ten times a second.
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { timer = null; if (controller === ac) useDeliverRun.getState().set({ ...live, states: { ...live.states } }); };
  const schedule = () => { if (!timer) timer = setTimeout(flush, 100); };
  const finish = (patch: Partial<RunState>) => {
    if (timer) clearTimeout(timer);
    timer = null;
    // The item that was running when the build stopped didn't finish.
    if (patch.phase !== 'done') {
      for (const [id, s] of Object.entries(live.states)) if (s.status === 'running') live.states[id] = { ...s, status: 'skipped', message: patch.phase === 'cancelled' ? 'Cancelled' : patch.error, label: undefined };
    }
    Object.assign(live, patch, { ended: performance.now() });
    useDeliverRun.getState().set({ ...live, states: { ...live.states } });
  };
  try {
    const result = await buildPackage(project, plan, {
      signal: ac.signal, support,
      onItem: (id, s) => { live.states[id] = s; schedule(); },
      onProgress: (f, label) => { live.progress = f; live.label = label; schedule(); },
    });
    finish({ phase: 'done', progress: 1, result, label: 'Done' });
    downloadResult(result);
    const bad = result.issues.filter((i) => i.kind !== 'warning').length;
    useStore.getState().notify(bad ? `${result.name} downloaded; ${bad} item${bad === 1 ? '' : 's'} couldn't be made (listed in README.txt).` : `${result.name} downloaded: ${result.files.length} files.`, bad ? 'error' : 'info');
  } catch (e) {
    if ((e as Error)?.name === 'AbortError' || ac.signal.aborted) finish({ phase: 'cancelled', error: 'Cancelled. Nothing was downloaded.' });
    else {
      console.error('Package failed:', e);
      finish({ phase: 'failed', error: (e as Error)?.message ?? String(e) });
      useStore.getState().notify(`The package couldn't be made: ${(e as Error)?.message ?? e}`, 'error');
    }
  } finally {
    if (controller === ac) controller = null;
  }
}
