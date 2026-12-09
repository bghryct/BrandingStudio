/**
 * An HTML email (newsletter) template in the brand: 600 px wide, tables and inline styles as mail
 * apps need, a PNG logo, the claim on the brand colour with a bulletproof button, the range in two
 * columns, the story, and a footer with the address and an unsubscribe link (as the law asks).
 * Images are referenced relative to the file for previewing; an email platform needs them hosted.
 */
import type { Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { brandColors } from '../engine/generators/logo';
import { getFamily } from '../engine/fonts';
import { luminance } from '../lib/color';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const firstSentence = (t: string) => (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim();
const webHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);
const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
const on = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#16151a') ? '#ffffff' : '#16151a');

function stack(id: string): string {
  const f = getFamily(id);
  // Mail apps rarely load web fonts: the fallback keeps the face's kind. Serif display faces
  // (inscriptional capitals, blackletter) fall back to Georgia, not Helvetica.
  const serif = f.category === 'serif' || f.category === 'blackletter' || (/\bserif\b/.test(f.fallback) && !/sans-serif/.test(f.fallback));
  const fallback = serif ? 'Georgia, "Times New Roman", serif' : 'Helvetica, Arial, sans-serif';
  return `'${f.name.replace(/'/g, '')}', ${fallback}`;
}

export interface NewsletterInput {
  /** The logo PNG (path or URL) and its display size. */
  logo: { src: string; w: number; h: number };
  /** Product shots, with their pixel size so they can be fitted into equal boxes (mail apps ignore object-fit). */
  products: { name: string; kind: string; src: string | null; w?: number; h?: number }[];
}

export function newsletterHtml(project: Project, input: NewsletterInput): string {
  const kit = project.brand;
  const copy = brandCopy(kit);
  const c = brandColors(kit);
  const name = kit.name.trim() || 'Brand';
  const bg = '#f4f2ee';
  const paper = c.background && luminance(c.background) > 0.7 ? c.background : '#ffffff';
  const ink = contrast(c.neutral, paper) >= 7 ? c.neutral : '#1d1c21';
  const muted = '#6b6872';
  const band = c.primary, onBand = on(band);
  const btn = contrast(c.accent, band) >= 2.2 ? c.accent : onBand === '#ffffff' ? '#ffffff' : '#16151a';
  const onBtn = on(btn);
  const head = stack(kit.fonts.headline), body = stack(kit.fonts.body);
  const href = copy.web ? webHref(copy.web) : '#';
  const claim = copy.claim.trim() || kit.tagline || name;
  const preheader = firstSentence(copy.blurb);
  const ct = copy.contact;
  // Every shot fitted into the same box, with explicit sizes, so the cards line up in every mail app.
  const BOX_W = 200, BOX_H = 200;
  const fitted = (p: NewsletterInput['products'][number]) => {
    const r = p.w && p.h ? p.w / p.h : 1;
    const w = Math.round(r >= BOX_W / BOX_H ? BOX_W : BOX_H * r);
    const h = Math.round(r >= BOX_W / BOX_H ? BOX_W / r : BOX_H);
    return { w, h };
  };
  const cells = input.products.slice(0, 4).map((p) => { const f = fitted(p); return `
                <td class="col" width="50%" valign="top" style="padding:0 8px 24px 8px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${bg};border-radius:14px;">
                    <tr><td align="center" valign="middle" height="${BOX_H}" style="padding:20px 16px 8px 16px;height:${BOX_H}px;">${p.src ? `<img src="${esc(p.src)}" width="${f.w}" height="${f.h}" alt="${esc(p.name)}" style="display:block;margin:0 auto;width:${f.w}px;max-width:100%;height:auto;border:0;">` : ''}</td></tr>
                    <tr><td style="padding:4px 18px 20px 18px;font-family:${esc(head)};font-size:17px;line-height:22px;font-weight:700;color:${ink};">${esc(p.name)}<br><span style="font-family:${esc(body)};font-size:13px;line-height:18px;font-weight:400;color:${muted};">${esc(p.kind)}</span></td></tr>
                  </table>
                </td>`; });
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] ?? '<td class="col" width="50%" style="padding:0 8px;"></td>'}\n              </tr>`);
  const button = (label: string, fill: string, text: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${fill}" style="border-radius:999px;"><a href="${esc(href)}" style="display:inline-block;padding:14px 28px;font-family:${esc(body)};font-size:15px;font-weight:700;color:${text};text-decoration:none;border-radius:999px;">${esc(label)} &rarr;</a></td></tr></table>`;

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${esc(name)}</title>
<!-- ${esc(name)} newsletter template. Before sending: host the images (or upload them to your email
     platform) and use their full URLs, and swap the unsubscribe link for your platform's tag. -->
<style>
  body { margin: 0; padding: 0; }
  img { -ms-interpolation-mode: bicubic; }
  a { color: ${c.primary}; }
  @media (max-width: 620px) {
    .container { width: 100% !important; }
    .col { display: block !important; width: 100% !important; }
    .pad { padding-left: 24px !important; padding-right: 24px !important; }
    .h1 { font-size: 34px !important; line-height: 38px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="background:${bg};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:${paper};border-radius:18px;overflow:hidden;">
      <tr><td class="pad" style="padding:28px 40px;" align="left">
        <a href="${esc(href)}"><img src="${esc(input.logo.src)}" width="${input.logo.w}" height="${input.logo.h}" alt="${esc(name)}" style="display:block;border:0;width:${input.logo.w}px;height:${input.logo.h}px;"></a>
      </td></tr>
      <tr><td class="pad" bgcolor="${band}" style="background:${band};padding:48px 40px;">
        <p style="margin:0 0 12px 0;font-family:${esc(body)};font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:700;color:${onBand};opacity:.85;">${esc(copy.descriptor)}</p>
        <h1 class="h1" style="margin:0 0 16px 0;font-family:${esc(head)};font-size:44px;line-height:48px;font-weight:700;color:${onBand};">${esc(claim)}</h1>
        <p style="margin:0 0 28px 0;font-family:${esc(body)};font-size:17px;line-height:26px;color:${onBand};">${esc(preheader)}</p>
        ${button('Shop now', btn, onBtn)}
      </td></tr>
${rows.length ? `      <tr><td class="pad" style="padding:40px 32px 16px 32px;">
        <p style="margin:0 8px 20px 8px;font-family:${esc(head)};font-size:24px;line-height:30px;font-weight:700;color:${ink};">${esc(kit.tagline || 'The range')}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              ${rows.join('\n              ')}
        </table>
      </td></tr>
` : ''}      <tr><td class="pad" style="padding:8px 40px 40px 40px;">
        <p style="margin:0 0 20px 0;font-family:${esc(body)};font-size:16px;line-height:26px;color:${ink};">${esc(copy.blurb)}</p>
        ${button('Discover more', band, onBand)}
      </td></tr>
      <tr><td class="pad" style="padding:28px 40px;border-top:1px solid #e6e3de;font-family:${esc(body)};font-size:12px;line-height:19px;color:${muted};">
        <strong style="color:${ink};">${esc(name)}</strong>${kit.tagline ? ` &middot; ${esc(kit.tagline)}` : ''}<br>
        ${ct.address ? `${esc(ct.address)}<br>` : ''}${ct.email ? `<a href="mailto:${esc(ct.email)}" style="color:${muted};">${esc(ct.email)}</a> &middot; ` : ''}<a href="${esc(href)}" style="color:${muted};">${esc(copy.web || 'Website')}</a><br><br>
        You’re receiving this because you signed up at ${esc(copy.web || name)}. <a href="#unsubscribe" style="color:${muted};">Unsubscribe</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;
}
