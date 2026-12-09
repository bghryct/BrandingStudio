/**
 * Motion: how the brand moves. A storyboard of the logo sting (the one the brand film opens with,
 * else Rise, as the kit's logo animation plays it), the principles every film and post follows (tempo, easing, transitions,
 * type on screen, the logo, sound), tuned to the brand's tone of voice, the four frames it is cut
 * in, and the brand film's timeline (or, before there is one, the shape a film should take).
 *
 * Drawn in vector from the logo artwork, so it prints as sharply as the rest of the book.
 */
import { SONIC_INSTRUMENTS, noteNames } from '../../engine/sonicLogo';
import type { MotionStyle } from '../../export/logoMotion';
import type { Reel, ReelClipKind } from '../../model/types';
import { getFamily } from '../../engine/fonts';
import { mix } from '../../lib/color';
import { rectPath } from '../primitives';
import { type Book, type Box, type Draft, CT, Page, col, contentBottom, contrast, header, styles, uploadedLogo } from './kit';

const STYLE_INFO: Record<MotionStyle, { label: string; hint: string; plain?: string; times: number[] }> = {
  rise: { label: 'Rise', hint: 'The mark lifts into place, then the name follows it up.', plain: 'The logo lifts into place out of the brand colour.', times: [0.2, 0.5, 0.9, 1.5, 2.6] },
  pop: { label: 'Pop', hint: 'The mark springs in past its size and settles; the name unrolls beside it.', plain: 'The logo springs in past its size and settles.', times: [0, 0.25, 0.5, 1.1, 2.2] },
  wipe: { label: 'Wipe', hint: 'A band of the accent colour sweeps across and leaves the logo behind.', times: [0, 0.35, 0.7, 1.2, 2.4] },
  focus: { label: 'Focus', hint: 'The logo comes out of a soft haze into sharp focus, slow and quiet.', times: [0, 0.6, 1.2, 2.0, 3.0] },
};

const FRAMES: { id: Reel['frame']; ratio: string; w: number; h: number; use: string }[] = [
  { id: 'story', ratio: '9:16', w: 1080, h: 1920, use: 'Stories, Reels, TikTok, Shorts' },
  { id: 'portrait', ratio: '4:5', w: 1080, h: 1350, use: 'Feed posts and ads' },
  { id: 'square', ratio: '1:1', w: 1080, h: 1080, use: 'Feeds, marketplaces' },
  { id: 'landscape', ratio: '16:9', w: 1920, h: 1080, use: 'YouTube, web, the pitch' },
];

const ENERGETIC = /bold|bright|playful|energ|fun|lively|loud|cheeky|vibrant|punchy|confident|daring/i;
const CALM = /calm|quiet|luxur|elegant|refined|minimal|serene|gentle|soft|timeless|considered|understated/i;

export type Tempo = 'quick' | 'steady' | 'slow';

export function tempoOf(tone: string[]): Tempo {
  const t = tone.join(' ');
  const quick = ENERGETIC.test(t), slow = CALM.test(t);
  return quick && !slow ? 'quick' : slow && !quick ? 'slow' : 'steady';
}

/** A palette colour's name for a role (its hex when it has none). */
function colourName(b: Book, role: string, hex: string): string {
  const sw = b.brand.palette.find((c) => c.role === role) ?? b.brand.palette.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return sw?.name?.trim() || hex.toUpperCase();
}

/** Draw into a clipped group. */
function clipped(pg: Page, box: Box, draw: (l: Page) => void) {
  const l = pg.layer();
  draw(l);
  pg.add({ t: 'group', clip: rectPath(box.x, box.y, box.w, box.h, 2.5), children: l.out });
}

const centred = (f: Box, w: number, h: number, dx = 0, dy = 0): Box => ({ x: f.x + (f.w - w) / 2 + dx, y: f.y + (f.h - h) / 2 + dy, w, h });

/** One storyboard frame of the logo sting (k = 0 … 4) on the brand colour. */
function stingFrame(pg: Page, f: Box, style: MotionStyle, k: number) {
  const b = pg.b;
  const ground = b.pal.primary;
  const ink = b.brandPage.ink, ink2 = b.brandPage.hi;
  const accent = contrast(b.pal.accent, ground) >= 1.4 ? b.pal.accent : b.pal.secondary;
  const markOk = !uploadedLogo(b) && b.brand.logo.mark !== 'none';
  const u = Math.min(f.w, f.h);
  const lock = centred(f, f.w * 0.74, u * 0.3, 0, -f.h * 0.02);
  const ms = u * 0.42;
  const mark = (s: number, dy = 0, opacity?: number) => (l: Page) => {
    if (markOk) l.logo('mark', centred(f, ms * s, ms * s, 0, dy), { color: ink, color2: ink2, opacity });
    else l.logo('lockup', centred(f, lock.w * s, lock.h * s, 0, dy), { color: ink, color2: ink2, opacity });
  };
  const lockup = (o: { dy?: number; s?: number; opacity?: number; reveal?: number; part?: 'mark' | 'name' } = {}) => (l: Page) => {
    const s = o.s ?? 1;
    const box = centred(f, lock.w * s, lock.h * s, 0, o.dy ?? 0);
    const part = markOk ? o.part : undefined;
    if ((o.reveal != null && o.reveal < 1) || part) {
      const inner = l.layer();
      const at = inner.logo('lockup', box, { color: ink, color2: ink2, opacity: o.opacity });
      // The mark is about as wide as the lockup is tall.
      const split = Math.min(at.x + at.h * 1.12, at.x + at.w * 0.6);
      const x0 = part === 'name' ? split : at.x - 2;
      const x1 = part === 'mark' ? split : at.x + at.w * (o.reveal ?? 1) + 2;
      l.add({ t: 'group', clip: rectPath(x0, f.y, Math.max(0, x1 - x0), f.h), children: inner.out });
    } else l.logo('lockup', box, { color: ink, color2: ink2, opacity: o.opacity });
  };
  const tagline = (l: Page) => {
    const t = b.brand.tagline?.trim();
    if (!t) return;
    l.text(t, f.x + f.w * 0.1, f.y + f.h * 0.64, f.w * 0.8, { font: b.font.body, size: Math.max(3.4, u * 0.065), color: ink, align: 'center', tracking: 40 }, { fit: true });
  };
  const band = (x0: number, x1: number) => (l: Page) => l.rect(f.x + f.w * x0, f.y, f.w * (x1 - x0), f.h, accent);

  pg.rect(f.x, f.y, f.w, f.h, ground, { r: 2.5 });
  clipped(pg, f, (l) => {
    const steps: Record<MotionStyle, ((l: Page) => void)[][]> = {
      rise: [[mark(0.8, f.h * 0.2, 0.16)], [mark(0.92, f.h * 0.08, 0.55)], [mark(1)], [lockup({ part: 'mark' }), lockup({ part: 'name', dy: f.h * 0.06, opacity: 0.5 })], [lockup({ dy: -f.h * 0.04 }), tagline]],
      pop: [[mark(0.35, 0, 0.6)], [mark(1.2)], [mark(1)], [lockup({ reveal: 0.62 })], [lockup({ dy: -f.h * 0.04 }), tagline]],
      wipe: [[band(0, 0.38)], [band(0.28, 0.86)], [lockup({ reveal: 0.7 }), band(0.72, 1)], [lockup()], [lockup({ dy: -f.h * 0.04 }), tagline]],
      focus: [[lockup({ s: 1.1, opacity: 0.12 })], [lockup({ s: 1.06, opacity: 0.35 })], [lockup({ s: 1.03, opacity: 0.68 })], [lockup()], [lockup({ dy: -f.h * 0.04 }), tagline]],
    };
    // Without a separate mark, the whole logo makes the entrance.
    if (!markOk) {
      steps.rise = [[lockup({ dy: f.h * 0.2, opacity: 0.15 })], [lockup({ dy: f.h * 0.08, opacity: 0.55 })], [lockup({ dy: f.h * 0.02, opacity: 0.9 })], [lockup()], steps.rise[4]];
      steps.pop = [[lockup({ s: 0.4, opacity: 0.6 })], [lockup({ s: 1.12 })], [lockup({ s: 0.97 })], [lockup()], steps.pop[4]];
    }
    for (const draw of steps[style][k]) draw(l);
  });
}

const KIND_LABEL: Record<ReelClipKind, string> = { logo: 'Logo sting', title: 'Title card', product: 'Product', post: 'Post', image: 'Photo', video: 'Footage' };

const bare = (name: string | undefined) => name?.replace(/\.[a-z0-9]{2,4}$/i, '').trim() || '';

function clipName(b: Book, c: Reel['clips'][number]): string {
  const p = b.project;
  switch (c.kind) {
    case 'title': return c.title?.split('\n')[0].trim() || KIND_LABEL.title;
    case 'product': case 'post': return p.products.find((x) => x.id === c.productId)?.name ?? KIND_LABEL[c.kind];
    case 'image': return bare(p.assets[c.assetId ?? '']?.name) || KIND_LABEL.image;
    case 'video': return bare(p.media?.find((m) => m.id === c.mediaId)?.name) || KIND_LABEL.video;
    default: return KIND_LABEL[c.kind];
  }
}

/** Fill for a clip kind on the timeline. */
function kindFill(b: Book, kind: ReelClipKind): string {
  switch (kind) {
    case 'logo': return b.pal.primary;
    case 'title': return b.pal.neutral;
    case 'product': return b.pal.accent;
    case 'post': return b.pal.secondary;
    case 'image': return mix(b.light.ink, b.light.ground, 0.55);
    default: return mix(b.light.ink, b.light.ground, 0.3);
  }
}

export function motionPages(b: Book, no: string): Draft[] {
  const pg = new Page(b, b.light);
  const sc = pg.sc, st = styles(b, sc);
  const tone = b.settings.tone ?? [];
  const tempo = tempoOf(tone);
  const reel = b.project.reel?.clips.length ? b.project.reel : null;
  const sting = reel?.clips.find((c) => c.kind === 'logo');
  const style: MotionStyle = sting?.style && sting.style in STYLE_INFO ? sting.style as MotionStyle : 'rise';
  const info = STYLE_INFO[style];
  const stingSeconds = +(sting?.seconds ?? 4).toFixed(1);
  header(pg, no, 'Motion', 'How the brand moves',
    'Every film, reel and animated post moves the same way: one logo sting, one tempo, a short list of transitions and type that holds still long enough to read. Keep motion short, confident and in the brand’s colours.');
  const bottom = contentBottom(b) - 6;

  // The logo sting, as a storyboard.
  const L = col(b, 0, 8);
  pg.text(`Logo sting · ${info.label}`, L.x, CT + 2, L.w, st.sub);
  const markOk = !uploadedLogo(b) && b.brand.logo.mark !== 'none';
  pg.text(`${(markOk ? info.hint : info.plain) ?? info.hint} It opens and closes every film: about ${stingSeconds} seconds with the hold.`, L.x, CT + 22, L.w, st.small, { h: 22 });
  const gap = 7, n = 5;
  const fy = CT + 46;
  const fw = (L.w - gap * (n - 1)) / n, fh = Math.min(fw * 1.25, (bottom - fy) * 0.34);
  const ty0 = fy + fh + 8;
  pg.line(L.x, ty0, L.x + L.w, ty0, sc.faint, 0.6);
  for (let k = 0; k < n; k++) {
    const f = { x: L.x + k * (fw + gap), y: fy, w: fw, h: fh };
    stingFrame(pg, f, style, k);
    pg.line(f.x, ty0 - 2.5, f.x, ty0 + 2.5, sc.muted, 0.6);
    pg.text(`${info.times[k].toFixed(1)} s`, f.x + 3, ty0 + 6, fw - 3, st.mono);
  }

  // Principles.
  const body = getFamily(b.font.body).name;
  const primary = colourName(b, 'primary', b.pal.primary), accent = colourName(b, 'accent', b.pal.accent);
  const rules: [string, string][] = [
    ['Tempo', tempo === 'quick' ? 'Quick and sure. Cut every 3–5 s, never hold a shot past 6 s, and let the music set the pace.'
      : tempo === 'slow' ? 'Unhurried. Shots hold 5–7 s, nothing is rushed off screen and every move has room around it.'
        : 'Steady. Cut every 4–6 s, and give every shot at least a second and a half to land.'],
    ['Easing', tempo === 'quick' ? 'Fast in, with a small overshoot that settles: things pop into place. Nothing drifts or crawls.'
      : tempo === 'slow' ? 'Long, soft ease-outs. No bounce, no snap: movement arrives and comes gently to rest.'
        : 'Ease out: fast in, gentle stop. No bounce, and no linear slides, which read as mechanical.'],
    ['Transitions', `Cuts first. Fades between moods, slides between products and a wipe in ${accent} for the big moments. No spins, flips, page curls or glitches.`],
    ['Type on screen', `Captions in ${body} Bold on a ${primary} pill: a few words each, held long enough to read twice. Lower third on 9:16, clear of the platforms’ buttons.`],
    ['The logo', 'Only the sting takes the logo apart. Elsewhere it moves as one piece: never stretched, spun, recoloured or animated letter by letter.'],
    ['Sound', b.brand.sonic
      ? `The sonic logo (${(SONIC_INSTRUMENTS.find((i) => i.id === b.brand.sonic!.instrument)?.label ?? '').toLowerCase()}, ${noteNames(b.project, b.brand.sonic)}) plays under the sting and closes every film. Music under the rest, faded out at the end. Every film must still work with the sound off.`
      : 'Music under everything, faded out over the last two seconds. Every film must make sense with the sound off: the captions carry it.'],
  ];
  const ry = ty0 + 22;
  const cw = (L.w - 2 * 12) / 3;
  // As tall as the longest rule needs, at most half of what is left.
  const need = Math.max(...rules.map(([, text]) => pg.measure(text, cw - 20, st.small))) + 36 + 16;
  const rh = Math.min((bottom - ry - 10) / 2, Math.max(need, 76));
  rules.forEach(([title, text], i) => {
    const x = L.x + (i % 3) * (cw + 12), y = ry + Math.floor(i / 3) * (rh + 10);
    pg.rect(x, y, cw, rh, sc.tile, { r: 3 });
    pg.rect(x + 10, y + 11, 12, 2, sc.hi);
    pg.text(title, x + 10, y + 22, cw - 20, st.label, { fit: true });
    pg.text(text, x + 10, y + 36, cw - 20, st.small, { h: rh - 42 });
  });

  // The frames it is cut in.
  const R = col(b, 8, 4);
  pg.text('Frames', R.x, CT + 2, R.w, st.sub);
  pg.text('One edit, four shapes. Keep the subject and the type inside the middle square so every crop holds.', R.x, CT + 22, R.w, st.small, { h: 22 });
  const fgap = 8;
  const fh2 = Math.min(58, (R.w - 3 * fgap) / FRAMES.reduce((s, f) => s + f.w / f.h, 0));
  let fx = R.x;
  const by = CT + 50 + fh2;
  for (const f of FRAMES) {
    const w = (fh2 * f.w) / f.h, h = fh2;
    const on = reel?.frame === f.id;
    pg.rect(fx, by - h, w, h, on ? b.pal.primary : sc.tile, { r: 2, stroke: on ? undefined : sc.faint, sw: 0.6 });
    const q = Math.min(w, h) - 6;
    pg.add({ t: 'path', d: rectPath(fx + (w - q) / 2, by - h + (h - q) / 2, q, q), fill: null, stroke: on ? b.brandPage.muted : sc.muted, strokeWidth: 0.5, dash: [1.6, 1.6] });
    pg.text(f.ratio, fx, by - h / 2 - 3, w, { ...st.label, align: 'center', color: on ? b.brandPage.ink : sc.ink }, { fit: true });
    fx += w + fgap;
  }
  let fly = by + 12;
  for (const f of FRAMES) {
    pg.text(f.ratio, R.x, fly, 26, { ...st.label, size: 6.6, color: reel?.frame === f.id ? sc.hi : sc.ink });
    pg.text(f.use, R.x + 26, fly, R.w - 26 - 58, { ...st.small, size: 6.6, color: sc.ink }, { fit: true });
    pg.text(`${f.w} × ${f.h}`, R.x + R.w - 58, fly, 58, { ...st.mono, size: 6, color: sc.muted, align: 'right' });
    fly += 11.5;
  }

  // The brand film's timeline, or the shape a film takes.
  const ty = fly + 14;
  const segs: { label: string; seconds: number; fill: string }[] = reel
    ? reel.clips.map((c) => ({ label: clipName(b, c), seconds: c.seconds, fill: kindFill(b, c.kind) }))
    : [
      { label: 'Open: the logo', seconds: 3, fill: kindFill(b, 'logo') },
      { label: 'The promise', seconds: 3, fill: kindFill(b, 'title') },
      { label: 'The products', seconds: 16, fill: kindFill(b, 'product') },
      { label: 'In life', seconds: 9, fill: kindFill(b, 'image') },
      { label: 'Close: the logo', seconds: 3, fill: kindFill(b, 'logo') },
    ];
  const total = segs.reduce((s, x) => s + x.seconds, 0);
  pg.text(reel ? 'The brand film' : 'The shape of a film', R.x, ty, R.w, st.sub);
  const said = pg.text(reel
    ? `${reel.clips.length} clips, ${Math.round(total)} seconds, cut in ${FRAMES.find((f) => f.id === reel.frame)?.ratio ?? ''}${reel.music ? ' with music' : ''}. New films take the same shape and follow this page.`
    : `About ${Math.round(total)} s: open on the logo, say the promise, show the products, then the brand in life, and close on the logo.`, R.x, ty + 20, R.w, st.small, { h: 30 });
  const barY = ty + 20 + said.bottom + 12, barH = 20;
  let x = R.x;
  segs.forEach((s, i) => {
    const w = (R.w * s.seconds) / total;
    pg.rect(x, barY, Math.max(0.5, w - 1.2), barH, s.fill, { r: 1.5, stroke: contrast(s.fill, sc.ground) < 1.2 ? sc.faint : undefined });
    if (w > 12) pg.text(String(i + 1), x, barY + barH / 2 - 3, w - 1.2, { ...st.mono, size: 6, align: 'center', color: contrast('#ffffff', s.fill) >= contrast('#16151a', s.fill) ? '#ffffff' : '#16151a' }, { fit: true });
    x += w;
  });
  // The legend: one line per clip, in two columns when it is long.
  const ly = barY + barH + 14;
  const two = segs.length * 12.5 > bottom - ly;
  const rows = Math.ceil(segs.length / (two ? 2 : 1));
  const lw = two ? (R.w - 10) / 2 : R.w;
  const lh = Math.min(12.5, (bottom - ly) / Math.max(1, rows));
  segs.forEach((s, i) => {
    const c = two ? Math.floor(i / rows) : 0, r = two ? i % rows : i;
    const lx = R.x + c * (lw + 10), y = ly + r * lh;
    pg.rect(lx, y - 1, 7, 7, s.fill, { r: 1, stroke: contrast(s.fill, sc.ground) < 1.2 ? sc.faint : undefined });
    pg.text(`${i + 1}  ${s.label}`, lx + 11, y, lw - 40, { ...st.small, color: sc.ink }, { fit: true });
    pg.text(`${+s.seconds.toFixed(1)} s`, lx + lw - 26, y, 26, { ...st.mono, align: 'right' });
  });
  return [pg.draft('Motion')];
}
