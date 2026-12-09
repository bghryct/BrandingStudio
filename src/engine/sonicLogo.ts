/**
 * The sonic logo: a two-second sound signature, the way a studio writes one beside the visual
 * identity. A short motif with one note per syllable of the brand's name (so it "sings" the name),
 * in a key, instrument, tempo and space that follow the brand's personality, landing on a held
 * note or chord as the logo animation settles. Everything is synthesised in the browser
 * (OfflineAudioContext), deterministic from its settings, and exported as WAV or under the logo
 * animation and the brand film.
 */
import type { Project, SonicSettings, SonicInstrument } from '../model/types';
import type { Personality } from './directions';
import { syllables } from './naming';
import { resolveBook } from '../render/book/settings';

export const SONIC_INSTRUMENTS: { id: SonicInstrument; label: string; hint: string }[] = [
  { id: 'bell', label: 'Bell', hint: 'Clear and bright, with a long ring' },
  { id: 'glass', label: 'Glass', hint: 'Delicate, shimmering partials, like a celesta' },
  { id: 'marimba', label: 'Marimba', hint: 'Warm wood, short and round' },
  { id: 'piano', label: 'Piano', hint: 'Soft felt piano' },
  { id: 'pluck', label: 'Pluck', hint: 'A bright plucked string' },
  { id: 'synth', label: 'Synth', hint: 'Two detuned saws, punchy' },
];
export const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** What each personality sounds like. */
const VOICE: Record<Personality, { instruments: SonicInstrument[]; keys: number[]; tempo: [number, number]; space: number; chord: number; scale: number[]; lift: number }> = {
  playful: { instruments: ['marimba', 'pluck', 'bell'], keys: [2, 4, 9], tempo: [138, 156], space: 0.25, chord: 0.3, scale: [0, 2, 4, 7, 9], lift: 1 },
  bold: { instruments: ['synth', 'pluck', 'bell'], keys: [0, 2, 7], tempo: [120, 134], space: 0.3, chord: 0.8, scale: [0, 2, 4, 5, 7, 9, 10], lift: 1 },
  calm: { instruments: ['piano', 'glass', 'marimba'], keys: [5, 10, 3], tempo: [84, 98], space: 0.55, chord: 0.6, scale: [0, 2, 4, 7, 9], lift: 0 },
  luxurious: { instruments: ['glass', 'bell', 'piano'], keys: [1, 3, 8], tempo: [88, 102], space: 0.62, chord: 0.85, scale: [0, 2, 4, 6, 7, 9, 11], lift: 0 },
  natural: { instruments: ['marimba', 'piano', 'pluck'], keys: [7, 2, 9], tempo: [100, 116], space: 0.4, chord: 0.4, scale: [0, 2, 4, 7, 9], lift: 0 },
  technical: { instruments: ['bell', 'synth', 'glass'], keys: [4, 11, 6], tempo: [118, 132], space: 0.35, chord: 0.5, scale: [0, 2, 4, 6, 7, 9, 11], lift: 1 },
  retro: { instruments: ['synth', 'marimba', 'pluck'], keys: [0, 5, 7], tempo: [124, 140], space: 0.22, chord: 0.5, scale: [0, 2, 4, 5, 7, 9, 11], lift: 1 },
  minimal: { instruments: ['piano', 'bell', 'glass'], keys: [0, 9, 4], tempo: [92, 106], space: 0.45, chord: 0.2, scale: [0, 2, 4, 7, 9], lift: 0 },
};

/** Tone-of-voice words, and what they say about personality. */
const TONE: [RegExp, Personality][] = [
  [/bright|playful|fun|cheer|joy|irreveren|cheek|witty|loud|energ/i, 'playful'],
  [/bold|confiden|direct|strong|straight|fearless|loud|punch/i, 'bold'],
  [/calm|gentle|quiet|soft|serene|nurtur|reassur|kind|warm/i, 'calm'],
  [/elegan|luxur|refined|discreet|evocative|assured|sophist|timeless|precious/i, 'luxurious'],
  [/natural|grounded|honest|earth|organic|simple|unfuss|real|authentic/i, 'natural'],
  [/precise|knowledg|expert|clear|technical|smart|rigor|modern|innovat/i, 'technical'],
  [/retro|nostalg|classic|vintage|heritage/i, 'retro'],
  [/minimal|restrain|pure|essential|understated/i, 'minimal'],
];

/** The brand's personality: the naming brief's words, else read from the tone of voice. */
export function personalityOf(project: Project): Personality {
  const own = project.naming?.personalities?.[0];
  if (own && own in VOICE) return own as Personality;
  const score = new Map<Personality, number>();
  resolveBook(project).tone.forEach((word, i) => {
    for (const [re, p] of TONE) if (re.test(word)) score.set(p, (score.get(p) ?? 0) + (4 - Math.min(3, i)));
  });
  const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
  return best?.[0] ?? 'natural';
}

/** Syllables of the name as it is said ("Citrus & Co." → cit-rus-and-co, 4). */
export const nameSyllables = (name: string) => syllables(name.replace(/&/g, ' and ').replace(/\+/g, ' plus '));

function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** The settings a brand starts from, and three more ideas around them. */
export function sonicIdeas(project: Project, round = 0): SonicSettings[] {
  const mood = personalityOf(project);
  const v = VOICE[mood];
  const base = hash(project.brand.name || 'brand') + round * 7919;
  return [0, 1, 2, 3].map((i) => {
    const r = rng(base + i * 104729);
    // The personality's three instruments first, then one it doesn't use, for contrast.
    const others = SONIC_INSTRUMENTS.map((x) => x.id).filter((x) => !v.instruments.includes(x));
    const instrument = i < v.instruments.length ? v.instruments[(i + round) % v.instruments.length] : others[(Math.floor(r() * others.length) + round) % others.length];
    return {
      seed: Math.floor(r() * 1e9),
      instrument,
      key: v.keys[(i + round) % v.keys.length],
      tempo: Math.round(v.tempo[0] + r() * (v.tempo[1] - v.tempo[0])),
      space: Math.round(Math.min(0.9, Math.max(0.1, v.space + (r() - 0.5) * 0.16)) * 100) / 100,
      chord: r() < v.chord,
    };
  });
}

export interface SonicNote {
  /** Seconds from the start of the motif. */
  at: number;
  /** Seconds it is held (the last rings on). */
  hold: number;
  /** MIDI note number. */
  midi: number;
  velocity: number;
  /** Part of the closing chord rather than the tune. */
  chord?: boolean;
}

/** Rhythms in beats, by number of notes; the last value is the held final note. */
const RHYTHMS: Record<number, number[][]> = {
  2: [[1, 3], [0.5, 3], [0.75, 3]],
  3: [[0.5, 0.5, 3], [0.5, 1, 3], [1, 0.5, 3], [0.75, 0.25, 3]],
  4: [[0.5, 0.5, 0.5, 3], [0.5, 0.25, 0.75, 3], [0.75, 0.25, 0.5, 3], [0.5, 0.5, 1, 3]],
  5: [[0.5, 0.25, 0.25, 0.5, 3], [0.25, 0.25, 0.5, 0.5, 3], [0.5, 0.5, 0.25, 0.25, 3], [0.375, 0.375, 0.25, 0.5, 3]],
};
/** Melodic shapes, as steps through the scale; the final note resolves to the root an octave up, or the fifth. */
const SHAPES: Record<number, number[][]> = {
  2: [[4, 7], [2, 5], [-1, 0]],
  3: [[2, 4, 7], [4, 2, 5], [0, 4, 5], [2, 1, 5]],
  4: [[0, 2, 4, 7], [4, 2, 3, 5], [2, 4, 3, 7], [0, 4, 2, 5], [4, 5, 3, 7]],
  5: [[0, 2, 4, 2, 7], [4, 3, 2, 4, 5], [2, 4, 5, 6, 7], [0, 4, 3, 2, 5], [4, 2, 4, 5, 7]],
};

/** The notes of a sonic logo for a brand. */
export function sonicNotes(project: Project, s: SonicSettings): SonicNote[] {
  const mood = personalityOf(project);
  const v = VOICE[mood];
  const r = rng(s.seed);
  const count = Math.min(5, Math.max(2, mood === 'minimal' ? Math.min(3, nameSyllables(project.brand.name || 'Brand')) : nameSyllables(project.brand.name || 'Brand')));
  const rhythm = RHYTHMS[count][Math.floor(r() * RHYTHMS[count].length)];
  const shape = SHAPES[count][Math.floor(r() * SHAPES[count].length)];
  const scale = v.scale;
  // Register: the key's root in the octave from the instrument's lowest root (bells and glass from
  // G4, the synth from G3, the rest from middle C).
  const lowest = s.instrument === 'bell' || s.instrument === 'glass' ? 67 : s.instrument === 'synth' ? 55 : 60;
  const root = lowest + ((((s.key - lowest) % 12) + 12) % 12);
  const pitch = (step: number) => {
    const n = scale.length;
    const o = Math.floor(step / n);
    return root + 12 * o + scale[((step % n) + n) % n];
  };
  const beat = 60 / s.tempo;
  const notes: SonicNote[] = [];
  let t = 0;
  // Steps index a 5-note frame mapped onto the scale (so shapes read the same in any scale).
  const frame = (k: number) => {
    const n = scale.length;
    if (n === 5) return k;
    // Root, second, third, fifth and sixth of a seven-note scale.
    const map = [0, 1, 2, 4, 5];
    return Math.floor(k / 5) * n + map[((k % 5) + 5) % 5];
  };
  shape.forEach((step, i) => {
    const last = i === shape.length - 1;
    const lifted = last && v.lift && step === 5 ? 7 : step;
    notes.push({ at: t, hold: last ? 4 : rhythm[i] * beat * 0.95, midi: pitch(frame(lifted)), velocity: last ? 1 : i === 0 ? 0.85 : 0.72 + r() * 0.12 });
    t += rhythm[i] * beat;
  });
  if (s.chord) {
    const f = notes[notes.length - 1];
    // Under the last note (the root, third or fifth): the key's chord below it, voiced open so no
    // two notes rub a semitone apart; a major seventh for the luxurious and technical, an added
    // ninth for the calm and minimal.
    const base = root + 12 * Math.floor((f.midi - root) / 12);
    const colour = mood === 'luxurious' || mood === 'technical' ? [-24, -17, -13, -8] : mood === 'calm' || mood === 'minimal' ? [-24, -17, -10] : [-12, -8, -5];
    const under = colour.filter((d) => base + d < f.midi - 2);
    for (const d of under) notes.push({ at: f.at, hold: f.hold, midi: base + d, velocity: 0.5 * Math.sqrt(3 / Math.max(3, under.length)), chord: true });
  }
  return notes;
}

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** One note of an instrument, into `out`. */
function voice(ctx: BaseAudioContext, out: AudioNode, inst: SonicInstrument, n: SonicNote, t0: number) {
  const f = freq(n.midi);
  const t = t0 + n.at;
  const v = n.velocity;
  const amp = ctx.createGain();
  amp.connect(out);
  const partials = (list: [number, number, number][], attack = 0.003) => {
    // [ratio, level, decay seconds]
    for (const [ratio, level, decay] of list) {
      if (f * ratio > 18000) continue;
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * v, t + attack);
      g.gain.setTargetAtTime(0, t + attack, decay / 4.6);
      o.connect(g).connect(amp);
      o.start(t);
      o.stop(t + attack + decay * 1.6 + 0.05);
    }
  };
  switch (inst) {
    case 'bell': {
      // FM: a modulator at 3.5× brightens the strike and fades, leaving a pure ring.
      const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain();
      c.frequency.value = f; m.frequency.value = f * 3.5;
      mg.gain.setValueAtTime(f * 2.2 * v, t);
      mg.gain.setTargetAtTime(f * 0.15, t, 0.25);
      m.connect(mg).connect(c.frequency);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.42 * v, t + 0.003);
      amp.gain.setTargetAtTime(0, t + 0.003, 0.7);
      c.connect(amp);
      c.start(t); m.start(t); c.stop(t + 4); m.stop(t + 4);
      break;
    }
    case 'glass':
      amp.gain.value = 0.3;
      partials([[1, 1, 2.6], [2.76, 0.42, 1.3], [5.4, 0.22, 0.6], [8.93, 0.1, 0.3]], 0.004);
      break;
    case 'marimba':
      amp.gain.value = 0.5;
      partials([[1, 1, 0.9], [3.93, 0.32, 0.22], [9.4, 0.1, 0.07]], 0.002);
      break;
    case 'piano': {
      // Partials falling off with height, through a filter that closes as the note fades.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(16000, f * 10), t);
      lp.frequency.setTargetAtTime(f * 2.5, t, 0.5);
      lp.connect(amp);
      amp.gain.value = 0.36;
      for (let k = 1; k <= 6; k++) {
        const o = ctx.createOscillator();
        o.frequency.value = f * k * (1 + 0.0004 * k * k);
        const g = ctx.createGain();
        const level = v / k ** 1.4;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level, t + 0.004);
        g.gain.setTargetAtTime(0, t + 0.004, (n.hold > 1 ? 1.1 : 0.45) / k ** 0.5);
        o.connect(g).connect(lp);
        o.start(t); o.stop(t + 4);
      }
      break;
    }
    case 'pluck': {
      const o = ctx.createOscillator(), sub = ctx.createOscillator(), lp = ctx.createBiquadFilter(), sg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f;
      sub.frequency.value = f;
      lp.type = 'lowpass'; lp.Q.value = 1.5;
      lp.frequency.setValueAtTime(Math.min(16000, f * 7), t);
      lp.frequency.setTargetAtTime(f * 1.4, t, 0.09);
      sg.gain.value = 0.5;
      o.connect(lp).connect(amp);
      sub.connect(sg).connect(amp);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.32 * v, t + 0.002);
      amp.gain.setTargetAtTime(0, t + 0.002, n.hold > 1 ? 0.45 : 0.18);
      o.start(t); sub.start(t); o.stop(t + 3.5); sub.stop(t + 3.5);
      break;
    }
    case 'synth': {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(f * 1.2, t);
      lp.frequency.linearRampToValueAtTime(Math.min(14000, f * 9), t + 0.03);
      lp.frequency.setTargetAtTime(f * 2.2, t + 0.03, 0.25);
      lp.connect(amp);
      for (const cents of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
        o.connect(lp); o.start(t); o.stop(t + Math.min(3.5, n.hold + 0.6));
      }
      const end = t + Math.min(1.4, n.hold);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(0.2 * v, t + 0.006);
      amp.gain.setTargetAtTime(0.13 * v, t + 0.006, 0.15);
      amp.gain.setTargetAtTime(0, end, n.hold > 1 ? 0.5 : 0.06);
      break;
    }
  }
}

/** A room: stereo noise, fading, a little darker as it goes. */
function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.round(seconds * ctx.sampleRate));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const r = rng(7);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const x = i / len;
      const k = 0.5 + 0.45 * (1 - x);
      lp = lp * (1 - k) + (r() * 2 - 1) * k;
      d[i] = lp * (1 - x) ** 2.4 * (i < 96 ? i / 96 : 1);
    }
  }
  return buf;
}

export const SONIC_RATE = 48000;
/** When the first note sounds in the logo animation, so the last lands as the name settles. */
export const SONIC_LEAD = 0.15;

/**
 * Render the sonic logo: stereo, `seconds` long, the motif starting at `lead` seconds, peaks
 * normalised to −1 dBFS.
 */
export async function renderSonic(project: Project, s: SonicSettings, seconds = 3.2, lead = SONIC_LEAD): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SONIC_RATE), SONIC_RATE);
  const dry = ctx.createGain();
  const bus = ctx.createDynamicsCompressor();
  bus.threshold.value = -14; bus.ratio.value = 3; bus.attack.value = 0.004; bus.release.value = 0.2;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 1 + s.space * 2.6);
  const wet = ctx.createGain();
  wet.gain.value = 0.15 + s.space * 0.55;
  dry.gain.value = 1 - s.space * 0.35;
  const mix = ctx.createGain();
  dry.connect(mix);
  verb.connect(wet).connect(mix);
  mix.connect(bus).connect(ctx.destination);
  const notes = sonicNotes(project, s);
  notes.forEach((n, i) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = notes.length > 1 ? ((i % 2 ? 1 : -1) * 0.18) : 0;
    pan.connect(dry);
    pan.connect(verb);
    voice(ctx, pan, s.instrument, n, lead);
  });
  const out = await ctx.startRendering();
  // Peaks to −1 dBFS, and a short fade at the very end so nothing clicks.
  let peak = 0;
  for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
  const gain = peak > 0 ? 0.891 / peak : 1;
  const fade = Math.min(out.length, Math.round(0.25 * SONIC_RATE));
  for (let c = 0; c < out.numberOfChannels; c++) {
    const d = out.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= gain;
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  }
  return out;
}

/** 16-bit PCM WAV. */
export function wavBlob(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels, len = buf.length, rate = buf.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) data.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const x = Math.max(-1, Math.min(1, chans[c][i])); data.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
  return new Blob([data.buffer], { type: 'audio/wav' });
}

/** A short description: "Marimba in D, 4 notes, 144 bpm, ending on a chord". */
export function sonicSummary(project: Project, s: SonicSettings): string {
  const melody = sonicNotes(project, s).filter((n) => !n.chord).length;
  const inst = SONIC_INSTRUMENTS.find((i) => i.id === s.instrument)?.label ?? s.instrument;
  return `${inst} in ${KEY_NAMES[s.key]}, ${melody} notes, ${s.tempo} bpm${s.chord ? ', ending on a chord' : ''}`;
}

/** Note names of the motif ("D5 E5 F♯5 A5"). */
export function noteNames(project: Project, s: SonicSettings): string {
  // Sharps in the sharp keys (G, D, A, E, B, F♯), flats in the rest.
  const names = [7, 2, 9, 4, 11, 6].includes(s.key) ? SHARP_NAMES : KEY_NAMES;
  return sonicNotes(project, s).filter((n) => !n.chord).map((n) => `${names[n.midi % 12]}${Math.floor(n.midi / 12) - 1}`).join(' ');
}
