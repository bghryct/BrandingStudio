/**
 * Brand book settings: the sections and their order, and the written copy (mission, vision,
 * values, voice). Copy the user hasn't written is suggested from the brand: the starter brands
 * carry a full story of their own, any other brand gets one built around its name and tagline.
 */
import type { BookFormat, BookSectionId, BrandBookSettings, BrandKit, BrandValue, Project } from '../../model/types';
import { BRAND_PRESETS, ownCopy, type BrandPreset } from '../../model/brands';

export interface SectionInfo { id: BookSectionId; title: string; note: string }

export const BOOK_SECTIONS: SectionInfo[] = [
  { id: 'cover', title: 'Cover', note: 'Logo, title and edition' },
  { id: 'contents', title: 'Contents', note: 'Sections and page numbers' },
  { id: 'story', title: 'Brand story', note: 'Mission, vision, values, voice' },
  { id: 'strategy', title: 'Strategy', note: 'Who it is for and where it stands among the competition' },
  { id: 'logo', title: 'Logo', note: 'Primary lockup, light and reversed' },
  { id: 'variations', title: 'Logo variations', note: 'All six arrangements' },
  { id: 'clearspace', title: 'Clear space & size', note: 'Exclusion zone, minimum sizes' },
  { id: 'misuse', title: 'Logo misuse', note: 'Six things never to do' },
  { id: 'colour', title: 'Colour', note: 'Palette, proportion, contrast' },
  { id: 'typography', title: 'Typography', note: 'Typefaces, scale, pairing' },
  { id: 'graphics', title: 'Graphic elements', note: 'Patterns and textures' },
  { id: 'icons', title: 'Iconography', note: 'The icon set and how to draw more' },
  { id: 'photography', title: 'Photography', note: 'Light, grade, framing and subjects for every shoot' },
  { id: 'illustration', title: 'Illustration', note: 'Style, line, colour and motifs for every drawing' },
  { id: 'applications', title: 'Applications', note: 'Packaging and products' },
  { id: 'social', title: 'Social', note: 'Posts, stories and banners' },
  { id: 'motion', title: 'Motion', note: 'The logo sting, tempo, transitions and the brand film' },
  { id: 'stationery', title: 'Stationery', note: 'Cards and letterheads' },
  { id: 'contact', title: 'Contact', note: 'Back cover' },
];

export const sectionTitle = (id: BookSectionId) => BOOK_SECTIONS.find((s) => s.id === id)?.title ?? id;

export interface StoryCopy {
  mission: string;
  vision: string;
  values: BrandValue[];
  tone: string[];
  voiceDo: string[];
  voiceDont: string[];
}

export interface BookCopy extends StoryCopy {
  contact: string;
  website: string;
  edition: string;
}

/** Everything the book needs, with suggestions filled in where the user wrote nothing. */
export interface ResolvedBook extends BookCopy {
  format: BookFormat;
  /** Every section, in the user's order. */
  order: BookSectionId[];
  /** The sections switched on, in order. */
  sections: BookSectionId[];
  mockups: boolean;
}

/** The starter brand this kit came from (matched by name), for its copy. */
export function presetFor(brand: BrandKit): BrandPreset | null {
  const n = brand.name.trim().toLowerCase();
  return BRAND_PRESETS.find((p) => p.kit.name.toLowerCase() === n) ?? null;
}

const v = (title: string, text: string): BrandValue => ({ title, text });

/** Hand-written stories for the starter brands. */
const STORIES: Record<string, StoryCopy> = {
  citrus: {
    mission: 'To bottle the feeling of a long, sunny afternoon: real citrus, a little sugar and a lot of bubbles, for everyone at the table.',
    vision: 'A world where the brightest drink in the fridge is also the most honest one.',
    values: [
      v('Real fruit', 'Cold-pressed citrus and nothing artificial. If we can’t name it, it doesn’t go in.'),
      v('Sunny side up', 'Optimism is our default. We look for the bright side and share it generously.'),
      v('Made for sharing', 'Our drinks belong at full tables, on picnics and on rooftops with friends.'),
      v('Keep it fresh', 'New flavours and new ideas every season. We never stop experimenting.'),
    ],
    tone: ['Bright', 'Playful', 'Warm', 'Unfussy'],
    voiceDo: ['Write like you talk: short sentences, active verbs', 'Lead with taste, sunshine and real fruit', 'Have fun with wordplay, never at anyone’s expense'],
    voiceDont: ['Make health claims or use diet language', 'Shout with capitals and exclamation marks', 'Sound corporate, cold or clinical'],
  },
  roastery: {
    mission: 'To roast coffee with patience and precision, and to share every cup with the people and places that grew it.',
    vision: 'Slow coffee for a fast world: a neighbourhood roastery known far beyond the harbour.',
    values: [
      v('Craft first', 'Small batches, roasted to order and cupped every morning before they leave.'),
      v('Honest origin', 'We name the farm, the farmer and the price we paid. Nothing to hide.'),
      v('Calm by design', 'Quiet packaging, clean spaces and time to enjoy what is in the cup.'),
      v('Neighbourly', 'We know our regulars by name and our growers by their first names.'),
    ],
    tone: ['Calm', 'Knowledgeable', 'Warm', 'Precise'],
    voiceDo: ['Describe flavour in plain, sensory words', 'Credit the growers and the origin', 'Leave space: fewer words, chosen well'],
    voiceDont: ['Use coffee jargon without explaining it', 'Hurry the reader with urgency or hype', 'Overstate: let the coffee speak'],
  },
  lumiere: {
    mission: 'To compose fragrances that are worn like memories: rare ingredients, quiet luxury and the craft of Grasse in every bottle.',
    vision: 'To be the maison connoisseurs whisper about: timeless, intimate and unmistakably Parisian.',
    values: [
      v('Savoir-faire', 'Every composition is made by master perfumers, by hand, in small editions.'),
      v('Rarity', 'We choose the finest materials over the easiest, and accept their seasons.'),
      v('Restraint', 'Luxury is what we leave out. Every word and every detail is considered.'),
      v('Intimacy', 'A fragrance is personal. We speak to one person at a time.'),
    ],
    tone: ['Elegant', 'Evocative', 'Discreet', 'Assured'],
    voiceDo: ['Evoke scenes, textures and moments', 'Use French words sparingly and correctly', 'Let silence and space do the work'],
    voiceDont: ['Discount, rush or use sales language', 'Reach for superlatives like “best” or “amazing”', 'Explain too much: keep a little mystery'],
  },
  botanics: {
    mission: 'To make honest skincare from plants that work: gentle on skin, kind to the planet and clear about every ingredient.',
    vision: 'A bathroom shelf where every product is natural, effective and refillable.',
    values: [
      v('Plant-powered', 'Botanical actives at meaningful doses, never as a marketing garnish.'),
      v('Transparent', 'Full ingredient lists, sourcing and percentages, always in plain words.'),
      v('Gentle by default', 'Formulated for sensitive skin and free from synthetic fragrance.'),
      v('Leave no trace', 'Glass, aluminium and refills: less packaging every year.'),
    ],
    tone: ['Nurturing', 'Clear', 'Grounded', 'Optimistic'],
    voiceDo: ['Explain what each ingredient does', 'Speak to how skin feels, not how it looks', 'Be specific: percentages, origins, results'],
    voiceDont: ['Promise miracles or “anti-ageing” fixes', 'Use fear about chemicals to sell', 'Sound clinical or cold'],
  },
  hopline: {
    mission: 'To brew bold, honest beer for people who like to know where their pint comes from, and who made it.',
    vision: 'The independent brewery every town wishes it had.',
    values: [
      v('Independent', 'Owned by the people who brew it. No shortcuts and no shareholders to please.'),
      v('Hop-forward', 'Big flavour, clean finish. We brew the beer we want to drink.'),
      v('Local roots', 'Local grain, local water and local friends behind the bar.'),
      v('Open taproom', 'Everyone is welcome. Ask questions, try a taster, stay for another.'),
    ],
    tone: ['Bold', 'Straight-talking', 'Friendly', 'Irreverent'],
    voiceDo: ['Talk hops, malt and brewing with confidence', 'Keep it punchy: short lines, strong verbs', 'Celebrate the crew and the community'],
    voiceDont: ['Encourage excessive drinking', 'Lean on stale beer clichés', 'Talk down to people new to craft beer'],
  },
  kollektiv: {
    mission: 'To make loud, limited clothes for people who wear their taste on their sleeve, designed in the studio and printed in small runs.',
    vision: 'A collective, not a label: every drop a collaboration with the community that wears it.',
    values: [
      v('Wear loud', 'Colour, scale and attitude. Quiet is for somebody else.'),
      v('Small runs', 'Limited drops, no overproduction and nothing left for landfill.'),
      v('Made together', 'Artists, friends and fans shape every collection.'),
      v('Built to last', 'Heavyweight cotton, made to be worn hard and washed often.'),
    ],
    tone: ['Loud', 'Direct', 'Playful', 'Inclusive'],
    voiceDo: ['Write short and punchy, like a headline', 'Use slang only where it comes naturally', 'Hype the drop and credit the collaborators'],
    voiceDont: ['Gatekeep or sound exclusive', 'Over-explain the joke', 'Use corporate or fashion-week jargon'],
  },
};

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'brand';
const edition = () => `Version 1.0 · ${new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;

/** Suggested copy for a brand (what the book shows until the user writes their own). */
export function suggestedCopy(brand: BrandKit): BookCopy {
  const preset = presetFor(brand);
  const story = preset ? STORIES[preset.id] : undefined;
  const name = brand.name.trim() || 'The brand';
  // What the brand said it is ("Small-batch hot sauce") makes the mission its own.
  const what = (brand.copy?.descriptor ?? '').trim().replace(/[.!]+$/, '');
  const thing = what ? (/^[A-Z]{2}/.test(what) ? what : what[0].toLowerCase() + what.slice(1)) : '';
  const base: StoryCopy = story ?? {
    mission: thing
      ? `${name} exists to make ${thing} worth seeking out: thoughtfully made, honestly described and worth coming back to.`
      : `${name} exists to make everyday moments better, with products that are thoughtfully made, honestly described and worth coming back to.`,
    vision: 'To be the brand people recognise at a glance and trust without a second thought: on the shelf, on screen and in conversation.',
    values: [
      v('Craft', 'Care in every detail, from the product itself to the last fold of the packaging.'),
      v('Clarity', 'Plain words, honest claims and nothing hidden in the small print.'),
      v('Warmth', 'We speak like people, to people, and make everyone feel welcome.'),
      v('Consistency', 'The same brand everywhere, so it is recognised anywhere.'),
    ],
    tone: ['Clear', 'Confident', 'Warm', 'Honest'],
    voiceDo: ['Say it plainly, in short sentences', 'Lead with what the customer gets', 'Be specific: facts beat adjectives'],
    voiceDont: ['Hide behind jargon or hype', 'Shout with capitals and exclamation marks', 'Promise what the product can’t deliver'],
  };
  // Contact details the brand has written (or a starter brand's); otherwise a plain team address.
  const own = ownCopy(brand);
  const c = own.contact;
  const web = own.web ?? `${slug(name)}.com`;
  return {
    ...base,
    contact: c ? [c.name && c.title ? `${c.name}, ${c.title}` : c.name || c.title, c.email, c.phone, c.address].filter(Boolean).join('\n') : `Brand team\nhello@${web}`,
    website: web,
    edition: edition(),
  };
}

const ALL = BOOK_SECTIONS.map((s) => s.id);

/** The user's order with sections added since (or missing) put back after the section they follow. */
function withNewSections(saved: BookSectionId[]): BookSectionId[] {
  const order = [...new Set(saved.filter((id) => ALL.includes(id)))];
  ALL.forEach((id, i) => {
    if (order.includes(id)) return;
    const prev = ALL.slice(0, i).reverse().find((p) => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id);
  });
  return order;
}

/** The book's settings with every gap filled. */
export function resolveBook(project: Project, over: { format?: BookFormat; sections?: string[] } = {}): ResolvedBook {
  const s: BrandBookSettings = project.book ?? {};
  const copy = suggestedCopy(project.brand);
  const order = withNewSections(s.order ?? []);
  const off = new Set(s.off ?? []);
  const sections = over.sections
    ? order.filter((id) => over.sections!.includes(id))
    : order.filter((id) => !off.has(id));
  return {
    format: over.format ?? s.format ?? 'a4',
    order,
    sections,
    mockups: !!s.mockups,
    mission: s.mission ?? copy.mission,
    vision: s.vision ?? copy.vision,
    values: s.values ?? copy.values,
    tone: s.tone ?? copy.tone,
    voiceDo: s.voiceDo ?? copy.voiceDo,
    voiceDont: s.voiceDont ?? copy.voiceDont,
    contact: s.contact ?? copy.contact,
    website: s.website ?? copy.website,
    edition: s.edition ?? copy.edition,
  };
}
