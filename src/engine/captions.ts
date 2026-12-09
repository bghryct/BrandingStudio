/**
 * The words that go with a post: written from the brand's copy for the platform the format is
 * for. A feed post gets a caption with a hook, a line of story, a call to action and hashtags; a
 * cover or banner gets a profile bio; a YouTube thumbnail a title and description; a link preview
 * its page title and meta description; an email header a subject line and preheader; display ads
 * Google's headline and description sizes. Each part carries the platform's length limit.
 */
import { copyForVariant } from '../model/variants';
import type { Product, Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { optionsOf } from '../products';
import { socialFormat } from '../products/social';

export interface CaptionPart {
  label: string;
  text: string;
  /** The platform's limit, in characters. */
  max?: number;
}

const firstSentence = (t: string) => (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim();
const stop = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const webShown = (w: string) => w.replace(/^https?:\/\//i, '').replace(/\/$/, '');

/** Cut at a word boundary to fit (with an ellipsis when something was cut). */
export function fit(text: string, max: number): string {
  const t = text.trim();
  if (Array.from(t).length <= max) return t;
  const chars = Array.from(t).slice(0, max - 1).join('');
  const cut = chars.replace(/\s+\S*$/, '');
  return `${(cut.length > max * 0.5 ? cut : chars).replace(/[\s,;:·–—-]+$/, '')}…`;
}

/** A hashtag from any words, in CamelCase (letters of every script kept). */
function tag(s: string): string {
  const words = s.normalize('NFC').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  return `#${words.map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`;
}

/** Up to n hashtags: the brand, the product, what it is, the other products. */
export function hashtags(project: Project, variant: string, n: number): string {
  const kit = project.brand;
  const copy = brandCopy(kit);
  const raw = [kit.name, variant, copy.descriptor, ...copy.variants.filter((v) => v !== variant)];
  const out: string[] = [];
  for (const r of raw) {
    const t = tag(r);
    if (t.length > 1 && t.length <= 30 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= n) break;
  }
  return out.join(' ');
}

export const variantIndex = (p: Product) => {
  const v = p.options?.promoVariant;
  return typeof v === 'number' && Number.isFinite(v) ? Math.abs(Math.round(v)) : 0;
};

/** The words for one post, by platform. */
export function captionFor(project: Project, product: Product): CaptionPart[] {
  const kit = project.brand;
  const k = variantIndex(product);
  // The post's product: its own descriptor, if its name line gives one.
  const copy = copyForVariant(brandCopy(kit), k);
  const f = socialFormat(optionsOf(product));
  const name = kit.name.trim() || 'Our brand';
  const variant = copy.variants.length ? copy.variants[k % copy.variants.length] : name;
  const claim = copy.claim.trim() || kit.tagline.trim() || name;
  const story = firstSentence(copy.blurb);
  const web = copy.web ? webShown(copy.web) : '';
  const tagline = kit.tagline.trim();
  // A different opening for each variant of the layout, from the brand's own words only.
  const hooks = [stop(claim), `Meet ${variant}.`, tagline ? stop(tagline) : stop(`New from ${name}`), `${variant}: ${claim.replace(/[.!]$/, '')}.`];
  const hook = hooks[k % hooks.length];

  switch (f.id) {
    case 'ig-post':
    case 'ig-portrait':
      return [{ label: 'Caption', text: `${hook}\n\n${story}\n\nLink in bio.\n\n${hashtags(project, variant, 5)}`, max: 2200 }];
    case 'story':
      return [
        { label: 'Sticker text', text: fit(`${variant}: ${claim.replace(/[.!]$/, '')}`, 40), max: 40 },
        { label: 'Link sticker', text: web ? 'Shop now' : 'Learn more', max: 20 },
      ];
    case 'pin':
      return [
        { label: 'Pin title', text: fit(`${variant} · ${name}`, 100), max: 100 },
        { label: 'Description', text: fit(`${hook} ${story}${web ? ` Find it at ${web}.` : ''} ${hashtags(project, variant, 3)}`, 500), max: 500 },
      ];
    case 'fb-post':
      return [{ label: 'Post', text: `${hook} ${story}${web ? `\n\n${web}` : ''}`, max: 63206 }];
    case 'x-post': {
      const tail = `${web ? `\n${web}` : ''}\n${hashtags(project, variant, 2)}`;
      return [{ label: 'Post', text: `${fit(`${hook} ${story}`, 280 - Array.from(tail).length)}${tail}`, max: 280 }];
    }
    case 'li-post':
      return [{ label: 'Post', text: `${name} · ${copy.descriptor}\n\n${copy.blurb.trim()}\n\n${web ? `Learn more at ${web}\n\n` : ''}${hashtags(project, variant, 3)}`, max: 3000 }];
    case 'fb-cover':
    case 'x-header':
    case 'li-banner':
    case 'yt-banner': {
      const bio = `${stop(copy.descriptor)} ${stop(claim)}${web ? ` ${web}` : ''}`;
      const max = f.id === 'x-header' ? 160 : f.id === 'li-banner' ? 220 : f.id === 'yt-banner' ? 1000 : 101;
      return [{ label: f.id === 'li-banner' ? 'Headline / tagline' : f.id === 'yt-banner' ? 'Channel description' : f.id === 'fb-cover' ? 'Intro' : 'Bio', text: fit(f.id === 'yt-banner' ? `${bio}\n\n${copy.blurb.trim()}` : bio, max), max }];
    }
    case 'yt-thumb':
      return [
        { label: 'Video title', text: fit(`${variant}: ${claim.replace(/[.!]$/, '')} | ${name}`, 100), max: 100 },
        { label: 'Description', text: `${copy.blurb.trim()}${web ? `\n\nhttps://${web}` : ''}\n\n${hashtags(project, variant, 3)}`, max: 5000 },
      ];
    case 'og':
      return [
        { label: 'Page title', text: fit(`${name}${tagline ? ` · ${tagline}` : ` · ${copy.descriptor}`}`, 60), max: 60 },
        { label: 'Meta description', text: fit(`${stop(claim)} ${copy.blurb.trim()}`, 155), max: 155 },
      ];
    case 'email':
      return [
        { label: 'Subject line', text: fit(k % 2 ? `${variant} is here` : claim.replace(/[.!]$/, ''), 50), max: 50 },
        { label: 'Preheader', text: fit(story, 90), max: 90 },
      ];
    case 'video-bg': {
      const ct = copy.contact;
      const who = ct.name.trim() && ct.name !== 'Your Name' ? ct.name.trim() : '';
      return [{ label: 'Display name', text: fit([who, ct.title.trim() && who ? ct.title.trim() : '', name].filter(Boolean).join(' · '), 64), max: 64 }];
    }
    case 'web-hero':
      return [
        { label: 'Headline', text: fit(claim.replace(/[.]$/, ''), 60), max: 60 },
        { label: 'Subheading', text: fit(story, 140), max: 140 },
        { label: 'Button', text: 'Shop now', max: 20 },
      ];
    default:
      if (f.group === 'Display ads') {
        return [
          { label: 'Headline', text: fit(claim.replace(/[.!]$/, ''), 30), max: 30 },
          { label: 'Long headline', text: fit(`${variant}: ${claim.replace(/[.!]$/, '')}`, 90), max: 90 },
          { label: 'Description', text: fit(story, 90), max: 90 },
          { label: 'Business name', text: fit(name, 25), max: 25 },
        ];
      }
      return [{ label: 'Caption', text: `${hook} ${story}`, max: 2200 }];
  }
}

/** Every post's words as one text file (for the package). */
export function captionsText(project: Project, posts: Product[]): string {
  const name = project.brand.name || 'Brand';
  const out = [`${name} · words for the posts`, '', 'Written from the brand copy (Identity › Copy & voice); edit freely. Limits are the platforms’ own.', ''];
  for (const p of posts) {
    const f = socialFormat(optionsOf(p));
    out.push('—'.repeat(40), `${p.name} (${p.name === f.label || p.name.startsWith(`${f.label} `) ? '' : `${f.label}, `}${f.w} × ${f.h})`, '');
    for (const part of captionFor(project, p)) {
      out.push(`${part.label}${part.max ? ` (${Array.from(part.text).length}/${part.max})` : ''}:`, part.text, '');
    }
  }
  return out.join('\n');
}
