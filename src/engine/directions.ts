/**
 * Brand directions: what a studio shows a client first. From a name, a category and one or two
 * personality words, three different concepts, each a complete kit (a five-role palette with
 * CMYK builds and spot references, a type pairing, a mark and a wordmark style) with a line on
 * why it fits. Seeded, so the same answers give the same directions and Shuffle gives new ones.
 */
import type { BrandKit, ColorRole, LogoMark, Swatch } from '../model/types';
import { parseColor, rgbToCmyk, toHex, luminance } from '../lib/color';
import { nearestSpot } from '../lib/spots';
import { rng } from '../lib/random';

export type Personality = 'bold' | 'calm' | 'playful' | 'luxurious' | 'natural' | 'technical' | 'retro' | 'minimal';

export const PERSONALITIES: { id: Personality; label: string; hint: string }[] = [
  { id: 'bold', label: 'Bold', hint: 'Loud colour, heavy type, impossible to miss' },
  { id: 'calm', label: 'Calm', hint: 'Soft colour, gentle type, room to breathe' },
  { id: 'playful', label: 'Playful', hint: 'Bright, friendly, a bit of a wink' },
  { id: 'luxurious', label: 'Luxurious', hint: 'Dark grounds, metallic accents, spaced capitals' },
  { id: 'natural', label: 'Natural', hint: 'Earthy colour, organic marks, warm serifs' },
  { id: 'technical', label: 'Technical', hint: 'Precise, cool colour, geometric marks' },
  { id: 'retro', label: 'Retro', hint: 'Sun-faded colour, chunky type, nostalgia' },
  { id: 'minimal', label: 'Minimal', hint: 'Black, white and one colour; nothing extra' },
];

/** Categories, each with the starter whose product range it launches with. */
export const CATEGORIES: { id: string; label: string; starter: string }[] = [
  { id: 'drinks', label: 'Drinks', starter: 'citrus' },
  { id: 'coffee', label: 'Coffee & food', starter: 'roastery' },
  { id: 'fragrance', label: 'Fragrance', starter: 'lumiere' },
  { id: 'beauty', label: 'Skincare & beauty', starter: 'botanics' },
  { id: 'beer', label: 'Beer & spirits', starter: 'hopline' },
  { id: 'fashion', label: 'Fashion & merch', starter: 'kollektiv' },
];

export interface Direction {
  id: string;
  /** The concept's name, as a studio names the routes it presents ("High ground"). */
  title: string;
  /** The personality it answers ("Natural", or "Bold × Calm" for a blend). */
  mood: string;
  why: string;
  kit: BrandKit;
}

interface Recipe {
  hues: [number, number][];
  sat: [number, number];
  light: [number, number];
  scheme: ('complementary' | 'analogous' | 'triadic' | 'split' | 'monochrome' | 'gold')[];
  fonts: [string, string, string][];
  marks: LogoMark[];
  caps: number;
  weight: [number, number];
  tracking: [number, number];
  tagline: string;
}

const RECIPES: Record<Personality, Recipe> = {
  bold: { hues: [[0, 18], [205, 228], [330, 350], [18, 32]], sat: [0.78, 0.92], light: [0.46, 0.54], scheme: ['complementary', 'triadic'], fonts: [['oswald', 'inter', 'syne'], ['syne', 'inter', 'oswald'], ['bungee', 'red-hat-display', 'inter']], marks: ['flame', 'bolt', 'spark', 'star', 'hexagon', 'square'], caps: 0.8, weight: [800, 900], tracking: [-20, 10], tagline: 'Turn it up' },
  calm: { hues: [[175, 215], [95, 150], [220, 240]], sat: [0.25, 0.42], light: [0.38, 0.5], scheme: ['analogous', 'monochrome'], fonts: [['fraunces', 'inter', 'red-hat-display'], ['red-hat-display', 'inter', 'fraunces'], ['eb-garamond', 'inter', 'red-hat-display']], marks: ['wave', 'arch', 'circle', 'drop', 'leaf'], caps: 0.2, weight: [400, 600], tracking: [0, 60], tagline: 'Take it slow' },
  playful: { hues: [[28, 52], [290, 335], [160, 190], [350, 360]], sat: [0.8, 0.95], light: [0.55, 0.64], scheme: ['triadic', 'split'], fonts: [['madimi-one', 'inter', 'red-hat-display'], ['bungee', 'red-hat-display', 'inter'], ['syne', 'inter', 'madimi-one']], marks: ['heart', 'sun', 'star', 'flower', 'spark'], caps: 0.3, weight: [700, 900], tracking: [-20, 20], tagline: 'Made for fun' },
  luxurious: { hues: [[220, 240], [340, 358], [150, 165], [0, 360]], sat: [0.2, 0.45], light: [0.1, 0.18], scheme: ['gold'], fonts: [['cinzel', 'eb-garamond', 'inter'], ['eb-garamond', 'inter', 'cinzel'], ['fraunces', 'inter', 'cinzel']], marks: ['crown', 'diamond', 'shield', 'arch', 'circle'], caps: 0.9, weight: [400, 600], tracking: [120, 260], tagline: 'Quietly exceptional' },
  natural: { hues: [[85, 140], [18, 34], [36, 50]], sat: [0.3, 0.5], light: [0.32, 0.44], scheme: ['analogous', 'complementary'], fonts: [['fraunces', 'inter', 'eb-garamond'], ['eb-garamond', 'inter', 'fraunces'], ['red-hat-display', 'inter', 'fraunces']], marks: ['leaf', 'mountain', 'flower', 'sun', 'drop'], caps: 0.3, weight: [500, 700], tracking: [0, 40], tagline: 'Grown, not made' },
  technical: { hues: [[210, 245], [255, 280], [168, 185]], sat: [0.72, 0.9], light: [0.42, 0.52], scheme: ['split', 'complementary'], fonts: [['space-grotesk', 'ibm-plex-mono', 'inter'], ['space-grotesk', 'inter', 'ibm-plex-mono'], ['red-hat-display', 'ibm-plex-mono', 'space-grotesk']], marks: ['ring', 'hexagon', 'square', 'spark', 'bolt'], caps: 0.6, weight: [600, 700], tracking: [10, 80], tagline: 'Engineered to last' },
  retro: { hues: [[12, 30], [38, 50], [170, 188]], sat: [0.5, 0.66], light: [0.46, 0.56], scheme: ['triadic', 'analogous'], fonts: [['bungee', 'red-hat-display', 'fraunces'], ['fraunces', 'red-hat-display', 'oswald'], ['oswald', 'inter', 'fraunces']], marks: ['sun', 'star', 'arch', 'circle', 'mountain'], caps: 0.6, weight: [700, 900], tracking: [-10, 30], tagline: 'Like it used to be' },
  minimal: { hues: [[0, 360]], sat: [0, 0.06], light: [0.1, 0.14], scheme: ['monochrome'], fonts: [['red-hat-display', 'inter', 'eb-garamond'], ['space-grotesk', 'inter', 'fraunces'], ['eb-garamond', 'inter', 'red-hat-display']], marks: ['none', 'circle', 'square', 'arch'], caps: 0.5, weight: [500, 700], tracking: [40, 140], tagline: 'Only what matters' },
};

/* -------------------------------------------------------------------------- */
/* Colour                                                                      */
/* -------------------------------------------------------------------------- */

function toHsl(hex: string): [number, number, number] {
  const { r, g, b } = parseColor(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}
function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 });
}

/** A colour name from its hue and lightness, so swatches read like a studio's. */
function colourName(hex: string, used: Set<string>): string {
  const [h, s, l] = toHsl(hex);
  const pick = (names: string[]) => names.find((n) => !used.has(n)) ?? `${names[0]} ${used.size + 1}`;
  let names: string[];
  if (s < 0.12) names = l < 0.2 ? ['Ink', 'Carbon', 'Night'] : l > 0.9 ? ['Paper', 'Chalk', 'Snow'] : ['Stone', 'Graphite', 'Pewter'];
  else if (l > 0.9) names = ['Linen', 'Mist', 'Cream', 'Shell'];
  else if (l < 0.2) names = h > 190 && h < 260 ? ['Midnight', 'Navy', 'Abyss'] : h > 330 || h < 20 ? ['Oxblood', 'Bordeaux', 'Garnet'] : h < 70 ? ['Espresso', 'Umber', 'Bark'] : ['Forest', 'Pine', 'Deep Moss'];
  else if (l < 0.44) {
    // Deep but not dark: earthier names.
    names = h < 20 || h >= 340 ? ['Brick', 'Rust', 'Maroon'] : h < 70 ? ['Ochre', 'Bronze', 'Umber'] : h < 170 ? ['Olive', 'Moss', 'Forest'] : h < 260 ? ['Petrol', 'Slate', 'Navy'] : ['Aubergine', 'Plum', 'Mulberry'];
  }
  else {
    const table: [number, string[]][] = [
      [12, ['Crimson', 'Scarlet', 'Poppy']], [28, ['Ember', 'Tangerine', 'Terracotta']], [45, ['Saffron', 'Amber', 'Honey']],
      [62, ['Mustard', 'Citron', 'Gold']], [90, ['Chartreuse', 'Lime', 'Pear']], [150, ['Moss', 'Sage', 'Fern']],
      [185, ['Jade', 'Lagoon', 'Teal']], [210, ['Glacier', 'Sky', 'Harbour']], [240, ['Cobalt', 'Ultramarine', 'Denim']],
      [275, ['Indigo', 'Iris', 'Violet']], [315, ['Orchid', 'Magenta', 'Plum']], [345, ['Rose', 'Flamingo', 'Coral']], [361, ['Crimson', 'Cherry', 'Ruby']],
    ];
    names = (table.find(([max]) => h < max) ?? table[0])[1];
    if (s < 0.35) names = names.map((n) => (n === 'Gold' ? 'Sand' : n));
  }
  const n = pick(names);
  used.add(n);
  return n;
}

function swatch(hex: string, role: ColorRole, used: Set<string>, i: number): Swatch {
  const c = rgbToCmyk(hex);
  const spot = role === 'neutral' || role === 'background' ? undefined : nearestSpot(hex);
  return { id: `d${i}${role}`, name: colourName(hex, used), hex, cmyk: c, role, spot: spot && spot.distance < 12 ? spot.name : undefined };
}

function palette(r: Recipe, scheme: Recipe['scheme'][number], rand: () => number, family: number): Record<ColorRole, string> {
  const range = r.hues[family % r.hues.length];
  const h = range[0] + rand() * (range[1] - range[0]);
  const s = r.sat[0] + rand() * (r.sat[1] - r.sat[0]);
  const l = r.light[0] + rand() * (r.light[1] - r.light[0]);
  const primary = hsl(h, s, l);
  const cream = hsl(h + 20, 0.35, 0.955);
  switch (scheme) {
    case 'gold':
      // A dark ground, champagne gold, a soft ivory.
      return { primary, secondary: hsl(h, s * 0.6, 0.32), accent: hsl(40 + rand() * 8, 0.5, 0.6), neutral: hsl(h, 0.15, 0.08), background: hsl(42, 0.35, 0.95) };
    case 'monochrome': {
      // Minimal gets one sharp accent; calmer recipes a softer one.
      const acc = hsl(rand() * 360, r === RECIPES.minimal ? 0.75 : Math.min(0.75, r.sat[1] + 0.22), 0.52);
      // A near-black primary gets a graphite ink, so the two don't read as one colour.
      return { primary, secondary: hsl(h, Math.min(0.12, s), 0.72), accent: acc, neutral: l < 0.2 ? hsl(h, 0.06, 0.3) : hsl(h, Math.min(0.1, s), 0.09), background: s < 0.1 ? '#ffffff' : cream };
    }
    default: {
      const off = { complementary: [180, 30], analogous: [32, -28], triadic: [120, 240], split: [150, 210] }[scheme];
      const secondary = hsl(h + off[0], s * 0.85, Math.min(0.7, Math.max(0.45, l + 0.12)));
      const accent = hsl(h + off[1], Math.min(1, s * 1.05), Math.min(0.62, Math.max(0.36, l)));
      return { primary, secondary, accent, neutral: hsl(h, Math.min(0.2, s), 0.1), background: cream };
    }
  }
}

const DESCRIBE: Record<Recipe['scheme'][number], string> = {
  complementary: 'with its opposite as the accent', analogous: 'with neighbouring hues', triadic: 'in a bright three-way palette',
  split: 'with a split-complementary accent', monochrome: 'with one sharp accent', gold: 'with champagne gold',
};
const FONT_NAMES: Record<string, string> = {
  oswald: 'Oswald', syne: 'Syne', bungee: 'Bungee', fraunces: 'Fraunces', 'red-hat-display': 'Red Hat Display', 'eb-garamond': 'EB Garamond',
  'madimi-one': 'Madimi One', cinzel: 'Cinzel', 'space-grotesk': 'Space Grotesk', inter: 'Inter', 'ibm-plex-mono': 'IBM Plex Mono',
};
const MARK_NAMES: Partial<Record<LogoMark, string>> = { none: 'a pure wordmark', ring: 'an orbit', circle: 'a monogram circle', square: 'a monogram square' };
/** A name for a route, from its mark: what a studio would call the concept when it presents it. */
const CONCEPTS: Record<LogoMark, string> = {
  circle: 'Full circle', leaf: 'Fresh leaf', wave: 'High tide', star: 'North star', drop: 'Rainfall', bolt: 'Live wire', sun: 'Morning sun',
  diamond: 'Cut glass', arch: 'Archway', square: 'Square one', hexagon: 'Honeycomb', shield: 'The crest', mountain: 'High ground', flower: 'In bloom',
  flame: 'Slow burn', crown: 'Coronation', heart: 'Soft spot', ring: 'Orbit', spark: 'First spark', none: 'Pure type',
};
const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/**
 * Marks that say something about the brand, from the words in its name and what it is: "Ember &
 * Oak, small-batch hot sauce" suggests a flame and a leaf. In order of the words' first mention.
 */
const MARK_WORDS: [LogoMark, RegExp][] = [
  ['flame', /\b(ember\w*|fire\w*|flame\w*|blaze\w*|burn\w*|smok\w*|hot sauce|chil[ie]\w*|spic\w*|heat|pepper\w*|candle\w*|forge|torch|bbq|grill\w*)\b/],
  ['leaf', /\b(oak\w*|leaf|leaves|tree\w*|herb\w*|botan\w*|garden\w*|tea|matcha|forest\w*|grove|sage|olive\w*|verd\w*|green\w*|plant\w*|vegan|organic)\b/],
  ['drop', /\b(water|drop\w*|oil|serum\w*|rain\w*|dew|aqua\w*|honey|syrup|ink)\b/],
  ['sun', /\b(sun\w*|citrus|orange\w*|lemon\w*|summer|solar|sol|morning|dawn|daybreak)\b/],
  ['mountain', /\b(mountain\w*|peak\w*|alp\w*|ridge|summit|hill\w*|highland\w*|trail\w*|outdoor\w*)\b/],
  ['wave', /\b(sea|ocean\w*|wave\w*|surf\w*|coast\w*|harbou?r\w*|tide\w*|marine|bay|shore|nordic|fjord)\b/],
  ['star', /\b(star\w*|night\w*|nova|astro\w*|cosm\w*|galax\w*|luna\w*|moon\w*)\b/],
  ['bolt', /\b(bolt|volt\w*|electr\w*|energy|power\w*|charge\w*|flash\w*)\b/],
  ['crown', /\b(crown\w*|king\w*|queen\w*|royal\w*|regal|maison|imperial)\b/],
  ['heart', /\b(heart\w*|love\w*|lovely|amour|sweetheart)\b/],
  ['flower', /\b(flower\w*|bloom\w*|rose\w*|petal\w*|floral|blossom\w*|lily|jasmine|lavender|perfume\w*|fragrance\w*)\b/],
  ['diamond', /\b(diamond\w*|gem\w*|jewel\w*|crystal\w*)\b/],
  ['spark', /\b(spark\w*|glow\w*|shine\w*|bright\w*|fizz\w*)\b/],
  ['arch', /\b(arch\w*|gate\w*|door\w*|home\w*|house|hearth|bakery|bake\w*)\b/],
  ['shield', /\b(shield|guard\w*|safe\w*|secur\w*|protect\w*)\b/],
];

export function marksSuggested(text: string): LogoMark[] {
  const t = text.toLowerCase();
  return MARK_WORDS.map(([m, re]) => ({ m, at: t.search(re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.m);
}

/** Three directions for a name and one or two personality words (and, optionally, what it is). */
export function brandDirections(input: { name: string; about?: string; personalities: Personality[]; seed?: number }): Direction[] {
  const name = input.name.trim() || 'Your Brand';
  const traits: Personality[] = input.personalities.length ? input.personalities.slice(0, 2) : ['bold', 'calm', 'natural'];
  // Three concepts: each trait in turn, then the first again a different way.
  const plan: Personality[] = traits.length === 1 ? [traits[0], traits[0], traits[0]] : traits.length === 2 ? [traits[0], traits[1], traits[0]] : traits.slice(0, 3);
  let hash = input.seed ?? 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const out: Direction[] = [];
  const usedMarks = new Set<LogoMark>(), usedFonts = new Set<string>();
  // The first two directions take a mark the name or the product suggests, if any; the third
  // keeps to its personality's own, so the set still shows a range.
  const suggested = marksSuggested(`${name} ${input.about ?? ''}`);
  plan.forEach((trait, i) => {
    const r = RECIPES[trait];
    const rand = rng(hash + i * 7919 + traits.join('').length * 104729);
    // A blend for the third: the second trait's colour with the first's type.
    const colourR = traits.length === 2 && i === 2 ? RECIPES[traits[1]] : r;
    const scheme = colourR.scheme[(i + Math.floor(rand() * 7)) % colourR.scheme.length];
    // Each direction from a different hue family of its recipe.
    const roles = palette(colourR, scheme, rand, (hash % 97) + i);
    const used = new Set<string>();
    const pal = (['primary', 'secondary', 'accent', 'neutral', 'background'] as ColorRole[]).map((role, k) => swatch(roles[role], role, used, k));
    if (scheme === 'gold') { pal[2].name = 'Champagne'; pal[4].name = 'Ivory'; }
    const fonts = r.fonts.find((f) => !usedFonts.has(f[0])) ?? r.fonts[i % r.fonts.length];
    usedFonts.add(fonts[0]);
    const marks = r.marks.filter((m) => !usedMarks.has(m));
    const hinted = i < 2 && trait !== 'minimal' ? suggested.find((m) => !usedMarks.has(m)) : undefined;
    const mark = hinted ?? (marks.length ? marks : r.marks)[Math.floor(rand() * (marks.length || r.marks.length))];
    usedMarks.add(mark);
    const caps = rand() < r.caps;
    const weight = Math.round((r.weight[0] + rand() * (r.weight[1] - r.weight[0])) / 50) * 50;
    const tracking = Math.round((r.tracking[0] + rand() * (r.tracking[1] - r.tracking[0])) / 5) * 5 + (caps ? 20 : 0);
    const kit: BrandKit = {
      name, tagline: r.tagline,
      palette: pal,
      fonts: { headline: fonts[0], body: fonts[1], accent: fonts[2] },
      logo: { assetId: null, mark, monogram: (Array.from(name)[0] ?? 'B').toUpperCase(), weight, tracking, uppercase: caps },
      propagate: true,
    };
    const label = PERSONALITIES.find((p) => p.id === trait)!.label;
    const markName = MARK_NAMES[mark] ?? `${article(mark)} ${mark} mark`;
    const lum = luminance(roles.primary);
    const concept = CONCEPTS[mark] ?? label;
    out.push({
      id: `${trait}-${i}`,
      // Marks run out only in long rounds: a repeat takes its colour to stay apart.
      title: out.some((o) => o.title === concept) ? `${concept}, ${pal[0].name.toLowerCase()}` : concept,
      mood: i === 2 && traits.length === 2 ? `${label} × ${PERSONALITIES.find((p) => p.id === traits[1])!.label}` : label,
      why: `${pal[0].name}${lum < 0.08 ? ' as a deep ground' : ''} ${DESCRIBE[scheme]}; ${FONT_NAMES[fonts[0]] ?? fonts[0]}${caps ? ' in spaced capitals' : ''} over ${FONT_NAMES[fonts[1]] ?? fonts[1]}; ${markName}.`,
      kit,
    });
  });
  return out;
}
