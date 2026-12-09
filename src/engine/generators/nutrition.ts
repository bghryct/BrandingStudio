/**
 * Nutrition panels, laid out to the element's width:
 *
 * - US: the FDA "Nutrition Facts" label (2016 format): the title, servings and serving size over
 *   a heavy bar, calories large, the nutrients with their % Daily Value between hairlines, the
 *   four required vitamins and minerals, and the footnote. Amounts are rounded the FDA's way
 *   (calories to 5 or 10, fat to 0.5 g, sodium to 5 or 10 mg, "less than 1g" …) and % DV comes
 *   from the 2020 Daily Values.
 * - EU / UK: the nutrition declaration: energy in kJ and kcal, fat, saturates, carbohydrate,
 *   sugars, protein and salt (from sodium), per 100 g or ml and per serving, rounded to the
 *   European Commission's guidance.
 *
 * Everything is set in Inter in the element's colour. When the panel is taller than the element
 * it shrinks to fit.
 */
import type { NutritionElement, NutritionFacts } from '../../model/types';
import type { FontRef, Prim, TextRun } from '../../render/primitives';
import { rectPath } from '../../render/primitives';
import type { GenContext } from './context';

/** Daily Values (21 CFR 101.9, 2020). */
const DV = { fat: 78, saturated: 20, cholesterol: 300, sodium: 2300, carbs: 275, fibre: 28, addedSugars: 50, vitaminD: 20, calcium: 1300, iron: 18, potassium: 4700 };

/** The panel's nominal width: sizes below are in these units and scale with the element. */
const U = 200;

const trim = (n: number, dp: number) => (Math.round(n * 10 ** dp) / 10 ** dp).toString();
const step = (n: number, s: number) => Math.round(n / s) * s;

/* -------------------------------------------------------------------------- */
/* FDA rounding                                                                */
/* -------------------------------------------------------------------------- */

export const fda = {
  calories: (v: number) => (v < 5 ? '0' : v <= 50 ? String(step(v, 5)) : String(step(v, 10))),
  /** Fats (g). */
  fat: (v: number) => (v < 0.5 ? '0g' : v < 5 ? `${trim(step(v, 0.5), 1)}g` : `${Math.round(v)}g`),
  cholesterol: (v: number) => (v < 2 ? '0mg' : v <= 5 ? 'Less than 5mg' : `${step(v, 5)}mg`),
  sodium: (v: number) => (v < 5 ? '0mg' : v <= 140 ? `${step(v, 5)}mg` : `${step(v, 10)}mg`),
  /** Carbohydrate, fibre, sugars, protein (g). */
  grams: (v: number) => (v < 0.5 ? '0g' : v < 1 ? 'Less than 1g' : `${Math.round(v)}g`),
  vitaminD: (v: number) => `${trim(v < 1 ? step(v, 0.1) : Math.round(v), 1)}mcg`,
  tens: (v: number) => `${step(v, 10)}mg`,
  iron: (v: number) => `${trim(step(v, 0.1), 1)}mg`,
  /** % Daily Value: nothing when the amount rounds to zero. */
  dv: (amount: string, v: number, dv: number) => (/^0(m?c?g)$/.test(amount) ? '0%' : `${Math.round((v / dv) * 100)}%`),
};

/* -------------------------------------------------------------------------- */
/* EU rounding (Commission guidance on tolerances and rounding, 2012)          */
/* -------------------------------------------------------------------------- */

export const eu = {
  energy: (kcal: number) => `${Math.round(kcal * 4.184)}kJ`,
  kcal: (kcal: number) => `${Math.round(kcal)}kcal`,
  /** Fat, carbohydrate, sugars, protein, fibre. */
  grams: (v: number) => (v <= 0 ? '0g' : v < 0.5 ? '<0.5g' : v < 10 ? `${v.toFixed(1)}g` : `${Math.round(v)}g`),
  saturates: (v: number) => (v <= 0 ? '0g' : v < 0.1 ? '<0.1g' : v < 10 ? `${v.toFixed(1)}g` : `${Math.round(v)}g`),
  salt: (v: number) => (v <= 0 ? '0g' : v < 0.0125 ? '<0.01g' : v < 1 ? `${v.toFixed(2)}g` : `${v.toFixed(1)}g`),
};

/** Salt from sodium (EU: salt = sodium × 2.5). */
export const saltOf = (sodiumMg: number) => (sodiumMg * 2.5) / 1000;


/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

class Panel {
  readonly out: Prim[] = [];
  readonly runs: TextRun[] = [];
  y = 0;
  constructor(readonly ctx: GenContext, readonly k: number, readonly w: number, readonly color: string) {}

  font(weight: number): FontRef { return this.ctx.font('inter', weight, false); }

  width(text: string, size: number, weight: number): number { return this.ctx.measure(text, this.font(weight), size * this.k); }

  /** Set text with its baseline at `base` (nominal units); align by the left or right edge. */
  text(text: string, x: number, base: number, size: number, weight: number, align: 'left' | 'right' = 'left', maxW?: number): number {
    if (!text) return 0;
    let sz = size * this.k;
    const font = this.font(weight);
    let tw = this.ctx.measure(text, font, sz);
    if (maxW && tw > maxW * this.k) { sz *= (maxW * this.k) / tw; tw = maxW * this.k; }
    const px = align === 'right' ? x * this.k - tw : x * this.k;
    this.runs.push({ x: px, y: base * this.k, text, font, size: sz, color: this.color, width: tw });
    return tw / this.k;
  }

  /** A full-width bar (thickness in nominal units) at the current y; y moves below it. */
  bar(t: number, x0 = PAD, x1 = U - PAD) {
    this.out.push({ t: 'path', d: rectPath(x0 * this.k, this.y * this.k, (x1 - x0) * this.k, t * this.k), fill: this.color });
    this.y += t;
  }

  /** Words wrapped to a width; returns the lines. */
  wrap(text: string, width: number, size: number, weight: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && this.width(next, size, weight) > width * this.k) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }
}

const PAD = 5;

function usPanel(p: Panel, el: NutritionElement) {
  const f = el.facts;
  const L = PAD + 1.5, R = U - PAD - 1.5, inner = R - L;
  p.y = PAD + 1;
  // Title.
  p.y += 24;
  p.text('Nutrition Facts', L, p.y, 29, 900, 'left', inner);
  p.y += 4;
  p.bar(0.6);
  // Servings and serving size.
  const per = el.servings > 0 ? `${trim(el.servings, 1)} ${el.servings === 1 ? 'serving' : 'servings'} per container` : 'Varied servings per container';
  p.y += 11.5;
  p.text(per, L, p.y, 10.5, 400, 'left', inner);
  p.y += 13.5;
  const unit = el.unit === 'ml' ? 'mL' : 'g';
  const size = el.servingSize > 0 ? `${el.servingLabel.trim() || '1 serving'} (${trim(el.servingSize, 1)}${unit})` : el.servingLabel.trim() || '1 serving';
  const sw = p.text('Serving size', L, p.y, 12, 800);
  p.text(size, R, p.y, 12, 800, 'right', inner - sw - 6);
  p.y += 4;
  p.bar(9);
  // Calories.
  p.y += 9.5;
  p.text('Amount per serving', L, p.y, 8.5, 800);
  p.y += 22;
  p.text('Calories', L, p.y, 22, 900);
  p.text(fda.calories(f.calories), R, p.y, 30, 900, 'right');
  p.y += 3.5;
  p.bar(4.5);
  p.y += 9;
  p.text('% Daily Value*', R, p.y, 8.5, 800, 'right');
  p.y += 3;

  const row = (label: string, amount: string, dv: string | null, o: { bold?: boolean; indent?: number; ruleFrom?: number } = {}) => {
    p.bar(0.5, o.ruleFrom ?? L, R);
    p.y += 10;
    const x = L + (o.indent ?? 0) * 10;
    const lw = p.text(label, x, p.y, 9.5, o.bold ? 800 : 400);
    p.text(amount, x + lw + 3, p.y, 9.5, 400);
    if (dv) p.text(dv, R, p.y, 9.5, 800, 'right');
    p.y += 3;
  };
  const fat = fda.fat(f.fat), sat = fda.fat(f.saturated), chol = fda.cholesterol(f.cholesterol), na = fda.sodium(f.sodium);
  const carbs = fda.grams(f.carbs), fibre = fda.grams(f.fibre), added = fda.grams(f.addedSugars);
  row('Total Fat', fat, fda.dv(fat, f.fat, DV.fat), { bold: true });
  row('Saturated Fat', sat, fda.dv(sat, f.saturated, DV.saturated), { indent: 1 });
  row('Trans Fat', fda.fat(f.trans), null, { indent: 1 });
  row('Cholesterol', chol, fda.dv(chol, f.cholesterol, DV.cholesterol), { bold: true });
  row('Sodium', na, fda.dv(na, f.sodium, DV.sodium), { bold: true });
  row('Total Carbohydrate', carbs, fda.dv(carbs, f.carbs, DV.carbs), { bold: true });
  row('Dietary Fiber', fibre, fda.dv(fibre, f.fibre, DV.fibre), { indent: 1 });
  row('Total Sugars', fda.grams(f.sugars), null, { indent: 1 });
  // "Includes Xg Added Sugars": its rule starts at the indent.
  p.bar(0.5, L + 20, R);
  p.y += 10;
  const iw = p.text('Includes ', L + 20, p.y, 9.5, 400);
  p.text(`${added} Added Sugars`.replace(/^Less than 1g/, 'less than 1g'), L + 20 + iw, p.y, 9.5, 400);
  p.text(fda.dv(added, f.addedSugars, DV.addedSugars), R, p.y, 9.5, 800, 'right');
  p.y += 3;
  row('Protein', fda.grams(f.protein), null, { bold: true });
  p.y += 0.5;
  p.bar(9);
  // Vitamins and minerals.
  const vit = (label: string, amount: string, v: number, dv: number, first = false) => {
    if (!first) p.bar(0.5);
    p.y += 10;
    const lw = p.text(label, L, p.y, 9.5, 400);
    p.text(amount, L + lw + 3, p.y, 9.5, 400);
    p.text(fda.dv(amount, v, dv), R, p.y, 9.5, 400, 'right');
    p.y += 3;
  };
  p.y += 0.5;
  vit('Vitamin D', fda.vitaminD(f.vitaminD), f.vitaminD, DV.vitaminD, true);
  vit('Calcium', fda.tens(f.calcium), f.calcium, DV.calcium);
  vit('Iron', fda.iron(f.iron), f.iron, DV.iron);
  vit('Potassium', fda.tens(f.potassium), f.potassium, DV.potassium);
  p.y += 0.5;
  p.bar(4.5);
  // Footnote.
  const note = '* The % Daily Value (DV) tells you how much a nutrient in a serving of food contributes to a daily diet. 2,000 calories a day is used for general nutrition advice.';
  p.y += 2;
  for (const line of p.wrap(note, inner - 6, 7.5, 400)) { p.y += 9; p.text(line, L + 6, p.y, 7.5, 400); }
  p.y += 4 + PAD;
}

function euPanel(p: Panel, el: NutritionElement) {
  const f = el.facts;
  const L = PAD + 2, R = U - PAD - 2;
  const both = el.servingSize > 0;
  // Columns: the nutrient, per 100, per serving (right-aligned figures).
  const c1 = both ? L + (R - L) * 0.68 : R, c2 = R;
  const k100 = both ? 100 / el.servingSize : 1;
  const unit = el.unit;
  p.y = PAD + 1;
  p.y += 13;
  p.text('Nutrition information', L, p.y, 12, 800, 'left', R - L);
  p.y += 5;
  p.bar(1.2);
  p.y += 9.5;
  const head = 7.5;
  p.text('Typical values', L, p.y, head, 700);
  p.text(`Per 100${unit}`, c1, p.y, head, 700, 'right');
  if (both) p.text(`Per ${el.servingLabel.trim().replace(/^(1|one)\s+/i, '') || 'serving'} (${trim(el.servingSize, 1)}${unit})`, c2, p.y, head, 700, 'right', (R - L) * 0.3);
  p.y += 4;
  p.bar(0.6);
  const row = (label: string, a: string, b: string, o: { indent?: boolean; second?: [string, string] } = {}) => {
    p.y += 10;
    const x = L + (o.indent ? 8 : 0);
    p.text(label, x, p.y, 8.5, o.indent ? 400 : 600);
    p.text(a, c1, p.y, 8.5, 400, 'right');
    if (both) p.text(b, c2, p.y, 8.5, 400, 'right');
    if (o.second) {
      p.y += 10;
      p.text(o.second[0], c1, p.y, 8.5, 400, 'right');
      if (both) p.text(o.second[1], c2, p.y, 8.5, 400, 'right');
    }
    p.y += 3.5;
    p.bar(0.4);
  };
  const per = (v: number) => (both ? v * k100 : v);
  row('Energy', eu.energy(per(f.calories)), eu.energy(f.calories), { second: [eu.kcal(per(f.calories)), eu.kcal(f.calories)] });
  row('Fat', eu.grams(per(f.fat)), eu.grams(f.fat));
  row('of which saturates', eu.saturates(per(f.saturated)), eu.saturates(f.saturated), { indent: true });
  row('Carbohydrate', eu.grams(per(f.carbs)), eu.grams(f.carbs));
  row('of which sugars', eu.grams(per(f.sugars)), eu.grams(f.sugars), { indent: true });
  if (f.fibre > 0) row('Fibre', eu.grams(per(f.fibre)), eu.grams(f.fibre));
  row('Protein', eu.grams(per(f.protein)), eu.grams(f.protein));
  row('Salt', eu.salt(per(saltOf(f.sodium))), eu.salt(saltOf(f.sodium)));
  p.y += 2 + PAD;
}

/**
 * The natural height of a panel at its width: the same layout, measured with average glyph widths
 * (only the footnote's line breaks depend on them).
 */
export function nutritionHeight(el: Pick<NutritionElement, 'format' | 'w' | 'servingLabel' | 'servingSize' | 'unit' | 'servings' | 'facts'>): number {
  const ctx: GenContext = {
    font: () => ({ family: 'inter', weight: 400, italic: false }) as unknown as FontRef,
    measure: (text, _f, size) => text.length * size * 0.53,
    metrics: () => ({ ascender: 0.97, descender: -0.24, capHeight: 0.73, xHeight: 0.55 }),
  };
  const p = new Panel(ctx, el.w / U, el.w, '#000');
  if (el.format === 'eu') euPanel(p, el as NutritionElement); else usPanel(p, el as NutritionElement);
  return p.y * (el.w / U);
}

export function generateNutrition(el: NutritionElement, ctx: GenContext): Prim[] {
  const k = el.w / U;
  const p = new Panel(ctx, k, el.w, el.color);
  if (el.format === 'eu') euPanel(p, el); else usPanel(p, el);
  const H = p.y * k;
  const body: Prim[] = [];
  if (el.background) body.push({ t: 'path', d: rectPath(0, 0, el.w, H), fill: el.background });
  // The box: a hairline frame (heavier on the US label).
  const sw = (el.format === 'us' ? 1.1 : 0.8) * k;
  body.push({ t: 'path', d: rectPath(sw / 2, sw / 2, el.w - sw, H - sw), fill: null, stroke: el.color, strokeWidth: sw });
  body.push(...p.out, { t: 'text', runs: p.runs });
  if (H <= el.h + 0.01) return body;
  // Taller than the box: shrink to fit, centred across.
  const s = el.h / H;
  return [{ t: 'group', matrix: [s, 0, 0, s, (el.w * (1 - s)) / 2, 0], children: body }];
}

export type FoodKind = 'drink' | 'food' | 'noodles';

/** Typical values per 100 g or ml: a lightly sweetened soft drink, a granola-style dry food, instant noodles. */
const PER_100: Record<FoodKind, NutritionFacts> = {
  drink: { calories: 12.5, fat: 0, saturated: 0, trans: 0, cholesterol: 0, sodium: 3, carbs: 3.1, fibre: 0, sugars: 2.9, addedSugars: 2.5, protein: 0, vitaminD: 0, calcium: 3, iron: 0, potassium: 11 },
  food: { calories: 420, fat: 14, saturated: 3, trans: 0, cholesterol: 0, sodium: 300, carbs: 62, fibre: 6, sugars: 18, addedSugars: 14, protein: 10, vitaminD: 0, calcium: 60, iron: 3, potassium: 350 },
  noodles: { calories: 450, fat: 17.6, saturated: 8.1, trans: 0.2, cholesterol: 4, sodium: 1840, carbs: 65, fibre: 1.1, sugars: 0.6, addedSugars: 0.5, protein: 9.5, vitaminD: 0, calcium: 23, iron: 3.6, potassium: 170 },
};

/**
 * Typical values for one serving of `amount` g or ml (a starting point to edit). With `kcal`, every
 * value scales so the energy matches (a pack whose copy already states its calories).
 */
export function defaultFacts(kind: FoodKind = 'drink', amount = kind === 'drink' ? 355 : 30, kcal?: number): NutritionFacts {
  const per = PER_100[kind];
  let k = amount / 100;
  if (kcal && kcal > 0 && per.calories > 0) k = kcal / per.calories;
  return Object.fromEntries(Object.entries(per).map(([key, v]) => [key, Math.round(v * k * 100) / 100])) as unknown as NutritionFacts;
}
