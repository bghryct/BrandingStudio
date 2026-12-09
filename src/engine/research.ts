/**
 * Research: the fieldwork a studio runs before it signs a strategy off, written for the brand.
 *
 * An interview guide (an hour with one customer: who to recruit, what the research must answer,
 * and the questions in order, with probes), a survey to put online, and a sheet for shelf and
 * competitor visits. All three are drawn from the brand's category, its personas, competitors,
 * positioning map, claim and tone of voice, so they test the strategy as it stands.
 *
 * What comes back is logged as notes (a quote, an observation or a number, who said it or where
 * it was seen) and sorted into themes, each with what it means for the brand. The themes and
 * quotes make the brand book's "What we heard" page.
 */
import type { BrandResearch, Project, ResearchKind, ResearchNote } from '../model/types';
import { brandCopy } from '../model/brands';
import { suggestedCopy } from '../render/book/settings';
import { positioningStatement, strategyOf } from './strategy';

interface CategoryWords {
  /** What people buy, as a plural: "soft drinks". */
  thing: string;
  /** "The last time you …". */
  last: string;
  /** Where they meet it on a shelf. */
  shelf: string;
  /** Places to visit for a shelf audit. */
  places: string[];
  /** What people weigh when they choose. */
  attributes: string[];
  /** The moment of use: "drink them". */
  use: string;
  /** The unit a price question asks about. */
  unit: string;
  often: string[];
}

const OFTEN = ['Every day', 'A few times a week', 'About once a week', 'A few times a month', 'Less often', 'Never'];

const WORDS: Record<string, CategoryWords> = {
  drinks: {
    thing: 'soft drinks', last: 'bought a drink that wasn’t water', shelf: 'the fridge or the drinks aisle',
    places: ['Supermarket drinks aisle', 'Deli or corner shop fridge', 'Café or bar', 'Online grocer'],
    attributes: ['Taste', 'Less sugar', 'Natural ingredients', 'Price', 'How it looks', 'A brand I know', 'Where it’s made', 'Pack size'],
    use: 'drink them', unit: 'a 330 ml can', often: OFTEN,
  },
  coffee: {
    thing: 'coffee', last: 'bought coffee, beans or a cup', shelf: 'the coffee shelf',
    places: ['Supermarket coffee aisle', 'Specialty café with a retail shelf', 'A roaster’s online shop', 'Deli or food hall'],
    attributes: ['Flavour', 'Freshness and roast date', 'Origin', 'Price', 'How it’s sourced', 'How it looks', 'Suits how I brew', 'A brand I know'],
    use: 'drink it', unit: 'a 250 g bag of beans', often: OFTEN,
  },
  fragrance: {
    thing: 'fragrances', last: 'bought a fragrance, for yourself or as a gift', shelf: 'the fragrance counter',
    places: ['Department-store counter', 'Niche perfumery', 'Airport duty free', 'A brand’s own shop or site'],
    attributes: ['The scent', 'How long it lasts', 'The bottle', 'The story', 'Price', 'Nobody else wears it', 'Samples to try', 'A name I know'],
    use: 'wear them', unit: 'a 50 ml bottle', often: ['Several times a year', 'Once or twice a year', 'Every few years', 'Never'],
  },
  beauty: {
    thing: 'skincare products', last: 'bought a skincare product', shelf: 'the skincare shelf',
    places: ['Pharmacy', 'Beauty retailer', 'Department store', 'Clean-beauty shop or site'],
    attributes: ['Results', 'Ingredients', 'Gentle on skin', 'Price', 'Refills and packaging', 'Texture and scent', 'How it looks', 'Recommended to me'],
    use: 'use them', unit: 'a 50 ml jar', often: ['Every month', 'Every few months', 'Once or twice a year', 'Never'],
  },
  beer: {
    thing: 'beer', last: 'bought beer for home or ordered one out', shelf: 'the beer fridge or aisle',
    places: ['Supermarket beer aisle', 'Bottle shop', 'Bar or taproom', 'Online beer shop'],
    attributes: ['Taste', 'Style', 'Strength', 'Price', 'Local or independent', 'The can or label', 'A brewery I know', 'Something new'],
    use: 'drink it', unit: 'a 440 ml can', often: OFTEN,
  },
  fashion: {
    thing: 'clothes', last: 'bought something to wear', shelf: 'the rail or the shop’s home page',
    places: ['High-street store', 'Independent shop', 'Department store', 'Online shop or marketplace'],
    attributes: ['Fit', 'Fabric and quality', 'Price', 'Style', 'How it’s made', 'The brand', 'How long it lasts', 'Limited runs'],
    use: 'wear them', unit: 'a T-shirt', often: ['Every week', 'Every month', 'Every few months', 'Once or twice a year', 'Never'],
  },
};

const wordsOf = (project: Project) => WORDS[strategyOf(project).category] ?? WORDS.drinks;

/** A placeholder from the studio's suggestions ("The market leader"), not a real brand. */
export const isArchetype = (name: string) => /^the\s/i.test(name.trim());
const named = (project: Project) => strategyOf(project).competitors.map((c) => c.name.trim()).filter(Boolean);
const people = (project: Project) => strategyOf(project).personas.filter((p) => p.name.trim());
const list = (a: string[], and = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a[a.length - 1]}`);
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);

/* -------------------------------------------------------------------------- */
/* Interview guide                                                             */
/* -------------------------------------------------------------------------- */

export interface GuideQuestion { q: string; probes?: string[] }
export interface GuideSection { title: string; minutes: number; note?: string; questions: GuideQuestion[] }
export interface InterviewGuide {
  /** What the research must answer. */
  objectives: string[];
  /** Who to talk to. */
  recruit: string[];
  sections: GuideSection[];
  minutes: number;
}

export function interviewGuide(project: Project): InterviewGuide {
  const s = strategyOf(project);
  const w = wordsOf(project);
  const copy = brandCopy(project.brand);
  const name = project.brand.name || 'the brand';
  const who = people(project);
  const rivals = named(project).slice(0, 4);
  const archetypes = rivals.some(isArchetype);
  const claim = copy.claim.trim().replace(/\.?$/, '.');
  const stand = `${s.x >= 0 ? s.axisX[1] : s.axisX[0]} and ${s.y >= 0 ? s.axisY[1] : s.axisY[0]}`.toLowerCase();

  const objectives = [
    `How people choose ${w.thing} today: where, when and why, and what lets them down.`,
    `How they see ${archetypes ? 'the competition' : list(rivals)}, and where they would put each on the map: ${s.axisX.join(' to ').toLowerCase()}, ${s.axisY.join(' to ').toLowerCase()}.`,
    `Whether ${name} reads as ${stand}, as the strategy says it should, and whether the promise rings true: “${positioningStatement(project, s)}”`,
  ];
  const recruit = [
    ...who.map((p) => `Two people like ${p.name}${p.age.trim() ? ` (${p.age.trim()})` : ''}: ${lowerFirst(p.role.trim()) || 'one of the brand’s customers'}.`),
    `Everyone has ${w.last} in the last three months.`,
    'Not people who work in branding, marketing or the category, and not friends or family: they tell you what you want to hear.',
    'Six to eight interviews of about an hour find most of what there is to find. Offer a thank-you (a voucher or the product).',
  ];

  const sections: GuideSection[] = [
    {
      title: 'Welcome', minutes: 5,
      note: 'Thank them for coming. There are no right or wrong answers; you didn’t design what they will see, so they can’t hurt your feelings. Ask whether you may record, and say that what they say stays anonymous.',
      questions: [{ q: 'Tell me a little about yourself: what you do, who you live with, what a normal week looks like.' }],
    },
    {
      title: `${w.thing[0].toUpperCase()}${w.thing.slice(1)} in their life`, minutes: 10,
      questions: [
        { q: `Think of the last time you ${w.last}. Walk me through it: where you were, what you chose and why.`, probes: ['What else did you look at?', 'What nearly made you choose something else?', 'How did you feel about it afterwards?'] },
        { q: `When and where do you usually ${w.use}? Who with?` },
        { q: `What does a really good one do for you? And a disappointing one?`, probes: ['Can you think of an example of each?'] },
      ],
    },
    {
      title: 'Choosing', minutes: 10,
      note: `Have a card for each of these: ${list(w.attributes)}.`,
      questions: [
        { q: `When you’re at ${w.shelf}, what do you look at first?`, probes: ['The colour, the name, the price, what the pack says?', 'What makes you pick one up?'] },
        { q: 'Pick the three cards that matter most when you choose, and put them in order. Tell me why.' },
        { q: `Where do you hear about new ${w.thing}?`, probes: ['Who do you trust on it?'] },
      ],
    },
    {
      title: 'The competition', minutes: 10,
      note: archetypes
        ? `Use the real brands on the shelf. The strategy’s ${list(rivals.filter(isArchetype).map((r) => `“${r}”`))} are kinds of competitor: put real names to them, with a pack or a picture of each.`
        : `Have a pack or a picture of ${list(rivals)}.`,
      questions: [
        ...(archetypes ? [{ q: 'What comes to mind when you think of each of these? Who is it for?', probes: ['Have you bought it? Why, or why not?'] }]
          : rivals.map((r) => ({ q: `What comes to mind when you think of ${r}? Who is it for?`, probes: ['Have you bought it? Why, or why not?'] }))),
        { q: `Lay them out on the table: ${s.axisX[0].toLowerCase()} on the left, ${s.axisX[1].toLowerCase()} on the right, ${s.axisY[0].toLowerCase()} at the bottom, ${s.axisY[1].toLowerCase()} at the top. Talk me through where you put them.` },
        { q: 'Which feels most like you? Which least?' },
      ],
    },
    {
      title: `${project.brand.name || 'The brand'}`, minutes: 15,
      note: `Show the logo and a pack (or the brand book’s cover) before you say anything about ${name}${name.endsWith('.') ? '' : '.'}`,
      questions: [
        { q: 'What’s your first impression? Give me three words.' },
        { q: 'Who do you think it’s for? Is it for you?', probes: ['What makes you say that?'] },
        { q: `Where would it go on the table with the others?` },
        { q: `What would you expect to pay for ${w.unit}?` },
        { q: `This is what it says about itself: “${claim}” Does that ring true? What would make you believe it?` },
        { q: `${tone(project).length ? `Which of these words fit it, and which don’t: ${list(tone(project).map((t) => t.toLowerCase()), 'or')}?` : 'Which words fit it, and which don’t?'}` },
        { q: 'Where would you expect to come across it?' },
      ],
    },
    {
      title: 'Wrapping up', minutes: 5,
      note: 'Thank them, give the thank-you, and write down what struck you most before the next one.',
      questions: [
        { q: `If you could change one thing about ${w.thing} today, what would it be?` },
        { q: 'Is there anything I should have asked and didn’t?' },
      ],
    },
  ];
  return { objectives, recruit, sections, minutes: sections.reduce((a, x) => a + x.minutes, 0) };
}

function tone(project: Project): string[] {
  return (project.book?.tone ?? suggestedCopy(project.brand).tone).map((t) => t.trim()).filter(Boolean).slice(0, 4);
}

/* -------------------------------------------------------------------------- */
/* Survey                                                                      */
/* -------------------------------------------------------------------------- */

export type SurveyKind = 'one' | 'many' | 'scale' | 'open';
export interface SurveyQuestion { q: string; kind: SurveyKind; options?: string[]; note?: string }

export function surveyQuestions(project: Project): SurveyQuestion[] {
  const s = strategyOf(project);
  const w = wordsOf(project);
  const copy = brandCopy(project.brand);
  const name = project.brand.name || 'this brand';
  const real = named(project).filter((n) => !isArchetype(n));
  const axisWords = [...s.axisX, ...s.axisY];
  const words = [...new Set([...tone(project), ...axisWords])].slice(0, 8);
  return [
    { q: `How often do you buy ${w.thing}?`, kind: 'one', options: w.often, note: 'End the survey for “Never”.' },
    { q: 'Where do you usually buy them?', kind: 'many', options: [...w.places, 'Somewhere else'] },
    real.length
      ? { q: 'Which of these have you bought in the last three months?', kind: 'many', options: [...real, 'None of these'] }
      : { q: `Which brands of ${w.thing} have you bought in the last three months?`, kind: 'open', note: 'Put real competitor names on the strategy map to make this a list.' },
    { q: 'What matters most when you choose? Pick up to three.', kind: 'many', options: w.attributes },
    { q: `How appealing is ${name} to you?`, kind: 'scale', options: ['Not at all', 'Very'], note: `Show the logo, a pack and the line “${copy.claim.trim().replace(/\.?$/, '.')}”` },
    { q: 'How likely would you be to buy it?', kind: 'scale', options: ['Not at all likely', 'Very likely'] },
    { q: 'Which of these words describe it? Pick any.', kind: 'many', options: words },
    { q: `What would you expect to pay for ${w.unit}?`, kind: 'open' },
    { q: 'What, if anything, would stop you buying it?', kind: 'open' },
    { q: 'How old are you?', kind: 'one', options: ['Under 25', '25–34', '35–44', '45–54', '55 or over', 'I’d rather not say'] },
  ];
}

/** The survey as text to paste into Google Forms, Typeform or an email. */
export function surveyText(project: Project): string {
  const how: Record<SurveyKind, string> = { one: 'Choose one', many: 'Choose any', scale: '1 to 5', open: 'Short answer' };
  return surveyQuestions(project).map((x, i) => {
    const head = `${i + 1}. ${x.q} (${how[x.kind]})`;
    const note = x.note ? `\n   [${x.note}]` : '';
    const opts = x.kind === 'scale' ? `\n   1 = ${x.options?.[0]} … 5 = ${x.options?.[1]}`
      : x.options ? x.options.map((o) => `\n   ${x.kind === 'one' ? '○' : '☐'} ${o}`).join('') : '';
    return head + note + opts;
  }).join('\n\n');
}

/* -------------------------------------------------------------------------- */
/* Shelf and competitor visits                                                 */
/* -------------------------------------------------------------------------- */

export interface ShelfSheet {
  /** Where to go. */
  places: string[];
  /** Before you go. */
  checklist: string[];
  columns: string[];
  /** The competitors to look for (rows of the table). */
  rows: string[];
  /** To answer after the visit. */
  questions: string[];
}

export function shelfSheet(project: Project): ShelfSheet {
  const w = wordsOf(project);
  const name = project.brand.name || 'the brand';
  const rivals = named(project);
  return {
    places: w.places,
    checklist: [
      'Photograph the whole shelf straight on, then each brand at eye level, then the shelf from two metres away.',
      `Note each brand’s price for ${w.unit}, or the nearest size.`,
      'Count the facings: how many of each pack sit side by side.',
      'Ask the staff what sells, who buys it, and what people ask for that they don’t stock.',
    ],
    columns: ['Brand', 'Price', 'Pack and size', 'Facings', 'Shelf height', 'Main colour', 'What the pack says'],
    rows: rivals.map((r) => (isArchetype(r) ? `${r} (name it)` : r)),
    questions: [
      'From two metres away, which colour owns the shelf? What do you see first?',
      'What does every pack in the category do? (These are the conventions: keep the ones that help people choose, break the ones that make everything look the same.)',
      `Where would ${name} sit, and what would it sit next to?`,
      `What would make ${name} stand out here, and what would make it look out of place?`,
      'Who did you see buying, and what did they pick up first?',
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Findings                                                                    */
/* -------------------------------------------------------------------------- */

export const KIND_LABEL: Record<ResearchKind, string> = { interview: 'Interview', survey: 'Survey', shelf: 'Shelf visit', desk: 'Desk research' };

/** Themes to sort notes into, before the user has their own. */
export function suggestedThemes(project: Project): string[] {
  const w = wordsOf(project);
  return ['First impressions', 'How they choose', 'Frustrations today', 'Price', ...w.attributes.slice(0, 3), 'The competition', 'Where they buy'];
}

export interface Theme { name: string; notes: ResearchNote[]; insight: string }

/** The notes grouped by theme, the biggest first; unsorted notes are left out. */
export function themesOf(r: BrandResearch | undefined): Theme[] {
  const by = new Map<string, ResearchNote[]>();
  for (const n of r?.notes ?? []) {
    const t = n.theme.trim();
    if (!t) continue;
    const key = [...by.keys()].find((k) => k.toLowerCase() === t.toLowerCase()) ?? t;
    by.set(key, [...(by.get(key) ?? []), n]);
  }
  return [...by.entries()]
    .map(([name, notes]) => ({ name, notes, insight: (r?.insights?.[name] ?? Object.entries(r?.insights ?? {}).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1] ?? '').trim() }))
    .sort((a, b) => b.notes.length - a.notes.length || a.name.localeCompare(b.name));
}

/** How much research there is: people interviewed, places visited, survey findings, desk notes. */
export function researchReach(r: BrandResearch | undefined): Record<ResearchKind, number> {
  const notes = r?.notes ?? [];
  const sources = (k: ResearchKind) => {
    const of = notes.filter((n) => n.kind === k);
    const distinct = new Set(of.map((n) => n.source.trim().toLowerCase()).filter(Boolean)).size;
    return distinct || (of.length ? 1 : 0);
  };
  return { interview: sources('interview'), shelf: sources('shelf'), survey: notes.filter((n) => n.kind === 'survey').length, desk: notes.filter((n) => n.kind === 'desk').length };
}

/** Text that reads as a quote: it opens with a quotation mark. */
export const looksQuoted = (t: string) => /^\s*["“”‘'«„]/.test(t);
/** A quote without its quotation marks. */
export const unquote = (t: string) => t.trim().replace(/^["“”‘'«„]\s*/, '').replace(/\s*["“”’'»]$/, '').trim();

/** The interview guide as plain text (to paste into notes or an email). */
export function guideText(project: Project): string {
  const g = interviewGuide(project);
  let n = 0;
  return [
    `INTERVIEW GUIDE: ${project.brand.name || 'the brand'} (${g.minutes} minutes)`,
    `What it must answer\n${g.objectives.map((o) => `• ${o}`).join('\n')}`,
    `Who to talk to\n${g.recruit.map((o) => `• ${o}`).join('\n')}`,
    ...g.sections.map((sec) => [
      `${sec.title.toUpperCase()} · ${sec.minutes} min`,
      ...(sec.note ? [`[${sec.note}]`] : []),
      ...sec.questions.map((q) => `${++n}. ${q.q}${(q.probes ?? []).map((p) => `\n   – ${p}`).join('')}`),
    ].join('\n')),
  ].join('\n\n');
}

/** The shelf-visit sheet as plain text. */
export function shelfText(project: Project): string {
  const s = shelfSheet(project);
  return [
    `SHELF VISIT: ${project.brand.name || 'the brand'}`,
    'Shop and town:\nDate and time:\nVisited by:',
    `Where to go\n${s.places.map((p) => `• ${p}`).join('\n')}`,
    `On the shelf\n${s.checklist.map((p) => `☐ ${p}`).join('\n')}`,
    `For each brand: ${s.columns.slice(1).join(' · ')}\n${s.rows.map((r) => `• ${r}`).join('\n')}`,
    `After the visit\n${s.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
  ].join('\n\n');
}
