/**
 * Brand strategy: who the brand is for and where it stands among the competition.
 *
 * Until the user writes their own, the studio suggests a starting point from the category the
 * brand is in (read from its products, descriptor and naming brief) and its mood (read from the
 * tone of voice): three personas, the axes of a positioning map with the kinds of competitor a
 * brand in that category meets (archetypes, to be replaced with real names), where the brand
 * itself stands, and a positioning statement. It also reads how the brand's colour sits among the
 * competitors' colours.
 */
import type { BrandKit, BrandStrategy, ColorRole, Competitor, Persona, Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { guessCategory } from './naming';
import { photoDirection, type PhotoMood } from './photo';
import { oklab } from './flavours';

const roleHex = (kit: BrandKit, r: ColorRole, d: string) => kit.palette.find((c) => c.role === r)?.hex ?? d;

export const MAX_PERSONAS = 4;
export const MAX_COMPETITORS = 6;

export type ResolvedStrategy = Required<BrandStrategy>;

const P = (name: string, age: string, role: string, quote: string, needs: string, frustrations: string, where: string): Persona => ({ name, age, role, quote, needs, frustrations, where });
const C = (name: string, colour: string, x: number, y: number, note: string): Competitor => ({ name, colour, x, y, note });

interface CategoryStrategy {
  personas: Persona[];
  axisX: [string, string];
  axisY: [string, string];
  rivals: Competitor[];
  /** "For …" and "it …" for the positioning statement. */
  who: string;
  promise: string;
}

const CATEGORY: Record<string, CategoryStrategy> = {
  drinks: {
    personas: [
      P('Maya', '29', 'Designer in the city, going out less and choosing better', 'I want something that feels like a treat, not a compromise.', 'A grown-up drink with real flavour and little sugar, that looks good on the table.', 'Soft drinks that taste like sweets; “healthy” ones that taste of nothing.', 'Deli fridges, cafés, Instagram, friends’ tables'),
      P('Tom', '41', 'Parent of two who has friends round most weekends', 'If the kids like it and I’d drink it too, it goes in the basket.', 'One drink the whole table can share, at a fair price.', 'Choosing between sugary pop and tap water; labels he can’t read.', 'The weekly shop, online grocery, other parents'),
      P('Priya', '36', 'Runs the office kitchen and events for eighty people', 'People notice what’s in the fridge. It says something about us.', 'Cans people actually take, a supplier who delivers, a story to tell visitors.', 'Brands that run out, or only sell in tiny packs.', 'Wholesalers, LinkedIn, trade fairs'),
    ],
    axisX: ['Value', 'Premium'], axisY: ['Classic', 'Modern'],
    rivals: [
      C('The market leader', '#c62a2a', -0.35, -0.6, 'Everywhere and cheap; the sweet taste everyone grew up with.'),
      C('The own-label', '#2f6db3', -0.8, -0.3, 'Price first, and a look borrowed from the leader.'),
      C('The health challenger', '#4aa564', 0.3, 0.3, 'Low sugar, functional claims, pale greens and white.'),
      C('The craft mixer', '#1f3d36', 0.72, -0.2, 'Tonics and mixers in heavy glass, sold to bars.'),
    ],
    who: 'people who want a grown-up drink without the sugar', promise: 'tastes of real ingredients, not sweets',
  },
  coffee: {
    personas: [
      P('Jonas', '33', 'Software engineer who brews at home before work', 'Tell me where it’s from and how to brew it, and I’ll be back.', 'Fresh, traceable beans, and advice that makes the cup better.', 'Stale supermarket bags; tasting notes that never say what it tastes like.', 'Subscriptions, specialty cafés, brewing videos'),
      P('Elena', '47', 'Owns a neighbourhood café', 'My customers can taste the difference, and so can my margins.', 'Consistent quality, fair wholesale terms, training for her baristas.', 'Suppliers who disappear after the first order.', 'Trade visits, word of mouth, industry events'),
      P('Sam', '24', 'Student who buys a treat on the way to the library', 'It has to be good, and it has to look good in my hand.', 'Something affordable that feels a little special.', 'Chains that all taste the same.', 'Instagram, TikTok, the café on the corner'),
    ],
    axisX: ['Convenient', 'Specialty'], axisY: ['Traditional', 'Progressive'],
    rivals: [
      C('The global chain', '#1f6b4f', -0.2, -0.2, 'Consistent, everywhere, and the same in every city.'),
      C('The supermarket brand', '#7a2620', -0.78, -0.62, 'Tins and bags at a price; roasted dark to hide the beans.'),
      C('The capsule giant', '#262626', 0.25, -0.45, 'Convenience sold as luxury, one pod at a time.'),
      C('The third-wave roaster', '#d9cdb4', 0.75, 0.5, 'Single origins, light roasts, brew guides and minimal packs.'),
    ],
    who: 'people who care how their cup is made', promise: 'tells you where every bean is from and how to get the best from it',
  },
  // "Coffee & food" for a brand that isn't coffee: sauces, preserves, snacks, bakes.
  food: {
    personas: [
      P('Ana', '34', 'Cooks most nights and hosts friends at the weekend', 'One good jar on the table and dinner feels like an occasion.', 'Flavour that lifts an everyday meal; something worth putting out when friends come round.', 'Labels that promise bold and taste of sugar; the same five brands on every shelf.', 'Farmers’ markets, deli counters, food Instagram'),
      P('Marcus', '45', 'Buys for an independent deli and farm shop', 'If I can tell its story at the counter, it sells itself.', 'Small makers with a story, steady supply and a margin that works.', 'Makers who can’t deliver twice; packs that don’t stand out on a crowded shelf.', 'Trade fairs, other makers’ recommendations'),
      P('Leah', '27', 'Looking for a present that isn’t socks', 'I want a gift that says I thought about it.', 'Something giftable at a fair price, that looks as good as it tastes.', 'Gift sets that are mostly packaging.', 'Online shops, pop-ups, friends’ kitchens'),
    ],
    axisX: ['Everyday', 'Artisan'], axisY: ['Traditional', 'Adventurous'],
    rivals: [
      C('The supermarket staple', '#c62a2a', -0.75, -0.55, 'In every cupboard; reliable, cheap and the same as it always was.'),
      C('The own-label', '#2f6db3', -0.82, -0.2, 'Price first, and a look borrowed from the leader.'),
      C('The celebrity range', '#262626', -0.7, 0.3, 'A famous name on the label and a big launch, less in the jar.'),
      C('The farm-shop maker', '#7d8a4a', 0.65, -0.45, 'Handwritten labels and real ingredients, hard to find twice.'),
    ],
    who: 'people who cook for pleasure and notice what’s on the table', promise: 'is made from ingredients you can name, and tastes like it',
  },
  fragrance: {
    personas: [
      P('Camille', '38', 'Architect who collects niche fragrances', 'I want a scent nobody else in the room is wearing.', 'Distinctive compositions, the perfumer’s story, samples before she buys.', 'Department-store counters full of the same five scents.', 'Niche boutiques, perfume forums, travel retail'),
      P('Daniel', '31', 'Buys gifts for the people he loves', 'It has to feel special the moment it’s unwrapped.', 'A beautiful bottle and box, gift wrapping, an easy choice.', 'Not knowing how a scent will smell on someone else.', 'Online in the evening, gift guides, the brand’s own shop'),
      P('Aiko', '24', 'Content creator building a signature look', 'A scent is part of how people remember me.', 'Travel sizes, layering ideas, something worth showing.', 'Full bottles priced out of reach.', 'TikTok, Instagram, concept stores'),
    ],
    axisX: ['Accessible', 'Exclusive'], axisY: ['Classic', 'Avant-garde'],
    rivals: [
      C('The fashion-house classic', '#151515', 0.35, -0.6, 'Famous names, big campaigns, the scents everyone knows.'),
      C('The celebrity scent', '#d9558f', -0.55, 0.1, 'Sweet, loud and everywhere for a season.'),
      C('The heritage perfumer', '#a8834a', 0.75, -0.35, 'Centuries of craft, gold caps and tradition.'),
      C('The indie niche label', '#6c7a8e', 0.6, 0.62, 'Unexpected notes, small batches, a cult following.'),
    ],
    who: 'people who want a scent that is their own', promise: 'is composed to be noticed, not copied',
  },
  beauty: {
    personas: [
      P('Hannah', '34', 'Nurse working rotating shifts', 'Give me three products that work, not twelve steps.', 'A simple routine, gentle ingredients, results she can see.', 'Claims that promise everything; packs that hide the ingredients.', 'Pharmacies, her dermatologist, Reddit threads'),
      P('Leila', '28', 'Marketing manager who reads every label', 'If I can’t pronounce it, I want to know why it’s there.', 'Transparent formulas, refills, proof it is kind to skin and planet.', 'Greenwashing; plastic for the sake of it.', 'Clean-beauty shops, newsletters, Instagram'),
      P('Margaret', '58', 'Retired teacher who treats herself every month', 'I’ve tried them all. Show me something honest.', 'Rich textures, a pleasure to use, advice without condescension.', 'Brands that only talk to twenty-year-olds.', 'Department stores, magazines, friends'),
    ],
    axisX: ['Mass', 'Prestige'], axisY: ['Clinical', 'Natural'],
    rivals: [
      C('The pharmacy brand', '#2466c2', -0.6, -0.62, 'Dermatologist-approved, plain and practical.'),
      C('The influencer line', '#eea2b4', -0.2, 0.3, 'Pastel packs, launches every month, made for the feed.'),
      C('The luxury house', '#1a1a1a', 0.75, -0.2, 'Heavy jars, gold lids and the price to match.'),
      C('The clean-beauty startup', '#9db88a', 0.35, 0.66, 'Short ingredient lists, kraft and green, refills.'),
    ],
    who: 'people who want skincare that is honest about what is in it', promise: 'says what every ingredient does, and does it',
  },
  beer: {
    personas: [
      P('Marcus', '32', 'Engineer who tries a new beer every weekend', 'Surprise me, but don’t sell me hype.', 'Bold, well-made styles, new releases, the brewer’s story.', 'Hazy everything; cans that look great and taste flat.', 'Bottle shops, taprooms, beer apps, festivals'),
      P('Sofia', '39', 'Manages a busy city bar', 'I need a pour my staff can explain and my guests will reorder.', 'Reliable supply, bar support, a name guests recognise.', 'Reps who promise and don’t deliver.', 'Trade shows, distributor visits, other bars'),
      P('Greg', '55', 'Hosts summer barbecues, loyal to what he likes', 'Keep it good and keep it simple.', 'Easy-drinking quality at a fair price, in packs to share.', 'Prices that creep up; names he can’t say.', 'The supermarket, the local pub, word of mouth'),
    ],
    axisX: ['Mainstream', 'Craft'], axisY: ['Heritage', 'Experimental'],
    rivals: [
      C('The global lager', '#c41d33', -0.8, -0.5, 'Brewed everywhere, sold on sport and price.'),
      C('The heritage brewery', '#203d2d', -0.1, -0.75, 'Old crests, old recipes, the local pub’s tap.'),
      C('The craft pioneer', '#ea8a2c', 0.4, 0.3, 'The brewery that started the movement, now in supermarkets.'),
      C('The hype brewery', '#7d43f2', 0.8, 0.8, 'Weekly drops, wild cans, queues at the taproom.'),
    ],
    who: 'drinkers who want character without the hype', promise: 'puts the brewing first and the noise second',
  },
  fashion: {
    personas: [
      P('Noah', '27', 'Graphic designer who buys less but better', 'I’ll pay more for something I’ll wear for years.', 'Good fabrics, honest prices, a cut that outlasts the season.', 'Fast fashion that falls apart after three washes.', 'Instagram, independent shops, newsletters'),
      P('Zara', '22', 'Student who follows drops and collaborations', 'If everyone has it, I don’t want it.', 'Limited runs, a community, pieces worth posting.', 'Sold-out drops and resale prices.', 'TikTok, Discord, pop-ups'),
      P('Ben', '44', 'Runs a small company and orders the team’s merch', 'I want merch people actually wear, not stuff that ends up in a drawer.', 'Quality blanks, good printing, easy reorders.', 'Cheap tees that shrink; minimum orders in the thousands.', 'Referrals, LinkedIn, trade suppliers'),
    ],
    axisX: ['Value', 'Premium'], axisY: ['Basics', 'Statement'],
    rivals: [
      C('The fast-fashion giant', '#d81e2a', -0.8, 0.2, 'A new collection every week, at any cost.'),
      C('The basics brand', '#e8e6e1', -0.2, -0.7, 'Plain, dependable, the same tee for twenty years.'),
      C('The luxury label', '#0d0d0d', 0.8, 0.3, 'Runway names, logos and price as the point.'),
      C('The streetwear drop', '#f2622a', 0.35, 0.8, 'Hype, collaborations and queues round the block.'),
    ],
    who: 'people who would rather own fewer, better things', promise: 'is made to be worn for years, not a season',
  },
};

/** Where a brand of each mood tends to stand: (value … premium, classic … modern). */
const MOOD_POSITION: Record<PhotoMood, [number, number]> = {
  energetic: [0.1, 0.55], calm: [0.3, 0.2], premium: [0.68, 0.1], precise: [0.45, 0.45], warm: [0.05, -0.25],
};

const clamp1 = (v: number) => Math.max(-0.92, Math.min(0.92, v));

/** The category the suggestions are for: chosen in Strategy, else in Naming, else read from the products. */
export function strategyCategory(project: Project): string {
  const id = project.strategy?.category ?? project.naming?.category ?? guessCategory(project);
  // "Coffee & food" with a brief that isn't coffee (a hot sauce, a bakery) gets food's starting point.
  const what = project.naming?.what ?? project.brand.copy?.descriptor ?? '';
  if (id === 'coffee' && !project.strategy?.category && what.trim() && !/\b(coffee|espresso|roast\w*|beans?|caf[eé]s?|brew\w*|latte)\b/i.test(what)) return 'food';
  return CATEGORY[id] ? id : 'drinks';
}

/** The studio's starting point for a brand with nothing written yet. */
export function suggestedStrategy(project: Project, category = strategyCategory(project)): ResolvedStrategy {
  const cat = CATEGORY[category] ?? CATEGORY.drinks;
  // Where the mood puts the brand, or the nearest spot to it that stands apart from every archetype.
  const [mx, my] = MOOD_POSITION[photoDirection(project).mood];
  const clear = (x: number, y: number) => Math.min(...cat.rivals.map((r) => Math.hypot((r.x - x) * 1.6, r.y - y)));
  const spots = [[0, 0], [0, 0.3], [0, -0.3], [0.3, 0], [-0.3, 0], [0.25, 0.3], [-0.25, 0.3], [0.25, -0.3], [-0.25, -0.3], [0, 0.55], [0, -0.55]]
    .map(([dx, dy]) => [clamp1(mx + dx), clamp1(my + dy)] as const);
  const [x, y] = spots.find(([a, b]) => clear(a, b) >= 0.42) ?? spots.reduce((best, p) => (clear(...p) > clear(...best) ? p : best));
  return {
    category,
    personas: cat.personas.map((p) => ({ ...p })),
    competitors: cat.rivals.map((c) => ({ ...c })),
    axisX: [...cat.axisX], axisY: [...cat.axisY],
    x, y, statement: '',
  };
}

/** The strategy as saved, with the studio's suggestions where nothing is saved. */
export function strategyOf(project: Project): ResolvedStrategy {
  const s = project.strategy;
  const base = suggestedStrategy(project);
  if (!s) return base;
  return {
    category: base.category,
    personas: s.personas ?? base.personas,
    competitors: s.competitors ?? base.competitors,
    axisX: s.axisX ?? base.axisX,
    axisY: s.axisY ?? base.axisY,
    x: s.x ?? base.x,
    y: s.y ?? base.y,
    statement: s.statement ?? '',
  };
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
/** Sentence case to run on in a sentence ("Sparkling water" → "sparkling water"), keeping proper adjectives ("India pale ale"). */
const PROPER = /^(India|Indian|Italian|French|Japanese|Belgian|Mexican|Scotch|Irish|English|American|German|Danish|Nordic|Spanish|Greek|Korean|Thai|Chinese|British|Swiss|Swedish|Norwegian|Dutch|Grasse|Paris)\b/;
/** A competitor's name inside a sentence: "The market leader" → "the market leader"; real names stay as they are. */
const inSentence = (n: string) => (/^the /i.test(n) ? 'the' + n.slice(3) : n);
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) && !PROPER.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** The positioning statement: the user's own, or one written from the category and the brand. */
export function positioningStatement(project: Project, s = strategyOf(project)): string {
  if (s.statement.trim()) return s.statement.trim();
  const cat = CATEGORY[s.category] ?? CATEGORY.drinks;
  const copy = brandCopy(project.brand);
  const name = project.brand.name || 'The brand';
  // The descriptor without pack details ("Eau de parfum · 50 ml" → "eau de parfum").
  const what = lowerFirst(copy.descriptor.split(/\s+[·|•–—]\s+/)[0].trim().replace(/\.$/, '')) || 'brand';
  // Unlike the competitor furthest from where the brand stands.
  const far = [...s.competitors].sort((a, b) => Math.hypot(b.x - s.x, b.y - s.y) - Math.hypot(a.x - s.x, a.y - s.y))[0];
  const unlike = far ? ` Unlike ${inSentence(far.name)}, it ${cat.promise}.` : '';
  const claim = copy.claim?.trim() ? ` ${copy.claim.trim().replace(/\.?$/, '.')}` : '';
  return `For ${cat.who}, ${name} is ${article(what)} ${what}.${unlike}${claim}`;
}

export interface ColourReading {
  brand: string;
  /** The competitor whose colour is nearest the brand's, and how near (OKLab distance). */
  nearest: { name: string; colour: string; distance: number } | null;
  verdict: string;
}

const dist = (a: string, b: string) => {
  const [l1, a1, b1] = oklab(a), [l2, a2, b2] = oklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};

/** How the brand's colour reads among the competitors' colours. */
export function colourReading(project: Project, s = strategyOf(project)): ColourReading {
  const brand = roleHex(project.brand, 'primary', '#16151a');
  const second = roleHex(project.brand, 'secondary', brand);
  const name = project.brand.name || 'The brand';
  const ranked = s.competitors.map((c) => ({ name: c.name, colour: c.colour, distance: dist(brand, c.colour) })).sort((a, b) => a.distance - b.distance);
  const nearest = ranked[0] ?? null;
  let verdict: string;
  if (!nearest) verdict = 'Add competitors to see how the colour reads among theirs.';
  else if (nearest.distance < 0.08) {
    const alt = dist(second, nearest.colour) > 0.16 ? ' Lead with the secondary colour, the pattern and the mark' : ' Lean on the type, the pattern and the mark';
    verdict = `${name}’s main colour is close to ${inSentence(nearest.name)}’s, so on a shelf the two can be confused.${alt} to stand apart.`;
  } else if (nearest.distance < 0.16) verdict = `${name}’s main colour is in the same family as ${inSentence(nearest.name)}’s, but distinct; keep it saturated and use it generously.`;
  else verdict = `${name}’s main colour stands apart from every competitor’s: own it, and use it generously.`;
  return { brand, nearest, verdict };
}
