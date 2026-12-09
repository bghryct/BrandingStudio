/**
 * Name check: the first screening a naming studio runs on a shortlisted name, before it goes to a
 * trademark lawyer.
 *
 *  • Domains, looked up live in the registries' public RDAP services (200: registered, 404: not
 *    registered), for the name as a domain and a few variants a brand often settles for. Endings
 *    without a public lookup are listed to check by hand.
 *  • Trademarks: the Nice classes to search for the brand's category, and the offices' searches.
 *  • Social handles, to open and see who has them.
 *  • Screening that needs no network: how close the name is to a competitor on the strategy map,
 *    and what makes it harder as a domain, a handle or a mark.
 *
 * Ideas, not clearances: a free-looking domain can be reserved or premium, and a clean search is
 * where a trademark lawyer starts, not where they finish.
 */
import { isArchetype } from './research';

/** Registry RDAP endpoints (no bootstrap round trip; every one answers browsers). */
const RDAP: Record<string, string> = {
  com: 'https://rdap.verisign.com/com/v1/domain/',
  net: 'https://rdap.verisign.com/net/v1/domain/',
  org: 'https://rdap.publicinterestregistry.org/rdap/domain/',
  shop: 'https://rdap.gmoregistry.net/rdap/domain/',
  store: 'https://rdap.radix.host/rdap/domain/',
  app: 'https://pubapi.registry.google/rdap/domain/',
  'co.uk': 'https://rdap.nominet.uk/uk/domain/',
  fr: 'https://rdap.nic.fr/domain/',
  nl: 'https://rdap.sidn.nl/domain/',
  ca: 'https://rdap.ca.fury.ca/rdap/domain/',
  'com.au': 'https://rdap.cctld.au/rdap/domain/',
};

/** Checked for every name. */
export const GENERIC_TLDS = ['com', 'net', 'org', 'shop', 'store', 'app'];
/** Checked when the user picks the market. */
export const COUNTRY_TLDS: { tld: string; label: string }[] = [
  { tld: 'co.uk', label: 'UK' }, { tld: 'fr', label: 'France' }, { tld: 'nl', label: 'Netherlands' }, { tld: 'ca', label: 'Canada' }, { tld: 'com.au', label: 'Australia' },
];
/** No public lookup: the registry's own search. */
export const BY_HAND: { tld: string; url: string }[] = [
  { tld: 'io', url: 'https://nic.io' }, { tld: 'co', url: 'https://www.go.co' }, { tld: 'de', url: 'https://www.denic.de/en/' },
  { tld: 'es', url: 'https://www.dominios.es' }, { tld: 'it', url: 'https://www.nic.it/en' }, { tld: 'eu', url: 'https://eurid.eu/en/' },
];

export type DomainStatus = 'taken' | 'free' | 'unknown';

const cache = new Map<string, { status: DomainStatus; at: number }>();
const FRESH = 10 * 60_000;

/** Whether a domain is registered, from its registry. */
export async function checkDomain(domain: string, signal?: AbortSignal): Promise<DomainStatus> {
  const d = domain.toLowerCase();
  const hit = cache.get(d);
  if (hit && Date.now() - hit.at < FRESH) return hit.status;
  const tld = Object.keys(RDAP).sort((a, b) => b.length - a.length).find((t) => d.endsWith(`.${t}`));
  if (!tld) return 'unknown';
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 9000);
  const stop = () => timeout.abort();
  signal?.addEventListener('abort', stop);
  let status: DomainStatus = 'unknown';
  try {
    const r = await fetch(RDAP[tld] + encodeURIComponent(d), { signal: timeout.signal, headers: { accept: 'application/rdap+json' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
    status = r.status === 200 ? 'taken' : r.status === 404 ? 'free' : 'unknown';
  } catch {
    status = 'unknown';
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
  if (status !== 'unknown') cache.set(d, { status, at: Date.now() });
  return status;
}

/** Look these up afresh next time. */
export function forgetDomains(domains: string[]) { for (const d of domains) cache.delete(d.toLowerCase()); }

/** Run checks a few at a time, reporting each as it lands. */
export async function checkDomains(domains: string[], onResult: (domain: string, s: DomainStatus) => void, signal?: AbortSignal): Promise<void> {
  const queue = [...new Set(domains.map((d) => d.toLowerCase()))];
  const worker = async () => {
    for (let d = queue.shift(); d; d = queue.shift()) {
      if (signal?.aborted) return;
      onResult(d, await checkDomain(d, signal));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/* -------------------------------------------------------------------------- */
/* The name as a domain and a handle                                           */
/* -------------------------------------------------------------------------- */

const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The name as a domain label: letters and digits, "&" as "and" ("Citrus & Co." → "citrusandco"). */
export function domainKey(name: string): string {
  return ascii(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '');
}

const SUFFIX: Record<string, string> = { drinks: 'drinks', coffee: 'coffee', fragrance: 'parfums', beauty: 'skin', beer: 'brewing', fashion: 'studio' };

/** The domains a brand often settles for when the plain one is gone. */
export function domainVariants(name: string, category: string): string[] {
  const key = domainKey(name);
  if (!key) return [];
  const noAnd = ascii(name).toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '');
  const bare = key.replace(/^the(?=[a-z]{3})/, '');
  const suffix = SUFFIX[category] ?? 'brand';
  return [...new Set([noAnd, bare, `get${key}`, key.endsWith(suffix) ? `${key}hq` : `${key}${suffix}`])].filter((k) => k && k !== key);
}

/** A handle for the social platforms (letters, digits, underscores and full stops). */
export function handleOf(name: string): string {
  return ascii(name).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9._]+/g, '').replace(/^\.+|\.+$/g, '').slice(0, 30);
}

export const handleLinks = (h: string) => [
  { label: 'Instagram', url: `https://www.instagram.com/${h}/` },
  { label: 'TikTok', url: `https://www.tiktok.com/@${h}` },
  { label: 'X', url: `https://x.com/${h}` },
  { label: 'YouTube', url: `https://www.youtube.com/@${h}` },
  { label: 'LinkedIn', url: `https://www.linkedin.com/company/${h}` },
];

/* -------------------------------------------------------------------------- */
/* Trademarks                                                                  */
/* -------------------------------------------------------------------------- */

export interface NiceClass { n: number; what: string }

/** The Nice classes a brand in each category registers in. */
const CLASSES: Record<string, NiceClass[]> = {
  drinks: [{ n: 32, what: 'Soft drinks, mineral waters, juices' }],
  coffee: [{ n: 30, what: 'Coffee, tea, cocoa, baked goods' }, { n: 43, what: 'Cafés and restaurants' }],
  fragrance: [{ n: 3, what: 'Perfumes, cosmetics, toiletries' }],
  beauty: [{ n: 3, what: 'Cosmetics, skincare, soaps' }, { n: 44, what: 'Beauty treatments' }],
  beer: [{ n: 32, what: 'Beer' }, { n: 33, what: 'Wines and spirits' }],
  fashion: [{ n: 25, what: 'Clothing, footwear, headwear' }, { n: 18, what: 'Bags and leather goods' }],
};
const RETAIL: NiceClass = { n: 35, what: 'Retail and online shops' };

export function trademarkClasses(category: string): NiceClass[] {
  return [...(CLASSES[category] ?? CLASSES.drinks), RETAIL];
}

/** The offices' searches. `copy`: the search can't be linked to, so the name is copied to paste. */
export function trademarkSearches(name: string): { label: string; where: string; url: string; copy: boolean }[] {
  return [
    { label: 'EUIPO', where: 'European Union', url: `https://euipo.europa.eu/eSearch/#basic/1+1+1+1/100+100+100+100/${encodeURIComponent(name)}`, copy: false },
    { label: 'USPTO', where: 'United States', url: 'https://tmsearch.uspto.gov/search/search-results', copy: true },
    { label: 'UK IPO', where: 'United Kingdom', url: 'https://www.gov.uk/search-for-trademark', copy: true },
    { label: 'WIPO', where: 'Worldwide (70+ offices)', url: 'https://branddb.wipo.int/en/quicksearch', copy: true },
  ];
}

/* -------------------------------------------------------------------------- */
/* Screening                                                                   */
/* -------------------------------------------------------------------------- */

/** Edit distance (insertions, deletions, substitutions). */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return row[b.length];
}

/** The distinctive part of a name: no "the", "&", "co", "and" or punctuation. */
const core = (n: string) => ascii(n).toLowerCase().replace(/&|\band\b|\bthe\b|\bco\b\.?|\b(inc|ltd|llc|gmbh)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, '');

export interface Screening { level: 'warn' | 'note' | 'ok'; text: string }

/** What a studio would raise about the name before it goes further. */
export function screenName(name: string, competitors: string[]): Screening[] {
  const out: Screening[] = [];
  const c = core(name);
  const key = domainKey(name);
  if (!c) return [{ level: 'warn', text: 'Give the name some letters to check.' }];
  const real = competitors.filter((r) => r.trim() && !isArchetype(r));
  let near = 0;
  for (const rival of real) {
    const r = core(rival);
    if (!r) continue;
    const sim = 1 - distance(c, r) / Math.max(c.length, r.length);
    // One inside the other: anywhere from four letters, or opening or closing it from three ("Pop", "Popsicle").
    const [short, long] = c.length <= r.length ? [c, r] : [r, c];
    const shared = short.length >= 4 ? long.includes(short) : short.length === 3 && (long.startsWith(short) || long.endsWith(short));
    if (sim >= 0.7 || shared) { near++; out.push({ level: 'warn', text: `Close to ${rival.trim()}: shoppers could confuse them, and an examiner could too.` }); }
    else if (c.slice(0, 4) === r.slice(0, 4) && c.length >= 4) { near++; out.push({ level: 'note', text: `Starts like ${rival.trim()}: fine on paper, but they sit on the same shelf.` }); }
  }
  if (key.length > 15) out.push({ level: 'note', text: `${key.length} characters as a domain and handle: X allows 15, and long addresses get mistyped.` });
  if (key !== ascii(name).toLowerCase().replace(/\s+/g, '')) out.push({ level: 'note', text: `Online it becomes “${key}”: say it out loud and check people would type it that way.` });
  if (/\d/.test(name)) out.push({ level: 'note', text: 'Numbers in a name get spelt out as often as typed: register both.' });
  if (/[ckq]{2}|ph|ae|oe|y[^aeiou]/i.test(c) && c.length > 5) out.push({ level: 'note', text: 'Spelling that can be heard two ways: check people can write it after hearing it once.' });
  if (!real.length) out.unshift({ level: 'note', text: 'Put real competitor names on the strategy map to check the name against them.' });
  else if (!near) out.unshift({ level: 'ok', text: `Not close to ${real.length === 1 ? real[0].trim() : `any of the ${real.length} competitors on the strategy map`}.` });
  return out;
}
