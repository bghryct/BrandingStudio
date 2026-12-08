/**
 * Naming: brand name ideas from a short brief (what it is, a few keywords, a category and one or
 * two personality words), the way a naming studio sorts a long list: real words, compounds,
 * blends, words borrowed from another language (with what they mean), coined names and
 * descriptive names. Each idea says why it might work and how long it is to say.
 *
 * Ideas, not clearances: every name still needs a trademark and domain search.
 */
import { rng } from '../lib/random';
import type { Personality } from './directions';
import type { Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { brandKinds } from './icons';

export type NameKind = 'real' | 'compound' | 'blend' | 'borrowed' | 'coined' | 'descriptive';

export const NAME_KINDS: { id: NameKind; label: string; hint: string }[] = [
  { id: 'real', label: 'Real words', hint: 'A word people already know, given a new job' },
  { id: 'compound', label: 'Compounds', hint: 'Two plain words joined into one' },
  { id: 'blend', label: 'Blends', hint: 'Two words run together where they share a sound' },
  { id: 'borrowed', label: 'Borrowed', hint: 'A word from another language, with its meaning' },
  { id: 'coined', label: 'Coined', hint: 'Invented, so easier to own' },
  { id: 'descriptive', label: 'Descriptive', hint: 'Says what it is; warm, harder to trademark' },
];

export interface NameBrief {
  what?: string;
  keywords?: string;
  /** A category id from CATEGORIES (directions.ts). */
  category?: string;
  personalities?: Personality[];
  seed?: number;
  /** Names to leave out (the current name). */
  exclude?: string[];
}

export interface NameIdea {
  name: string;
  kind: NameKind;
  why: string;
  letters: number;
  syllables: number;
  /** A .com to look for (not checked). */
  domain: string;
}

/* -------------------------------------------------------------------------- */
/* Concepts                                                                    */
/* -------------------------------------------------------------------------- */

interface Concept {
  /** What the brief says that brings it up. */
  match: RegExp;
  label: string;
  /** English words for real-word, compound and descriptive names. */
  en: string[];
  /** Words in other languages, with what they are. */
  borrowed: [string, string][];
}

/** The plain noun for each concept, for descriptive names ("Good Loaf", "Maison Nuit"). */
const NOUN: Record<string, string> = {
  sun: 'Sun', light: 'Light', water: 'Spring', sea: 'Tide', leaf: 'Leaf', flower: 'Bloom', moon: 'Moon', star: 'Star', earth: 'Earth',
  fire: 'Ember', bread: 'Loaf', honey: 'Honey', tea: 'Tea', coffee: 'Roast', green: 'Sage', gold: 'Gold', wind: 'Breeze', morning: 'Morning',
  night: 'Night', garden: 'Grove', salt: 'Salt', rose: 'Rose', lemon: 'Lemon', orange: 'Orange', bubble: 'Fizz', grain: 'Barley', silk: 'Silk',
  wool: 'Wool', stone: 'Stone', snow: 'Frost', cloud: 'Cloud', sweet: 'Sugar', fresh: 'Crisp', calm: 'Still', joy: 'Joy', home: 'Home',
  wild: 'Wild', river: 'River', skin: 'Skin', beer: 'Hop', drink: 'Sip', scent: 'Scent', craft: 'Craft',
};

const CONCEPTS: Record<string, Concept> = {
  sun: { match: /\bsun|solar|summer/, label: 'sun and summer', en: ['sun', 'dawn', 'ray', 'noon'], borrowed: [['Sol', 'Latin and Spanish for sun'], ['Soleil', 'French for sun'], ['Sole', 'Italian for sun']] },
  light: { match: /light|glow|bright|lumin/, label: 'light', en: ['light', 'glow', 'beam', 'lamp'], borrowed: [['Lumen', 'Latin for light'], ['Lumière', 'French for light'], ['Luce', 'Italian for light']] },
  water: { match: /water|aqua|hydrat|mineral/, label: 'water', en: ['well', 'spring', 'brook', 'drop'], borrowed: [['Aqua', 'Latin for water'], ['Agua', 'Spanish for water'], ['Eau', 'French for water']] },
  sea: { match: /\bsea\b|ocean|marine|coast|tide|wave|shore/, label: 'the sea', en: ['tide', 'shore', 'wave', 'cove'], borrowed: [['Mare', 'Latin and Italian for sea'], ['Mar', 'Spanish for sea'], ['Mer', 'French for sea']] },
  leaf: { match: /leaf|herb|botan|plant/, label: 'leaves and herbs', en: ['leaf', 'fern', 'sprig', 'herb'], borrowed: [['Folia', 'Latin for leaves'], ['Foglia', 'Italian for leaf'], ['Feuille', 'French for leaf']] },
  flower: { match: /flower|floral|bloom|blossom|petal/, label: 'flowers', en: ['bloom', 'petal', 'posy', 'bud'], borrowed: [['Flora', 'Latin for flowers'], ['Fiore', 'Italian for flower'], ['Fleur', 'French for flower']] },
  moon: { match: /moon|lunar/, label: 'the moon', en: ['moon', 'dusk', 'crescent'], borrowed: [['Luna', 'Latin, Italian and Spanish for moon'], ['Lune', 'French for moon']] },
  star: { match: /\bstar|stellar|cosmic|galax/, label: 'the stars', en: ['star', 'spark', 'comet', 'nova'], borrowed: [['Stella', 'Latin and Italian for star'], ['Astra', 'Latin for the stars'], ['Étoile', 'French for star']] },
  earth: { match: /earth|soil|clay|organic|ground/, label: 'earth and soil', en: ['earth', 'clay', 'field', 'acre'], borrowed: [['Terra', 'Latin and Italian for earth'], ['Tierra', 'Spanish for earth'], ['Terre', 'French for earth']] },
  fire: { match: /fire|flame|smok|roast|ember|grill|spic|\bhot\b/, label: 'fire and warmth', en: ['ember', 'flame', 'hearth', 'kindle'], borrowed: [['Ignis', 'Latin for fire'], ['Fuoco', 'Italian for fire'], ['Fuego', 'Spanish for fire']] },
  bread: { match: /bread|bake|bakery|loaf|pastry|sourdough/, label: 'baking', en: ['crumb', 'oven', 'loaf', 'crust'], borrowed: [['Pane', 'Italian for bread'], ['Pain', 'French for bread'], ['Panis', 'Latin for bread']] },
  honey: { match: /honey|\bbee/, label: 'honey', en: ['hive', 'comb', 'bee', 'nectar'], borrowed: [['Miel', 'French and Spanish for honey'], ['Miele', 'Italian for honey'], ['Mel', 'Latin for honey']] },
  tea: { match: /\btea\b|matcha|chai|oolong|sencha/, label: 'tea', en: ['leaf', 'steep', 'kettle', 'brew'], borrowed: [['Cha', 'Chinese and Japanese for tea'], ['Thé', 'French for tea'], ['Té', 'Spanish for tea']] },
  coffee: { match: /coffee|espresso|roaster|\bcaf[eé]\b/, label: 'coffee', en: ['roast', 'bean', 'crema', 'grind'], borrowed: [['Caffè', 'Italian for coffee'], ['Café', 'French and Spanish for coffee'], ['Kahve', 'Turkish for coffee']] },
  green: { match: /green|matcha|sage/, label: 'green', en: ['sage', 'moss', 'fern'], borrowed: [['Verde', 'Italian and Spanish for green'], ['Vert', 'French for green'], ['Viridis', 'Latin for green']] },
  gold: { match: /gold|luxur|premium|amber/, label: 'gold', en: ['gilt', 'amber', 'gold'], borrowed: [['Aurum', 'Latin for gold'], ['Oro', 'Italian and Spanish for gold'], ['Dorée', 'French for golden']] },
  wind: { match: /wind|\bair\b|breeze/, label: 'wind and air', en: ['breeze', 'gust', 'wind'], borrowed: [['Ventus', 'Latin for wind'], ['Vento', 'Italian for wind'], ['Brezza', 'Italian for breeze']] },
  morning: { match: /morning|breakfast|dawn|early/, label: 'morning', en: ['dawn', 'morrow', 'early'], borrowed: [['Aurora', 'Latin for dawn'], ['Mattina', 'Italian for morning'], ['Matin', 'French for morning']] },
  night: { match: /night|evening|\bdark|noir/, label: 'night', en: ['dusk', 'midnight', 'vesper'], borrowed: [['Nox', 'Latin for night'], ['Notte', 'Italian for night'], ['Nuit', 'French for night']] },
  garden: { match: /garden|grove|orchard|farm/, label: 'gardens and orchards', en: ['grove', 'orchard', 'garden'], borrowed: [['Hortus', 'Latin for garden'], ['Giardino', 'Italian for garden'], ['Jardin', 'French for garden']] },
  salt: { match: /\bsalt/, label: 'salt', en: ['salt', 'brine', 'flake'], borrowed: [['Sal', 'Latin and Spanish for salt'], ['Sale', 'Italian for salt'], ['Sel', 'French for salt']] },
  rose: { match: /\brose/, label: 'roses', en: ['rose', 'briar', 'petal'], borrowed: [['Rosa', 'Latin, Italian and Spanish for rose'], ['Rosée', 'French for dew']] },
  lemon: { match: /lemon|\blime|citrus|yuzu/, label: 'citrus', en: ['zest', 'citrus', 'peel', 'lemon'], borrowed: [['Limone', 'Italian for lemon'], ['Citron', 'French for lemon'], ['Limón', 'Spanish for lemon']] },
  orange: { match: /orange|mandarin|clementine/, label: 'oranges', en: ['zest', 'peel', 'grove'], borrowed: [['Arancia', 'Italian for orange'], ['Naranja', 'Spanish for orange']] },
  bubble: { match: /sparkl|fizz|soda|bubbl|tonic|carbonat|seltzer/, label: 'fizz', en: ['fizz', 'pop', 'spritz', 'bubble'], borrowed: [['Bolla', 'Italian for bubble'], ['Frizz', 'from frizzante, Italian for sparkling'], ['Pétille', 'French for it sparkles']] },
  grain: { match: /grain|barley|malt|wheat|\boat|lager/, label: 'grain and fields', en: ['malt', 'barley', 'field', 'sheaf'], borrowed: [['Granum', 'Latin for grain'], ['Grano', 'Italian for grain'], ['Orzo', 'Italian for barley']] },
  silk: { match: /silk|satin/, label: 'silk', en: ['silk', 'thread', 'loom'], borrowed: [['Seta', 'Italian for silk'], ['Soie', 'French for silk'], ['Sericum', 'Latin for silk']] },
  wool: { match: /wool|knit|cashmere|fleece/, label: 'wool and knit', en: ['wool', 'knit', 'yarn', 'fleece'], borrowed: [['Lana', 'Latin, Italian and Spanish for wool'], ['Laine', 'French for wool']] },
  stone: { match: /stone|rock|slate|mineral/, label: 'stone', en: ['stone', 'slate', 'flint', 'cairn'], borrowed: [['Petra', 'Greek and Latin for rock'], ['Pietra', 'Italian for stone'], ['Pierre', 'French for stone']] },
  snow: { match: /snow|\bice\b|frost|\bcold|chill/, label: 'cold and frost', en: ['frost', 'chill', 'floe', 'snow'], borrowed: [['Nix', 'Latin for snow'], ['Neve', 'Italian for snow'], ['Nieve', 'Spanish for snow']] },
  cloud: { match: /cloud|mist|\bsoft/, label: 'clouds and mist', en: ['cloud', 'mist', 'haze'], borrowed: [['Nube', 'Spanish for cloud'], ['Nuvola', 'Italian for cloud'], ['Nuage', 'French for cloud']] },
  sweet: { match: /sweet|sugar|candy|chocolate|dessert|cake/, label: 'sweetness', en: ['sugar', 'treat', 'honey'], borrowed: [['Dolce', 'Italian for sweet'], ['Dulce', 'Spanish for sweet'], ['Douce', 'French for gentle, sweet']] },
  fresh: { match: /fresh|crisp|clean/, label: 'freshness', en: ['crisp', 'fresh', 'clear'], borrowed: [['Fresca', 'Italian and Spanish for fresh'], ['Frais', 'French for fresh']] },
  calm: { match: /calm|relax|sleep|\brest|mindful|seren/, label: 'calm', en: ['still', 'hush', 'haven', 'lull'], borrowed: [['Serena', 'Latin and Italian for serene'], ['Calma', 'Italian and Spanish for calm'], ['Quies', 'Latin for rest']] },
  joy: { match: /\bjoy|\bfun\b|happy|party|celebrat/, label: 'joy', en: ['joy', 'glee', 'cheer'], borrowed: [['Gioia', 'Italian for joy'], ['Joie', 'French for joy'], ['Alegría', 'Spanish for joy']] },
  home: { match: /\bhome|house|living/, label: 'home', en: ['home', 'hearth', 'house'], borrowed: [['Casa', 'Italian and Spanish for home'], ['Domus', 'Latin for house'], ['Maison', 'French for house']] },
  wild: { match: /wild|forag|outdoor|nature/, label: 'the wild', en: ['wild', 'thicket', 'bramble'], borrowed: [['Selva', 'Italian and Spanish for forest'], ['Sauvage', 'French for wild'], ['Silva', 'Latin for woodland']] },
  river: { match: /river|stream|brook/, label: 'rivers', en: ['brook', 'stream', 'ford'], borrowed: [['Rio', 'Spanish and Portuguese for river'], ['Fiume', 'Italian for river'], ['Rivière', 'French for river']] },
  skin: { match: /skin|serum|cream|lotion|beauty|\bbalm|skincare/, label: 'skin and care', en: ['balm', 'glow', 'dew', 'bare'], borrowed: [['Pelle', 'Italian for skin'], ['Peau', 'French for skin'], ['Cutis', 'Latin for skin']] },
  beer: { match: /beer|\bale\b|brew|\bhop|\bipa\b|stout|lager/, label: 'brewing', en: ['hop', 'cask', 'barrel', 'tap'], borrowed: [['Birra', 'Italian for beer'], ['Bière', 'French for beer'], ['Cervisia', 'Latin for beer']] },
  drink: { match: /drink|juice|beverage|lemonade/, label: 'drinking', en: ['sip', 'pour', 'drop', 'draught'], borrowed: [['Bibo', 'Latin for I drink'], ['Sorso', 'Italian for sip'], ['Gorgée', 'French for sip']] },
  scent: { match: /scent|perfume|fragrance|parfum|candle/, label: 'scent', en: ['musk', 'veil', 'note', 'trace'], borrowed: [['Profumo', 'Italian for scent'], ['Parfum', 'French for perfume'], ['Essenza', 'Italian for essence']] },
  craft: { match: /craft|handmade|artisan|small.batch|workshop/, label: 'craft', en: ['forge', 'loom', 'bench', 'hand'], borrowed: [['Opus', 'Latin for work'], ['Ars', 'Latin for craft'], ['Fabrica', 'Latin for workshop']] },
};

const CATEGORY_CONCEPTS: Record<string, string[]> = {
  drinks: ['bubble', 'lemon', 'water', 'sun'],
  coffee: ['coffee', 'morning', 'fire', 'bread'],
  fragrance: ['scent', 'flower', 'night', 'silk'],
  beauty: ['skin', 'flower', 'water', 'calm'],
  beer: ['beer', 'grain', 'gold', 'fire'],
  fashion: ['wool', 'silk', 'craft', 'wild'],
};

const PERSONALITY_CONCEPTS: Record<Personality, string[]> = {
  bold: ['fire', 'star'], calm: ['calm', 'sea', 'cloud'], playful: ['joy', 'sun', 'bubble'], luxurious: ['gold', 'night', 'silk'],
  natural: ['leaf', 'earth', 'garden'], technical: ['light', 'star', 'stone'], retro: ['sun', 'star', 'sweet'], minimal: ['light', 'stone', 'calm'],
};

const CATEGORY_PERSONALITY: Record<string, Personality> = { drinks: 'playful', coffee: 'natural', fragrance: 'luxurious', beauty: 'calm', beer: 'bold', fashion: 'minimal' };

/* -------------------------------------------------------------------------- */
/* Personality                                                                 */
/* -------------------------------------------------------------------------- */

interface Voice {
  /** Real words with this ring. */
  words: string[];
  ring: string;
  /** Second halves for compounds. */
  joins: string[];
  /** Endings for coined names. */
  endings: string[];
  /** Descriptive patterns; {X} is a concept word. */
  patterns: string[];
}

const VOICES: Record<Personality, Voice> = {
  bold: { words: ['Rally', 'Blaze', 'Roar', 'Rebel', 'Torque', 'Brave', 'Riot', 'Strike', 'Rumble', 'Maverick'], ring: 'has energy and an edge', joins: ['works', 'forge', 'yard', 'smith', 'fox', 'line'], endings: ['ex', 'ox', 'ar', 'ik', 'on', 'o'], patterns: ['{X} Works', 'Big {X}', '{X} Club'] },
  calm: { words: ['Still', 'Haven', 'Hush', 'Drift', 'Meadow', 'Lull', 'Willow', 'Harbour', 'Linen', 'Ease'], ring: 'feels quiet and steady', joins: ['field', 'brook', 'well', 'vale', 'light', 'fold'], endings: ['a', 'ia', 'en', 'ly', 'um', 'ea'], patterns: ['Daily {X}', 'Good {X}', '{X} & Co.'] },
  playful: { words: ['Jolly', 'Pop', 'Bounce', 'Giggle', 'Sunny', 'Doodle', 'Skip', 'Pip', 'Wink', 'Hullabaloo'], ring: 'smiles', joins: ['pop', 'bird', 'bug', 'bee', 'berry', 'box'], endings: ['oo', 'ie', 'io', 'zy', 'ster', 'ito'], patterns: ['Little {X}', 'Hey {X}', '{X} Club'] },
  luxurious: { words: ['Velvet', 'Gilt', 'Reverie', 'Sovereign', 'Opal', 'Vesper', 'Ermine', 'Regalia', 'Obsidian', 'Solace'], ring: 'sounds rare and refined', joins: ['house', 'court', 'hall', 'gate', 'crest', 'mere'], endings: ['ora', 'elle', 'ique', 'aire', 'esse', 'enne'], patterns: ['Maison {X}', 'House of {X}', 'Atelier {X}'] },
  natural: { words: ['Fern', 'Moss', 'Root', 'Grove', 'Thicket', 'Bramble', 'Acorn', 'Hedgerow', 'Sorrel', 'Wildling'], ring: 'comes from the land', joins: ['wood', 'field', 'root', 'grove', 'bloom', 'acre'], endings: ['ia', 'en', 'ra', 'um', 'a', 'ell'], patterns: ['Good {X}', '{X} & Co.', 'Wild {X}'] },
  technical: { words: ['Vector', 'Axis', 'Prism', 'Helix', 'Vertex', 'Index', 'Signal', 'Lattice', 'Quanta', 'Cipher'], ring: 'sounds precise', joins: ['lab', 'grid', 'point', 'works', 'line', 'form'], endings: ['ix', 'ex', 'on', 'ia', 'os', 'io'], patterns: ['{X} Lab', '{X} Works', 'Studio {X}'] },
  retro: { words: ['Jukebox', 'Diner', 'Saturday', 'Rocket', 'Neon', 'Matinee', 'Starlite', 'Sundae', 'Hi-Fi', 'Lido'], ring: 'has a vintage ring', joins: ['land', 'town', 'ville', 'way', 'star', 'row'], endings: ['o', 'ette', 'ster', 'ola', 'ie', 'ino'], patterns: ['{X} & Sons', 'The {X} Company', 'Old {X}'] },
  minimal: { words: ['Form', 'Plain', 'Base', 'Line', 'Unit', 'Edit', 'Frame', 'Field', 'Mono', 'Only'], ring: 'says only what it needs', joins: ['form', 'line', 'one', 'studio', 'base', 'field'], endings: ['o', 'a', 'e', 'um', 'n', 'is'], patterns: ['{X} Studio', '{X}.', 'Plain {X}'] },
};

/* -------------------------------------------------------------------------- */
/* Sound                                                                       */
/* -------------------------------------------------------------------------- */

const VOWEL = /[aeiouyàáâäèéêëìíîïòóôöùúûü]/i;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/gi, '').toLowerCase();

export function syllables(word: string): number {
  return word.split(/[\s&-]+/).filter(Boolean).reduce((n, w) => {
    const p = plain(w);
    if (!p) return n;
    let c = (p.match(/[aeiouy]+/g) ?? []).length;
    if (p.length > 3 && /[^aeiouy]e$/.test(p) && !/le$/.test(p)) c -= 1;
    return n + Math.max(1, c);
  }, 0);
}

/** Easy to say in English: no three consonants or three vowels in a row, no awkward doubles. */
function sayable(word: string): boolean {
  const p = plain(word);
  if (p.length < 3) return false;
  if (/[^aeiouy]{4}/.test(p) || /[aeiou]{3}/.test(p)) return false;
  if (/([^aeiouy])\1[^aeiouy]/.test(p) || /(.)\1\1/.test(p)) return false;
  // Consonant clusters English rarely starts or ends with.
  if (/^(?:[^aeiouy]{3}|[bcdfgjkmnpqtvwxz][bcdfgjkmnpqvxz])/.test(p) && !/^(?:sch|str|spr|spl|scr|shr|thr|chr|ph|th|sh|ch|wh|qu|gn|kn)/.test(p)) return false;
  return true;
}

const ENDINGS = new Set(['st', 'nd', 'nt', 'ng', 'rk', 'rt', 'ld', 'lt', 'sk', 'sh', 'th', 'ck', 'ss', 'll', 'ff', 'rn', 'rm', 'rd', 'ns', 'rs', 'ts', 'ks', 'mp', 's', 't', 'n', 'r', 'l', 'm', 'd', 'k', 'x', 'p', 'g']);

/** Where two words can be run together on two or more shared letters. */
function blend(a: string, b: string): string | null {
  const A = plain(a), B = plain(b);
  if (A.length < 3 || B.length < 3 || A === B) return null;
  let best: { s: string; score: number } | null = null;
  for (let i = 3; i < A.length; i++) {
    for (let j = 1; j <= B.length - 3; j++) {
      if (A[i] !== B[j]) continue;
      // Longer overlaps read as one word; keep most of both.
      let k = 0;
      while (i + k < A.length && j + k < B.length && A[i + k] === B[j + k]) k++;
      if (k < 2) continue;
      // What follows the overlap must still sound like the end of a word.
      const tail = B.slice(j + k);
      if (tail && !/[aeiouy]/.test(tail) && !ENDINGS.has(tail)) continue;
      const s = A.slice(0, i) + B.slice(j);
      if (s.length < 5 || s.length > 9 || s === A || s === B || s.startsWith(B) || s.endsWith(A) || s.startsWith(A)) continue;
      if (!sayable(s) || syllables(s) < 2) continue;
      // And the blend as a whole must end the way English words do (no Midnign, no Orcharth).
      const end = s.match(/[^aeiouy]+$/)?.[0];
      if (end && !ENDINGS.has(end)) continue;
      const score = k * 2 + Math.min(i, A.length - i) + Math.min(j, B.length - j) * 0.5 - Math.abs(s.length - 7) * 0.4;
      if (!best || score > best.score) best = { s, score };
    }
  }
  return best ? cap(best.s) : null;
}

/** The start of a word, to coin from: up to the first vowel group and the consonant after it. */
function root(word: string): string {
  const p = plain(word);
  const m = /^[^aeiouy]*[aeiouy]+[^aeiouy]?/.exec(p);
  return m ? m[0] : p.slice(0, 3);
}

function coin(r: string, ending: string): string | null {
  let a = r, e = ending;
  // Vowel meets vowel: drop the root's.
  if (VOWEL.test(a.slice(-1)) && VOWEL.test(e[0])) a = a.slice(0, -1);
  // Consonant meets consonant: only after a vowel-ending root does a consonant ending read well.
  if (!VOWEL.test(a.slice(-1)) && !VOWEL.test(e[0])) return null;
  const s = a + e;
  if (s.length < 4 || s.length > 9 || !sayable(s)) return null;
  return cap(s);
}

/* -------------------------------------------------------------------------- */
/* Ideas                                                                       */
/* -------------------------------------------------------------------------- */

function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'in', 'on', 'to', 'by', 'from', 'our', 'your', 'my', 'made', 'make', 'brand', 'company', 'new', 'best', 'premium', 'small', 'batch', 'range', 'line', 'shop', 'store', 'products', 'product']);

function shuffle<T>(r: () => number, a: T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The brief's concepts, most specific first: what it says, then its category, then its personality. */
export function briefConcepts(b: NameBrief): string[] {
  const text = `${b.what ?? ''} ${b.keywords ?? ''}`.toLowerCase();
  const said = Object.keys(CONCEPTS).filter((k) => CONCEPTS[k].match.test(text));
  const cat = CATEGORY_CONCEPTS[b.category ?? ''] ?? [];
  const per = (b.personalities ?? []).flatMap((p) => PERSONALITY_CONCEPTS[p] ?? []);
  return [...new Set([...said, ...cat, ...per])].slice(0, 7);
}

export function nameIdeas(b: NameBrief): NameIdea[] {
  const seed = (b.seed ?? 0) * 7919 + hashText(`${b.what}|${b.keywords}|${b.category}|${(b.personalities ?? []).join(',')}`);
  const r = rng(seed);
  // Only the personalities this knows (a project file may carry others).
  const given = (b.personalities ?? []).filter((p) => p in VOICES);
  const pers: Personality[] = given.length ? given : [CATEGORY_PERSONALITY[b.category ?? ''] ?? 'natural'];
  const voices = pers.map((p) => VOICES[p]);
  const voice = () => voices[Math.floor(r() * voices.length)];
  const concepts = briefConcepts(b);
  if (!concepts.length) concepts.push('light', 'craft', 'home');
  // The brief's own words (keywords first) join the concept words for compounds and blends.
  const own = `${b.keywords ?? ''} ${b.what ?? ''}`.toLowerCase().split(/[^a-zà-ÿ]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  const enWords = shuffle(r, [...new Set(concepts.flatMap((k) => CONCEPTS[k].en))]);
  const shortEn = enWords.filter((w) => w.length <= 6);
  const exclude = new Set((b.exclude ?? []).map(plain));
  const seen = new Set<string>();
  const out: NameIdea[] = [];
  const add = (name: string | null, kind: NameKind, why: string) => {
    if (!name) return false;
    const key = plain(name);
    if (!key || seen.has(key) || exclude.has(key)) return false;
    seen.add(key);
    out.push({ name, kind, why, letters: key.length, syllables: syllables(name), domain: `${key}.com` });
    return true;
  };
  const PER = 4;
  const take = (kind: NameKind, tries: (() => boolean)[]) => { let n = 0; for (const t of tries) { if (n >= PER) break; if (t()) n++; } };

  // Each part (a join, a root, a pattern, a source word) is used once, so the list varies.
  const used = new Set<string>();
  const once = (k: string) => (used.has(k) ? false : (used.add(k), true));

  // Real words: two in the voice's ring, two from what the brand is about.
  const voiceWords = shuffle(r, voices.flatMap((v) => v.words.map((w) => [w, v.ring] as const)));
  const conceptWords = shuffle(r, concepts.slice(0, 4).flatMap((k) => CONCEPTS[k].en.filter((w) => w.length >= 4).map((w) => [w, k] as const)));
  take('real', [
    ...voiceWords.slice(0, 2).map(([w, ring]) => () => add(w, 'real', `A real word that ${ring}.`)),
    ...conceptWords.map(([w, k]) => () => add(cap(w), 'real', `Evokes ${CONCEPTS[k].label}: short, and already understood.`)),
    ...voiceWords.slice(2).map(([w, ring]) => () => add(w, 'real', `A real word that ${ring}.`)),
  ]);

  // Compounds: a concept word and a join, or two concept words.
  take('compound', shuffle(r, [
    ...shortEn.filter((a) => a.length <= 5).flatMap((a) => voice().joins.map((j) => () => {
      if (plain(a).slice(-1) === j[0] || used.has(`j:${j}`) || used.has(`a:${a}`)) return false;
      if (!add(cap(a) + j, 'compound', `${cap(a)} + ${j}: two plain words that read like a place.`)) return false;
      once(`j:${j}`); once(`a:${a}`);
      return true;
    })),
    ...shortEn.slice(0, 3).flatMap((a) => shortEn.slice(0, 4).filter((c) => c !== a).map((c) => () =>
      !used.has('pair') && add(`${cap(a)} & ${cap(c)}`, 'compound', "Two of the brand's things, side by side.") && once('pair'))),
  ]).slice(0, 40));

  // Blends: the brief's words and the concept words, run together.
  const pool = [...new Set([...own, ...enWords, ...voiceWords.slice(0, 4).map(([w]) => w.toLowerCase())])].slice(0, 40);
  const pairs: (() => boolean)[] = [];
  for (const a of pool) for (const c of pool) if (a !== c) pairs.push(() => {
    if (used.has(`b:${a}`) || used.has(`b2:${c}`)) return false;
    const s = blend(a, c);
    if (!add(s, 'blend', `${cap(a)} and ${c}, run together where they share a sound.`)) return false;
    once(`b:${a}`); once(`b2:${c}`);
    return true;
  });
  take('blend', shuffle(r, pairs));

  // Borrowed: one word per concept, so the list covers the brief.
  take('borrowed', concepts.map((k) => () => {
    const [w, gloss] = CONCEPTS[k].borrowed[Math.floor(r() * CONCEPTS[k].borrowed.length)];
    return add(w, 'borrowed', `${gloss}.`);
  }));

  // Coined: the start of a borrowed or concept word with an ending in the voice's sound; one per root.
  const sources: [string, string][] = [
    ...shuffle(r, concepts.flatMap((k) => CONCEPTS[k].borrowed.map(([w, g]) => [w, g] as [string, string]))),
    ...shuffle(r, concepts.flatMap((k) => CONCEPTS[k].en.map((w) => [w, CONCEPTS[k].label] as [string, string]))),
  ];
  take('coined', sources.map(([w, g]) => () => {
    const rt = root(w);
    if (rt.length < 3 || used.has(`r:${rt}`)) return false;
    for (const e of shuffle(r, voice().endings)) {
      const from = plain(w) === plain(g) ? w : `${w} (${g})`;
      if (add(coin(rt, e), 'coined', `Coined from ${from}, with a ${pers[0]} sound. Invented names are the easiest to own.`)) { once(`r:${rt}`); return true; }
    }
    return false;
  }));

  // Descriptive: plain patterns with the brief's nouns, each pattern once.
  const nouns = concepts.map((k) => NOUN[k]).filter(Boolean);
  const french = concepts.map((k) => CONCEPTS[k].borrowed.find(([, g]) => g.startsWith('French'))?.[0]).find(Boolean);
  take('descriptive', shuffle(r, voices.flatMap((v) => v.patterns)).flatMap((p) => nouns.slice(0, 4).map((x) => () => {
    if (used.has(`p:${p}`) || used.has(`n:${x}`)) return false;
    // A French house takes a French word when the brief has one.
    const word = (p.startsWith('Maison') || p.startsWith('Atelier')) && french ? french : x;
    if (!add(p.replace('{X}', word), 'descriptive', 'Says what it is: warm and trusted, but harder to trademark on its own.')) return false;
    once(`p:${p}`); once(`n:${x}`);
    return true;
  })));

  return out;
}

/**
 * The start screen's category that fits the project best, from what it makes and how it
 * describes itself, for a naming brief the user hasn't set a category on.
 */
export function guessCategory(project: Project): string {
  const words = `${brandCopy(project.brand).descriptor} ${project.brand.tagline} ${project.naming?.what ?? ''}`.toLowerCase();
  if (/parfum|perfume|fragrance|cologne|scent|eau de/.test(words)) return 'fragrance';
  if (/beer|ale\b|lager|stout|ipa\b|brewery|spirit|gin\b|whisk|rum\b|vodka|mezcal|wine/.test(words)) return 'beer';
  if (/coffee|espresso|roast|bakery|bread|food|noodle|snack|kitchen|chocolate/.test(words)) return 'coffee';
  const kinds = brandKinds(project);
  if (kinds.includes('beauty')) return 'beauty';
  if (kinds.includes('drink')) return 'drinks';
  if (kinds.includes('food')) return 'coffee';
  if (kinds.includes('apparel')) return 'fashion';
  return 'drinks';
}
