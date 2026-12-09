/**
 * Identity › Sonic logo: four ideas written from the brand's personality and the rhythm of its
 * name, to audition and pick; then the one in use, to tune (instrument, key, tempo, space, a
 * closing chord) and download. It plays under the logo animation and closes the brand film.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Download, Pause, Play, Shuffle, Trash2 } from 'lucide-react';
import type { Project, SonicSettings } from '../model/types';
import { useStore } from '../store/store';
import { Button, Segmented, Slider, Toggle } from './controls';
import { safeName } from './projectIO';
import { PERSONALITIES } from '../engine/directions';
import {
  KEY_NAMES, SONIC_INSTRUMENTS, nameSyllables, noteNames, personalityOf, renderSonic, sonicIdeas, sonicNotes, sonicSummary, wavBlob,
} from '../engine/sonicLogo';

let shared: { ctx: AudioContext; src: AudioBufferSourceNode | null; key: string; buf: AudioBuffer | null } | null = null;
/** Play the brand's sonic logo once from the start (the logo animation's Replay), over any still ringing. */
export async function playSonicOnce(project: Project, s: SonicSettings, seconds?: number) {
  shared ??= { ctx: new AudioContext(), src: null, key: '', buf: null };
  if (shared.ctx.state === 'suspended') await shared.ctx.resume();
  const k = `${project.brand.name}|${personalityOf(project)}|${keyOf(s)}|${seconds ?? ''}`;
  if (shared.key !== k || !shared.buf) { shared.buf = await renderSonic(project, s, seconds); shared.key = k; }
  try { shared.src?.stop(); } catch { /* already stopped */ }
  const node = shared.ctx.createBufferSource();
  node.buffer = shared.buf;
  node.connect(shared.ctx.destination);
  node.start();
  shared.src = node;
}

const same = (a?: SonicSettings, b?: SonicSettings) => !!a && !!b && a.seed === b.seed && a.instrument === b.instrument && a.key === b.key && a.tempo === b.tempo && a.space === b.space && a.chord === b.chord;
const keyOf = (s: SonicSettings) => `${s.seed}|${s.instrument}|${s.key}|${s.tempo}|${s.space}|${s.chord}`;

/** One player for the card: a sound at a time, stopped when another starts or the card goes. */
function usePlayer(project: Project) {
  const ctx = useRef<AudioContext | null>(null);
  const src = useRef<AudioBufferSourceNode | null>(null);
  const cache = useRef(new Map<string, AudioBuffer>());
  const [playing, setPlaying] = useState<{ key: string; at: number } | null>(null);
  const stop = () => { try { src.current?.stop(); } catch { /* already stopped */ } src.current = null; setPlaying(null); };
  useEffect(() => () => { try { src.current?.stop(); } catch { /* already stopped */ } void ctx.current?.close(); }, []);
  // A new name or personality changes every sound.
  const who = `${project.brand.name}|${personalityOf(project)}`;
  useEffect(() => { cache.current.clear(); }, [who]);
  const play = async (s: SonicSettings) => {
    const k = keyOf(s);
    if (playing?.key === k) { stop(); return; }
    stop();
    ctx.current ??= new AudioContext();
    if (ctx.current.state === 'suspended') await ctx.current.resume();
    let buf = cache.current.get(k);
    if (!buf) { buf = await renderSonic(project, s); cache.current.set(k, buf); }
    const node = ctx.current.createBufferSource();
    node.buffer = buf;
    node.connect(ctx.current.destination);
    node.onended = () => { if (src.current === node) { src.current = null; setPlaying(null); } };
    node.start();
    src.current = node;
    setPlaying({ key: k, at: performance.now() });
  };
  return { playing, play, stop };
}

/** The notes as a little piano roll: time across, pitch up, the last note held, the chord faint. */
function NoteRoll({ project, s, height = 46, playingAt }: { project: Project; s: SonicSettings; height?: number; playingAt?: number | null }) {
  const notes = sonicNotes(project, s);
  const tune = notes.filter((n) => !n.chord);
  const lo = Math.min(...notes.map((n) => n.midi)) - 1, hi = Math.max(...notes.map((n) => n.midi)) + 1;
  const end = tune[tune.length - 1].at + 0.9;
  const W = 200;
  const x = (t: number) => 6 + (t / end) * (W - 12);
  const y = (m: number) => 4 + (1 - (m - lo) / Math.max(1, hi - lo)) * (height - 10);
  const head = useRef<SVGLineElement>(null);
  useEffect(() => {
    if (playingAt == null) return;
    let raf = 0;
    const tick = () => {
      const t = (performance.now() - playingAt) / 1000 - 0.15;
      if (head.current) { const px = x(Math.max(0, Math.min(end, t))); head.current.setAttribute('x1', String(px)); head.current.setAttribute('x2', String(px)); }
      if (t < end + 0.5) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="block w-full" style={{ height }} preserveAspectRatio="none" aria-hidden>
      {notes.map((n, i) => {
        const w = n.chord || n === tune[tune.length - 1] ? x(end) - x(n.at) : Math.max(5, x(n.at + Math.min(n.hold, 0.3)) - x(n.at));
        return <rect key={i} x={x(n.at)} y={y(n.midi) - 2.5} width={w} height={5} rx={2.5} className={n.chord ? 'fill-ink-500/60' : 'fill-rubric'} />;
      })}
      {playingAt != null && <line ref={head} x1={6} x2={6} y1={0} y2={height} className="stroke-ink-100" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function SonicLogoCard() {
  const project = useStore((s) => s.project);
  const s = useStore.getState;
  const sonic = project.brand.sonic;
  const [round, setRound] = useState(0);
  const mood = personalityOf(project);
  const ideas = useMemo(() => sonicIdeas(project, round),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.brand.name, mood, round]);
  const { playing, play } = usePlayer(project);
  const syl = Math.min(5, Math.max(2, nameSyllables(project.brand.name || 'Brand')));
  const moodLabel = PERSONALITIES.find((p) => p.id === mood)?.label.toLowerCase() ?? mood;
  const set = (fn: (x: SonicSettings) => void) => s().update((d) => { if (d.brand.sonic) fn(d.brand.sonic); });

  const download = async () => {
    if (!sonic) return;
    try {
      const buf = await renderSonic(project, sonic);
      const url = URL.createObjectURL(wavBlob(buf));
      const a = document.createElement('a');
      a.href = url; a.download = `${safeName(project.brand.name || 'brand')}-sonic-logo.wav`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { s().notify(`The sound could not be made: ${(e as Error)?.message ?? e}`, 'error'); }
  };

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Sonic logo</h2>
          <p className="mt-0.5 max-w-[640px] text-[11.5px] leading-relaxed text-ink-400">
            A two-second sound signature that sings the name: one note for each syllable of “{project.brand.name || 'the brand'}” ({syl}), in a {moodLabel} voice read from the tone of voice. It plays under the logo animation and closes the brand film.
          </p>
        </div>
        <Button title="Four more ideas" onClick={() => setRound((r) => r + 1)}><Shuffle size={12} /> More ideas</Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {ideas.map((idea) => {
          const k = keyOf(idea);
          const on = playing?.key === k;
          const used = same(idea, sonic);
          const inst = SONIC_INSTRUMENTS.find((i) => i.id === idea.instrument)!;
          return (
            <div key={k} className={clsx('rounded-xl border p-2.5 transition', used ? 'border-rubric bg-rubric/[0.06]' : 'border-ink-700 hover:border-ink-500')}>
              <div className="mb-1.5 flex items-center gap-2">
                <button type="button" onClick={() => void play(idea)} title={on ? 'Stop' : 'Play'}
                  className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', on ? 'bg-rubric text-white' : 'bg-ink-700 text-ink-100 hover:bg-ink-600')}>
                  {on ? <Pause size={12} /> : <Play size={12} className="ml-[1px]" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-ink-100" title={inst.hint}>{inst.label} in {KEY_NAMES[idea.key]}</div>
                  <div className="truncate text-[10px] text-ink-400">{idea.tempo} bpm{idea.chord ? ' · chord' : ''}</div>
                </div>
              </div>
              <button type="button" onClick={() => void play(idea)} className="block w-full rounded-md bg-ink-900/70 px-1 py-1" title="Play">
                <NoteRoll project={project} s={idea} playingAt={on ? playing!.at : null} />
              </button>
              <div className="mt-2 flex items-center">
                {used
                  ? <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-rubric">In use</span>
                  : <button type="button" onClick={() => s().update((d) => { d.brand.sonic = { ...idea, silent: d.brand.sonic?.silent }; })}
                      className="text-[11px] font-medium text-ink-200 underline-offset-2 hover:text-ink-100 hover:underline">Use this</button>}
              </div>
            </div>
          );
        })}
      </div>

      {sonic ? (
        <div className="mt-4 grid gap-4 rounded-xl border border-ink-700 bg-ink-900/60 p-4 md:grid-cols-[1fr_280px]">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2.5">
              <button type="button" onClick={() => void play(sonic)} title={playing?.key === keyOf(sonic) ? 'Stop' : 'Play'}
                className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', playing?.key === keyOf(sonic) ? 'bg-rubric text-white' : 'bg-ink-700 text-ink-100 hover:bg-ink-600')}>
                {playing?.key === keyOf(sonic) ? <Pause size={14} /> : <Play size={14} className="ml-[1px]" />}
              </button>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink-100">Your sonic logo</div>
                <div className="truncate text-[11px] text-ink-400">{sonicSummary(project, sonic)} · {noteNames(project, sonic)}</div>
              </div>
            </div>
            <div className="rounded-lg bg-ink-950 px-2 py-2">
              <NoteRoll project={project} s={sonic} height={84} playingAt={playing?.key === keyOf(sonic) ? playing.at : null} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => void download()}><Download size={12} /> Download WAV</Button>
              <Button variant="ghost" title="Stop using a sonic logo" onClick={() => s().update((d) => { delete d.brand.sonic; })}><Trash2 size={12} /> Remove</Button>
              <span className="text-[10.5px] text-ink-500">48 kHz stereo, peaks at −1 dB. Deliver puts it in the logo folder.</span>
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Instrument</div>
              <div className="grid grid-cols-3 gap-1">
                {SONIC_INSTRUMENTS.map((i) => (
                  <button key={i.id} type="button" title={i.hint} onClick={() => set((x) => { x.instrument = i.id; })}
                    className={clsx('rounded-md border px-1.5 py-1 text-[11px]', sonic.instrument === i.id ? 'border-rubric bg-rubric/10 text-ink-100' : 'border-ink-700 text-ink-300 hover:border-ink-500')}>{i.label}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">Key</div>
              <div className="grid grid-cols-6 gap-1">
                {KEY_NAMES.map((n, i) => (
                  <button key={n} type="button" onClick={() => set((x) => { x.key = i; })}
                    className={clsx('rounded-md border py-0.5 text-[11px]', sonic.key === i ? 'border-rubric bg-rubric/10 text-ink-100' : 'border-ink-700 text-ink-300 hover:border-ink-500')}>{n}</button>
                ))}
              </div>
            </div>
            <Slider label="Tempo" value={sonic.tempo} min={70} max={170} step={1} format={(v) => `${Math.round(v)} bpm`} onStart={() => s().checkpoint()} onChange={(v) => set((x) => { x.tempo = Math.round(v); })} />
            <Slider label="Space" value={sonic.space} min={0} max={1} step={0.01} format={(v) => (v < 0.25 ? 'Close' : v < 0.5 ? 'Room' : v < 0.75 ? 'Hall' : 'Cathedral')} onStart={() => s().checkpoint()} onChange={(v) => set((x) => { x.space = Math.round(v * 100) / 100; })} />
            <Segmented size="sm" value={sonic.chord ? 'chord' : 'note'} onChange={(v) => set((x) => { x.chord = v === 'chord'; })}
              options={[{ value: 'note', label: 'Ends on a note' }, { value: 'chord', label: 'Ends on a chord' }]} />
            <Toggle label="Under the logo animation and brand film" checked={!sonic.silent} onChange={(v) => set((x) => { if (v) delete x.silent; else x.silent = true; })}
              hint="The logo animation's MP4 and WebM carry it; a brand film without music closes on it" />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-ink-500">Play an idea, then <span className="text-ink-300">Use this</span> to make it the brand’s sound: you can change its instrument, key, tempo and space after.</p>
      )}
    </section>
  );
}
