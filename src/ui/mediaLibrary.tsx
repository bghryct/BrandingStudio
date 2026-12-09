/**
 * Videos and music in the project's library (the Assets tab): what was uploaded for the brand film,
 * shown beside the images, ready to add to the film. The film code loads only when one is added.
 */
import React, { useEffect, useState } from 'react';
import { Clapperboard, Music, Trash } from 'lucide-react';
import type { MediaMeta } from '../model/types';
import { useStore } from '../store/store';
import { mediaUrl } from '../engine/media';

/** An object URL for a stored video or sound, once it has loaded. */
export function useMediaUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (id) void mediaUrl(id).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [id]);
  return url;
}

const length = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;

/** A video goes on the end of the brand film; a sound becomes its soundtrack. */
export async function addMediaToFilm(m: MediaMeta): Promise<void> {
  const { newClip, reelFrame } = await import('../export/reel');
  const st = useStore.getState();
  st.update((d) => {
    if (!d.reel) d.reel = { frame: 'story', clips: [], music: null, volume: 0.8 };
    const r = d.reel;
    if (m.kind === 'audio') { r.music = m.id; return; }
    // Footage of another shape than the film (landscape in a vertical film) starts out fitted.
    const f = reelFrame(r);
    const a = m.width && m.height ? m.width / m.height : f.w / f.h, b = f.w / f.h;
    const fit = Math.max(a / b, b / a) > 1.6 ? 'fit' : 'fill';
    r.clips.push(newClip('video', { mediaId: m.id, seconds: Math.max(1, Math.min(8, Math.round((m.duration || 5) * 10) / 10)), fit }));
  });
  st.notify(m.kind === 'audio' ? `“${m.name}” is the film’s soundtrack. ⌘Z to undo.` : `“${m.name}” is on the end of the film. ⌘Z to undo.`);
}

export function MediaTile({ m, used }: { m: MediaMeta; used: boolean }) {
  const url = useMediaUrl(m.kind === 'video' ? m.id : undefined);
  const s = useStore.getState;
  return (
    <div className="group relative overflow-hidden rounded-md border border-ink-700 bg-[#2f2e34]">
      <button type="button" title={m.kind === 'video' ? 'Add to the end of the brand film' : 'Use as the brand film’s music'} className="relative block h-20 w-full" onClick={() => void addMediaToFilm(m)}>
        {m.kind === 'video'
          ? (url ? <video src={`${url}#t=0.1`} muted preload="metadata" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-ink-800" />)
          : <div className="flex h-full w-full items-center justify-center text-ink-400"><Music size={22} /></div>}
        <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[9.5px] tabular-nums text-ink-100">{length(m.duration || 0)}</span>
      </button>
      <div className="flex items-center gap-1 border-t border-ink-700 px-1 py-0.5">
        <span className="min-w-0 flex-1 truncate text-[10px] text-ink-300" title={m.name}>{m.name}</span>
        <button type="button" title={m.kind === 'video' ? 'Add to film' : 'Use as film music'} className="text-ink-400 hover:text-ink-100" onClick={() => void addMediaToFilm(m)}><Clapperboard size={11} /></button>
        <button type="button" title={used ? 'In the film' : 'Delete'} disabled={used} className="text-ink-400 hover:text-ink-100 disabled:opacity-30"
          onClick={() => s().update((d) => { d.media = (d.media ?? []).filter((x) => x.id !== m.id); })}><Trash size={11} /></button>
      </div>
    </div>
  );
}
