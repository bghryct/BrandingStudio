/**
 * What a device screen shows: the post as the platform would present it, drawn into a canvas the
 * screen glows with. A square or portrait post sits in a feed between simple, brand-neutral app
 * bars; a story fills a phone; banners, covers and heroes head a web page in a browser window;
 * display ads sit in an article's sidebar. The art keeps its aspect: it is fitted (letterboxed)
 * into its slot, never stretched or cropped.
 */
import { context2d, createCanvas } from '../texutil';

export type ScreenDevice = 'phone' | 'tablet' | 'laptop' | 'monitor';

export interface ScreenSpec {
  device: ScreenDevice;
  /** Logical size of the display (points / CSS px). */
  w: number;
  h: number;
  /** Canvas px per logical px. */
  scale: number;
  dark: boolean;
  /** Phones: the camera cut-out at the top of the display. */
  island: boolean;
}

export interface PostInfo { id: string; w: number; h: number }

/** The part of the art canvas that is the post itself (the canvas covers the bleed box). */
export interface ArtBox { x: number; y: number; w: number; h: number }

export type ScreenLayout = 'feed' | 'story' | 'header' | 'webfeed' | 'webstory' | 'ad' | 'call';

const HEADERS = ['web-hero', 'yt-banner', 'fb-cover', 'x-header', 'li-banner', 'email'];
const ADS = ['ad-mrec', 'ad-sky', 'ad-half', 'ad-leader'];

export function screenLayout(spec: ScreenSpec, post: PostInfo): ScreenLayout {
  const a = post.w / post.h;
  const handheld = spec.device === 'phone' || (spec.device === 'tablet' && spec.h > spec.w);
  if (handheld) return a < 0.62 ? 'story' : 'feed';
  if (post.id === 'video-bg') return 'call';
  if (ADS.includes(post.id)) return 'ad';
  if (HEADERS.includes(post.id) || a >= 2.2) return 'header';
  return a < 0.62 ? 'webstory' : 'webfeed';
}

interface Theme { bg: string; chrome: string; line: string; bar: string; bar2: string; ink: string; mute: string; page: string; field: string; tabs: string }

const LIGHT: Theme = { bg: '#ffffff', chrome: '#f7f7f8', line: '#e4e4e7', bar: '#ececef', bar2: '#d6d6db', ink: '#18181b', mute: '#9a9aa2', page: '#f2f2f5', field: '#eeeef1', tabs: '#e3e4e8' };
const DARK: Theme = { bg: '#000000', chrome: '#161618', line: '#27272a', bar: '#232326', bar2: '#36363a', ink: '#f4f4f5', mute: '#7c7c85', page: '#0e0e10', field: '#26262a', tabs: '#0b0b0c' };

type Ctx = CanvasRenderingContext2D;

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

function fillRR(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  rr(c, x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}

/** A line of "text": a rounded bar. */
const bar = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => fillRR(c, x, y, w, h, h / 2, color);

function dot(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

function ring(c: Ctx, x: number, y: number, r: number, color: string, lw: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.stroke();
}

/* Icons, drawn in a 24 × 24 box at (x, y) with the given stroke colour. */
type Icon = (c: Ctx) => void;
const ICONS: Record<string, Icon> = {
  heart: (c) => { c.moveTo(12, 20.5); c.bezierCurveTo(5, 15.5, 2.5, 12.5, 2.5, 8.6); c.bezierCurveTo(2.5, 5.6, 4.8, 3.5, 7.4, 3.5); c.bezierCurveTo(9.3, 3.5, 11, 4.6, 12, 6.3); c.bezierCurveTo(13, 4.6, 14.7, 3.5, 16.6, 3.5); c.bezierCurveTo(19.2, 3.5, 21.5, 5.6, 21.5, 8.6); c.bezierCurveTo(21.5, 12.5, 19, 15.5, 12, 20.5); c.closePath(); },
  comment: (c) => { c.moveTo(20.6, 16.4); c.arc(12, 12, 9.3, 0.5, Math.PI * 2 + 0.38); c.lineTo(21.5, 21.5); c.closePath(); },
  send: (c) => { c.moveTo(21.5, 3); c.lineTo(2.5, 10); c.lineTo(10, 13.5); c.lineTo(13.5, 21); c.closePath(); c.moveTo(10, 13.5); c.lineTo(21.5, 3); },
  save: (c) => { c.moveTo(5.5, 3); c.lineTo(18.5, 3); c.lineTo(18.5, 21); c.lineTo(12, 15); c.lineTo(5.5, 21); c.closePath(); },
  home: (c) => { c.moveTo(3, 10.5); c.lineTo(12, 3); c.lineTo(21, 10.5); c.lineTo(21, 21); c.lineTo(15, 21); c.lineTo(15, 14.5); c.lineTo(9, 14.5); c.lineTo(9, 21); c.lineTo(3, 21); c.closePath(); },
  search: (c) => { c.moveTo(17.5, 10.5); c.arc(10.5, 10.5, 7, 0, Math.PI * 2); c.moveTo(15.6, 15.6); c.lineTo(21, 21); },
  plus: (c) => { rrPath(c, 3, 3, 18, 18, 5); c.moveTo(12, 7.5); c.lineTo(12, 16.5); c.moveTo(7.5, 12); c.lineTo(16.5, 12); },
  reels: (c) => { rrPath(c, 3, 3, 18, 18, 5); c.moveTo(3, 8.5); c.lineTo(21, 8.5); c.moveTo(10, 15.5); c.lineTo(10, 11); c.lineTo(14.5, 13.2); c.closePath(); },
  user: (c) => { c.moveTo(16, 8); c.arc(12, 8, 4, 0, Math.PI * 2); c.moveTo(4, 21); c.bezierCurveTo(4, 16, 7.5, 13.5, 12, 13.5); c.bezierCurveTo(16.5, 13.5, 20, 16, 20, 21); },
  dots: (c) => { for (const x of [5, 12, 19]) { c.moveTo(x + 1.4, 12); c.arc(x, 12, 1.4, 0, Math.PI * 2); } },
  close: (c) => { c.moveTo(5, 5); c.lineTo(19, 19); c.moveTo(19, 5); c.lineTo(5, 19); },
  back: (c) => { c.moveTo(15, 4.5); c.lineTo(7.5, 12); c.lineTo(15, 19.5); },
  mic: (c) => { rrPath(c, 9, 3, 6, 11, 3); c.moveTo(5.5, 11); c.bezierCurveTo(5.5, 15, 8.5, 17.5, 12, 17.5); c.bezierCurveTo(15.5, 17.5, 18.5, 15, 18.5, 11); c.moveTo(12, 17.5); c.lineTo(12, 21); },
  cam: (c) => { rrPath(c, 2.5, 6.5, 13, 11, 2.5); c.moveTo(15.5, 10.5); c.lineTo(21.5, 7); c.lineTo(21.5, 17); c.lineTo(15.5, 13.5); },
  share: (c) => { rrPath(c, 2.5, 4, 19, 13, 2); c.moveTo(12, 14); c.lineTo(12, 7.5); c.moveTo(9, 10); c.lineTo(12, 7); c.lineTo(15, 10); c.moveTo(8, 20.5); c.lineTo(16, 20.5); },
  smile: (c) => { c.moveTo(21, 12); c.arc(12, 12, 9, 0, Math.PI * 2); c.moveTo(8, 14); c.bezierCurveTo(9.5, 16.5, 14.5, 16.5, 16, 14); c.moveTo(9, 9.5); c.lineTo(9, 10); c.moveTo(15, 9.5); c.lineTo(15, 10); },
  fwd: (c) => { c.moveTo(9, 4.5); c.lineTo(16.5, 12); c.lineTo(9, 19.5); },
  reload: (c) => { c.moveTo(19.5, 12); c.arc(12, 12, 7.5, 0, Math.PI * 1.6); c.moveTo(19.5, 6); c.lineTo(19.5, 12); c.lineTo(14, 12); },
  lock: (c) => { rrPath(c, 6, 10.5, 12, 10, 2); c.moveTo(8.5, 10.5); c.lineTo(8.5, 7.5); c.arc(12, 7.5, 3.5, Math.PI, 0); c.lineTo(15.5, 10.5); },
  bell: (c) => { c.moveTo(6, 17); c.lineTo(6, 11); c.bezierCurveTo(6, 7, 8.5, 4.5, 12, 4.5); c.bezierCurveTo(15.5, 4.5, 18, 7, 18, 11); c.lineTo(18, 17); c.lineTo(19.5, 18.5); c.lineTo(4.5, 18.5); c.closePath(); c.moveTo(10, 21); c.lineTo(14, 21); },
  menu: (c) => { for (const y of [6, 12, 18]) { c.moveTo(4, y); c.lineTo(20, y); } },
};

function rrPath(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function icon(c: Ctx, name: string, x: number, y: number, size: number, color: string, fill = false): void {
  c.save();
  c.translate(x, y);
  c.scale(size / 24, size / 24);
  c.beginPath();
  ICONS[name]?.(c);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (fill || name === 'dots') { c.fillStyle = color; c.fill(); }
  else { c.strokeStyle = color; c.lineWidth = 1.9; c.stroke(); }
  c.restore();
}

const FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';

/** Draw the post into a slot, fitted inside it with its aspect kept (letterboxed, centred). */
function drawArt(c: Ctx, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo, x: number, y: number, w: number, h: number, t: Theme, radius = 0): { x: number; y: number; w: number; h: number } {
  const a = post.w / post.h;
  let dw = w, dh = w / a;
  if (dh > h) { dh = h; dw = h * a; }
  const dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
  c.save();
  if (radius > 0) { rr(c, dx, dy, dw, dh, radius); c.clip(); }
  if (art && art.width > 1) {
    // The post is the trim box inside the art canvas (which covers the bleed).
    const b = box ?? { x: 0, y: 0, w: post.w, h: post.h };
    const sx = ((0 - b.x) / b.w) * art.width, sy = ((0 - b.y) / b.h) * art.height;
    const sw = (post.w / b.w) * art.width, sh = (post.h / b.h) * art.height;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(art, sx, sy, sw, sh, dx, dy, dw, dh);
  } else {
    c.fillStyle = t.bar;
    c.fillRect(dx, dy, dw, dh);
  }
  c.restore();
  return { x: dx, y: dy, w: dw, h: dh };
}

/* -------------------------------------------------------------------------- */
/* Phone and tablet chrome                                                     */
/* -------------------------------------------------------------------------- */

function statusBar(c: Ctx, s: ScreenSpec, ink: string): number {
  const phone = s.device === 'phone';
  const h = phone ? 54 : 24;
  const y = phone ? 33 : 17;
  c.fillStyle = ink;
  c.font = `600 ${phone ? 17 : 13}px ${FONT}`;
  c.textBaseline = 'alphabetic';
  c.textAlign = phone ? 'center' : 'left';
  // Clear of the display's rounded corners.
  c.fillText('9:41', phone ? 62 : 34, y);
  c.textAlign = 'left';
  // Signal, Wi-Fi, battery at the right.
  const k = phone ? 1 : 0.8;
  let x = s.w - (phone ? 30 : 34);
  // Battery.
  c.globalAlpha = 0.4;
  rr(c, x - 25 * k, y - 11 * k, 24 * k, 12 * k, 3.5 * k); c.strokeStyle = ink; c.lineWidth = 1; c.stroke();
  c.globalAlpha = 1;
  fillRR(c, x - 23 * k, y - 9 * k, 17 * k, 8 * k, 2 * k, ink);
  c.globalAlpha = 0.4;
  fillRR(c, x + 0.5 * k, y - 7 * k, 1.6 * k, 4 * k, 0.8 * k, ink);
  c.globalAlpha = 1;
  x -= 32 * k;
  // Wi-Fi: three arcs.
  c.strokeStyle = ink; c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.lineWidth = 2.1 * k;
    c.arc(x - 8 * k, y + 0.5 * k, (3 + i * 4) * k, -Math.PI * 0.75, -Math.PI * 0.25);
    c.stroke();
  }
  x -= 24 * k;
  // Signal: four bars.
  for (let i = 0; i < 4; i++) fillRR(c, x - 18 * k + i * 5 * k, y - (3 + i * 2.7) * k, 3.2 * k, (3 + i * 2.7) * k, 1 * k, ink);
  return h;
}

function homeIndicator(c: Ctx, s: ScreenSpec, color: string): void {
  if (s.device !== 'phone' && s.device !== 'tablet') return;
  const w = s.device === 'phone' ? 136 : 300;
  bar(c, (s.w - w) / 2, s.h - 8 - 5, w, 5, color);
}

function feed(c: Ctx, s: ScreenSpec, t: Theme, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  c.fillStyle = t.bg;
  c.fillRect(0, 0, s.w, s.h);
  const top = statusBar(c, s, t.ink);
  // The feed column: the full width on a phone, a centred column on a tablet.
  const colW = Math.min(s.w, s.device === 'phone' ? s.w : 620);
  const cx = (s.w - colW) / 2;
  const pad = 14;
  // App header: a wordmark and two icons.
  let y = top;
  bar(c, cx + pad + 2, y + 15, 96, 15, t.ink);
  icon(c, 'heart', cx + colW - pad - 66, y + 10, 25, t.ink);
  icon(c, 'send', cx + colW - pad - 26, y + 10, 25, t.ink);
  y += 46;
  // Stories row when the post leaves room for it.
  const tabH = s.device === 'phone' ? 84 : 66;
  const bottom = s.h - tabH;
  const imgH = colW * (post.h / post.w);
  const need = 52 + imgH + 46;
  if (bottom - y - need > 120) {
    for (let i = 0; i < 6; i++) {
      const x = cx + pad + 34 + i * 80;
      if (x + 34 > cx + colW) break;
      ring(c, x, y + 40, 33, t.bar2, 2);
      dot(c, x, y + 40, 29, i === 0 ? t.bar2 : t.bar);
      bar(c, x - 22, y + 82, 44, 7, t.bar2);
    }
    y += 104;
    c.fillStyle = t.line; c.fillRect(cx, y, colW, 1);
  }
  // Post header: avatar and name.
  const roomForHeader = bottom - y - imgH - 46 >= 52;
  if (roomForHeader) {
    ring(c, cx + pad + 17, y + 26, 18, t.bar2, 1.5);
    dot(c, cx + pad + 17, y + 26, 15.5, t.bar2);
    bar(c, cx + pad + 44, y + 18, 92, 9, t.ink);
    bar(c, cx + pad + 44, y + 32, 62, 7, t.mute);
    icon(c, 'dots', cx + colW - pad - 24, y + 14, 24, t.ink);
    y += 52;
  }
  // The post, as wide as the column (contained if it is taller than the room left).
  const avail = Math.max(40, bottom - y - (roomForHeader ? 46 : 8));
  const img = drawArt(c, art, box, post, cx, y, colW, Math.min(avail, imgH), t);
  y = img.y + img.h;
  // Actions, likes and caption.
  if (bottom - y > 40) {
    icon(c, 'heart', cx + pad, y + 11, 25, t.ink);
    icon(c, 'comment', cx + pad + 38, y + 11, 25, t.ink);
    icon(c, 'send', cx + pad + 76, y + 11, 25, t.ink);
    icon(c, 'save', cx + colW - pad - 24, y + 11, 25, t.ink);
    y += 46;
  }
  const lines: [number, number, string][] = [[112, 9, t.ink], [colW - 2 * pad - 30, 8, t.bar2], [colW * 0.55, 8, t.bar2], [130, 7, t.mute], [70, 6, t.mute]];
  for (const [w, h, col] of lines) {
    if (y + 18 > bottom) break;
    bar(c, cx + pad, y + 4, w, h, col);
    y += 19;
  }
  // The next post's header peeking in.
  if (bottom - y > 70) {
    y += 14;
    dot(c, cx + pad + 17, y + 26, 16, t.bar2);
    bar(c, cx + pad + 44, y + 18, 80, 9, t.ink);
    bar(c, cx + pad + 44, y + 32, 50, 7, t.mute);
    c.fillStyle = t.bar;
    c.fillRect(cx, y + 54, colW, Math.max(0, bottom - y - 54));
  }
  // Tab bar.
  c.fillStyle = t.chrome;
  c.fillRect(0, bottom, s.w, tabH);
  c.fillStyle = t.line;
  c.fillRect(0, bottom, s.w, 1);
  const tabs = ['home', 'search', 'plus', 'reels', 'user'];
  const span = Math.min(s.w, 520);
  tabs.forEach((n, i) => icon(c, n, (s.w - span) / 2 + span * ((i + 0.5) / tabs.length) - 13, bottom + 11, 26, t.ink, false));
  homeIndicator(c, s, t.ink);
}

function story(c: Ctx, s: ScreenSpec, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const t = DARK;
  c.fillStyle = '#000000';
  c.fillRect(0, 0, s.w, s.h);
  const top = s.device === 'phone' ? 54 : 30;
  const replyH = s.device === 'phone' ? 96 : 90;
  const cardW = s.device === 'phone' ? s.w : Math.min(s.w, (s.h - top - replyH) * (9 / 16));
  const card = drawArt(c, art, box, post, (s.w - cardW) / 2, top, cardW, s.h - top - replyH, t, s.device === 'phone' ? 10 : 14);
  // The story's own overlays: a soft shade, progress, the account and close buttons.
  c.save();
  rr(c, card.x, card.y, card.w, card.h, 10);
  c.clip();
  const g = c.createLinearGradient(0, card.y, 0, card.y + 110);
  g.addColorStop(0, 'rgba(0,0,0,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(card.x, card.y, card.w, 110);
  const x0 = card.x + 8, x1 = card.x + card.w - 8, segW = (x1 - x0 - 4) / 2;
  bar(c, x0, card.y + 8, segW, 2.6, 'rgba(255,255,255,0.95)');
  bar(c, x0 + segW + 4, card.y + 8, segW, 2.6, 'rgba(255,255,255,0.38)');
  dot(c, card.x + 26, card.y + 34, 16, 'rgba(255,255,255,0.85)');
  dot(c, card.x + 26, card.y + 34, 14, '#8e8e93');
  bar(c, card.x + 50, card.y + 29, 84, 9, 'rgba(255,255,255,0.95)');
  bar(c, card.x + 142, card.y + 30, 22, 7, 'rgba(255,255,255,0.6)');
  icon(c, 'dots', card.x + card.w - 64, card.y + 22, 24, '#ffffff');
  icon(c, 'close', card.x + card.w - 34, card.y + 22, 24, '#ffffff');
  c.restore();
  // Reply bar under the story.
  const ry = Math.min(s.h - replyH + 16, card.y + card.h + 14);
  const rx = (s.w - Math.max(cardW, 320)) / 2 + 12;
  const rw = Math.max(cardW, 320) - 24 - 84;
  rr(c, rx, ry, rw, 44, 22);
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = 1.2;
  c.stroke();
  bar(c, rx + 18, ry + 18, 104, 8, 'rgba(255,255,255,0.55)');
  icon(c, 'heart', rx + rw + 14, ry + 9, 26, '#ffffff');
  icon(c, 'send', rx + rw + 50, ry + 9, 26, '#ffffff');
  homeIndicator(c, s, '#ffffff');
}

/* -------------------------------------------------------------------------- */
/* Desktop and tablet browser                                                  */
/* -------------------------------------------------------------------------- */

/** The desktop's menu bar and a browser window filling the screen; returns the page's top. */
function browser(c: Ctx, s: ScreenSpec, t: Theme): number {
  let y = 0;
  const desktop = s.device !== 'tablet';
  if (desktop) {
    // Menu bar.
    c.fillStyle = s.dark ? '#1d1d20' : '#ececee';
    c.fillRect(0, 0, s.w, 25);
    dot(c, 22, 12.5, 6, t.ink);
    bar(c, 40, 8.5, 54, 8, t.ink);
    for (let i = 0; i < 5; i++) bar(c, 108 + i * 58, 9, 38, 7, t.mute);
    c.fillStyle = t.ink;
    c.font = `500 12.5px ${FONT}`;
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    c.fillText('Tue 9:41', s.w - 16, 13);
    c.textAlign = 'left';
    for (let i = 0; i < 3; i++) dot(c, s.w - 92 - i * 26, 12.5, 5, t.mute);
    y = 25;
  } else {
    c.fillStyle = t.tabs;
    c.fillRect(0, 0, s.w, 24);
    statusBar(c, s, t.ink);
    y = 24;
  }
  // Tab strip.
  c.fillStyle = t.tabs;
  c.fillRect(0, y, s.w, 40);
  let x = 16;
  if (desktop) {
    for (const col of ['#ff5f57', '#febc2e', '#28c840']) { dot(c, x + 6, y + 20, 6.2, col); x += 20; }
    x += 16;
  }
  const tabW = 236;
  // Active tab (merges into the toolbar) and two background tabs.
  c.fillStyle = s.dark ? '#2a2a2e' : '#ffffff';
  rr(c, x, y + 7, tabW, 40, 9);
  c.fill();
  dot(c, x + 20, y + 23, 7, t.bar2);
  bar(c, x + 36, y + 19.5, 120, 8, t.ink);
  icon(c, 'close', x + tabW - 26, y + 16, 14, t.mute);
  for (let i = 1; i <= 2; i++) {
    const tx = x + i * (tabW + 6);
    dot(c, tx + 20, y + 23, 7, t.bar2);
    bar(c, tx + 36, y + 19.5, 100 - i * 14, 8, t.mute);
  }
  y += 40;
  // Toolbar with the address field.
  c.fillStyle = s.dark ? '#2a2a2e' : '#ffffff';
  c.fillRect(0, y, s.w, 44);
  icon(c, 'back', 14, y + 11, 22, t.ink);
  icon(c, 'fwd', 46, y + 11, 22, t.mute);
  icon(c, 'reload', 80, y + 11, 22, t.ink);
  const fx = 118, fw = s.w - fx - 110;
  fillRR(c, fx, y + 7, fw, 30, 15, t.field);
  icon(c, 'lock', fx + 12, y + 14, 16, t.mute);
  bar(c, fx + 36, y + 18.5, 170, 8, t.mute);
  dot(c, s.w - 72, y + 22, 11, t.bar2);
  icon(c, 'dots', s.w - 44, y + 10, 24, t.ink);
  y += 44;
  c.fillStyle = t.line;
  c.fillRect(0, y - 1, s.w, 1);
  return y;
}

/** A site's navigation bar. */
function siteNav(c: Ctx, s: ScreenSpec, t: Theme, y: number, margin: number): number {
  const h = 60;
  c.fillStyle = t.bg;
  c.fillRect(0, y, s.w, h);
  bar(c, margin, y + 22, 112, 16, t.ink);
  const links = [64, 78, 58, 70];
  let x = s.w - margin - 120 - links.reduce((a, b) => a + b + 30, 0);
  for (const w of links) { bar(c, x, y + 26, w, 8, t.mute); x += w + 30; }
  fillRR(c, s.w - margin - 112, y + 14, 112, 32, 16, t.ink);
  bar(c, s.w - margin - 86, y + 26, 60, 8, t.bg);
  c.fillStyle = t.line;
  c.fillRect(0, y + h - 1, s.w, 1);
  return y + h;
}

function textBlock(c: Ctx, t: Theme, x: number, y: number, w: number, lines: number, bottom: number): number {
  for (let i = 0; i < lines && y + 16 < bottom; i++) {
    bar(c, x, y, i === lines - 1 ? w * 0.6 : w * (0.92 + 0.08 * Math.sin(i * 2.1)), 8, t.bar2);
    y += 18;
  }
  return y;
}

function header(c: Ctx, s: ScreenSpec, t: Theme, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const top = browser(c, s, t);
  c.fillStyle = t.page;
  c.fillRect(0, top, s.w, s.h - top);
  const id = post.id;
  const hero = id === 'web-hero' || id === 'yt-banner';
  const email = id === 'email';
  const margin = Math.round(s.w * (hero ? 0.045 : 0.07));
  let y = siteNav(c, s, t, top, margin);
  // The column the banner spans: the full page for heroes, a centred column for covers and email.
  const colW = email ? Math.min(s.w * 0.56, 1100) : hero ? s.w : s.w - 2 * margin;
  const cx = (s.w - colW) / 2;
  if (!hero) y += email ? 28 : 20;
  if (email) {
    fillRR(c, cx - 1, y - 1, colW + 2, s.h - y + 20, 10, t.line);
    fillRR(c, cx, y, colW, s.h - y + 20, 10, t.bg);
  }
  const room = s.h - y - (hero ? 0 : email ? 150 : 120);
  const img = drawArt(c, art, box, post, cx, y, colW, room, t, hero || email ? 0 : 12);
  y = img.y + img.h;
  const bottom = s.h - 8;
  if (hero) {
    // Below the fold: a strip of three cards.
    y += 26;
    const cw = (s.w - 2 * margin - 2 * 28) / 3;
    for (let i = 0; i < 3; i++) fillRR(c, margin + i * (cw + 28), y, cw, Math.max(0, bottom - y + 30), 12, t.bar);
    return;
  }
  if (email) {
    y += 30;
    bar(c, cx + 40, y, colW * 0.5, 16, t.ink);
    textBlock(c, t, cx + 40, y + 36, colW - 80, 6, bottom);
    return;
  }
  // Profile row under a cover: avatar, name, handle and buttons.
  y += 22;
  dot(c, img.x + 52, y + 30, 34, t.bar2);
  bar(c, img.x + 104, y + 14, 190, 16, t.ink);
  bar(c, img.x + 104, y + 40, 120, 9, t.mute);
  fillRR(c, img.x + img.w - 150, y + 12, 150, 36, 18, t.ink);
  fillRR(c, img.x + img.w - 312, y + 12, 150, 36, 18, t.bar2);
  y += 90;
  const cw = (img.w - 2 * 24) / 3;
  for (let i = 0; i < 3; i++) {
    fillRR(c, img.x + i * (cw + 24), y, cw, Math.max(0, bottom - y + 30), 12, t.bg);
    textBlock(c, t, img.x + i * (cw + 24) + 20, y + 22, cw - 40, 8, bottom);
  }
}

function sidebarItems(c: Ctx, t: Theme, x: number, y: number, w: number, bottom: number): void {
  for (let i = 0; i < 9 && y + 34 < bottom; i++) {
    dot(c, x + 16, y + 16, 14, i === 0 ? t.bar2 : t.bar);
    bar(c, x + 42, y + 12, w * (0.45 + 0.25 * ((i * 37) % 7) / 7), 8, t.mute);
    y += 46;
  }
}

function webfeed(c: Ctx, s: ScreenSpec, t: Theme, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const top = browser(c, s, t);
  c.fillStyle = t.page;
  c.fillRect(0, top, s.w, s.h - top);
  // Site header.
  c.fillStyle = t.bg;
  c.fillRect(0, top, s.w, 56);
  dot(c, 34, top + 28, 18, t.ink);
  fillRR(c, 64, top + 12, 230, 32, 16, t.field);
  icon(c, 'search', 74, top + 18, 20, t.mute);
  for (let i = 0; i < 3; i++) dot(c, s.w - 40 - i * 48, top + 28, 18, t.field);
  c.fillStyle = t.line;
  c.fillRect(0, top + 55, s.w, 1);
  const y0 = top + 56 + 18, bottom = s.h;
  // The post card in a centred column; sidebars either side.
  const a = post.w / post.h;
  const headH = 62, footH = 52;
  const maxImgH = bottom - y0 - headH - footH - 10;
  let colW = Math.min(s.w * 0.48, 760);
  if (colW / a > maxImgH) colW = Math.max(maxImgH * a, 320);
  const cx = (s.w - colW) / 2;
  sidebarItems(c, t, 20, y0, Math.min(260, cx - 60), bottom);
  const rx = cx + colW + 32, rw = s.w - rx - 24;
  if (rw > 120) {
    bar(c, rx, y0 + 6, 110, 10, t.mute);
    for (let i = 0; i < 4; i++) {
      const yy = y0 + 32 + i * 88;
      if (yy + 70 > bottom) break;
      fillRR(c, rx, yy, 70, 70, 10, t.bar);
      bar(c, rx + 84, yy + 16, Math.min(rw - 100, 160), 9, t.ink);
      bar(c, rx + 84, yy + 36, Math.min(rw - 100, 110), 7, t.mute);
    }
  }
  const cardH = Math.min(bottom - y0 + 40, headH + colW / a + footH + 60);
  fillRR(c, cx, y0, colW, cardH, 12, t.bg);
  dot(c, cx + 34, y0 + 31, 20, t.bar2);
  bar(c, cx + 64, y0 + 20, 150, 10, t.ink);
  bar(c, cx + 64, y0 + 37, 90, 7, t.mute);
  icon(c, 'dots', cx + colW - 42, y0 + 19, 24, t.mute);
  const img = drawArt(c, art, box, post, cx, y0 + headH, colW, Math.min(maxImgH, colW / a), t);
  let y = img.y + img.h;
  c.fillStyle = t.line;
  c.fillRect(cx + 16, y + footH - 1, colW - 32, 1);
  const acts = ['heart', 'comment', 'send'];
  acts.forEach((n, i) => {
    const ax = cx + colW * ((i + 0.5) / acts.length) - 40;
    icon(c, n, ax, y + 14, 22, t.mute);
    bar(c, ax + 32, y + 22, 44, 7, t.mute);
  });
  y += footH + 14;
  textBlock(c, t, cx + 20, y, colW - 40, 3, bottom);
}

function webstory(c: Ctx, s: ScreenSpec, t: Theme, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const top = browser(c, s, t);
  c.fillStyle = '#121212';
  c.fillRect(0, top, s.w, s.h - top);
  const h = s.h - top - 48;
  const w = h * Math.min(post.w / post.h, 9 / 16);
  // The neighbouring stories, dimmed and smaller.
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 2; i++) {
      const sh = h * 0.52, sw = sh * 9 / 16;
      const x = s.w / 2 + side * (w / 2 + 40 + (i - 1) * (sw + 28)) - (side < 0 ? sw : 0);
      fillRR(c, x, top + 24 + (h - sh) / 2, sw, sh, 10, '#2a2a2d');
    }
  }
  const card = drawArt(c, art, box, post, (s.w - w) / 2, top + 24, w, h, DARK, 12);
  bar(c, card.x + 8, card.y + 8, card.w - 16, 2.6, 'rgba(255,255,255,0.9)');
  dot(c, card.x + 26, card.y + 34, 14, '#8e8e93');
  bar(c, card.x + 48, card.y + 30, 80, 8, 'rgba(255,255,255,0.95)');
}

function ad(c: Ctx, s: ScreenSpec, t: Theme, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const top = browser(c, s, t);
  c.fillStyle = t.bg;
  c.fillRect(0, top, s.w, s.h - top);
  const margin = Math.round(s.w * 0.08);
  let y = siteNav(c, s, t, top, margin) + 30;
  const bottom = s.h - 10;
  const label = (x: number, yy: number) => bar(c, x, yy, 86, 6, t.mute);
  if (post.id === 'ad-leader') {
    // Leaderboard above the article.
    label(s.w / 2 - 43, y);
    const img = drawArt(c, art, box, post, margin, y + 14, s.w - 2 * margin, 160, t);
    y = img.y + img.h + 36;
    const cw = s.w - 2 * margin;
    bar(c, margin, y, cw * 0.55, 22, t.ink);
    bar(c, margin, y + 36, cw * 0.35, 22, t.ink);
    y += 84;
    fillRR(c, margin, y, cw * 0.62, Math.max(0, bottom - y), 10, t.bar);
    textBlock(c, t, margin + cw * 0.62 + 32, y, cw * 0.38 - 32, 20, bottom);
    return;
  }
  // Article on the left, the ad in the sidebar (shown larger than life so it reads).
  const sideW = s.w * (post.id === 'ad-sky' ? 0.16 : 0.26);
  const ax = s.w - margin - sideW;
  const artW = ax - margin - 48;
  bar(c, margin, y, 90, 8, t.mute);
  bar(c, margin, y + 22, artW * 0.86, 24, t.ink);
  bar(c, margin, y + 56, artW * 0.6, 24, t.ink);
  dot(c, margin + 14, y + 112, 14, t.bar2);
  bar(c, margin + 36, y + 108, 120, 8, t.mute);
  let ty = y + 140;
  const imgH = Math.min(artW * 0.42, (bottom - ty) * 0.5);
  fillRR(c, margin, ty, artW, imgH, 10, t.bar);
  ty += imgH + 26;
  textBlock(c, t, margin, ty, artW, 30, bottom);
  label(ax, y);
  drawArt(c, art, box, post, ax, y + 16, sideW, bottom - y - 30, t);
}

/* -------------------------------------------------------------------------- */

/** Paint the screen: chrome and the post, at the spec's resolution. */
/* -------------------------------------------------------------------------- */
/* Video call                                                                  */
/* -------------------------------------------------------------------------- */

/** A person on camera, as a soft silhouette (head and shoulders) standing in front of the background. */
function silhouette(c: Ctx, cx: number, base: number, k: number): void {
  const g = c.createLinearGradient(0, base - k * 1.25, 0, base);
  g.addColorStop(0, '#4a4a50');
  g.addColorStop(1, '#2a2a2e');
  c.fillStyle = g;
  c.beginPath();
  // Shoulders and chest.
  c.moveTo(cx - k * 0.72, base);
  c.bezierCurveTo(cx - k * 0.7, base - k * 0.36, cx - k * 0.52, base - k * 0.5, cx - k * 0.2, base - k * 0.56);
  c.lineTo(cx - k * 0.13, base - k * 0.66);
  c.lineTo(cx + k * 0.13, base - k * 0.66);
  c.lineTo(cx + k * 0.2, base - k * 0.56);
  c.bezierCurveTo(cx + k * 0.52, base - k * 0.5, cx + k * 0.7, base - k * 0.36, cx + k * 0.72, base);
  c.closePath();
  c.fill();
  // Head.
  c.beginPath();
  c.ellipse(cx, base - k * 0.93, k * 0.22, k * 0.28, 0, 0, Math.PI * 2);
  c.fill();
}

/** A meeting window: the background behind you on the main tile, the others in a strip, the controls below. */
function call(c: Ctx, s: ScreenSpec, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): void {
  const ink = '#f4f4f5', mute = '#9a9aa2';
  c.fillStyle = '#111113';
  c.fillRect(0, 0, s.w, s.h);
  // Title bar: window buttons, the meeting's name and its clock.
  const top = 40;
  c.fillStyle = '#1b1b1e';
  c.fillRect(0, 0, s.w, top);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => dot(c, 20 + i * 20, top / 2, 6, col));
  c.fillStyle = ink;
  c.font = `600 13px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('Weekly sync', s.w / 2, top / 2);
  c.fillStyle = mute;
  c.font = `500 12px ${FONT}`;
  c.textAlign = 'right';
  c.fillText('24:16', s.w - 18, top / 2);
  c.textAlign = 'left';
  // Controls.
  const ctl = 76;
  const cy = s.h - ctl / 2;
  const names = ['mic', 'cam', 'share', 'smile'];
  const gap = 58;
  const x0 = s.w / 2 - ((names.length - 1) * gap) / 2 - 44;
  names.forEach((n, i) => { dot(c, x0 + i * gap, cy, 21, '#2c2c30'); icon(c, n, x0 + i * gap - 10, cy - 10, 20, ink); });
  fillRR(c, x0 + names.length * gap - 6, cy - 19, 76, 38, 19, '#e5484d');
  c.fillStyle = '#ffffff';
  c.font = `600 13px ${FONT}`;
  c.fillText('Leave', x0 + names.length * gap + 13, cy + 1);
  // The others, in a strip down the right.
  const pad = 14;
  const stripW = Math.round(s.w * 0.17);
  const areaH = s.h - top - ctl - pad;
  const sx = s.w - pad - stripW;
  const tiles = 3, th = Math.min((areaH - (tiles - 1) * 10) / tiles, stripW * 0.62);
  const people = [['#3b5bdb', 'MK'], ['#b5651d', 'JL'], ['#2f9e44', 'RS']] as const;
  people.forEach(([col, ini], i) => {
    const ty = top + pad + i * (th + 10);
    fillRR(c, sx, ty, stripW, th, 10, '#232327');
    dot(c, sx + stripW / 2, ty + th / 2, Math.min(th, stripW) * 0.22, col);
    c.fillStyle = '#ffffff';
    c.font = `600 ${Math.round(Math.min(th, stripW) * 0.15)}px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(ini, sx + stripW / 2, ty + th / 2 + 1);
    c.textAlign = 'left';
  });
  // You: the background on the main tile, you in front of it.
  const mx = pad, my = top + pad, mw = sx - 2 * pad + pad / 2, mh = areaH - pad;
  const img = drawArt(c, art, box, post, mx, my, mw, mh, DARK, 12);
  c.save();
  rr(c, img.x, img.y, img.w, img.h, 12);
  c.clip();
  silhouette(c, img.x + img.w / 2, img.y + img.h, img.h * 0.66);
  c.restore();
  const tag = 'You';
  c.font = `600 12.5px ${FONT}`;
  const tw = c.measureText(tag).width + 22;
  fillRR(c, img.x + 12, img.y + img.h - 38, tw, 26, 7, 'rgba(0,0,0,0.55)');
  c.fillStyle = '#ffffff';
  c.fillText(tag, img.x + 23, img.y + img.h - 24.5);
}

export function paintScreen(spec: ScreenSpec, art: HTMLCanvasElement | null, box: ArtBox | null, post: PostInfo): HTMLCanvasElement {
  const canvas = createCanvas(spec.w * spec.scale, spec.h * spec.scale);
  const c = context2d(canvas);
  c.scale(canvas.width / spec.w, canvas.height / spec.h);
  const t = spec.dark ? DARK : LIGHT;
  switch (screenLayout(spec, post)) {
    case 'feed': feed(c, spec, t, art, box, post); break;
    case 'story': story(c, spec, art, box, post); break;
    case 'header': header(c, spec, t, art, box, post); break;
    case 'webfeed': webfeed(c, spec, t, art, box, post); break;
    case 'webstory': webstory(c, spec, t, art, box, post); break;
    case 'ad': ad(c, spec, t, art, box, post); break;
    case 'call': call(c, spec, art, box, post); break;
  }
  // The phone's camera cut-out is part of the display's black.
  if (spec.island) fillRR(c, (spec.w - 124) / 2, 11, 124, 36, 18, '#000000');
  return canvas;
}
