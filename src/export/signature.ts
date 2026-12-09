/**
 * An email signature in the brand's colours: the logo, the contact's name and title, phone, email,
 * website and address. Mail apps need tables and inline styles, so the signature is built that
 * way. It ships as a page to open and copy from (with the logo embedded, and install steps for
 * Gmail, Apple Mail and Outlook), as plain text, and with the logo as a PNG for apps that need
 * an uploaded image.
 */
import type { Project } from '../model/types';
import { brandCopy } from '../model/brands';
import { brandColors } from '../engine/generators/logo';
import { ensureProjectFonts, getFamily } from '../engine/fonts';
import { luminance } from '../lib/color';
import { canvasPng, logoArt, logoArtCanvas, logoVariantsOf } from './logoPack';

export interface SignatureFiles {
  /** A page with the signature to copy, and how to install it. */
  page: string;
  /** Just the signature markup (logo referenced as the PNG next to it). */
  snippet: string;
  text: string;
  logo: Blob;
  logoName: string;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const webHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);
const webShown = (w: string) => w.replace(/^https?:\/\//i, '').replace(/\/$/, '');
const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`;

/** A font stack mail apps can show: the brand's face where it is installed, then a safe fallback. */
function stack(id: string): string {
  const f = getFamily(id);
  const fallback = f.category === 'serif' ? 'Georgia, "Times New Roman", serif' : f.category === 'mono' ? '"Courier New", monospace' : 'Helvetica, Arial, sans-serif';
  return `'${f.name.replace(/'/g, '')}', ${fallback}`;
}

/** Darken a colour until it reads on white (for links and the name). */
function readable(hex: string, fallback: string): string {
  return luminance(hex) < 0.45 ? hex : fallback;
}

export async function emailSignature(project: Project): Promise<SignatureFiles> {
  await ensureProjectFonts(project);
  const kit = project.brand;
  const copy = brandCopy(kit);
  const c = copy.contact;
  const col = brandColors(kit);
  const ink = luminance(col.neutral) < 0.3 ? col.neutral : '#1d1c21';
  const muted = '#6b6872';
  const pop = readable(col.primary, readable(col.accent, ink));
  const font = stack(kit.fonts.body);
  const headFont = stack(kit.fonts.headline);
  const brand = kit.name.trim() || 'Brand';

  // The logo at about 46 px tall (at most 190 px wide), drawn at 2× for sharp screens.
  const v = logoVariantsOf(project)[0];
  const art = logoArt(project, v.id, v.w, v.h, 'full-colour');
  const ratio = art.box.w / Math.max(1e-6, art.box.h);
  let h = 46, w = Math.round(h * ratio);
  if (w > 190) { w = 190; h = Math.max(16, Math.round(w / ratio)); }
  const canvas = logoArtCanvas(art, { long: Math.max(w, h) * 2 });
  const logo = await canvasPng(canvas);
  const logoName = 'signature-logo.png';
  const dataUri = canvas.toDataURL('image/png');

  const line = (inner: string, extra = '') => `<span style="font-size:12px;line-height:18px;color:${muted};${extra}">${inner}</span>`;
  const link = (href: string, text: string) => `<a href="${esc(href)}" style="color:${pop};text-decoration:none;">${esc(text)}</a>`;
  const rows = [
    c.phone && line(link(telHref(c.phone), c.phone)),
    c.email && line(link(`mailto:${c.email}`, c.email)),
    copy.web && line(link(webHref(copy.web), webShown(copy.web)), 'font-weight:600;'),
    c.address && line(esc(c.address)),
  ].filter(Boolean).join('<br>');
  const title = [c.title, brand].filter((x) => x && x.trim()).map(esc).join(' &middot; ');
  const block = (src: string) => `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;font-family:${esc(font)};color:${ink};">
  <tr>
    <td style="padding:0 16px 0 0;vertical-align:middle;"><img src="${src}" width="${w}" height="${h}" alt="${esc(brand)}" style="display:block;border:0;outline:none;width:${w}px;height:${h}px;"></td>
    <td style="padding:2px 0 2px 16px;border-left:2px solid ${col.primary};vertical-align:middle;">
      <span style="font-family:${esc(headFont)};font-size:15px;line-height:20px;font-weight:700;color:${ink};">${esc(c.name || brand)}</span><br>
      ${title ? `<span style="font-size:12px;line-height:18px;color:${muted};">${title}</span><br>` : ''}
      <span style="display:block;height:6px;line-height:6px;font-size:6px;">&nbsp;</span>
      ${rows}
    </td>
  </tr>${kit.tagline.trim() ? `
  <tr><td colspan="2" style="padding:12px 0 0 0;font-size:11px;line-height:16px;color:${muted};font-style:italic;">${esc(kit.tagline.trim())}</td></tr>` : ''}
</table>`;

  const snippet = `<!-- ${esc(brand)} email signature. Host ${logoName} on your website and put its address in the img src. -->\n${block(logoName)}\n`;
  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brand)} · email signature</title>
<style>
  body { margin: 0; padding: 48px 24px; background: #f3f2ef; font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; color: #26252b; }
  main { max-width: 720px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .lead { color: #6b6872; margin: 0 0 24px; }
  .card { background: #fff; border-radius: 14px; padding: 32px; box-shadow: 0 1px 2px rgba(0,0,0,.06), 0 8px 24px rgba(0,0,0,.06); }
  button { margin-top: 18px; font: inherit; font-weight: 600; background: ${col.primary}; color: ${luminance(col.primary) > 0.45 ? '#16151a' : '#fff'}; border: 0; border-radius: 8px; padding: 10px 18px; cursor: pointer; }
  .done { margin-left: 10px; color: #2f7d4f; font-weight: 600; opacity: 0; transition: opacity .2s; }
  h2 { font-size: 15px; margin: 32px 0 6px; }
  ol { margin: 0; padding-left: 20px; } li { margin: 3px 0; }
  .note { color: #6b6872; font-size: 13px; }
</style>
</head>
<body>
<main>
  <h1>${esc(brand)} email signature</h1>
  <p class="lead">Copy it here and paste it into your mail app’s signature settings.</p>
  <div class="card">
    <div id="signature">${block(dataUri)}</div>
  </div>
  <button type="button" id="copy">Copy signature</button><span class="done" id="done">Copied</span>

  <h2>Apple Mail</h2>
  <ol><li>Mail › Settings › Signatures, add a signature and paste.</li><li>Untick “Always match my default message font”.</li></ol>
  <h2>Outlook</h2>
  <ol><li>Settings › Mail › Compose and reply (or File › Options › Mail › Signatures on Windows).</li><li>Add a signature and paste.</li></ol>
  <h2>Gmail</h2>
  <ol><li>Settings › See all settings › General › Signature, create one and paste.</li><li>Gmail drops pasted images: click the image icon in the signature editor and add <b>${logoName}</b> from your website or Google Drive (shared with anyone with the link), sized to ${w} px wide.</li></ol>
  <p class="note">${esc(brand)}’s typefaces show where they’re installed; elsewhere the signature falls back to ${esc(font.split(',').slice(1).join(',').trim())}. signature-snippet.html has the bare markup for developers and email tools.</p>
</main>
<script>
  document.getElementById('copy').addEventListener('click', function () {
    var node = document.getElementById('signature');
    var range = document.createRange(); range.selectNodeContents(node);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    sel.removeAllRanges();
    if (ok) { var d = document.getElementById('done'); d.style.opacity = 1; setTimeout(function () { d.style.opacity = 0; }, 1600); }
  });
</script>
</body>
</html>
`;
  const text = ['-- ', c.name || brand, [c.title, brand].filter((x) => x && x.trim()).join(' · '), c.phone, c.email, copy.web ? webShown(copy.web) : '', c.address]
    .filter((x) => x && x.trim()).join('\n') + '\n';
  return { page, snippet, text, logo, logoName };
}
