/**
 * Illustration direction: how the brand draws, read from the brand itself. The tone (through the
 * photography direction's mood) picks one of five styles: bold flat colour, soft organic shapes,
 * fine line, geometric construction or cut paper. The icons give the line's ends and corners, the
 * palette the colours, and the products the motifs (a drinks brand draws citrus, bottles and
 * bubbles; a beauty brand flowers, drops and jars).
 *
 * The same module draws the illustrations, as display-list primitives, so the brand book shows the
 * style instead of only describing it: a scene, a library of motifs, spot illustrations, and the
 * same scene drawn the wrong way for the don'ts.
 */
import type { Paint, Prim } from '../render/primitives';
import { rectPath } from '../render/primitives';
import type { BrandKit, IllustrationStyle, Project } from '../model/types';
import { luminance, mix, parseColor } from '../lib/color';
import { rng, valueNoise } from '../lib/random';
import { brandColors } from './generators/logo';
import { photoDirection, type PhotoMood } from './photo';
import { brandKinds, iconStyle, type IconGroup } from './icons';
import { grainRaster } from './generators/sato';
import { brandCopy } from '../model/brands';

export type { IllustrationStyle };

export const ILLUSTRATION_STYLES: { id: IllustrationStyle; label: string; hint: string }[] = [
  { id: 'flat', label: 'Bold flat colour', hint: 'Big shapes in flat brand colour, no outlines' },
  { id: 'soft', label: 'Soft organic shapes', hint: 'Rounded hand-drawn forms in tints, with grain' },
  { id: 'line', label: 'Fine line', hint: 'One fine line, hatching, one spot colour' },
  { id: 'geometric', label: 'Geometric construction', hint: 'Circles and squares on a grid' },
  { id: 'cut-paper', label: 'Cut paper', hint: 'Layered cut shapes with soft shadows' },
];

/** The colours a picture is drawn with. */
export interface IllustrationPalette {
  ground: string;
  main: string;
  second: string;
  accent: string;
  /** The main colour's shadow. */
  shade: string;
  /** A pale tint for highlights, labels and glass. */
  light: string;
  /** A soft tint for backgrounds and discs. */
  tint: string;
  /** The ground the still life stands on: back and front. */
  floor: string;
  floor2: string;
  /** Lines. */
  ink: string;
}

export type MotifId =
  | 'sun' | 'leaf' | 'sprig' | 'citrus' | 'bottle' | 'jar' | 'glass' | 'arch'
  | 'hills' | 'waves' | 'sparkle' | 'drop' | 'flower' | 'wheat' | 'bubbles' | 'moon' | 'chilli';

export const MOTIF_NAMES: Record<MotifId, string> = {
  sun: 'Sun', leaf: 'Leaf', sprig: 'Sprig', citrus: 'Citrus', bottle: 'Bottle', jar: 'Jar', glass: 'Glass',
  arch: 'Arch', hills: 'Hills', waves: 'Waves', sparkle: 'Sparkle', drop: 'Drop', flower: 'Flower',
  wheat: 'Wheat', bubbles: 'Bubbles', moon: 'Moon', chilli: 'Chilli',
};

export interface IllustrationDirection {
  style: IllustrationStyle;
  /** The style's name ("Bold flat colour"). */
  name: string;
  /** Whether the style was picked by hand (otherwise read from the tone). */
  chosen: boolean;
  words: string[];
  summary: string;
  styleText: string;
  /** Drawn with outlines (the line style) or with edges where colours meet. */
  outline: boolean;
  /** Line weight as a fraction of the picture's shorter side. */
  line: number;
  lineText: string;
  corners: 'round' | 'square';
  shapeText: string;
  /** The palette in the proportions a picture uses it. */
  colours: { hex: string; share: number; label: string }[];
  colourText: string;
  pal: IllustrationPalette;
  /** Paper grain, 0–1. */
  grain: number;
  textureText: string;
  /** The brand's motifs, the most typical first. */
  motifs: MotifId[];
  /** What the still life shows. */
  scene: 'drink' | 'beauty' | 'food' | 'sauce' | 'landscape';
  dos: string[];
  donts: string[];
}

/* -------------------------------------------------------------------------- */
/* Reading the brand                                                           */
/* -------------------------------------------------------------------------- */

const STYLE_FOR: Record<PhotoMood, IllustrationStyle> = {
  energetic: 'flat',
  calm: 'soft',
  premium: 'line',
  precise: 'geometric',
  warm: 'cut-paper',
};

const contrastOf = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

function sat(hex: string): number {
  const { r, g, b } = parseColor(hex);
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255;
  const l = (mx + mn) / 2;
  return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
}

/** The picture's colours for a style. */
export function illustrationPalette(k: BrandKit, style: IllustrationStyle): IllustrationPalette {
  const c = brandColors(k);
  const dark = luminance(c.background) < 0.2;
  const paper = dark ? c.background : luminance(c.background) > 0.7 ? c.background : '#fbf8f2';
  const ink = dark
    ? [c.accent, c.secondary, '#f4efe6'].find((x) => contrastOf(x, paper) >= 4.5) ?? '#f4efe6'
    : luminance(c.neutral) < 0.08 ? c.neutral : '#1d1c21';
  const cands = [...new Set([c.primary, c.secondary, c.accent].map((x) => x.toLowerCase()))].filter((x) => contrastOf(x, paper) >= 1.3);
  // The main colour is the primary when it carries colour, else the most saturated brand colour.
  const main = cands.includes(c.primary.toLowerCase()) && sat(c.primary) > 0.35 && luminance(c.primary) > 0.03
    ? c.primary.toLowerCase()
    : [...cands].sort((a, b) => sat(b) * (luminance(b) > 0.03 ? 1 : 0.3) - sat(a) * (luminance(a) > 0.03 ? 1 : 0.3))[0] ?? ink;
  const rest = cands.filter((x) => x !== main);
  const second = rest[0] ?? mix(main, ink, 0.45);
  const accent = rest[1] ?? mix(sat(second) > 0.2 ? second : main, paper, 0.5);
  const shade = mix(main, dark ? '#000000' : ink, 0.32);
  const light = mix(main, paper, 0.8);
  // Tints come from a colour that carries colour (a near-black second colour tints to grey).
  const colourful = (x: string) => sat(x) > 0.3 && luminance(x) > 0.06;
  const tintFrom = [second, accent, main].find(colourful) ?? main;
  let ground = paper;
  if (style === 'flat') {
    const light = [accent, second, main].filter(colourful).sort((a, b) => luminance(b) - luminance(a))[0];
    ground = light ? mix(paper, light, luminance(light) > 0.35 ? 0.2 : 0.1) : paper;
  }
  if (style === 'soft') ground = mix(paper, main, 0.07);
  if (style === 'cut-paper') ground = dark ? paper : mix(paper, '#d6c19c', 0.32);
  const tint = mix(tintFrom, ground, 0.62);
  const floorFrom = colourful(second) ? second : colourful(main) ? main : tintFrom;
  return { ground, main, second, accent, shade, light, tint, ink, floor: mix(floorFrom, ground, 0.62), floor2: mix(floorFrom, ground, 0.3) };
}

const MOTIFS: Record<string, MotifId[]> = {
  drink: ['citrus', 'bottle', 'glass', 'sprig', 'bubbles', 'sun', 'waves', 'sparkle'],
  beauty: ['flower', 'drop', 'jar', 'leaf', 'moon', 'sparkle', 'arch', 'waves'],
  food: ['wheat', 'jar', 'sprig', 'leaf', 'sun', 'hills', 'drop', 'sparkle'],
  sauce: ['chilli', 'bottle', 'leaf', 'sprig', 'drop', 'jar', 'sun', 'sparkle'],
  landscape: ['sun', 'hills', 'sprig', 'leaf', 'waves', 'arch', 'moon', 'sparkle'],
};

const TEXT: Record<IllustrationStyle, { words: string[]; style: string; line: string; texture: string; avoid: string }> = {
  flat: {
    words: ['bold', 'flat', 'playful', 'graphic'],
    style: 'Big, simple shapes in flat brand colour, with no outlines and no gradients. Forms are a little oversized and cropped by the frame; a darker shade of the same colour stands in for shadow.',
    line: 'No outlines: an edge is where two colours meet. Details (veins, seams, segments) are cut into the shape in a pale tint, at one weight.',
    texture: 'Clean: no grain, no gradients, no texture. The colour does the work.',
    avoid: 'Outlines around flat shapes',
  },
  soft: {
    words: ['soft', 'organic', 'gentle', 'hand-drawn'],
    style: 'Rounded, slightly irregular forms in soft tints of the palette, overlapping like printed ink. Nothing ruled or perfectly round; nothing sharp.',
    line: 'No outlines. Where shapes overlap they darken, like two inks printed over each other. Details are soft, short strokes.',
    texture: 'A fine paper grain over every picture, enough to feel printed, never enough to look dirty.',
    avoid: 'Hard, ruled or perfectly round edges',
  },
  line: {
    words: ['fine', 'considered', 'quiet', 'precise'],
    style: 'A single, fine line in one colour, drawn with care and with plenty of space around it. Shade with parallel hatching, never grey fills; one spot of the accent colour at most.',
    line: 'One weight throughout, the same at every size, with the icons’ ends and joins. Hatching runs at 45° in the same weight.',
    texture: 'Clean paper; no grain. The line carries the texture.',
    avoid: 'Lines of different weights, or filled shapes',
  },
  geometric: {
    words: ['geometric', 'ordered', 'modular', 'crisp'],
    style: 'Everything is built from circles, half and quarter circles and squares on a square grid. Flat colour, crisp edges; a motif may fill several cells of the grid.',
    line: 'No outlines. Shapes meet edge to edge on the grid, and any gap between them is a whole number of grid steps.',
    texture: 'Clean: no grain, no gradients, no texture.',
    avoid: 'Free-hand curves off the grid',
  },
  'cut-paper': {
    words: ['tactile', 'handmade', 'warm', 'layered'],
    style: 'Shapes cut by hand from coloured paper and layered, slightly irregular, each casting a small soft shadow on the one below. Every shape is one flat colour.',
    line: 'No outlines: the paper’s cut edge is the line. Thin strips of paper stand in for stems and details.',
    texture: 'Warm card with a visible paper grain, and the soft shadows of the layers.',
    avoid: 'Hard black shadows or bevels',
  },
};

/** The style a project's illustrations use: the book's choice, else read from the tone. */
export function illustrationStyleOf(project: Project): { style: IllustrationStyle; chosen: boolean } {
  const own = project.book?.illustration;
  if (own && own in TEXT) return { style: own, chosen: true };
  return { style: STYLE_FOR[photoDirection(project).mood], chosen: false };
}

export function illustrationDirection(project: Project): IllustrationDirection {
  const k = project.brand;
  const { style, chosen } = illustrationStyleOf(project);
  const T = TEXT[style];
  const name = ILLUSTRATION_STYLES.find((s) => s.id === style)!.label;
  const pal = illustrationPalette(k, style);
  const icon = iconStyle(k);
  const corners = style === 'geometric' ? 'square' : style === 'soft' ? 'round' : icon.corners;
  const kinds = brandKinds(project);
  // Sauces, salsas and chilli things draw chillies and a bottle rather than wheat and a jar.
  const hot = /\b(sauces?|chil+i(es|s)?|salsas?|sriracha|harissa|hot|peppers?|condiments?|ketchup|mustard)\b/i.test(`${brandCopy(k).descriptor} ${k.tagline} ${project.naming?.what ?? ''}`);
  const scene: IllustrationDirection['scene'] = kinds.includes('drink') ? 'drink' : kinds.includes('beauty') ? 'beauty' : kinds.includes('food') ? (hot ? 'sauce' : 'food') : 'landscape';
  const motifs = MOTIFS[scene];
  const nameOf = (hex: string, fallback: string) => k.palette.find((s) => s.hex.toLowerCase() === hex.toLowerCase())?.name?.trim() || fallback;
  const accentName = nameOf(pal.accent, 'the accent');
  const line = style === 'line' ? 0.0055 + (icon.stroke - 1.25) * 0.002 : 0.012;

  const colours = style === 'line'
    ? [
      { hex: pal.ground, share: 0.7, label: 'Paper' },
      { hex: pal.ink, share: 0.22, label: 'Line' },
      { hex: mix(pal.accent, pal.ground, 0.35), share: 0.08, label: 'Spot' },
    ]
    : [
      { hex: pal.ground, share: 0.4, label: 'Ground' },
      { hex: pal.main, share: 0.26, label: 'Main' },
      { hex: pal.second, share: 0.16, label: 'Second' },
      { hex: pal.accent, share: 0.1, label: 'Accent' },
      { hex: pal.shade, share: 0.08, label: 'Shade' },
    ];
  const colourText = style === 'line'
    ? `One line colour on paper, with ${accentName} as a single spot of colour where the eye should land. No grey fills: shade with hatching.`
    : style === 'soft'
      ? `Tints of the palette, never more than three colours in one picture. Overlaps darken on their own; ${accentName} is kept for one small detail.`
      : `Only the brand palette, at most three colours and the ground in one picture, with ${accentName} kept for one small detail. Shadows are a darker shade of the colour they fall on, never grey or black.`;

  const shapeText = style === 'geometric'
    ? 'Square corners and true circles, set out on a grid of equal cells. Curves are arcs of circles centred on grid points.'
    : style === 'line'
      ? `Shapes are drawn, not filled: open where they can be, closed only where they must be, with ${corners === 'round' ? 'round' : 'square'} ends like the icons.`
      : corners === 'round'
        ? 'Soft, rounded corners like the icons and the logo; no sharp points except the tips of leaves and stars.'
        : 'Crisp corners like the icons and the logo; curves are full and confident, never fussy.';

  const grain = style === 'soft' ? 0.55 : style === 'cut-paper' ? 0.7 : 0;
  const words = T.words;
  const summary = `${k.name}’s illustration is ${name.toLowerCase()}: ${words.slice(0, 3).join(', ')} and ${words[3]}. Brief every illustrator with this page, so a drawing on a pack, a post or the website looks as if it came from the same hand.`;
  const dos = [
    `${name}, in every piece`,
    'Only the brand palette',
    style === 'line' ? 'One line weight, the icons’ ends' : 'The icons’ corners and proportions',
    'Space for the logo and a line of type',
  ];
  const donts = [
    'Stock clip art, or styles mixed',
    style === 'cut-paper' ? T.avoid : 'Gradients, bevels and drop shadows',
    style === 'line' ? T.avoid : style === 'cut-paper' ? 'Black outlines' : T.avoid,
    'Colours from outside the palette',
  ];
  return {
    style, name, chosen, words, summary, styleText: T.style, outline: style === 'line', line, lineText: T.line,
    corners, shapeText, colours, colourText, pal, grain, textureText: T.texture, motifs, scene, dos, donts,
  };
}

/* -------------------------------------------------------------------------- */
/* Shapes                                                                      */
/* -------------------------------------------------------------------------- */

type Pt = [number, number];
type Role = 'main' | 'second' | 'accent' | 'shade' | 'light' | 'tint' | 'ink' | 'floor' | 'floor2';

interface Shape {
  pts: Pt[];
  closed: boolean;
  role: Role;
  /** Stroke width of an open shape in the filled styles (motif units, of 100). */
  w?: number;
  /** A detail (veins, segments, highlights): thin, and left out of the geometric style. */
  detail?: boolean;
  /** Shaded with hatching in the line style. */
  hatch?: boolean;
}

const TAU = Math.PI * 2;

function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return out;
}
const circle = (cx: number, cy: number, r: number, n = 56): Pt[] => arcPts(cx, cy, r, r, 0, TAU, n).slice(0, -1);

function quad(p0: Pt, p1: Pt, p2: Pt, n = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
  }
  return out;
}

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

/** A leaf (or petal, or grain) from a to b, bulging `bulge` × its length on each side. */
function leaf(a: Pt, b: Pt, bulge: number, n = 14): Pt[] {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const c1: Pt = [mx + nx * bulge * len, my + ny * bulge * len], c2: Pt = [mx - nx * bulge * len, my - ny * bulge * len];
  return [...quad(a, c1, b, n), ...quad(b, c2, a, n).slice(1, -1)];
}

function rrect(x: number, y: number, w: number, h: number, r: number): Pt[] {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0.01) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const n = 6;
  return [
    ...arcPts(x + w - r, y + r, r, r, -Math.PI / 2, 0, n),
    ...arcPts(x + w - r, y + h - r, r, r, 0, Math.PI / 2, n),
    ...arcPts(x + r, y + h - r, r, r, Math.PI / 2, Math.PI, n),
    ...arcPts(x + r, y + r, r, r, Math.PI, Math.PI * 1.5, n),
  ];
}

/** A four-pointed sparkle with curved sides. */
function sparklePts(cx: number, cy: number, R: number, waist: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 2, b = a + Math.PI / 2, m = a + Math.PI / 4;
    const seg = quad([cx + Math.cos(a) * R, cy + Math.sin(a) * R], [cx + Math.cos(m) * R * waist, cy + Math.sin(m) * R * waist], [cx + Math.cos(b) * R, cy + Math.sin(b) * R], 10);
    out.push(...seg.slice(0, -1));
  }
  return out;
}

function rotate(pts: Pt[], cx: number, cy: number, a: number): Pt[] {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

const shape = (pts: Pt[], role: Role, o: Partial<Shape> = {}): Shape => ({ pts, closed: true, role, ...o });
const line = (pts: Pt[], role: Role, w: number, o: Partial<Shape> = {}): Shape => ({ pts, closed: false, role, w, ...o });

/* -------------------------------------------------------------------------- */
/* Motifs, on a 100 × 100 grid                                                 */
/* -------------------------------------------------------------------------- */

function motifShapes(id: MotifId): Shape[] {
  switch (id) {
    case 'sun': {
      const rays: Shape[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        rays.push(line([[50 + Math.cos(a) * 33, 50 + Math.sin(a) * 33], [50 + Math.cos(a) * 45, 50 + Math.sin(a) * 45]], 'accent', 4.2));
      }
      return [...rays, shape(circle(50, 50, 26), 'accent', { hatch: true })];
    }
    case 'leaf': {
      const veins: Shape[] = [];
      for (let i = 0; i < 4; i++) {
        const y = 72 - i * 15;
        veins.push(line([[50, y], [50 - 17 + i * 2.5, y - 12]], 'light', 1.6, { detail: true }));
        veins.push(line([[50, y], [50 + 17 - i * 2.5, y - 12]], 'light', 1.6, { detail: true }));
      }
      return [shape(leaf([50, 95], [50, 5], 0.36), 'main', { hatch: true }), line([[50, 93], [50, 14]], 'light', 1.8, { detail: true }), ...veins];
    }
    case 'sprig': {
      const stem = quad([50, 97], [38, 52], [56, 8], 24);
      const out: Shape[] = [line(stem, 'shade', 2.6)];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = 0.16 + (i / n) * 0.76;
        const j = Math.round(t * (stem.length - 1));
        const p = stem[j], q = stem[Math.min(stem.length - 1, j + 1)];
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + (i % 2 ? 0.95 : -0.95);
        const len = 27 - i * 2.2;
        out.push(shape(leaf(p, [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len], 0.3), i % 2 ? 'main' : 'shade', { hatch: i % 2 === 0 }));
      }
      const tip = stem[stem.length - 1];
      out.push(shape(leaf(tip, [tip[0] + 4, tip[1] - 16], 0.3), 'main'));
      return out;
    }
    case 'citrus': {
      const out: Shape[] = [shape(circle(50, 50, 45), 'accent'), shape(circle(50, 50, 39.5), 'light')];
      const n = 9, gap = 0.07;
      for (let i = 0; i < n; i++) {
        const a0 = (i * TAU) / n + gap, a1 = ((i + 1) * TAU) / n - gap, am = (a0 + a1) / 2;
        out.push(shape([[50 + Math.cos(am) * 5, 50 + Math.sin(am) * 5], ...arcPts(50, 50, 35.5, 35.5, a0, a1, 8)], 'main', { hatch: i % 3 === 0 }));
      }
      out.push(shape(circle(50, 50, 3.4, 16), 'light'));
      return out;
    }
    case 'bottle': {
      const body: Pt[] = [
        [43, 13], [43, 24],
        ...cubic([43, 24], [43, 33], [28, 34], [28, 46]).slice(1),
        ...arcPts(34, 89, 6, 6, Math.PI, Math.PI / 2, 6),
        ...arcPts(66, 89, 6, 6, Math.PI / 2, 0, 6),
        [72, 46],
        ...cubic([72, 46], [72, 34], [57, 33], [57, 24]).slice(1),
        [57, 13],
      ];
      return [
        shape(body, 'main', { hatch: true }),
        shape(rrect(40.5, 5, 19, 10, 2.5), 'shade'),
        shape(rrect(31, 53, 38, 25, 2), 'light'),
        shape(circle(50, 65.5, 6.5, 28), 'accent'),
        line([[34, 49], [34, 84]], 'light', 2.4, { detail: true }),
      ];
    }
    case 'jar':
      return [
        shape(rrect(20, 30, 60, 63, 13), 'main', { hatch: true }),
        shape(rrect(24, 15, 52, 16, 3.5), 'shade'),
        shape(rrect(27, 47, 46, 28, 3), 'light'),
        shape(leaf([42, 66], [58, 54], 0.32), 'accent'),
        line([[25, 40], [25, 84]], 'light', 2.4, { detail: true }),
      ];
    case 'glass': {
      const lx = (y: number) => 26 + 6 * ((y - 14) / 80), rx = (y: number) => 74 - 6 * ((y - 14) / 80);
      return [
        line([[55, 74], [67, 2]], 'accent', 4),
        shape([[26, 14], [74, 14], [68, 94], [32, 94]], 'light'),
        shape([[lx(40) + 2, 40], [rx(40) - 2, 40], [rx(91) - 2, 91], [lx(91) + 2, 91]], 'main', { hatch: true }),
        shape(rotate(rrect(36, 30, 15, 15, 2.5), 43.5, 37.5, 0.35), 'light'),
        shape(rotate(rrect(50, 46, 13, 13, 2.5), 56.5, 52.5, -0.3), 'light'),
        line([[30, 22], [34, 86]], 'light', 2, { detail: true }),
      ];
    }
    case 'arch':
      return [
        shape([[18, 97], [18, 47], ...arcPts(50, 47, 32, 32, Math.PI, TAU, 24).slice(1, -1), [82, 47], [82, 97]], 'second'),
        shape([[28, 97], [28, 50], ...arcPts(50, 50, 22, 22, Math.PI, TAU, 20).slice(1, -1), [72, 50], [72, 97]], 'tint'),
      ];
    case 'hills':
      return [
        shape([...cubic([0, 60], [30, 34], [62, 72], [100, 48], 24), [100, 100], [0, 100]], 'second', { hatch: true }),
        shape([...cubic([0, 80], [38, 60], [70, 94], [100, 72], 24), [100, 100], [0, 100]], 'main'),
      ];
    case 'waves': {
      const out: Shape[] = [];
      (['main', 'second', 'accent'] as Role[]).forEach((role, i) => {
        const y0 = 32 + i * 18;
        const pts: Pt[] = [];
        for (let x = 8; x <= 92; x += 2) pts.push([x, y0 + 6 * Math.sin(((x - 8) / 84) * TAU * 1.5)]);
        out.push(line(pts, role, 4.4));
      });
      return out;
    }
    case 'sparkle':
      return [shape(sparklePts(50, 50, 44, 0.17), 'accent'), shape(sparklePts(80, 20, 12, 0.2), 'accent')];
    case 'drop': {
      const pts: Pt[] = [
        ...cubic([50, 5], [55, 26], [80, 40], [80, 64], 16),
        ...arcPts(50, 64, 30, 30, 0, Math.PI, 20).slice(1),
        ...cubic([20, 64], [20, 40], [45, 26], [50, 5], 16).slice(1, -1),
      ];
      return [shape(pts, 'main', { hatch: true }), line(arcPts(50, 64, 20, 20, Math.PI * 1.05, Math.PI * 1.32, 8), 'light', 3.2, { detail: true })];
    }
    case 'flower': {
      const out: Shape[] = [
        line(quad([50, 97], [45, 76], [50, 52]), 'shade', 2.6),
        shape(leaf([49, 86], [27, 70], 0.34), 'second', { hatch: true }),
      ];
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 6;
        out.push(shape(leaf([50, 36], [50 + Math.cos(a) * 31, 36 + Math.sin(a) * 31], 0.42), i % 2 ? 'main' : 'shade', { hatch: i % 2 === 0 }));
      }
      out.push(shape(circle(50, 36, 8.5, 28), 'accent'));
      return out;
    }
    case 'chilli': {
      // A plump pepper curving down to its tip, with a green cap and stalk.
      const body: Pt[] = [
        ...cubic([24, 16], [60, 10], [88, 46], [78, 94], 22),
        ...cubic([78, 94], [66, 60], [44, 44], [18, 38], 22).slice(1),
        ...quad([18, 38], [12, 24], [24, 16], 8).slice(1, -1),
      ];
      return [
        shape(body, 'main', { hatch: true }),
        line(cubic([34, 24], [55, 28], [70, 46], [74, 68], 14), 'light', 2.6, { detail: true }),
        shape(leaf([21, 27], [38, 17], 0.34), 'second'),
        shape(leaf([21, 27], [14, 42], 0.34), 'second', { hatch: true }),
        line(quad([20, 25], [15, 12], [6, 7], 10), 'second', 3.8),
      ];
    }
    case 'wheat': {
      const stalk = quad([50, 98], [47, 60], [52, 10], 24);
      const out: Shape[] = [line(stalk, 'shade', 2.2)];
      for (let i = 0; i < 6; i++) {
        const j = Math.round((0.28 + i * 0.11) * (stalk.length - 1));
        const p = stalk[j];
        for (const side of [-1, 1]) {
          const a = -Math.PI / 2 + side * 0.62;
          out.push(shape(leaf(p, [p[0] + Math.cos(a) * 15, p[1] + Math.sin(a) * 15], 0.3), 'accent', { hatch: side > 0 }));
        }
      }
      const tip = stalk[stalk.length - 1];
      out.push(shape(leaf(tip, [tip[0], tip[1] - 13], 0.3), 'accent'));
      return out;
    }
    case 'bubbles':
      return ([[30, 72, 11], [60, 48, 7.5], [42, 27, 5], [72, 78, 13], [78, 22, 4.5], [20, 40, 3.5]] as const)
        .map(([x, y, r]) => shape(circle(x, y, r, 32), 'light'));
    case 'moon': {
      const pts: Pt[] = [...arcPts(50, 50, 36, 36, Math.PI / 3, (Math.PI * 5) / 3, 28)];
      // The inner arc: a circle through the horns, centred to the right.
      const cx2 = 80, r2 = Math.hypot(68 - cx2, 36 * Math.sin(Math.PI / 3));
      const a0 = Math.atan2(50 - 36 * Math.sin(Math.PI / 3) - 50, 68 - cx2), a1 = Math.atan2(36 * Math.sin(Math.PI / 3), 68 - cx2);
      pts.push(...arcPts(cx2, 50, r2, r2, a0 < 0 ? a0 + TAU : a0, a1, 20).slice(1, -1));
      return [shape(pts, 'accent', { hatch: true }), shape(sparklePts(82, 20, 7, 0.2), 'accent'), shape(sparklePts(88, 70, 4.5, 0.2), 'accent')];
    }
  }
}

/** A motif placed: centred at (x, y), `size` across, turned by `rot`, roles swapped by `as`. */
interface Place { id: MotifId; x: number; y: number; size: number; sy?: number; rot?: number; as?: Partial<Record<Role, Role>>; mirror?: boolean }

function placed(p: Place): Shape[] {
  const sx = p.size / 100, sy = (p.sy ?? p.size) / 100;
  const c = Math.cos(p.rot ?? 0), s = Math.sin(p.rot ?? 0);
  const m = p.mirror ? -1 : 1;
  return motifShapes(p.id).map((sh) => ({
    ...sh,
    role: p.as?.[sh.role] ?? sh.role,
    w: sh.w != null ? sh.w * Math.sqrt(sx * sy) : undefined,
    pts: sh.pts.map(([x, y]) => {
      const lx = (x - 50) * sx * m, ly = (y - 50) * sy;
      return [p.x + lx * c - ly * s, p.y + lx * s + ly * c] as Pt;
    }),
  }));
}

/* -------------------------------------------------------------------------- */
/* Drawing in a style                                                          */
/* -------------------------------------------------------------------------- */

const f = (n: number) => +n.toFixed(2);

function polyPath(pts: Pt[], closed: boolean): string {
  if (!pts.length) return '';
  return `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}${closed ? 'Z' : ''}`;
}

/** A smooth curve through the points (Catmull-Rom as cubic Béziers). */
function smoothPath(pts: Pt[], closed: boolean): string {
  const n = pts.length;
  if (n < 3) return polyPath(pts, closed);
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** Hand-made irregularity: every point nudged by smooth noise. */
function wobble(pts: Pt[], amp: number, freq: number, seed: number): Pt[] {
  return pts.map(([x, y]) => [x + (valueNoise(x * freq, y * freq, seed) - 0.5) * 2 * amp, y + (valueNoise(x * freq + 31.7, y * freq - 12.3, seed + 7) - 0.5) * 2 * amp]);
}

function bounds(pts: Pt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}

/** Parallel 45° hatching over the right-hand part of a shape (its shadow side), clipped to it. */
function hatching(pts: Pt[], d: string, ink: string, lw: number): Prim {
  const b = bounds(pts);
  const step = lw * 3.4;
  const lines: string[] = [];
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  for (let t = b.x0 + w * 0.52; t < b.x1 + h; t += step) lines.push(`M${f(t)} ${f(b.y0)}L${f(t - h)} ${f(b.y1)}`);
  return { t: 'group', clip: d, children: [{ t: 'path', d: lines.join(''), fill: null, stroke: ink, strokeWidth: lw * 0.8, cap: 'butt' }] };
}

const OFF = ['#7b2ff7', '#00b8f0', '#ff2e93', '#2ed47a', '#ffb000', '#ff5a1f'];

interface DrawOpts {
  style: IllustrationStyle;
  pal: IllustrationPalette;
  corners: 'round' | 'square';
  /** Line weight for the line style and detail lines, pt. */
  lw: number;
  /** Size the shapes are drawn at (for wobble and shadows), pt. */
  unit: number;
  seed: number;
  /** Drawn the wrong way: off-palette gradients, black outlines, hard drop shadows. */
  off?: boolean;
  /** Collects the filled shapes, all wound the same way, so grain can be clipped to their union. */
  clips?: string[];
}

function signedArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
}

function colourOf(role: Role, o: DrawOpts): string {
  const p = o.pal;
  const base = { main: p.main, second: p.second, accent: p.accent, shade: p.shade, light: p.light, tint: p.tint, ink: p.ink, floor: p.floor, floor2: p.floor2 }[role];
  if (o.style === 'soft') return role === 'light' || role === 'tint' || role === 'floor' || role === 'floor2' ? base : mix(base, p.ground, 0.16);
  return base;
}

function draw(shapes: Shape[], o: DrawOpts): Prim[] {
  const out: Prim[] = [];
  const cap = o.corners === 'round' ? 'round' as const : 'square' as const;
  const join = o.corners === 'round' ? 'round' as const : 'miter' as const;
  const organic = o.style === 'soft' || o.style === 'cut-paper';
  const amp = o.style === 'soft' ? o.unit * 0.009 : o.unit * 0.005;
  const freq = o.style === 'soft' ? 3 / o.unit : 9 / o.unit;
  shapes.forEach((sh, i) => {
    if (o.style === 'geometric' && sh.detail && !o.off) return;
    let pts = sh.pts;
    if (organic && !o.off) pts = wobble(pts, amp, freq, o.seed + i);
    const d = o.style === 'soft' && !o.off ? smoothPath(pts, sh.closed) : polyPath(pts, sh.closed);
    if (o.off) {
      const hue = OFF[i % OFF.length], hue2 = OFF[(i + 2) % OFF.length];
      const b = bounds(pts);
      if (sh.closed) {
        const k = o.unit * 0.014;
        out.push({ t: 'path', d: polyPath(pts.map(([x, y]) => [x + k, y + k]), true), fill: '#000000', opacity: 0.45 });
        const grad: Paint = { kind: 'linear', x1: b.x0, y1: b.y0, x2: b.x1, y2: b.y1, stops: [{ offset: 0, color: hue }, { offset: 1, color: hue2 }] };
        out.push({ t: 'path', d, fill: grad, stroke: '#000000', strokeWidth: o.lw * 1.6, join: 'round' });
      } else {
        out.push({ t: 'path', d, fill: null, stroke: '#000000', strokeWidth: (sh.w ?? 2) * 1.4 + o.lw, cap: 'round', join: 'round' });
        out.push({ t: 'path', d, fill: null, stroke: hue, strokeWidth: sh.w ?? 2, cap: 'round', join: 'round' });
      }
      return;
    }
    if (o.style === 'line') {
      if (sh.closed) {
        const spot = sh.role === 'accent' ? mix(o.pal.accent, o.pal.ground, 0.35) : o.pal.ground;
        out.push({ t: 'path', d, fill: spot });
        if (sh.hatch) out.push(hatching(pts, d, o.pal.ink, o.lw));
        out.push({ t: 'path', d, fill: null, stroke: o.pal.ink, strokeWidth: o.lw, cap, join });
      } else {
        out.push({ t: 'path', d, fill: null, stroke: o.pal.ink, strokeWidth: sh.detail ? o.lw * 0.8 : o.lw, cap, join });
      }
      return;
    }
    const col = colourOf(sh.role, o);
    if (o.style === 'cut-paper') {
      // Each layer of paper casts a small soft shadow on the one below.
      const k = o.unit * 0.008;
      const sd = polyPath(pts.map(([x, y]) => [x + k * 0.6, y + k]), sh.closed);
      if (sh.closed) {
        out.push({ t: 'path', d: sd, fill: null, stroke: '#2a1a08', strokeWidth: k * 1.6, opacity: 0.08, join: 'round' });
        out.push({ t: 'path', d: sd, fill: '#2a1a08', opacity: 0.16 });
      } else out.push({ t: 'path', d: sd, fill: null, stroke: '#2a1a08', strokeWidth: (sh.w ?? 2) * 1.05, opacity: 0.16, cap: 'butt', join: 'miter' });
    }
    if (sh.closed && o.clips) {
      const wound = signedArea(pts) < 0 ? [...pts].reverse() : pts;
      o.clips.push(o.style === 'soft' ? smoothPath(wound, true) : polyPath(wound, true));
    }
    if (sh.closed) {
      const multiply = o.style === 'soft' && luminance(o.pal.ground) > 0.5 && !['light', 'tint', 'floor', 'floor2'].includes(sh.role);
      out.push({ t: 'path', d, fill: col, blend: multiply ? 'multiply' : undefined, opacity: multiply ? 0.9 : undefined });
    } else {
      const w = sh.detail ? Math.max(o.lw * 0.7, (sh.w ?? 1.5) * 0.9) : sh.w ?? 2;
      out.push({ t: 'path', d, fill: null, stroke: col, strokeWidth: w, cap: o.style === 'cut-paper' ? 'butt' : o.style === 'geometric' ? 'square' : cap, join: o.style === 'cut-paper' ? 'miter' : join, opacity: o.style === 'soft' && sh.detail ? 0.8 : undefined });
    }
  });
  return out;
}

export interface Box { x: number; y: number; w: number; h: number }

function optsFor(d: IllustrationDirection, box: Box, seed: number, off = false): DrawOpts {
  const unit = Math.min(box.w, box.h);
  return { style: d.style, pal: d.pal, corners: d.corners, lw: Math.max(0.35, unit * d.line), unit, seed, off };
}

function withGrain(d: IllustrationDirection, box: Box, kids: Prim[], off: boolean) {
  if (d.grain > 0 && !off) kids.push({ t: 'group', matrix: [1, 0, 0, 1, box.x, box.y], children: [grainRaster(box.w, box.h, d.grain)] });
}

/** The still life (or landscape) of the brand's motifs, on a stage of side S centred on cx, standing on `floor`. */
function stillLife(d: IllustrationDirection, cx: number, S: number, floor: number, width: number): Place[] {
  switch (d.scene) {
    case 'drink':
      return [
        { id: 'arch', x: cx - S * 0.02, y: floor - S * 0.42, size: S * 0.88, sy: S * 0.86 },
        { id: 'sun', x: cx - S * 0.02, y: floor - S * 0.62, size: S * 0.4 },
        { id: 'sprig', x: cx + S * 0.33, y: floor - S * 0.34, size: S * 0.62, rot: 0.32 },
        { id: 'bottle', x: cx - S * 0.1, y: floor - S * 0.3, size: S * 0.62 },
        { id: 'glass', x: cx + S * 0.2, y: floor - S * 0.17, size: S * 0.36 },
        { id: 'bubbles', x: cx + S * 0.22, y: floor - S * 0.46, size: S * 0.26 },
        { id: 'citrus', x: cx - S * 0.36, y: floor - S * 0.11, size: S * 0.24 },
        { id: 'citrus', x: cx - S * 0.2, y: floor - S * 0.06, size: S * 0.15, rot: 0.6 },
        { id: 'sparkle', x: cx - S * 0.36, y: floor - S * 0.66, size: S * 0.14 },
      ];
    case 'beauty':
      return [
        { id: 'arch', x: cx, y: floor - S * 0.42, size: S * 0.86, sy: S * 0.86 },
        { id: 'moon', x: cx + S * 0.2, y: floor - S * 0.7, size: S * 0.24 },
        { id: 'flower', x: cx - S * 0.16, y: floor - S * 0.4, size: S * 0.74 },
        { id: 'leaf', x: cx + S * 0.34, y: floor - S * 0.3, size: S * 0.5, rot: 0.45 },
        { id: 'jar', x: cx + S * 0.12, y: floor - S * 0.16, size: S * 0.34 },
        { id: 'drop', x: cx - S * 0.34, y: floor - S * 0.12, size: S * 0.2 },
        { id: 'sparkle', x: cx - S * 0.4, y: floor - S * 0.62, size: S * 0.13 },
      ];
    case 'sauce':
      return [
        { id: 'sun', x: cx + S * 0.02, y: floor - S * 0.58, size: S * 0.62, as: { accent: 'tint' } },
        // The plant's leaves in the second colour, behind; the chillies on the ground in front.
        { id: 'leaf', x: cx + S * 0.27, y: floor - S * 0.42, size: S * 0.56, rot: 0.5, as: { main: 'second' } },
        { id: 'leaf', x: cx - S * 0.27, y: floor - S * 0.4, size: S * 0.5, rot: -0.55, as: { main: 'second' } },
        { id: 'bottle', x: cx - S * 0.02, y: floor - S * 0.3, size: S * 0.62 },
        { id: 'chilli', x: cx + S * 0.33, y: floor - S * 0.07, size: S * 0.36, rot: -0.75 },
        { id: 'chilli', x: cx - S * 0.31, y: floor - S * 0.06, size: S * 0.3, rot: 0.75, mirror: true },
        { id: 'drop', x: cx + S * 0.3, y: floor - S * 0.62, size: S * 0.12 },
        { id: 'sparkle', x: cx - S * 0.38, y: floor - S * 0.66, size: S * 0.13 },
      ];
    case 'food':
      return [
        { id: 'sun', x: cx + S * 0.05, y: floor - S * 0.56, size: S * 0.66, as: { accent: 'tint' } },
        { id: 'wheat', x: cx - S * 0.2, y: floor - S * 0.38, size: S * 0.76, rot: -0.3 },
        { id: 'wheat', x: cx + S * 0.26, y: floor - S * 0.36, size: S * 0.7, rot: 0.34 },
        { id: 'jar', x: cx, y: floor - S * 0.2, size: S * 0.44 },
        { id: 'leaf', x: cx - S * 0.34, y: floor - S * 0.1, size: S * 0.24, rot: -1.1 },
        { id: 'sparkle', x: cx + S * 0.4, y: floor - S * 0.7, size: S * 0.12 },
      ];
    default:
      return [
        { id: 'sun', x: cx + S * 0.12, y: floor - S * 0.58, size: S * 0.5 },
        { id: 'hills', x: cx, y: floor - S * 0.08, size: Math.max(S * 1.6, width * 1.04), sy: S * 0.6 },
        { id: 'sprig', x: cx - S * 0.32, y: floor - S * 0.3, size: S * 0.6, rot: -0.2 },
        { id: 'sprig', x: cx + S * 0.38, y: floor - S * 0.24, size: S * 0.48, rot: 0.3, mirror: true },
        { id: 'sparkle', x: cx - S * 0.22, y: floor - S * 0.72, size: S * 0.12 },
      ];
  }
}

/**
 * The brand's illustration: a still life of its motifs (a landscape for brands without products
 * to show) filling `box`, in the direction's style. `off` draws it the wrong way, for the don'ts.
 */
export function illustrationScene(d: IllustrationDirection, box: Box, o: { seed?: number; off?: boolean } = {}): Prim[] {
  const seed = o.seed ?? 7;
  const off = !!o.off;
  const kids: Prim[] = [];
  const S = Math.min(box.h * 0.96, box.w);
  const cx = box.x + box.w / 2, floor = box.y + box.h * 0.86;
  const opts = optsFor(d, { ...box, w: S, h: S }, seed, off);
  kids.push({ t: 'path', d: rectPath(box.x, box.y, box.w, box.h), fill: off ? '#ffffff' : d.pal.ground });
  if (d.style === 'geometric' && !off) kids.push(...geometricGround(d, box, seed));
  const places: Place[] = [];
  // The floor the still life stands on, across the whole picture.
  if (d.scene !== 'landscape' && d.style !== 'geometric') places.push({ id: 'hills', x: cx, y: floor - box.h * 0.03, size: box.w * 1.04, sy: box.h * 0.42, as: { second: 'floor', main: 'floor2' } });
  // Wide pictures carry a few more motifs out to the sides.
  const spare = (box.w - S) / 2;
  if (spare > S * 0.16) {
    const r = rng(seed);
    const side = (dir: -1 | 1) => {
      const x = cx + dir * (S / 2 + spare * 0.5);
      places.push({ id: d.motifs.includes('sprig') ? 'sprig' : 'leaf', x, y: floor - Math.min(spare, S) * 0.32, size: Math.min(spare * 1.1, S * 0.7), rot: dir * (0.2 + r() * 0.2), mirror: dir > 0 });
      places.push({ id: 'sparkle', x: x + dir * spare * 0.25, y: box.y + box.h * (0.18 + r() * 0.12), size: Math.min(spare, S) * 0.18 });
    };
    side(-1); side(1);
  }
  places.push(...stillLife(d, cx, S, floor, box.w));
  const shapes = places.flatMap(placed);
  kids.push(...draw(shapes, opts));
  withGrain(d, box, kids, off);
  return [{ t: 'group', clip: rectPath(box.x, box.y, box.w, box.h), children: kids }];
}

/** The geometric style's ground: a grid of circles, half and quarter circles and squares. */
function geometricGround(d: IllustrationDirection, box: Box, seed: number): Prim[] {
  const out: Prim[] = [];
  const rows = 4, t = box.h / rows;
  const cols = Math.ceil(box.w / t) + 1;
  const x0 = box.x + (box.w - cols * t) / 2;
  const r = rng(seed * 13 + 5);
  const fills = [d.pal.tint, mix(d.pal.main, d.pal.ground, 0.8), mix(d.pal.accent, d.pal.ground, 0.72), d.pal.floor];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i * t, y = box.y + j * t;
    const kind = Math.floor(r() * 7), col = fills[Math.floor(r() * fills.length)];
    const corner = Math.floor(r() * 4);
    const cxs = [x, x + t, x + t, x][corner], cys = [y, y, y + t, y + t][corner];
    if (kind === 0) out.push({ t: 'path', d: `M${f(cxs)} ${f(cys)}${polyPath(arcPts(cxs, cys, t, t, (corner * Math.PI) / 2, (corner * Math.PI) / 2 + Math.PI / 2, 12), false).replace('M', 'L')}Z`, fill: col });
    else if (kind === 1) out.push({ t: 'path', d: polyPath(circle(x + t / 2, y + t / 2, t / 2, 40), true), fill: col });
    else if (kind === 2) out.push({ t: 'path', d: polyPath([[x, y + t], ...arcPts(x + t / 2, y + t, t / 2, t / 2, Math.PI, TAU, 16).slice(1, -1), [x + t, y + t]], true), fill: col });
    else if (kind === 3) out.push({ t: 'path', d: rectPath(x, y, t, t), fill: col });
  }
  return out;
}

/** One motif on its own, on a soft disc of the ground's tint: the small "spot" illustration. */
export function illustrationSpot(d: IllustrationDirection, box: Box, id: MotifId, o: { seed?: number; off?: boolean; disc?: boolean } = {}): Prim[] {
  const off = !!o.off;
  const S = Math.min(box.w, box.h);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const opts = optsFor(d, { x: cx - S / 2, y: cy - S / 2, w: S, h: S }, o.seed ?? 3, off);
  const kids: Prim[] = [];
  const motif: Place = { id, x: cx, y: cy, size: S * 0.78, as: id === 'bubbles' ? { light: 'main' } : undefined };
  const shapes = placed(motif);
  if (o.disc !== false) {
    const disc: Shape = { pts: circle(cx, cy, S * 0.46, 64), closed: true, role: 'tint' };
    kids.push(...draw([disc], { ...opts, style: d.style === 'line' ? 'flat' : d.style, pal: { ...d.pal, tint: off ? '#e8e8f0' : d.style === 'line' ? mix(d.pal.accent, d.pal.ground, 0.82) : d.pal.tint } }));
  }
  const clips: string[] = [];
  kids.push(...draw(shapes, { ...opts, clips }));
  // Grain on the disc, or (on a transparent ground) on the shapes alone.
  const grainClip = o.disc !== false ? polyPath(circle(cx, cy, S * 0.46, 64), true) : clips.join('');
  if (d.grain > 0 && !off && grainClip) kids.push({ t: 'group', clip: grainClip, children: [{ t: 'group', matrix: [1, 0, 0, 1, cx - S / 2, cy - S / 2], children: [grainRaster(S, S, d.grain)] }] });
  return kids;
}
