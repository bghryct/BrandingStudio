/**
 * Digital formats: social posts, stories, covers and banners, link previews, email headers,
 * website heroes and display ads. One template ("social") with the format as an option, so a
 * post is a product like any other: designed in the editor, auto-designed from the brand kit,
 * shown in 3D on a phone, tablet, laptop or monitor, and exported at its exact pixel size.
 *
 * Sizes are in pixels, and 1 px = 1 pt here: a 1080 × 1080 post is a 1080 × 1080 pt surface,
 * exported at 72 dpi for its native pixel size (or at 2× for retina).
 */
import type { Dieline, Opts, ProductTemplate } from './types';
import { str } from './types';
import { dim, panel, rectPoly, zone } from './geom';

export type SocialDevice = 'phone' | 'tablet' | 'laptop' | 'monitor';
export type SocialGroup = 'Instagram & TikTok' | 'Facebook' | 'X' | 'LinkedIn' | 'YouTube' | 'Pinterest' | 'Web & email' | 'Video calls' | 'Display ads';

export interface SocialFormat {
  id: string;
  label: string;
  group: SocialGroup;
  /** Pixels. */
  w: number;
  h: number;
  /** The device the 3D view shows it on when the device option is "auto". */
  device: SocialDevice;
  /** Areas the platform covers with its own interface (profile picture, buttons, captions). */
  safe?: { x: number; y: number; w: number; h: number; label: string }[];
}

export const SOCIAL_FORMATS: SocialFormat[] = [
  { id: 'ig-post', label: 'Instagram post · square', group: 'Instagram & TikTok', w: 1080, h: 1080, device: 'phone' },
  { id: 'ig-portrait', label: 'Instagram post · portrait 4:5', group: 'Instagram & TikTok', w: 1080, h: 1350, device: 'phone' },
  {
    id: 'story', label: 'Story · Reel · TikTok 9:16', group: 'Instagram & TikTok', w: 1080, h: 1920, device: 'phone',
    safe: [{ x: 0, y: 0, w: 1080, h: 250, label: 'Profile & progress bar' }, { x: 0, y: 1580, w: 1080, h: 340, label: 'Captions & buttons' }],
  },
  { id: 'fb-post', label: 'Facebook post', group: 'Facebook', w: 1200, h: 630, device: 'laptop' },
  {
    id: 'fb-cover', label: 'Facebook cover', group: 'Facebook', w: 1640, h: 624, device: 'laptop',
    safe: [{ x: 0, y: 0, w: 220, h: 624, label: 'Cropped on phones' }, { x: 1420, y: 0, w: 220, h: 624, label: 'Cropped on phones' }],
  },
  { id: 'x-post', label: 'X post 16:9', group: 'X', w: 1600, h: 900, device: 'phone' },
  { id: 'x-header', label: 'X header', group: 'X', w: 1500, h: 500, device: 'laptop', safe: [{ x: 0, y: 380, w: 520, h: 120, label: 'Profile picture' }] },
  { id: 'li-post', label: 'LinkedIn post', group: 'LinkedIn', w: 1200, h: 627, device: 'laptop' },
  { id: 'li-banner', label: 'LinkedIn banner', group: 'LinkedIn', w: 1584, h: 396, device: 'laptop', safe: [{ x: 0, y: 200, w: 560, h: 196, label: 'Profile picture' }] },
  { id: 'yt-thumb', label: 'YouTube thumbnail', group: 'YouTube', w: 1280, h: 720, device: 'laptop', safe: [{ x: 1100, y: 640, w: 180, h: 80, label: 'Duration' }] },
  {
    id: 'yt-banner', label: 'YouTube channel art', group: 'YouTube', w: 2560, h: 1440, device: 'monitor',
    // Every device shows the middle 1546 × 423 px; desktops the full-width band; TVs everything.
    safe: [
      { x: 0, y: 0, w: 2560, h: 508, label: 'Shown on TVs only' }, { x: 0, y: 932, w: 2560, h: 508, label: 'Shown on TVs only' },
      { x: 0, y: 508, w: 507, h: 424, label: 'Cropped on phones' }, { x: 2053, y: 508, w: 507, h: 424, label: 'Cropped on phones' },
    ],
  },
  { id: 'pin', label: 'Pinterest pin 2:3', group: 'Pinterest', w: 1000, h: 1500, device: 'phone' },
  { id: 'og', label: 'Link preview (Open Graph)', group: 'Web & email', w: 1200, h: 630, device: 'laptop' },
  { id: 'email', label: 'Email header', group: 'Web & email', w: 1200, h: 400, device: 'laptop' },
  { id: 'web-hero', label: 'Website hero', group: 'Web & email', w: 1920, h: 1080, device: 'monitor' },
  // The person sits in the middle: type stays out of it.
  { id: 'video-bg', label: 'Video call background', group: 'Video calls', w: 1920, h: 1080, device: 'laptop', safe: [{ x: 560, y: 250, w: 800, h: 830, label: 'You, on camera' }] },
  { id: 'ad-mrec', label: 'Display ad · 300 × 250', group: 'Display ads', w: 300, h: 250, device: 'laptop' },
  { id: 'ad-leader', label: 'Display ad · 728 × 90', group: 'Display ads', w: 728, h: 90, device: 'laptop' },
  { id: 'ad-sky', label: 'Display ad · 160 × 600', group: 'Display ads', w: 160, h: 600, device: 'laptop' },
  { id: 'ad-half', label: 'Display ad · 300 × 600', group: 'Display ads', w: 300, h: 600, device: 'laptop' },
];

/** The formats a "social media kit" adds in one go. */
export const SOCIAL_KIT = ['ig-post', 'ig-portrait', 'story', 'fb-cover', 'x-header', 'li-banner', 'yt-thumb', 'pin', 'og', 'email'];

export const socialFormat = (o: Opts): SocialFormat => SOCIAL_FORMATS.find((f) => f.id === str(o, 'format')) ?? SOCIAL_FORMATS[0];

/** The device a post is shown on in 3D. */
export function socialDevice(o: Opts): SocialDevice {
  const d = str(o, 'device', 'auto');
  return d === 'phone' || d === 'tablet' || d === 'laptop' || d === 'monitor' ? d : socialFormat(o).device;
}

function social(o: Opts): Dieline {
  const f = socialFormat(o);
  const { w, h } = f;
  const m = Math.round(Math.min(w, h) * 0.06);
  return {
    surfaces: [{
      id: 'post', label: f.label, w, h, bleed: 0, cut: [rectPoly(0, 0, w, h)], cutKind: 'none', folds: [],
      panels: [panel('post', f.label, 0, 0, w, h, 'face', m)],
      zones: (f.safe ?? []).map((s) => zone('nonprint', s.label, rectPoly(s.x, s.y, s.w, s.h))),
      dims: [dim(0, h, w, h, Math.max(16, h * 0.04), `${w} px`), dim(w, 0, w, h, Math.max(16, w * 0.025), `${h} px`)],
      substrate: '#ffffff', defaultGround: '#ffffff',
      notes: ['Digital format: exported at its exact pixel size (RGB). Shaded areas are covered by the platform’s own interface.'],
    }],
    specs: [{ label: 'Format', value: f.label }, { label: 'Size', value: `${w} × ${h} px` }, { label: 'Aspect', value: aspect(w, h) }],
  };
}

function aspect(w: number, h: number): string {
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(w, h);
  return `${w / d}:${h / d}`;
}

export const SOCIAL_TEMPLATE: ProductTemplate = {
  id: 'social',
  name: 'Social & digital',
  category: 'Social',
  description: 'Posts, stories, covers, banners, link previews, email headers, website heroes and display ads at each platform’s exact size.',
  options: [
    { key: 'format', label: 'Format', group: 'Size', kind: 'select', default: 'ig-post', choices: SOCIAL_FORMATS.map((f) => ({ value: f.id, label: `${f.label} · ${f.w} × ${f.h}` })) },
    { key: 'device', label: '3D device', group: 'Construction', kind: 'select', default: 'auto', choices: [{ value: 'auto', label: 'Automatic' }, { value: 'phone', label: 'Phone' }, { value: 'tablet', label: 'Tablet' }, { value: 'laptop', label: 'Laptop' }, { value: 'monitor', label: 'Monitor' }] },
    { key: 'deviceColor', label: 'Device finish', group: 'Material', kind: 'select', default: 'graphite', choices: [{ value: 'graphite', label: 'Graphite' }, { value: 'silver', label: 'Silver' }, { value: 'white', label: 'White' }, { value: 'gold', label: 'Gold' }] },
  ],
  dieline: social,
  animations: ['hero', 'float', 'turntable'],
};
