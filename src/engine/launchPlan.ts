/**
 * The social launch plan: what a studio hands over with the posts, so the client knows what goes
 * out where and when. A teaser week, launch day on every channel at once (site, profiles, email,
 * posts, ads), then a week each of the products, the story behind the brand and the people who
 * buy it, at each platform's usual rhythm and posting time.
 *
 * The plan is written from what the project has: a channel is in it when there is a format for it
 * (a square post serves Facebook, X and LinkedIn when they have no post of their own), each slot
 * gets the post whose product it talks about, and the words come from the brand's own copy, its
 * mission and values. Slots are keyed by days from launch and channel, so edits survive a new
 * date. Exports: a calendar (.ics), a spreadsheet (.csv) and a plain-text run sheet.
 */
import type { LaunchSettings, Product, Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { optionsOf } from '../products';
import { socialFormat } from '../products/social';
import { resolveBook } from '../render/book/settings';
import { captionFor, fit, hashtags, variantIndex, type CaptionPart } from './captions';
import { handleOf } from './nameCheck';

export type Channel = 'website' | 'profiles' | 'team' | 'linkedin' | 'stories' | 'x' | 'ads' | 'email' | 'instagram' | 'facebook' | 'youtube' | 'reels' | 'pinterest';
export type Phase = 'tease' | 'launch' | 'products' | 'story' | 'community';

export interface ChannelInfo {
  id: Channel;
  label: string;
  /** Usual posting time, HH:MM (local). */
  time: string;
  /** The formats its artwork comes from, best first. */
  formats: string[];
  /** A task on launch day rather than a stream of posts. */
  task?: boolean;
}

/** In the order of a launch morning. */
export const CHANNELS: ChannelInfo[] = [
  { id: 'website', label: 'Website', time: '07:00', formats: ['web-hero', 'og'], task: true },
  { id: 'profiles', label: 'Profiles', time: '07:15', formats: ['fb-cover', 'x-header', 'li-banner', 'yt-banner'], task: true },
  { id: 'team', label: 'Team', time: '07:30', formats: ['video-bg'], task: true },
  { id: 'linkedin', label: 'LinkedIn', time: '08:00', formats: ['li-post', 'ig-post', 'og', 'fb-post'] },
  { id: 'stories', label: 'Stories', time: '08:30', formats: ['story'] },
  { id: 'x', label: 'X', time: '09:00', formats: ['x-post', 'ig-post', 'og', 'fb-post'] },
  { id: 'ads', label: 'Display ads', time: '09:00', formats: ['ad-mrec', 'ad-half', 'ad-leader', 'ad-sky'], task: true },
  { id: 'email', label: 'Email', time: '10:00', formats: ['email'] },
  { id: 'instagram', label: 'Instagram', time: '11:00', formats: ['ig-portrait', 'ig-post'] },
  { id: 'facebook', label: 'Facebook', time: '13:00', formats: ['fb-post', 'ig-post', 'og', 'ig-portrait'] },
  { id: 'youtube', label: 'YouTube', time: '15:00', formats: ['yt-thumb'] },
  { id: 'reels', label: 'Reels & TikTok', time: '19:00', formats: ['story'] },
  { id: 'pinterest', label: 'Pinterest', time: '20:00', formats: ['pin'] },
];

/** A channel is in the plan when the project has a format that shows the brand is on it. */
const PRESENCE: Record<Channel, string[]> = {
  website: ['web-hero', 'og'],
  profiles: ['fb-cover', 'x-header', 'li-banner', 'yt-banner'],
  team: ['video-bg'],
  linkedin: ['li-post', 'li-banner'],
  stories: ['story'],
  x: ['x-post', 'x-header'],
  ads: ['ad-mrec', 'ad-half', 'ad-leader', 'ad-sky'],
  email: ['email'],
  instagram: ['ig-post', 'ig-portrait'],
  facebook: ['fb-post', 'fb-cover'],
  youtube: ['yt-thumb'],
  reels: ['story'],
  pinterest: ['pin'],
};

export const PHASES: { id: Phase; label: string; what: string }[] = [
  { id: 'tease', label: 'Tease', what: 'Hint at what is coming and when, without showing all of it.' },
  { id: 'launch', label: 'Launch', what: 'Everything goes live at once; then the range, and why it exists.' },
  { id: 'products', label: 'Products', what: 'One product at a time, each with its own post.' },
  { id: 'story', label: 'Story', what: 'The mission and the values behind the brand.' },
  { id: 'community', label: 'Community', what: 'The people who buy it: their posts, their favourites, where to find it.' },
];
/** The weeks after launch, in order (the plan runs as many as it has). */
const AFTER: Phase[] = ['launch', 'products', 'story', 'community', 'products', 'story', 'community', 'products', 'story', 'community', 'products'];

/** The phase a day falls in, by days from launch. */
export const phaseAt = (offset: number): Phase => (offset < 0 ? 'tease' : AFTER[Math.min(AFTER.length - 1, Math.floor(offset / 7))]);
/** Days from a to b. */
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);

/** Weekdays each channel posts on after launch day (0 Monday … 6 Sunday). */
const RHYTHM: Partial<Record<Channel, number[]>> = {
  instagram: [0, 2, 4], stories: [1, 3, 5], reels: [1, 4], facebook: [2, 5], x: [0, 2, 4], linkedin: [1, 3], pinterest: [3, 6],
};
/** Teaser week: days before launch each channel posts on. */
const TEASE: Partial<Record<Channel, number[]>> = {
  instagram: [-6, -3, -1], stories: [-3, -2, -1], reels: [-2], x: [-5, -1], linkedin: [-4], email: [-3], facebook: [-2],
};
/** After launch week, emails go out once a fortnight. */
const EMAIL_EVERY = 14;

export interface Slot {
  /** `<days from launch>:<channel>` */
  id: string;
  offset: number;
  /** YYYY-MM-DD */
  date: string;
  time: string;
  channel: Channel;
  phase: Phase;
  /** What it is, in a few words ("Countdown: 3 days", "Meet Blood Orange"). */
  title: string;
  /** The artwork (a social product), when the project has one for it. */
  productId: string | null;
  /** More artwork posted with it (the covers on profile day). */
  extra: string[];
  /** Post the motion version of the artwork. */
  video: boolean;
  parts: (CaptionPart & { edited: boolean; key: string })[];
  /** How to post it. */
  note: string;
}

// ── Dates ───────────────────────────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
/** 0 Monday … 6 Sunday. */
export const weekday = (s: string) => (parseDate(s).getDay() + 6) % 7;
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const SHORT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const longDate = (s: string) => LONG.format(parseDate(s));
export const shortDate = (s: string) => SHORT.format(parseDate(s));
const dayName = (s: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(parseDate(s));

/** A Thursday at least eight days away, so the teaser week is still ahead. */
export function suggestedLaunchDay(today = new Date()): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 8, 12);
  while (d.getDay() !== 4) d.setDate(d.getDate() + 1);
  return isoDate(d);
}

export interface ResolvedLaunch { day: string; weeks: number; off: Set<string> }
export function launchSettings(project: Project, today?: Date): ResolvedLaunch {
  const l: LaunchSettings = project.launch ?? {};
  const weeks = l.weeks && l.weeks >= 2 && l.weeks <= 12 ? Math.round(l.weeks) : 4;
  return { day: l.day ?? suggestedLaunchDay(today), weeks, off: new Set(l.off ?? []) };
}

// ── What the project has ─────────────────────────────────────────────────────────────────────────

const formatId = (p: Product) => socialFormat(optionsOf(p)).id;
const socialPosts = (project: Project) => project.products.filter((p) => p.template === 'social');

/** The channels the project's formats cover, with how many slots each has in the plan. */
export function launchChannels(project: Project): ChannelInfo[] {
  const have = new Set(socialPosts(project).map(formatId));
  return CHANNELS.filter((c) => PRESENCE[c.id].some((f) => have.has(f)) && c.formats.some((f) => have.has(f)));
}

// ── Words ───────────────────────────────────────────────────────────────────────────────────────

const stop = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const bare = (t: string) => t.trim().replace(/[.!]+$/, '');
const firstSentence = (t: string) => (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim();
const webShown = (w: string) => w.replace(/^https?:\/\//i, '').replace(/\/$/, '');
function list(items: string[], last = 'and'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

interface Words {
  name: string; claim: string; tagline: string; descriptor: string; story: string; blurb: string; web: string;
  variants: string[]; mission: string; vision: string; values: { title: string; text: string }[]; handle: string;
}

function wordsOf(project: Project): Words {
  const kit = project.brand;
  const copy = brandCopy(kit);
  const book = resolveBook(project);
  const name = kit.name.trim() || 'Our brand';
  return {
    name,
    claim: bare(copy.claim || kit.tagline || name),
    tagline: bare(kit.tagline),
    descriptor: copy.descriptor.trim(),
    story: firstSentence(copy.blurb),
    blurb: copy.blurb.trim(),
    web: copy.web ? webShown(copy.web) : '',
    variants: copy.variants.map((v) => v.trim()).filter(Boolean),
    mission: book.mission.trim(),
    vision: book.vision.trim(),
    values: book.values.filter((v) => v.title.trim()),
    handle: `@${handleOf(name) || 'brand'}`,
  };
}

/** The mission as a sentence: "To bottle …" becomes "We made Citrus & Co. to bottle …". */
const why = (w: Words) => (/^to\s/i.test(w.mission) ? `We made ${w.name} ${stop(w.mission).replace(/^To/, 'to')}` : `Why we made it. ${stop(w.mission)}`);

/** What a slot says, before it is shaped for its platform: a title and one to three sentences. */
interface Message { title: string; text: string; variant?: number; poll?: boolean }

function message(w: Words, phase: Phase, n: number, offset: number, launchDay: string): Message {
  const when = longDate(launchDay);
  const range = w.variants.length;
  const v = (i: number) => (range ? w.variants[i % range] : w.name);
  switch (phase) {
    case 'tease': {
      const left = -offset;
      if (left === 1) return { title: 'Tomorrow', text: `Tomorrow. ${stop(w.claim)}` };
      if (n === 0) return { title: 'Something is coming', text: `Something new from ${w.name} is on its way: ${when}.` };
      return { title: `A first look · ${left} days`, text: `A first look. ${w.tagline ? stop(w.tagline) : stop(w.claim)} ${left} days to go.` };
    }
    case 'launch': {
      if (offset === 0) {
        const what = range > 1 && range <= 4 ? `${list(w.variants)}.` : range > 4 ? `${range} to choose from, ${v(0)} to ${v(range - 1)}.` : w.descriptor ? stop(w.descriptor) : '';
        return { title: 'It’s here', text: `${stop(w.claim)} ${w.name} is here${what ? `: ${what}` : '.'} ${w.story}`.trim() };
      }
      // n counts launch day too: the week after it runs range, reason, thanks.
      const k = (n - 1) % 3;
      if (k === 0) return { title: 'Meet the range', text: range > 1 ? `Meet the range: ${list(w.variants.slice(0, 6))}. ${w.story}` : `${w.blurb || w.story}` };
      if (k === 1 && w.mission) return { title: 'Why we made it', text: why(w) };
      return { title: 'Thank you', text: `Thank you for an amazing first week. Tell us what you think: tag ${w.handle} and we’ll share our favourites.` };
    }
    case 'products': {
      const i = n;
      const k = Math.floor(n / Math.max(1, range)) % 3;
      if (k === 1 && range > 1) return { title: `${v(i)} or ${v(i + 1)}?`, text: `${v(i)} or ${v(i + 1)}? Tell us in the comments.`, variant: i % range, poll: true };
      if (k === 2) return { title: `${v(i)}`, text: `${stop(`${v(i)}, from ${w.name}`)} ${stop(w.claim)}`, variant: i % range };
      const second = [w.story, stop(w.claim), w.tagline ? stop(w.tagline) : w.story][i % 3];
      return { title: `Meet ${v(i)}`, text: `Meet ${v(i)}. ${second}`, variant: i % range };
    }
    case 'story': {
      const items: Message[] = [];
      for (const val of w.values) items.push({ title: bare(val.title), text: `${stop(val.title)} ${val.text.trim()}`.trim() });
      if (w.vision) items.push({ title: 'Where we’re going', text: stop(w.vision) });
      if (w.mission) items.push({ title: 'Why we exist', text: why(w) });
      if (!items.length) items.push({ title: 'Our story', text: w.blurb || w.story });
      return items[n % items.length];
    }
    case 'community': {
      const items: Message[] = [
        { title: 'Show us yours', text: `Show us yours: tag ${w.handle} and we’ll share our favourites.` },
        range > 1
          ? { title: 'Your favourite?', text: `Which is your favourite: ${list(w.variants.slice(0, 3), 'or')}?`, poll: true }
          : { title: 'Tell us', text: `How do you have yours? Tell us in the comments.` },
        { title: 'Where to find us', text: `Where to find ${w.name}: ${w.web || 'the link in our bio'}.` },
        { title: 'Thank you', text: `Thank you for being here from the start. ${w.tagline ? stop(w.tagline) : stop(w.claim)}` },
      ];
      return items[n % items.length];
    }
  }
}

/** The message shaped for a channel: its parts and their limits. */
function shape(project: Project, w: Words, ch: Channel, m: Message, offset: number, launchDay: string, art: Product | null): CaptionPart[] {
  const tagFor = m.variant != null && w.variants.length ? w.variants[m.variant] : w.name;
  const tags = (n: number) => hashtags(project, tagFor, n);
  const link = w.web ? `\n\n${w.web}` : '';
  switch (ch) {
    case 'instagram':
      return [{ label: 'Caption', text: `${m.text}\n\n${offset >= 0 ? (w.web ? 'Link in bio.\n\n' : '') : ''}${tags(5)}`.trim(), max: 2200 }];
    case 'facebook':
      return [{ label: 'Post', text: `${m.text}${offset >= 0 ? link : ''}`, max: 63206 }];
    case 'x': {
      const tail = `${offset >= 0 && w.web ? `\n${w.web}` : ''}\n${tags(2)}`;
      return [{ label: 'Post', text: `${fit(m.text, 280 - Array.from(tail).length)}${tail}`, max: 280 }];
    }
    case 'linkedin': {
      const rest = w.blurb.startsWith(w.story) ? w.blurb.slice(w.story.length).trim() : w.blurb;
      const more = offset === 0 && rest ? `\n\n${rest}` : '';
      return [{ label: 'Post', text: `${m.text}${more}${offset >= 0 && w.web ? `\n\nLearn more at ${w.web}` : ''}\n\n${tags(3)}`, max: 3000 }];
    }
    case 'pinterest':
      return [
        { label: 'Pin title', text: fit(m.variant != null ? `${tagFor} · ${w.name}` : `${m.title} · ${w.name}`, 100), max: 100 },
        { label: 'Description', text: fit(`${m.text}${w.web ? ` Find it at ${w.web}.` : ''} ${tags(3)}`, 500), max: 500 },
      ];
    case 'stories':
      return [{ label: 'Sticker text', text: fit(offset < 0 ? (offset === -1 ? 'Tomorrow' : `${-offset} days to go`) : m.poll ? m.title : bare(m.title), 40), max: 40 }];
    case 'reels':
      return [
        { label: 'On-screen text', text: fit(offset < 0 ? `Coming ${dayName(launchDay)}` : bare(m.title), 40), max: 40 },
        { label: 'Caption', text: `${m.text}\n\n${tags(4)}`, max: 2200 },
      ];
    case 'email':
      return [
        { label: 'Subject line', text: fit(offset < 0 ? `Something new arrives ${dayName(launchDay)}` : offset === 0 ? `${w.name} is here` : m.title, 50), max: 50 },
        { label: 'Preheader', text: fit(offset < 0 ? `Be the first to know on ${longDate(launchDay)}.` : offset === 0 ? w.story || m.text : m.text, 90), max: 90 },
      ];
    case 'youtube':
      return [
        { label: 'Video title', text: fit(`${w.name}: ${w.claim}`, 100), max: 100 },
        { label: 'Description', text: `${w.blurb || w.story}${w.web ? `\n\nhttps://${w.web}` : ''}\n\n${tags(3)}`, max: 5000 },
      ];
    default:
      // Profiles, website, ads and team: the words written for the artwork itself.
      return art ? captionFor(project, art) : [];
  }
}

const NOTES: Partial<Record<Channel, (o: number, w: Words, launchDay: string, hasFilm: boolean) => string>> = {
  website: () => 'Put the site live first, then check the link preview by pasting the address into a message.',
  profiles: () => 'Swap in the new covers and banners and update each bio, before the first post goes out.',
  team: () => 'Everyone switches to the new video-call background.',
  ads: () => 'Start the display ads; let them run for two weeks.',
  instagram: (o) => (o === 0 ? 'Pin this post to the top of the profile.' : o < 0 ? 'Hold back the full product: crop in close, or post the logo on its own.' : ''),
  stories: (o, w, d) => (o < 0 ? `Add a countdown sticker set to ${longDate(d)}, so followers can be reminded.` : w.web ? `Add a link sticker to ${w.web}.` : ''),
  reels: () => 'Post the motion version of the story artwork: the same video on Instagram Reels and TikTok.',
  youtube: (_o, _w, _d, film) => (film ? 'Upload the brand film (Film) with this thumbnail.' : 'Upload a brand film with this thumbnail: cut one in Film.'),
  email: (o) => (o < 0 ? 'Send to the list: a teaser, no product yet.' : 'Send to the list, with the header artwork on top.'),
};

// ── The plan ────────────────────────────────────────────────────────────────────────────────────

/** Every slot of the plan, in date and time order. */
export function launchPlan(project: Project, today?: Date): Slot[] {
  const st = launchSettings(project, today);
  const l = project.launch ?? {};
  const w = wordsOf(project);
  const posts = socialPosts(project);
  const byFormat = new Map<string, Product[]>();
  for (const p of posts) { const f = formatId(p); byFormat.set(f, [...(byFormat.get(f) ?? []), p]); }
  const channels = launchChannels(project).filter((c) => !st.off.has(c.id));
  const end = 7 * (st.weeks - 1) - 1;
  const used = new Map<string, number>();
  const hasFilm = !!project.reel?.clips?.length;

  // When each channel posts: [offset, phase].
  const when: { ch: ChannelInfo; offset: number; phase: Phase }[] = [];
  for (const ch of channels) {
    const days = new Set<number>([0]);
    for (let o of TEASE[ch.id] ?? []) {
      // LinkedIn and email go out on weekdays: a weekend teaser moves to the Friday before.
      if (ch.id === 'linkedin' || ch.id === 'email') while (weekday(addDays(st.day, o)) > 4 && o > -7) o--;
      days.add(o);
    }
    if (ch.id === 'email') for (let o = 7; o <= end; o += EMAIL_EVERY) days.add(o);
    const rhythm = RHYTHM[ch.id];
    if (rhythm) for (let o = 1; o <= end; o++) if (rhythm.includes(weekday(addDays(st.day, o)))) days.add(o);
    for (const o of [...days].sort((a, b) => a - b)) {
      if (o > end) continue;
      when.push({ ch, offset: o, phase: phaseAt(o) });
    }
  }

  const count = new Map<string, number>();
  const slots: Slot[] = [];
  for (const { ch, offset, phase } of when) {
    // Each run of a phase on a channel walks through its messages; a later run picks up where the last left off.
    const runKey = `${ch.id}|${phase}`;
    const n = count.get(runKey) ?? 0;
    count.set(runKey, n + 1);
    const date = addDays(st.day, offset);
    const id = `${offset}:${ch.id}`;
    const m: Message = ch.task || ch.id === 'youtube'
      ? { title: ch.id === 'youtube' ? 'Brand film' : TASK_TITLE[ch.id] ?? ch.label, text: '' }
      : message(w, phase, n, offset, st.day);

    // Artwork: picked by hand, else the post for the product it talks about, else the next in turn.
    // Instagram alternates its portrait and square posts; the rest use their best format.
    const pool = ch.id === 'instagram'
      ? ch.formats.flatMap((f) => byFormat.get(f) ?? [])
      : byFormat.get(ch.formats.find((f) => byFormat.has(f)) ?? '') ?? [];
    let art: Product | null = null;
    const picked = l.art?.[id] ? posts.find((p) => p.id === l.art![id]) : undefined;
    if (picked) art = picked;
    else if (pool.length) {
      const target = m.variant != null && w.variants.length ? m.variant : null;
      const match = target == null ? [] : pool.filter((p) => variantIndex(p) % w.variants.length === target);
      const list = match.length ? match : pool;
      const turn = used.get(`${ch.id}|${list.map((p) => p.id).join(',')}`) ?? 0;
      used.set(`${ch.id}|${list.map((p) => p.id).join(',')}`, turn + 1);
      art = list[turn % list.length];
    }
    // Launch-day tasks carry every format they use: all the covers, the hero and link preview, each ad size.
    const multi = ch.id === 'profiles' || ch.id === 'website' || ch.id === 'ads';
    const extra = multi ? ch.formats.flatMap((f) => byFormat.get(f) ?? []).filter((p) => p !== art).map((p) => p.id) : [];
    const own = (p: Product) => captionFor(project, p).map((c) => ({ ...c, label: `${socialFormat(optionsOf(p)).label.replace(/ ·.*$/, '')}: ${c.label.toLowerCase()}` }));
    const parts = ch.id === 'profiles' || ch.id === 'website'
      ? ([art, ...extra.map((x) => posts.find((p) => p.id === x))].filter(Boolean) as Product[]).flatMap(own)
      : shape(project, w, ch.id, m, offset, st.day, art);
    slots.push({
      id, offset, date, time: ch.time, channel: ch.id, phase, title: m.title, productId: art?.id ?? null, extra,
      video: ch.id === 'reels',
      parts: parts.map((p, i) => {
        const key = `${id}#${i}`;
        const own = l.words?.[key];
        return { ...p, text: own ?? p.text, edited: own != null, key };
      }),
      note: NOTES[ch.id]?.(offset, w, st.day, hasFilm) ?? '',
    });
  }
  const order = new Map(CHANNELS.map((c, i) => [c.id, i]));
  return slots.sort((a, b) => a.offset - b.offset || a.time.localeCompare(b.time) || order.get(a.channel)! - order.get(b.channel)!);
}

const TASK_TITLE: Partial<Record<Channel, string>> = {
  website: 'Website goes live', profiles: 'New covers and bios', team: 'Video-call backgrounds', ads: 'Display ads start',
};

export const channelLabel = (c: Channel) => CHANNELS.find((x) => x.id === c)?.label ?? c;
export const phaseLabel = (p: Phase) => PHASES.find((x) => x.id === p)?.label ?? p;

/** The plan's first and last day (the teaser week starts a week before launch). */
export function planRange(project: Project, today?: Date): { first: string; last: string; day: string; weeks: number } {
  const st = launchSettings(project, today);
  return { first: addDays(st.day, -7), last: addDays(st.day, 7 * (st.weeks - 1) - 1), day: st.day, weeks: st.weeks };
}

// ── Files ───────────────────────────────────────────────────────────────────────────────────────

const slug = (s: string) => (s || 'brand').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'brand';

/** The image file a slot's artwork is saved as in the launch kit. */
export function artFileName(project: Project, product: Product, ext: string): string {
  return `${slug(project.brand.name)}-${slug(product.name)}.${ext}`;
}

/** Every artwork the plan uses, once, in order of first use, with whether it is posted as a video. */
export function planArtwork(project: Project, slots: Slot[]): { product: Product; video: boolean; still: boolean }[] {
  const out = new Map<string, { product: Product; video: boolean; still: boolean }>();
  for (const s of slots) {
    for (const id of [s.productId, ...s.extra]) {
      const p = id ? project.products.find((x) => x.id === id) : undefined;
      if (!p) continue;
      const e = out.get(p.id) ?? { product: p, video: false, still: false };
      if (s.video && id === s.productId) e.video = true; else e.still = true;
      out.set(p.id, e);
    }
  }
  return [...out.values()];
}

/** How the exports name a slot's artwork: the launch kit's names unless a package names them its own way. */
export type ArtNamer = (product: Product, video: boolean) => string;

const words = (s: Slot) => s.parts.map((p) => (s.parts.length > 1 ? `${p.label}: ${p.text}` : p.text)).join('\n\n');
const artOf = (project: Project, s: Slot, videoExt: string, name?: ArtNamer) => {
  const files = [s.productId, ...s.extra].map((id) => project.products.find((p) => p.id === id)).filter(Boolean) as Product[];
  return files.map((p, i) => {
    const video = s.video && i === 0;
    return name ? name(p, video) : artFileName(project, p, video ? videoExt : 'png');
  }).join(', ');
};

/** A spreadsheet of the plan (UTF-8 with a byte-order mark, so Excel reads the accents). */
export function planCsv(project: Project, slots: Slot[], videoExt = 'mp4', name?: ArtNamer): string {
  const q = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [['Date', 'Time', 'Day', 'Channel', 'Phase', 'What', 'Artwork', 'Words', 'How']];
  for (const s of slots) rows.push([s.date, s.time, dayName(s.date), channelLabel(s.channel), phaseLabel(s.phase), s.title, artOf(project, s, videoExt, name), words(s), s.note]);
  return `\uFEFF${rows.map((r) => r.map(q).join(',')).join('\r\n')}\r\n`;
}

/** The plan as a calendar: one event per slot, at local time wherever the calendar is. */
export function planIcs(project: Project, slots: Slot[], videoExt = 'mp4', namer?: ArtNamer): string {
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // Lines fold at 75 octets (RFC 5545), never inside a UTF-8 sequence.
  const fold = (line: string) => {
    const enc = new TextEncoder();
    const out: string[] = [];
    let cur = '';
    for (const ch of line) {
      if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
    }
    out.push(cur);
    return out.join('\r\n ');
  };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const name = project.brand.name.trim() || 'Brand';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Branding Studio//Launch plan//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(`${name} launch`)}`];
  for (const s of slots) {
    const [h, m] = s.time.split(':').map(Number);
    const start = `${s.date.replace(/-/g, '')}T${pad(h)}${pad(m)}00`;
    const endM = h * 60 + m + 15;
    const end = `${s.date.replace(/-/g, '')}T${pad(Math.floor(endM / 60))}${pad(endM % 60)}00`;
    const art = artOf(project, s, videoExt, namer);
    const desc = [s.note, art && `Artwork: ${art}`, words(s)].filter(Boolean).join('\n\n');
    lines.push('BEGIN:VEVENT', `UID:${s.id.replace(':', '_')}-${slug(name)}-${s.date}@branding-studio`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
      `SUMMARY:${esc(`${channelLabel(s.channel)} · ${s.title}`)}`, `DESCRIPTION:${esc(desc)}`, `CATEGORIES:${esc(phaseLabel(s.phase))}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** The plan as a run sheet, day by day. */
export function planText(project: Project, slots: Slot[], videoExt = 'mp4', namer?: ArtNamer): string {
  const name = project.brand.name.trim() || 'Brand';
  const st = launchSettings(project);
  const out = [`${name} · launch plan`, `Launch day: ${longDate(st.day)}. ${st.weeks} weeks, the teaser week included.`, '',
    'Times are local. Words are written from the brand copy, mission and values; edit freely. Limits are the platforms’ own.', ''];
  let day = '';
  for (const s of slots) {
    if (s.date !== day) {
      day = s.date;
      out.push('', '═'.repeat(60), `${longDate(s.date)}${s.offset === 0 ? ' · LAUNCH DAY' : ''} · ${phaseLabel(s.phase)}`, '═'.repeat(60));
    }
    out.push('', `${s.time}  ${channelLabel(s.channel)} · ${s.title}`);
    const art = artOf(project, s, videoExt, namer);
    if (art) out.push(`Artwork: ${art}`);
    if (s.note) out.push(`How: ${s.note}`);
    for (const p of s.parts) out.push(`${p.label}${p.max ? ` (${Array.from(p.text).length}/${p.max})` : ''}:`, p.text);
  }
  return `${out.join('\n')}\n`;
}
