/**
 * Photography direction: how the brand's pictures look, read from the brand itself. The tone
 * words set the mood (energetic, calm, premium, precise or warm), the palette sets the light and
 * the grade (warm or cool, light or dark, vivid or muted) and the products set the subjects (a
 * drinks brand pours, a beauty brand shows texture). The brand book draws it as a page; the
 * wording is plain enough to brief a photographer with.
 */
import type { Project } from '../model/types';
import { luminance, mix, parseColor } from '../lib/color';
import { brandColors } from './generators/logo';
import { brandKinds, type IconGroup } from './icons';
import { resolveBook } from '../render/book/settings';

export type PhotoMood = 'energetic' | 'calm' | 'premium' | 'precise' | 'warm';
export type PhotoLight = 'high-key' | 'soft' | 'low-key' | 'golden' | 'clean';

export interface PhotoDirection {
  mood: PhotoMood;
  light: PhotoLight;
  /** Three to four adjectives for the pictures. */
  words: string[];
  /** One sentence for the page's introduction. */
  summary: string;
  lightText: string;
  /** Where the key light comes from in the diagram (degrees, 0 = from the front, 90 = from the right). */
  keyAngle: number;
  /** Hard (crisp shadows) or soft light, 0–1. */
  hardness: number;
  colourText: string;
  /** The grade: where shadows, mid-tones and highlights lean. */
  grade: { shadows: string; mids: string; highlights: string };
  warm: boolean;
  vivid: boolean;
  compositionText: string;
  /** Where the subject sits in a frame of thirds: centred, on a third, or tight and breaking the frame. */
  framing: 'centre' | 'third' | 'tight' | 'above';
  subjectText: string;
  subjects: string[];
  /** What the subjects are about, for icons. */
  kinds: IconGroup[];
  dos: string[];
  donts: string[];
}

/* -------------------------------------------------------------------------- */
/* Reading the brand                                                           */
/* -------------------------------------------------------------------------- */

const WORDS: Record<PhotoMood, RegExp> = {
  energetic: /bright|playful|bold|loud|vibrant|fun|energetic|lively|cheeky|punchy|zesty|daring|youthful|spirited|confident/,
  calm: /calm|quiet|gentle|nurturing|grounded|soft|serene|mindful|natural|honest|simple|pure|easy/,
  premium: /elegant|refined|luxur|discreet|assured|evocative|timeless|sophisticated|crafted|exclusive|rare|sensual|mysterious/,
  precise: /precise|knowledgeable|clear|technical|expert|rational|smart|efficient|modern|minimal|exact/,
  warm: /warm|friendly|unfussy|welcoming|kind|generous|homely|cosy|cozy|human|caring|optimistic/,
};

function hsl(hex: string): { h: number; s: number; l: number } {
  const { r, g, b } = parseColor(hex);
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const l = (mx + mn) / 2;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

/** −1 (cool) … 1 (warm), weighted by how much colour each brand colour carries. */
function warmth(colors: string[]): number {
  let sum = 0, wsum = 0;
  for (const c of colors) {
    const { h, s } = hsl(c);
    const w = s;
    if (w < 0.12) continue;
    // Reds, oranges, yellows and magentas are warm; cyans, blues and violets cool; greens sit between.
    const t = h < 70 || h >= 330 ? 1 : h < 150 ? 0.2 - (h - 70) / 160 : h < 280 ? -1 : -1 + (2 * (h - 280)) / 50;
    sum += t * w; wsum += w;
  }
  return wsum ? sum / wsum : 0;
}

function moodOf(tone: string[], dark: boolean, vivid: boolean): PhotoMood {
  const text = tone.join(' ').toLowerCase();
  const score: Record<PhotoMood, number> = { energetic: 0, calm: 0, premium: 0, precise: 0, warm: 0 };
  tone.forEach((w, i) => {
    const word = w.toLowerCase();
    for (const m of Object.keys(WORDS) as PhotoMood[]) if (WORDS[m].test(word)) score[m] += 1 + (tone.length - i) * 0.1;
  });
  // The palette breaks ties: a dark brand reads premium, a vivid light one energetic.
  if (dark) score.premium += 0.6;
  if (vivid && !dark) score.energetic += 0.4;
  if (!text.trim()) score.warm += 0.1;
  return (Object.keys(score) as PhotoMood[]).reduce((a, m) => (score[m] > score[a] ? m : a), 'warm');
}

const CAP = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* -------------------------------------------------------------------------- */
/* The direction                                                               */
/* -------------------------------------------------------------------------- */

const SUBJECTS: Record<IconGroup | 'any', string[]> = {
  drink: ['The pour and the first sip', 'Condensation and ice, close up', 'Ingredients, whole and cut', 'Shared moments, hands in frame'],
  food: ['Ingredients raw, before cooking', 'Steam and texture, close', 'The table from above', 'Hands at work'],
  beauty: ['Skin and texture, close and unretouched', 'The product on stone, glass and water', 'Ingredients as still life', 'Morning and evening rituals'],
  apparel: ['People moving, not posing', 'Fabric close up: weave, stitch and print', 'Real streets and places', 'Details: labels, tags and seams'],
  service: ['The product in use', 'The people who make it', 'Places the brand belongs', 'Details and materials'],
  values: ['Where it comes from', 'The people who make it', 'Materials, honestly shown', 'The product in use'],
  any: ['The product in use', 'The people who make it', 'Places the brand belongs', 'Details and materials'],
};

export function photoDirection(project: Project): PhotoDirection {
  const k = project.brand;
  const c = brandColors(k);
  const book = resolveBook(project);
  const tone = book.tone.filter((t) => t.trim());
  const colours = [c.primary, c.secondary, c.accent];
  const warmScore = warmth(colours);
  const warm = warmScore > -0.1;
  const sat = colours.reduce((a, x) => a + hsl(x).s * (1 - Math.abs(hsl(x).l - 0.5)), 0) / colours.length;
  const vivid = sat > 0.42;
  const dark = luminance(c.background) < 0.2 || (luminance(c.primary) < 0.05 && luminance(c.background) < 0.5);
  const mood = moodOf(tone, dark, vivid);

  const light: PhotoLight =
    mood === 'premium' || dark ? 'low-key'
      : mood === 'precise' ? 'clean'
        : mood === 'calm' ? 'soft'
          : mood === 'energetic' ? 'high-key'
            : warm ? 'golden' : 'soft';

  const LIGHT: Record<PhotoLight, { text: string; short: string; angle: number; hard: number; word: string }> = {
    'high-key': { text: 'Bright, high-key daylight. Hard sun and crisp shadows are welcome; the frame should feel like midday, with whites that stay white.', short: 'bright, high-key daylight', angle: 55, hard: 0.85, word: 'sunlit' },
    soft: { text: 'Soft, directional window light. Shadows fall off slowly; choose an overcast day or a north-facing window over hard sun or flash.', short: 'soft window light', angle: 70, hard: 0.2, word: 'gentle' },
    'low-key': { text: 'Low-key and sculpted: one source from the side or behind, deep shadows, and highlights that trace the edges of the product.', short: 'low-key, sculpted light', angle: 110, hard: 0.65, word: 'shadowed' },
    golden: { text: 'Warm, low sun: golden hour outdoors or warm practical lamps inside. Long shadows and warm highlights; never cold fluorescent light.', short: 'warm, low sun', angle: 80, hard: 0.55, word: 'golden' },
    clean: { text: 'Clean, even light from a large soft source or overcast daylight, at a neutral white balance, with nothing important lost in shadow.', short: 'clean, even light', angle: 30, hard: 0.1, word: 'clear' },
  };
  const L = LIGHT[light];

  // The grade: shadows lean to the darkest brand colour, highlights to the paper, mids to the primary.
  const deep = [c.neutral, c.primary, c.secondary].reduce((a, x) => (luminance(x) < luminance(a) ? x : a), c.neutral);
  const shadows = mix(luminance(deep) < 0.04 ? deep : mix(deep, '#000000', 0.5), c.primary, 0.18);
  const highlights = mix(luminance(c.background) > 0.8 ? c.background : '#fbf8f2', warm ? '#ffd9a0' : '#cfe3ff', 0.16);
  const mids = mix(c.primary, mix(shadows, highlights, 0.5), 0.55);
  const primaryName = k.palette.find((s) => s.role === 'primary')?.name?.trim() || 'the primary colour';
  const accentName = k.palette.find((s) => s.role === 'accent')?.name?.trim() || 'the accent';
  const colourText = vivid
    ? `Saturated, true colour, graded ${warm ? 'warm' : 'cool'}. Let ${primaryName} or ${accentName} appear in every frame (a wall, a prop, a garment, the product itself) rather than laying it on top as a filter.`
    : `Muted, natural colour with soft, lifted blacks, graded ${warm ? 'warm' : 'cool'}. ${CAP(primaryName)} appears as a quiet accent in the frame, never as a wash over it.`;

  const COMP: Record<PhotoMood, { text: string; framing: PhotoDirection['framing']; word: string }> = {
    energetic: { text: 'Close, cropped and full of movement: get in tight, tilt the horizon a little, let the product break the edge of the frame.', framing: 'tight', word: 'close' },
    calm: { text: 'Generous space and a level horizon: the subject small and off-centre on a third, with room to breathe around it.', framing: 'third', word: 'spacious' },
    premium: { text: 'Still and considered: one subject at a time, centred or on a strong axis, in deep negative space.', framing: 'centre', word: 'still' },
    precise: { text: 'Straight on or from directly above: flat-lays on a grid, edges parallel to the frame, everything in focus.', framing: 'above', word: 'ordered' },
    warm: { text: 'Natural and close enough to touch: the subject on a third, a little foreground for depth, nothing staged.', framing: 'third', word: 'candid' },
  };
  const C = COMP[mood];

  const kinds = brandKinds(project).filter((x) => x !== 'service' && x !== 'values');
  const subjects = kinds.length ? [...new Set(kinds.flatMap((x) => SUBJECTS[x]))].slice(0, 4) : SUBJECTS.any;
  const subjectText = kinds.includes('drink')
    ? 'The drink is the hero: cold, fresh and about to be enjoyed. Show it in real hands and real places.'
    : kinds.includes('food') ? 'Food that looks cooked by a person, not a stylist: texture, steam and a few crumbs.'
      : kinds.includes('beauty') ? 'Texture and ritual: skin, product and ingredients seen close, honestly and without heavy retouching.'
        : kinds.includes('apparel') ? 'Clothes on people living in them: movement, real places and the details up close.'
          : 'Real people, real places and the product in use, shown honestly.';

  const words = [L.word, vivid ? 'vivid' : 'natural', C.word, mood === 'premium' ? 'quiet' : mood === 'energetic' ? 'playful' : mood === 'precise' ? 'exact' : 'honest'];
  const summary = `${k.name}'s pictures are ${words.slice(0, 3).join(', ')} and ${words[3]}: ${L.short}, ${vivid ? 'true colour' : 'natural colour'} graded ${warm ? 'warm' : 'cool'}, and ${C.word === 'close' ? 'tight crops' : C.word === 'still' ? 'one subject in space' : C.word === 'ordered' ? 'ordered frames' : 'room to breathe'}. Brief every shoot with this page.`;

  const dos = [
    CAP(L.short),
    `Brand colour in the frame, not over it`,
    'Real people, places and textures',
    'A calm area for the logo and a line of type',
  ];
  const donts = [
    'Heavy filters, presets or vignettes',
    'Clichéd stock: handshakes, headsets, staged laughter',
    mood === 'premium' ? 'Flat, bright, everyday snapshots' : mood === 'energetic' ? 'Static, centred, posed shots' : mood === 'calm' ? 'Harsh flash and hard shadows' : mood === 'precise' ? 'Tilted, blurred or cluttered frames' : 'Cold, sterile studio light',
    'Type set over busy detail',
  ];

  return {
    mood, light, words, summary, lightText: L.text, keyAngle: L.angle, hardness: L.hard,
    colourText, grade: { shadows, mids, highlights }, warm, vivid,
    compositionText: C.text, framing: C.framing, subjectText, subjects, kinds: kinds.length ? kinds : ['service'], dos, donts,
  };
}
