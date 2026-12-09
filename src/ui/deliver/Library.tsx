import { useState } from 'react';
import { Film, Music, Upload, X, ImageIcon } from 'lucide-react';
import type { Project } from '../../model/types';
import type { PackagePlan } from '../../export/package';
import { libraryOf, formatBytes } from '../../export/package';
import { useStore } from '../../store/store';
import { importFiles } from '../importFiles';
import { importMedia, isAudioFile, isVideoFile } from '../../engine/media';
import { Button } from '../controls';
import { Field, ChipGroup } from './parts';

type Kind = 'images' | 'footage' | 'music';

function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

/** Pictures into Assets, video and audio into the project's media (as the Film view takes them). */
export async function addToLibrary(files: File[]): Promise<void> {
  const s = useStore.getState();
  const media = files.filter((f) => isVideoFile(f) || isAudioFile(f));
  const pictures = files.filter((f) => !media.includes(f));
  const errors: string[] = [];
  let images = 0;
  if (pictures.length) {
    const r = await importFiles(pictures, { assetOnly: true });
    images = r.assetIds.length;
    errors.push(...r.errors);
  }
  let clips = 0, tracks = 0;
  if (media.length) {
    const r = await importMedia(media);
    if (r.metas.length) s.update((d) => { d.media = [...(d.media ?? []), ...r.metas]; });
    clips = r.metas.filter((m) => m.kind === 'video').length;
    tracks = r.metas.filter((m) => m.kind === 'audio').length;
    errors.push(...r.errors);
  }
  const added = [images && `${images} picture${images === 1 ? '' : 's'}`, clips && `${clips} video${clips === 1 ? '' : 's'}`, tracks && `${tracks} track${tracks === 1 ? '' : 's'}`].filter(Boolean);
  if (errors.length) s.notify(added.length ? `Added ${added.join(', ')}. ${errors[0]}` : errors[0], 'error');
  else if (added.length) s.notify(`Added ${added.join(', ')} to the library.`);
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** The client's own files in the package: what is there, which kinds go in, and a way to add more. */
export function LibraryBody({ project, plan, set }: {
  project: Project;
  plan: PackagePlan['library'];
  set: (patch: Partial<PackagePlan['library']>) => void;
}) {
  const lib = libraryOf(project);
  const [busy, setBusy] = useState(false);
  const inFilm = new Set<string>([...(project.reel?.clips ?? []).map((c) => c.mediaId ?? ''), project.reel?.music ?? ''].filter(Boolean));
  const add = async () => {
    const files = await pickFiles('image/*,.svg,video/*,audio/*,.mov,.m4a,.mp3,.wav');
    if (!files.length) return;
    setBusy(true);
    try { await addToLibrary(files); } finally { setBusy(false); }
  };
  const remove = (id: string) => useStore.getState().update((d) => { d.media = (d.media ?? []).filter((m) => m.id !== id); });
  const counts: Record<Kind, number> = { images: lib.images.length, footage: lib.footage.length, music: lib.music.length };
  const kinds = (['images', 'footage', 'music'] as Kind[]).filter((k) => counts[k]);
  const empty = !kinds.length;

  if (empty) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-dashed border-ink-700 px-3.5 py-3 text-[11.5px] text-ink-400">
        <div className="min-w-0 flex-1">Nothing uploaded yet. Add the client&rsquo;s photography, product shots, b-roll or music and they go into the kit as they are, sorted by kind.</div>
        <Button onClick={() => void add()} disabled={busy}><Upload size={12} /> {busy ? 'Adding…' : 'Add files'}</Button>
      </div>
    );
  }

  const shown = lib.images.slice(0, 10);
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <Field label="Include">
          <ChipGroup values={kinds.filter((k) => plan[k])} onChange={(v) => set({ images: v.includes('images'), footage: v.includes('footage'), music: v.includes('music') })}
            options={kinds.map((k) => ({
              value: k,
              label: <>{k === 'images' ? 'Pictures' : k === 'footage' ? 'Footage' : 'Music'} <span className="text-ink-500">{counts[k]}</span></>,
              icon: () => (k === 'images' ? <ImageIcon size={12} /> : k === 'footage' ? <Film size={12} /> : <Music size={12} />),
            }))} />
        </Field>
        <div className="ml-auto"><Button onClick={() => void add()} disabled={busy}><Upload size={12} /> {busy ? 'Adding…' : 'Add files'}</Button></div>
      </div>
      {lib.images.length > 0 && plan.images && (
        <div className="flex flex-wrap gap-1.5" aria-label="Pictures in the package">
          {shown.map((a) => (
            <div key={a.id} title={`${a.name} · ${a.width} × ${a.height}`} className="h-14 w-14 overflow-hidden rounded-md border border-ink-700 bg-[#2f2e34]">
              <img src={a.src} alt={a.name} className="h-full w-full object-cover" />
            </div>
          ))}
          {lib.images.length > shown.length && <div className="flex h-14 w-14 items-center justify-center rounded-md border border-ink-700 bg-ink-900 text-[11px] tabular-nums text-ink-400">+{lib.images.length - shown.length}</div>}
        </div>
      )}
      {[...(plan.footage ? lib.footage : []), ...(plan.music ? lib.music : [])].length > 0 && (
        <ul className="divide-y divide-ink-700/60 overflow-hidden rounded-lg border border-ink-700/70">
          {[...(plan.footage ? lib.footage : []), ...(plan.music ? lib.music : [])].map((m) => (
            <li key={m.id} className="flex items-center gap-2.5 px-3 py-1.5 text-[11.5px]">
              {m.kind === 'video' ? <Film size={13} className="shrink-0 text-ink-400" /> : <Music size={13} className="shrink-0 text-ink-400" />}
              <span className="min-w-0 flex-1 truncate text-ink-200">{m.name}</span>
              {inFilm.has(m.id) && <span className="rounded-full bg-ink-800 px-1.5 py-0.5 text-[10px] text-ink-400">in the film</span>}
              <span className="shrink-0 tabular-nums text-ink-500">{[m.kind === 'video' && m.width ? `${m.width}×${m.height}` : '', m.duration > 0 && Number.isFinite(m.duration) ? clock(m.duration) : '', formatBytes(m.bytes || 0)].filter(Boolean).join(' · ')}</span>
              <button type="button" disabled={inFilm.has(m.id)} title={inFilm.has(m.id) ? 'Used in the brand film' : 'Remove from the project'} onClick={() => remove(m.id)}
                className="shrink-0 rounded p-0.5 text-ink-500 hover:bg-ink-700 hover:text-ink-100 disabled:pointer-events-none disabled:opacity-30"><X size={12} /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
