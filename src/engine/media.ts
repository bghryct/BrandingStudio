/**
 * Uploaded video and music for the brand film. The project keeps a short record of each file
 * (MediaMeta); the bytes live in this browser's storage (IndexedDB 'media'), in memory once read,
 * and travel inside saved project files like uploaded fonts do.
 */
import type { MediaMeta } from '../model/types';
import { idbGet, idbSet } from '../lib/idb';
import { uid } from '../lib/random';

interface Stored { mime: string; bytes: ArrayBuffer }

const blobs = new Map<string, Blob>();
const urls = new Map<string, string>();

/** Largest file taken (video is re-encoded into the film, so a trimmed export is enough). */
export const MEDIA_MAX_BYTES = 200 * 1024 * 1024;

/** Keep a file's bytes under its id (memory and browser storage). */
export async function putMedia(id: string, blob: Blob): Promise<void> {
  blobs.set(id, blob);
  await idbSet('media', id, { mime: blob.type, bytes: await blob.arrayBuffer() } satisfies Stored);
}

/** The file's bytes, or null when this browser doesn't have them. */
export async function mediaBlob(id: string): Promise<Blob | null> {
  const hit = blobs.get(id);
  if (hit) return hit;
  const s = await idbGet<Stored>('media', id).catch(() => undefined);
  if (!s?.bytes) return null;
  const blob = new Blob([s.bytes], { type: s.mime });
  blobs.set(id, blob);
  return blob;
}

/** An object URL for the file (one per id, kept for the session). */
export async function mediaUrl(id: string): Promise<string | null> {
  const u = urls.get(id);
  if (u) return u;
  const blob = await mediaBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}

/** Wait for a media element event, or fail after `ms`. */
export function mediaEvent(el: HTMLMediaElement, ok: string, ms = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (e?: unknown) => { el.removeEventListener(ok, yes); el.removeEventListener('error', no); clearTimeout(timer); if (e) reject(e); else resolve(); };
    const yes = () => done();
    const no = () => done(new Error(el.error?.message || 'this browser cannot play the file'));
    const timer = setTimeout(() => done(new Error('the file took too long to load')), ms);
    el.addEventListener(ok, yes);
    el.addEventListener('error', no);
  });
}

/** Duration and frame size of a video or audio file, or an error when the browser can't play it. */
async function probe(file: Blob, kind: 'video' | 'audio'): Promise<{ duration: number; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  const el = document.createElement(kind);
  el.preload = 'metadata';
  el.muted = true;
  try {
    const loaded = mediaEvent(el, 'loadedmetadata');
    el.src = url;
    await loaded;
    const duration = Number.isFinite(el.duration) ? el.duration : 0;
    const v = el as HTMLVideoElement;
    if (kind === 'video' && !(v.videoWidth > 0 && v.videoHeight > 0)) throw new Error('it has no picture this browser can show');
    return { duration, width: kind === 'video' ? v.videoWidth : 0, height: kind === 'video' ? v.videoHeight : 0 };
  } finally {
    el.removeAttribute('src');
    el.load();
    URL.revokeObjectURL(url);
  }
}

export const isVideoFile = (f: File) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm)$/i.test(f.name);
export const isAudioFile = (f: File) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(f.name);

/** Read uploaded files into media records (bytes stored); files that can't be used are reported. */
export async function importMedia(files: File[]): Promise<{ metas: MediaMeta[]; errors: string[] }> {
  const metas: MediaMeta[] = [];
  const errors: string[] = [];
  for (const f of files) {
    const kind = isVideoFile(f) ? 'video' : isAudioFile(f) ? 'audio' : null;
    if (!kind) { errors.push(`${f.name} is not a video or audio file.`); continue; }
    if (f.size > MEDIA_MAX_BYTES) { errors.push(`${f.name} is over ${Math.round(MEDIA_MAX_BYTES / 1048576)} MB: trim or compress it first.`); continue; }
    try {
      const info = await probe(f, kind);
      const id = uid('md');
      await putMedia(id, f);
      metas.push({ id, kind, name: f.name, mime: f.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'), duration: info.duration, width: info.width, height: info.height, bytes: f.size });
    } catch (e) {
      errors.push(`${f.name} can’t be used: ${(e as Error)?.message ?? e}.`);
    }
  }
  return { metas, errors };
}
