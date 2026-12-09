/**
 * The brand's icon set: line icons (Lucide, ISC licence) drawn in the brand's manner. The stroke
 * follows the weight of the logo, the ends and corners follow the mark (round for soft marks,
 * square for angular ones) and the colours come from the palette, in three looks: line, duotone
 * (a tinted disc behind the line) and badge (the line reversed out of a disc).
 *
 * Every icon sits on Lucide's 24-unit grid. The set is suggested from what the brand makes
 * (drinks, food, beauty, apparel) and the user can pick their own in Identity › Icons; the brand
 * book draws it on its Iconography page, Deliver writes it as SVG, PNG and a sprite, and Design
 * places any icon as a vector path.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Apple, Award, BadgeCheck, Bath, BeanOff, Beef, Beer, Bike, Cake, Calendar, Carrot, ChefHat, Cherry, Citrus, Clock,
  Coffee, Cookie, CookingPot, CreditCard, Croissant, CupSoda, Droplet, Droplets, Earth, Egg, EggOff, Factory, Feather,
  Fish, Flame, FlaskConical, Flower, Flower2, Gem, Gift, GlassWater, Globe, Grape, Hand, HandHeart, Heart, Hourglass,
  House, IceCreamCone, Leaf, LeafyGreen, Lock, Mail, MapPin, Martini, Microwave, MilkOff, Moon, Mountain, NutOff,
  Package, PackageOpen, PawPrint, Percent, Phone, Pipette, Rabbit, Recycle, RefreshCw, Ruler, Salad, Scissors,
  ShieldCheck, Shirt, ShoppingBag, Smile, Snowflake, Soup, Sparkles, SprayCan, Sprout, Star, Store, Sun, Tag,
  Thermometer, Timer, Trees, Truck, User, Utensils, Vegan, WashingMachine, Wheat, WheatOff, Wind, Wine, Zap,
} from 'lucide-react';
import type { BrandIcons, BrandKit, IconLook, Project } from '../model/types';
import type { Prim } from '../render/primitives';
import { circlePath, rectPath } from '../render/primitives';
import { parsePath, serialize, transformPath } from '../lib/pathData';
import { luminance, mix } from '../lib/color';
import { brandColors, onColor } from './generators/logo';
import { brandCopy } from '../model/brands';
import { getTemplate } from '../products';

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                   */
/* -------------------------------------------------------------------------- */

export type IconGroup = 'service' | 'values' | 'drink' | 'food' | 'beauty' | 'apparel';

export const ICON_GROUPS: { id: IconGroup; label: string }[] = [
  { id: 'service', label: 'Shop & service' },
  { id: 'values', label: 'Values & claims' },
  { id: 'drink', label: 'Drinks' },
  { id: 'food', label: 'Food' },
  { id: 'beauty', label: 'Beauty' },
  { id: 'apparel', label: 'Apparel' },
];

export interface IconDef {
  id: string;
  /** What it says on a pack or a page ("Free delivery", "Serve chilled"). */
  label: string;
  group: IconGroup;
  C: LucideIcon;
}

const def = (group: IconGroup, list: [string, string, LucideIcon][]): IconDef[] => list.map(([id, label, C]) => ({ id, label, group, C }));

export const ICONS: IconDef[] = [
  ...def('service', [
    ['truck', 'Delivery', Truck], ['package', 'Packaging', Package], ['gift', 'Gifting', Gift],
    ['refresh-cw', 'Easy returns', RefreshCw], ['shopping-bag', 'Shop', ShoppingBag], ['store', 'Stores', Store],
    ['credit-card', 'Payment', CreditCard], ['lock', 'Secure checkout', Lock], ['tag', 'Price', Tag], ['percent', 'Offers', Percent],
    ['map-pin', 'Find us', MapPin], ['phone', 'Call us', Phone], ['mail', 'Write to us', Mail], ['clock', 'Opening hours', Clock],
    ['calendar', 'Events', Calendar], ['globe', 'Worldwide', Globe], ['user', 'Account', User], ['house', 'Home', House],
    ['heart', 'Favourites', Heart], ['star', 'Reviews', Star], ['smile', 'Happy customers', Smile], ['bike', 'Local courier', Bike],
  ]),
  ...def('values', [
    ['leaf', 'Natural', Leaf], ['sprout', 'Plant-based', Sprout], ['recycle', 'Recyclable', Recycle], ['earth', 'Planet first', Earth],
    ['trees', 'Responsibly sourced', Trees], ['hand-heart', 'Made with care', HandHeart], ['badge-check', 'Quality checked', BadgeCheck],
    ['award', 'Award-winning', Award], ['shield-check', 'Safe & tested', ShieldCheck], ['factory', 'Made locally', Factory],
    ['mountain', 'Origin', Mountain], ['rabbit', 'Cruelty free', Rabbit], ['vegan', 'Vegan', Vegan], ['wheat-off', 'Gluten free', WheatOff],
    ['milk-off', 'Dairy free', MilkOff], ['nut-off', 'Nut free', NutOff], ['egg-off', 'Egg free', EggOff], ['bean-off', 'Soy free', BeanOff],
    ['paw-print', 'Pet friendly', PawPrint], ['zap', 'Energy', Zap],
  ]),
  ...def('drink', [
    ['glass-water', 'Pour over ice', GlassWater], ['cup-soda', 'Sparkling', CupSoda], ['coffee', 'Coffee', Coffee], ['wine', 'Wine', Wine],
    ['beer', 'Beer', Beer], ['martini', 'Cocktail', Martini], ['citrus', 'Citrus', Citrus], ['cherry', 'Cherry', Cherry],
    ['apple', 'Apple', Apple], ['grape', 'Grape', Grape], ['droplet', 'Hydrating', Droplet], ['snowflake', 'Serve chilled', Snowflake],
    ['thermometer', 'Serve warm', Thermometer], ['hourglass', 'Slow brewed', Hourglass],
  ]),
  ...def('food', [
    ['wheat', 'Grains', Wheat], ['flame', 'Spicy', Flame], ['soup', 'Soup', Soup], ['cooking-pot', 'Cook', CookingPot],
    ['utensils', 'Serve', Utensils], ['chef-hat', 'Chef made', ChefHat], ['salad', 'Fresh', Salad], ['leafy-green', 'Greens', LeafyGreen],
    ['carrot', 'Vegetables', Carrot], ['egg', 'Egg', Egg], ['fish', 'Fish', Fish], ['beef', 'Meat', Beef], ['cookie', 'Treats', Cookie],
    ['croissant', 'Bakery', Croissant], ['cake', 'Celebrate', Cake], ['ice-cream-cone', 'Ice cream', IceCreamCone],
    ['timer', 'Ready in minutes', Timer], ['microwave', 'Microwave safe', Microwave],
  ]),
  ...def('beauty', [
    ['sparkles', 'Radiance', Sparkles], ['flower', 'Floral', Flower], ['flower-2', 'Botanical', Flower2], ['droplets', 'Moisture', Droplets],
    ['flask-conical', 'Lab tested', FlaskConical], ['pipette', 'Serum', Pipette], ['spray-can', 'Spray', SprayCan], ['gem', 'Precious', Gem],
    ['sun', 'Day', Sun], ['moon', 'Night', Moon], ['feather', 'Light', Feather], ['bath', 'Bath', Bath], ['hand', 'Gentle on skin', Hand],
  ]),
  ...def('apparel', [
    ['shirt', 'Apparel', Shirt], ['scissors', 'Tailored', Scissors], ['ruler', 'Size guide', Ruler], ['washing-machine', 'Machine wash', WashingMachine],
    ['wind', 'Breathable', Wind], ['package-open', 'Unboxing', PackageOpen],
  ]),
];

const BY_ID = new Map(ICONS.map((d) => [d.id, d]));
export const iconById = (id: string): IconDef | undefined => BY_ID.get(id);

/* -------------------------------------------------------------------------- */
/* Geometry                                                                    */
/* -------------------------------------------------------------------------- */

type Node = [string, Record<string, string | number>];
const nodeCache = new Map<string, Node[]>();

/** The icon's shapes on the 24-unit grid, as Lucide draws them. */
export function iconNodes(d: IconDef): Node[] {
  let n = nodeCache.get(d.id);
  if (!n) {
    // A Lucide component is a forwardRef whose render returns <Icon icon={iconData} />.
    const el = (d.C as unknown as { render: (p: object, r: null) => { props: { icon?: { node?: Node[] }; iconNode?: Node[] } } }).render({}, null);
    n = el.props.icon?.node ?? el.props.iconNode ?? [];
    nodeCache.set(d.id, n);
  }
  return n;
}

const num = (v: string | number | undefined, f = 0) => (v == null ? f : typeof v === 'number' ? v : parseFloat(v));

function nodeD([tag, a]: Node): string {
  switch (tag) {
    case 'path': return String(a.d ?? '');
    case 'circle': { const cx = num(a.cx), cy = num(a.cy), r = num(a.r); return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
    case 'ellipse': { const cx = num(a.cx), cy = num(a.cy), rx = num(a.rx), ry = num(a.ry); return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`; }
    case 'rect': return rectPath(num(a.x), num(a.y), num(a.width), num(a.height), num(a.rx, num(a.ry)));
    case 'line': return `M${num(a.x1)} ${num(a.y1)}L${num(a.x2)} ${num(a.y2)}`;
    case 'polyline':
    case 'polygon': {
      const p = String(a.points ?? '').trim().split(/[\s,]+/).map(Number);
      let d = '';
      for (let i = 0; i + 1 < p.length; i += 2) d += `${i ? 'L' : 'M'}${p[i]} ${p[i + 1]}`;
      return tag === 'polygon' ? `${d}Z` : d;
    }
    default: return '';
  }
}

const pathCache = new Map<string, string>();

/**
 * All of an icon's shapes as one path on the 24-unit grid. Each shape is made absolute on its
 * own first: a shape may start with a relative "m", which is relative to the previous shape once
 * they are joined.
 */
export function iconPath(d: IconDef): string {
  let p = pathCache.get(d.id);
  if (p == null) {
    p = iconNodes(d).map((n) => serialize(parsePath(nodeD(n)))).filter(Boolean).join('');
    pathCache.set(d.id, p);
  }
  return p;
}

/* -------------------------------------------------------------------------- */
/* Style                                                                       */
/* -------------------------------------------------------------------------- */

export const ICON_LOOKS: { id: IconLook; label: string; hint: string }[] = [
  { id: 'line', label: 'Line', hint: 'The line alone, in the brand colour' },
  { id: 'duotone', label: 'Duotone', hint: 'A tinted disc behind the line' },
  { id: 'badge', label: 'Badge', hint: 'Reversed out of a disc, for packs and stickers' },
];

export type IconCorners = 'round' | 'square';

export interface IconStyle {
  look: IconLook;
  /** Line weight on the 24-unit grid. */
  stroke: number;
  corners: IconCorners;
  /** The line, the disc behind it (duotone, badge) and the line on the badge's disc. */
  line: string;
  tint: string;
  disc: string;
  onDisc: string;
}

const ANGULAR = new Set(['square', 'diamond', 'hexagon', 'shield', 'mountain', 'bolt', 'star', 'crown']);

const contrastOf = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** The line weight that matches the logo: a light wordmark gets a fine line, a heavy one a bold line. */
export const strokeForWeight = (w: number) => Math.round(Math.max(1.25, Math.min(2.5, 1.25 + ((w || 600) - 300) / 480)) * 4) / 4;

/** The light ground icons are shown on: the brand's background colour, or white. */
export function iconPaper(brand: BrandKit): string {
  const bg = brandColors(brand).background;
  return luminance(bg) > 0.6 ? bg : '#ffffff';
}

/** The icon style with every gap filled from the brand, for icons on `ground` (default: the paper). */
export function iconStyle(brand: BrandKit, ground?: string): IconStyle {
  const s: BrandIcons = brand.icons ?? {};
  const c = brandColors(brand);
  const paper = ground ?? iconPaper(brand);
  const line = [c.primary, c.secondary, c.neutral].find((x) => contrastOf(x, paper) >= 3) ?? (luminance(paper) > 0.5 ? '#16151a' : '#ffffff');
  const tintFrom = [c.accent, c.secondary, c.primary].find((x) => contrastOf(x, paper) >= 1.25 && x.toLowerCase() !== line.toLowerCase()) ?? line;
  const tint = mix(tintFrom, paper, 0.62);
  const disc = contrastOf(c.primary, paper) >= 1.6 ? c.primary : line;
  const onDisc = contrastOf(c.background, disc) >= 3 ? c.background : onColor(disc);
  return {
    look: s.look ?? 'line',
    stroke: s.stroke ?? strokeForWeight(brand.logo.weight),
    corners: s.corners ?? (ANGULAR.has(brand.logo.mark) ? 'square' : 'round'),
    line, tint, disc, onDisc,
  };
}

const capOf = (c: IconCorners) => (c === 'round' ? 'round' : 'square') as 'round' | 'square';
const joinOf = (c: IconCorners) => (c === 'round' ? 'round' : 'miter') as 'round' | 'miter';

/** The badge's inner icon: 58 % of the disc, centred. */
const BADGE = 0.58;

/** An icon drawn at (x, y), `size` wide, in a look. */
export function iconPrims(d: IconDef, st: IconStyle, x: number, y: number, size: number, look: IconLook = st.look): Prim[] {
  const out: Prim[] = [];
  const k = size / 24;
  const path = iconPath(d);
  let ink = st.line, ik = k, ox = x, oy = y;
  if (look === 'duotone') out.push({ t: 'path', d: circlePath(x + 14.2 * k, y + 13.8 * k, 7.6 * k), fill: st.tint });
  if (look === 'badge') {
    out.push({ t: 'path', d: circlePath(x + size / 2, y + size / 2, size / 2), fill: st.disc });
    ink = st.onDisc;
    ik = k * BADGE;
    ox = x + (size - size * BADGE) / 2;
    oy = y + (size - size * BADGE) / 2;
  }
  out.push({
    t: 'path', d: transformPath(path, [ik, 0, 0, ik, ox, oy]), fill: null, stroke: ink,
    strokeWidth: st.stroke * ik, cap: capOf(st.corners), join: joinOf(st.corners),
  });
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrs = (a: Record<string, string | number>) => Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${esc(String(v))}"`).join(' ');

/** The icon's own shapes (circles stay circles), for files people will edit. */
function shapesSvg(d: IconDef): string {
  return iconNodes(d).map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join('');
}

/**
 * A standalone SVG of the icon on the 24-unit grid (`size` sets the width and height).
 * `color` overrides the line (one-colour files: black, white).
 */
export function iconSvg(d: IconDef, st: IconStyle, o: { look?: IconLook; size?: number; color?: string; title?: string } = {}): string {
  const look = o.look ?? st.look;
  const size = o.size ?? 24;
  const line = o.color ?? (look === 'badge' ? st.onDisc : st.line);
  const stroke = `fill="none" stroke="${line}" stroke-width="${st.stroke}" stroke-linecap="${capOf(st.corners)}" stroke-linejoin="${joinOf(st.corners)}"`;
  const title = o.title ? `<title>${esc(o.title)}</title>` : '';
  let body: string;
  if (look === 'badge') {
    const off = (24 - 24 * BADGE) / 2;
    body = `<circle cx="12" cy="12" r="12" fill="${o.color ? o.color : st.disc}"/>`
      + `<g transform="translate(${+off.toFixed(3)} ${+off.toFixed(3)}) scale(${BADGE})" ${o.color ? stroke.replace(`stroke="${line}"`, `stroke="${luminance(o.color) > 0.5 ? '#000000' : '#ffffff'}"`) : stroke}>${shapesSvg(d)}</g>`;
  } else {
    body = (look === 'duotone' ? `<circle cx="14.2" cy="13.8" r="7.6" fill="${o.color ? mix(o.color, luminance(o.color) > 0.5 ? '#000000' : '#ffffff', 0.7) : st.tint}"/>` : '')
      + `<g ${stroke}>${shapesSvg(d)}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${title}${body}</svg>`;
}

/** Every icon of the set as `<symbol>`s in one file, for `<svg><use href="icons.svg#truck"/></svg>`. */
export function iconSprite(defs: IconDef[], st: IconStyle): string {
  const symbols = defs.map((d) => {
    const inner = iconSvg(d, st, { look: st.look }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    return `  <symbol id="${d.id}" viewBox="0 0 24 24"><title>${esc(d.label)}</title>${inner}</symbol>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${symbols.join('\n')}\n</svg>\n`;
}

/* -------------------------------------------------------------------------- */
/* The brand's set                                                             */
/* -------------------------------------------------------------------------- */

/** What the brand makes, from its products and its descriptor. */
export function brandKinds(project: Project): IconGroup[] {
  const kinds = new Set<IconGroup>();
  const words = `${brandCopy(project.brand).descriptor} ${project.brand.tagline} ${project.naming?.what ?? ''}`.toLowerCase();
  const drinkWords = /\b(coffee|teas?|waters?|sodas?|juices?|wines?|beers?|lagers?|ales?|cider|gin|spirits?|drinks?|brew\w*|tonics?|kombucha|lemonades?)\b/.test(words);
  const foodWords = /food|noodle|snack|bake|bread|chocolate|sauce|kitchen|ramen|granola|honey|spice|chil+i|salsa|\bjams?\b|preserve|pickle|condiment/.test(words);
  const beautyWords = /skin|serum|parfum|perfume|beauty|cream|balm|soap|lotion|fragrance|cosmetic/.test(words);
  for (const p of project.products) {
    const t = getTemplate(p.template);
    const id = t.id, cat = t.category;
    // Merchandise and signage (a water bottle, a notebook, a billboard) say nothing about what the brand makes.
    if (id === 'water-bottle' || id === 'notebook' || id === 'billboard' || id === 'shop-sign' || id === 'menu') continue;
    // A food or beauty brand's bottle holds sauce, oil or serum, and its mug is merchandise.
    if ((foodWords || beautyWords) && !drinkWords && (cat === 'Bottles' || cat === 'Drinkware')) {
      if (cat === 'Bottles') kinds.add(beautyWords ? 'beauty' : 'food');
    } else if (cat === 'Cans' || cat === 'Bottles' || cat === 'Drinkware') kinds.add('drink');
    else if (cat === 'Beauty' || id === 'tube') kinds.add('beauty');
    else if (id === 'noodles' || id === 'pouch' || id === 'jar') kinds.add('food');
    else if (cat === 'Apparel' || id === 'swing-tag') kinds.add('apparel');
  }
  if (drinkWords) kinds.add('drink');
  if (beautyWords) kinds.add('beauty');
  if (foodWords) kinds.add('food');
  if (/wear|cloth|apparel|fashion|cotton|denim|knit|tee/.test(words)) kinds.add('apparel');
  // A coffee brand's jar is a drink, not food.
  if (kinds.has('drink') && /coffee|tea/.test(words)) kinds.delete('food');
  return ICON_GROUPS.map((g) => g.id).filter((g) => kinds.has(g));
}

const PICKS: Record<IconGroup, string[]> = {
  service: ['truck', 'package', 'gift', 'refresh-cw', 'map-pin', 'mail', 'shopping-bag', 'credit-card', 'clock', 'phone', 'globe', 'star'],
  values: ['leaf', 'recycle', 'hand-heart', 'badge-check', 'earth', 'award'],
  drink: ['glass-water', 'snowflake', 'citrus', 'droplet', 'coffee', 'hourglass', 'cup-soda', 'cherry'],
  food: ['flame', 'timer', 'wheat', 'soup', 'chef-hat', 'salad', 'utensils', 'leafy-green'],
  beauty: ['sparkles', 'droplets', 'flower-2', 'rabbit', 'flask-conical', 'sun', 'moon', 'feather'],
  apparel: ['shirt', 'washing-machine', 'ruler', 'scissors', 'wind', 'package-open'],
};

/** How many icons the suggested set has (three rows of six on the book page). */
export const SET_SIZE = 18;

/** A set to start from: service and values, then the icons of what the brand makes. */
export function suggestedIcons(project: Project): string[] {
  const kinds = brandKinds(project);
  const own: string[] = [];
  // The brand's own kinds, taken in turn so two kinds share the space.
  for (let i = 0; own.length < 8 && i < 8; i++) for (const k of kinds) if (PICKS[k][i] && own.length < 8) own.push(PICKS[k][i]);
  const service = PICKS.service.slice(0, kinds.length ? 6 : 10);
  const values = PICKS.values.slice(0, kinds.length ? 4 : 6);
  const out = [...new Set([...service, ...values, ...own])];
  for (const id of [...PICKS.service, ...PICKS.values]) if (out.length < SET_SIZE && !out.includes(id)) out.push(id);
  return out.slice(0, SET_SIZE);
}

/**
 * The brand's set with its own kind's icons first (spicy, chef made, fresh for a sauce) and the
 * service icons every brand shares (delivery, returns) after: what a mood board shows.
 */
export function characterIcons(project: Project): IconDef[] {
  const own = new Set(brandKinds(project).flatMap((k) => PICKS[k]));
  const set = brandIconSet(project);
  return [...set.filter((d) => own.has(d.id)), ...set.filter((d) => !own.has(d.id))];
}

/** The brand's set: the user's picks, or the suggestion. */
export function brandIconSet(project: Project): IconDef[] {
  const picks = project.brand.icons?.picks;
  const ids = picks && picks.length ? picks : suggestedIcons(project);
  return ids.map(iconById).filter((d): d is IconDef => !!d);
}
