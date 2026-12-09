/**
 * A branded presentation template as PowerPoint Open XML (.pptx), which PowerPoint, Keynote and
 * Google Slides all open: a theme with the brand's colours and typefaces, a slide master with the
 * logo, nine layouts (title, contents, section, two columns, statement, title only, picture with
 * caption, closing, blank) and a sample deck that shows each in use.
 *
 * Pure XML: no DOM, so it runs anywhere. The caller supplies the brand facts and the images as
 * PNG bytes (see slideTemplate.ts) and zips the files it returns.
 */

export interface DeckImage { png: Uint8Array; w: number; h: number }

export interface DeckBrand {
  name: string;
  tagline: string;
  /** '#rrggbb' */
  colors: { primary: string; secondary: string; accent: string; neutral: string; background: string };
  palette: { name: string; hex: string }[];
  /** Family names as installed (theme major and minor fonts). */
  fonts: { headline: string; body: string };
  contact: string[];
  /** e.g. "December 2026" */
  date: string;
  images: {
    /** Full-colour logo, for light slides. */
    logo: DeckImage;
    /** The logo in the ink that reads on the primary colour (transparent). */
    logoOnPrimary: DeckImage;
    /** A larger lockup for the closing slide, on primary (transparent). */
    closing?: DeckImage;
    /** The brand pattern at slide size (16:9), for section slides. */
    pattern?: DeckImage;
  };
}

export interface DeckFile { name: string; data: string | Uint8Array }

/* -------------------------------------------------------------------------- */
/* Units, colour, text                                                         */
/* -------------------------------------------------------------------------- */

const IN = 914400;
const E = (inches: number) => Math.round(inches * IN);
const SW = 13.333, SH = 7.5;
const M = 0.75;

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const hex = (c: string) => {
  let h = c.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  return /^[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : '000000';
};
const rgb = (c: string) => { const h = hex(c); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = (c: string) => { const [r, g, b] = rgb(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const INK = '#16151a';
/** Readable ink on a ground (the app's rule, so type matches the reversed logo). */
const onColor = (ground: string) => (lum(ground) > 0.45 ? INK : '#ffffff');
const mixHex = (a: string, b: string, t: number) => {
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round((v + (y[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('')}`;
};
const fill = (c: string) => `<a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill>`;

/* -------------------------------------------------------------------------- */
/* Shapes                                                                      */
/* -------------------------------------------------------------------------- */

interface Box { x: number; y: number; w: number; h: number }
const xfrm = (b: Box) => `<a:xfrm><a:off x="${E(b.x)}" y="${E(b.y)}"/><a:ext cx="${E(b.w)}" cy="${E(b.h)}"/></a:xfrm>`;

const groupHead = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

interface RunStyle { size?: number; color?: string; bold?: boolean; font?: 'major' | 'minor'; spacing?: number; caps?: boolean }
const rPr = (s: RunStyle = {}, tag = 'a:rPr') => {
  const attrs = [`lang="en-GB"`, s.size ? `sz="${Math.round(s.size * 100)}"` : '', s.bold != null ? `b="${s.bold ? 1 : 0}"` : '', s.spacing ? `spc="${Math.round(s.spacing)}"` : '', s.caps ? 'cap="all"' : '', 'dirty="0"'].filter(Boolean).join(' ');
  const inner = `${s.color ? fill(s.color) : ''}${s.font ? `<a:latin typeface="+${s.font === 'major' ? 'mj' : 'mn'}-lt"/>` : ''}`;
  return inner ? `<${tag} ${attrs}>${inner}</${tag}>` : `<${tag} ${attrs}/>`;
};

/** Paragraph properties for a list style level or a paragraph. */
interface ParaStyle { align?: 'l' | 'ctr' | 'r'; bullet?: boolean; lineSpacing?: number; before?: number; after?: number; level?: number }
const pPrInner = (p: ParaStyle) => `${p.lineSpacing ? `<a:lnSpc><a:spcPct val="${Math.round(p.lineSpacing * 100000)}"/></a:lnSpc>` : ''}${p.before != null ? `<a:spcBef><a:spcPts val="${Math.round(p.before * 100)}"/></a:spcBef>` : ''}${p.after != null ? `<a:spcAft><a:spcPts val="${Math.round(p.after * 100)}"/></a:spcAft>` : ''}${p.bullet === false ? '<a:buNone/>' : p.bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : ''}`;
const pPrAttrs = (p: ParaStyle) => [p.bullet === false ? 'marL="0" indent="0"' : '', p.align ? `algn="${p.align}"` : ''].filter(Boolean).join(' ');

/** A list style whose first level sets the look of a placeholder's text. */
const lst = (p: ParaStyle, r: RunStyle) => `<a:lstStyle><a:lvl1pPr ${pPrAttrs(p)}>${pPrInner(p)}${rPr(r, 'a:defRPr')}</a:lvl1pPr></a:lstStyle>`;

const para = (text: string, r: RunStyle = {}, p: ParaStyle = {}) => {
  const pp = p.level || p.align || p.bullet != null || p.before != null || p.after != null || p.lineSpacing
    ? `<a:pPr${p.level ? ` lvl="${p.level}"` : ''}${pPrAttrs(p) ? ` ${pPrAttrs(p)}` : ''}${pPrInner(p) ? `>${pPrInner(p)}</a:pPr>` : '/>'}`
    : '';
  return `<a:p>${pp}${text ? `<a:r>${rPr(r)}<a:t>${esc(text)}</a:t></a:r>` : ''}${rPr(r, 'a:endParaRPr')}</a:p>`;
};

type Anchor = 't' | 'ctr' | 'b';
const bodyPr = (anchor: Anchor = 't', o: { inset?: number; autofit?: boolean } = {}) => {
  const ins = o.inset != null ? ` lIns="${E(o.inset)}" tIns="${E(o.inset)}" rIns="${E(o.inset)}" bIns="${E(o.inset)}"` : '';
  return `<a:bodyPr vert="horz" wrap="square"${ins} rtlCol="0" anchor="${anchor}">${o.autofit ? '<a:normAutofit/>' : '<a:noAutofit/>'}</a:bodyPr>`;
};

interface PhOpts { type?: string; idx?: number; name: string; id: number; box?: Box; anchor?: Anchor; style?: { p: ParaStyle; r: RunStyle }; paras?: string; sz?: 'quarter' | 'half'; fill?: string }
/** A placeholder (on a master, a layout or a slide). */
const ph = (o: PhOpts) => {
  const attrs = [o.type ? `type="${o.type}"` : '', o.sz ? `sz="${o.sz}"` : '', o.idx != null ? `idx="${o.idx}"` : ''].filter(Boolean).join(' ');
  const body = o.paras ?? para('');
  return `<p:sp><p:nvSpPr><p:cNvPr id="${o.id}" name="${esc(o.name)}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${attrs}/></p:nvPr></p:nvSpPr><p:spPr>${o.box ? xfrm(o.box) : ''}${o.fill ? `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(o.fill)}` : ''}</p:spPr><p:txBody>${o.box || o.anchor ? bodyPr(o.anchor ?? 't', { autofit: true }) : '<a:bodyPr/>'}${o.style ? lst(o.style.p, o.style.r) : '<a:lstStyle/>'}${body}</p:txBody></p:sp>`;
};

const rect = (id: number, name: string, b: Box, color: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>${xfrm(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(color)}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/>${para('')}</p:txBody></p:sp>`;

const textBox = (id: number, name: string, b: Box, paras: string, anchor: Anchor = 't', ground?: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr txBox="${ground ? 0 : 1}"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${ground ? fill(ground) : '<a:noFill/>'}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody>${bodyPr(anchor, { inset: ground ? 0.16 : 0 })}<a:lstStyle/>${paras}</p:txBody></p:sp>`;

const pic = (id: number, name: string, rid: string, b: Box, userDrawn = true) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${esc(name)}" descr="${esc(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr${userDrawn ? ' userDrawn="1"' : ''}/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

/** An image of `img` fitted into (w × h) inches, anchored at a corner or the centre. */
const fit = (img: DeckImage, x: number, y: number, w: number, h: number, align: 'l' | 'r' | 'ctr' = 'l', valign: 't' | 'b' | 'ctr' = 't'): Box => {
  const k = Math.min(w / img.w, h / img.h);
  const bw = img.w * k, bh = img.h * k;
  return { x: align === 'l' ? x : align === 'r' ? x + w - bw : x + (w - bw) / 2, y: valign === 't' ? y : valign === 'b' ? y + h - bh : y + (h - bh) / 2, w: bw, h: bh };
};

const bg = (color: string) => `<p:bg><p:bgPr>${fill(color)}<a:effectLst/></p:bgPr></p:bg>`;
const bgImage = (rid: string) => `<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${rid}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>`;

const rels = (list: { id: string; type: string; target: string }[]) =>
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((r) => `<Relationship Id="${r.id}" Type="${r.type.startsWith('http') ? r.type : `${REL}/${r.type}`}" Target="${esc(r.target)}"/>`).join('')}</Relationships>`;

/** The slide number field (its text is the number as last laid out; apps update it). */
const SLD_NUM_FIELD = (r: RunStyle, n?: number) => `<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${rPr(r)}<a:t>${n ?? '‹#›'}</a:t></a:fld>${rPr(r, 'a:endParaRPr')}</a:p>`;

/* -------------------------------------------------------------------------- */
/* The deck                                                                    */
/* -------------------------------------------------------------------------- */

export function pptxFiles(b: DeckBrand): DeckFile[] {
  const c = b.colors;
  const ink = lum(c.neutral) < 0.08 ? c.neutral : INK;
  const onPrimary = onColor(c.primary);
  const statementGround = contrast(c.secondary, '#ffffff') > 1.15 && hex(c.secondary) !== hex(c.primary) ? c.secondary : c.accent;
  const onStatement = onColor(statementGround);
  // A brand colour that reads as type on white (for figures and rules), else the ink.
  const strong = [c.primary, c.accent, c.secondary].find((x) => contrast(x, '#ffffff') >= 2.6) ?? ink;
  const muted = mixHex(ink, '#ffffff', 0.45);
  const files: DeckFile[] = [];
  const add = (name: string, data: string | Uint8Array) => files.push({ name, data });

  /* ---- media */
  const media: { key: keyof DeckBrand['images']; file: string }[] = [];
  for (const key of ['logo', 'logoOnPrimary', 'closing', 'pattern'] as const) {
    const img = b.images[key];
    if (!img) continue;
    const file = `ppt/media/${key === 'logo' ? 'logo' : key === 'logoOnPrimary' ? 'logo-on-primary' : key}.png`;
    media.push({ key, file });
    add(file, img.png);
  }
  const mediaTarget = (key: keyof DeckBrand['images']) => `../media/${media.find((m) => m.key === key)!.file.split('/').pop()}`;

  /* ---- theme */
  const accent5 = mixHex(c.primary, '#ffffff', 0.45), accent6 = mixHex(c.secondary, ink, 0.35);
  const hlink = contrast(c.primary, '#ffffff') >= 3 ? c.primary : ink;
  const lnStyle = (w: number) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`;
  add('ppt/theme/theme1.xml', `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${esc(b.name)}"><a:themeElements>`
    + `<a:clrScheme name="${esc(b.name)}"><a:dk1><a:srgbClr val="${hex(ink)}"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${hex(mixHex(ink, c.primary, 0.25))}"/></a:dk2><a:lt2><a:srgbClr val="${hex(lum(c.background) > 0.6 ? c.background : '#f4f2ee')}"/></a:lt2>`
    + `<a:accent1><a:srgbClr val="${hex(c.primary)}"/></a:accent1><a:accent2><a:srgbClr val="${hex(c.secondary)}"/></a:accent2><a:accent3><a:srgbClr val="${hex(c.accent)}"/></a:accent3><a:accent4><a:srgbClr val="${hex(c.neutral)}"/></a:accent4><a:accent5><a:srgbClr val="${hex(accent5)}"/></a:accent5><a:accent6><a:srgbClr val="${hex(accent6)}"/></a:accent6>`
    + `<a:hlink><a:srgbClr val="${hex(hlink)}"/></a:hlink><a:folHlink><a:srgbClr val="${hex(mixHex(hlink, ink, 0.4))}"/></a:folHlink></a:clrScheme>`
    + `<a:fontScheme name="${esc(b.name)}"><a:majorFont><a:latin typeface="${esc(b.fonts.headline)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${esc(b.fonts.body)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>`
    + '<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="50000"/></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:shade val="80000"/></a:schemeClr></a:solidFill></a:fillStyleLst>'
    + `<a:lnStyleLst>${lnStyle(6350)}${lnStyle(12700)}${lnStyle(19050)}</a:lnStyleLst>`
    + '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>'
    + '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:shade val="90000"/></a:schemeClr></a:solidFill></a:bgFillStyleLst></a:fmtScheme>'
    + '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>');

  /* ---- master */
  const titleBox: Box = { x: M, y: 0.55, w: SW - 2 * M, h: 1.15 };
  const bodyBox: Box = { x: M, y: 1.95, w: SW - 2 * M, h: 4.55 };
  const footY = SH - 0.62;
  const numStyle: RunStyle = { size: 10, color: muted, font: 'minor' };
  const logoBox = fit(b.images.logo, SW - M - 2.4, footY + 0.02, 2.4, 0.3, 'r', 'ctr');
  const bodyLevel = (lvl: number, size: number) => {
    const marL = E(0.3 + 0.3 * (lvl - 1)), indent = -E(0.3);
    return `<a:lvl${lvl}pPr marL="${marL}" indent="${indent}" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="${lvl === 1 ? 1000 : 500}"/></a:spcBef><a:buClr><a:srgbClr val="${hex(strong)}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${lvl === 1 ? '•' : '–'}"/><a:defRPr sz="${size * 100}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${lvl}pPr>`;
  };
  const LAYOUTS = ['Title Slide', 'Title and Content', 'Section Header', 'Two Content', 'Statement', 'Title Only', 'Picture with Caption', 'Closing', 'Blank'];
  add('ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${groupHead}`
    + ph({ id: 2, name: 'Title Placeholder 1', type: 'title', box: titleBox, anchor: 'b', paras: para('Click to edit the title') })
    + ph({ id: 3, name: 'Text Placeholder 2', type: 'body', idx: 1, box: bodyBox, paras: para('Click to edit the text') + para('Second level', {}, { level: 1 }) + para('Third level', {}, { level: 2 }) })
    + ph({ id: 4, name: 'Slide Number Placeholder 3', type: 'sldNum', sz: 'quarter', idx: 4, box: { x: M, y: footY, w: 0.8, h: 0.34 }, anchor: 'ctr', style: { p: { align: 'l', bullet: false }, r: numStyle }, paras: SLD_NUM_FIELD({}) })
    + ph({ id: 5, name: 'Footer Placeholder 4', type: 'ftr', sz: 'quarter', idx: 3, box: { x: M + 0.9, y: footY, w: 5, h: 0.34 }, anchor: 'ctr', style: { p: { align: 'l', bullet: false }, r: numStyle } })
    + pic(6, `${b.name} logo`, 'rIdLogo', logoBox)
    + `</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>`
    + `<p:sldLayoutIdLst>${LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst>`
    + '<p:txStyles>'
    + `<p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="92000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="3400" b="0" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle>`
    + `<p:bodyStyle>${bodyLevel(1, 20)}${bodyLevel(2, 17)}${bodyLevel(3, 15)}${bodyLevel(4, 14)}${bodyLevel(5, 14)}</p:bodyStyle>`
    + '<p:otherStyle><a:defPPr><a:defRPr lang="en-GB"/></a:defPPr><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:otherStyle>'
    + '</p:txStyles></p:sldMaster>');
  add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([
    ...LAYOUTS.map((_, i) => ({ id: `rId${i + 1}`, type: 'slideLayout', target: `../slideLayouts/slideLayout${i + 1}.xml` })),
    { id: 'rIdTheme', type: 'theme', target: '../theme/theme1.xml' },
    { id: 'rIdLogo', type: 'image', target: mediaTarget('logo') },
  ]));

  /* ---- layouts */
  const sldNum = (id: number, color = muted) => ph({ id, name: 'Slide Number Placeholder', type: 'sldNum', sz: 'quarter', idx: 4, box: { x: M, y: footY, w: 0.8, h: 0.34 }, anchor: 'ctr', style: { p: { align: 'l', bullet: false }, r: { size: 10, color, font: 'minor' } }, paras: SLD_NUM_FIELD({}) });
  const plain = (size: number, color: string, font: 'major' | 'minor', align: 'l' | 'ctr' = 'l', lineSpacing = 0.95, before = 0) => ({ p: { align, bullet: false, lineSpacing, before }, r: { size, color, font } });
  interface Layout { type?: string; showMaster: boolean; bg?: string; tree: string; rels: { id: string; key: keyof DeckBrand['images'] }[] }
  const onPrimaryLogo = (box: Box) => pic(10, `${b.name} logo`, 'rIdLogo', box);
  const layouts: Layout[] = [
    { // 1 Title Slide
      type: 'title', showMaster: false, bg: bg(c.primary), rels: [{ id: 'rIdLogo', key: 'logoOnPrimary' }],
      tree: onPrimaryLogo(fit(b.images.logoOnPrimary, M, 0.65, 4.6, 0.8))
        + ph({ id: 2, name: 'Title 1', type: 'ctrTitle', box: { x: M, y: 2.1, w: 10.6, h: 2.6 }, anchor: 'b', style: plain(60, onPrimary, 'major', 'l', 0.88), paras: para('Click to add a title') })
        + ph({ id: 3, name: 'Subtitle 2', type: 'subTitle', idx: 1, box: { x: M, y: 4.95, w: 10.6, h: 1.0 }, style: plain(20, onPrimary, 'minor'), paras: para('Click to add a subtitle') }),
    },
    { // 2 Title and Content
      type: 'obj', showMaster: true, rels: [],
      tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: para('Click to edit the title') }) + ph({ id: 3, name: 'Content Placeholder 2', idx: 1, paras: para('Click to add text') }) + sldNum(4),
    },
    { // 3 Section Header: the brand pattern, the section on a panel of the brand colour
      type: 'secHead', showMaster: false, bg: b.images.pattern ? bgImage('rIdPattern') : bg(c.primary), rels: [{ id: 'rIdLogo', key: 'logoOnPrimary' }, ...(b.images.pattern ? [{ id: 'rIdPattern', key: 'pattern' as const }] : [])],
      tree: rect(9, 'Panel', { x: 0, y: 0, w: 7.4, h: SH }, c.primary)
        + onPrimaryLogo(fit(b.images.logoOnPrimary, M, footY - 0.02, 2.6, 0.36, 'l', 'ctr'))
        + ph({ id: 3, name: 'Section number', type: 'body', idx: 1, box: { x: M, y: 0.8, w: 5.9, h: 1.6 }, style: plain(66, onPrimary, 'major', 'l', 0.9), paras: para('01') })
        + ph({ id: 2, name: 'Title 1', type: 'title', box: { x: M, y: 3.0, w: 5.9, h: 3.1 }, anchor: 'b', style: plain(44, onPrimary, 'major', 'l', 0.9), paras: para('Section title') }),
    },
    { // 4 Two Content
      type: 'twoObj', showMaster: true, rels: [],
      tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: para('Click to edit the title') })
        + ph({ id: 3, name: 'Content Placeholder 2', sz: 'half', idx: 1, box: { x: M, y: bodyBox.y, w: 5.75, h: bodyBox.h }, paras: para('Click to add text') })
        + ph({ id: 4, name: 'Content Placeholder 3', sz: 'half', idx: 2, box: { x: SW - M - 5.75, y: bodyBox.y, w: 5.75, h: bodyBox.h }, paras: para('Click to add text') })
        + sldNum(5),
    },
    { // 5 Statement: one line, large, on the second brand colour
      showMaster: false, bg: bg(statementGround), rels: [],
      tree: ph({ id: 2, name: 'Statement', type: 'title', box: { x: 1.2, y: 1.2, w: SW - 2.4, h: 4.6 }, anchor: 'ctr', style: plain(48, onStatement, 'major', 'l', 0.95), paras: para('A statement, a quote or a single big idea') })
        + sldNum(3, onStatement),
    },
    { // 6 Title Only
      type: 'titleOnly', showMaster: true, rels: [],
      tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: para('Click to edit the title') }) + sldNum(3),
    },
    { // 7 Picture with Caption
      type: 'picTx', showMaster: true, rels: [],
      tree: ph({ id: 2, name: 'Title 1', type: 'title', box: { x: M, y: 0.8, w: 5.4, h: 2.3 }, anchor: 'b', paras: para('Click to edit the title') })
        + ph({ id: 3, name: 'Picture Placeholder 2', type: 'pic', idx: 13, box: { x: 6.75, y: 0.55, w: SW - 6.75 - M, h: SH - 0.55 - 1.0 }, anchor: 'ctr', fill: mixHex(lum(c.background) > 0.6 ? c.background : '#f4f2ee', ink, 0.04), style: plain(14, muted, 'minor', 'ctr'), paras: para('Click the icon to add a picture') })
        + ph({ id: 4, name: 'Text Placeholder 3', type: 'body', sz: 'half', idx: 1, box: { x: M, y: 3.35, w: 5.4, h: 2.9 }, style: plain(16, ink, 'minor', 'l', 1.1, 6), paras: para('Click to add a caption') })
        + sldNum(5),
    },
    { // 8 Closing
      showMaster: false, bg: bg(c.primary), rels: [{ id: 'rIdLogo', key: b.images.closing ? 'closing' : 'logoOnPrimary' }],
      tree: onPrimaryLogo(fit(b.images.closing ?? b.images.logoOnPrimary, (SW - 4.2) / 2, 0.9, 4.2, 2.7, 'ctr', 'ctr'))
        + ph({ id: 2, name: 'Title 1', type: 'title', box: { x: M, y: 3.95, w: SW - 2 * M, h: 1.1 }, anchor: 'ctr', style: plain(40, onPrimary, 'major', 'ctr'), paras: para('Thank you') })
        + ph({ id: 3, name: 'Text Placeholder 2', type: 'body', idx: 1, box: { x: M, y: 5.15, w: SW - 2 * M, h: 1.3 }, style: plain(14, onPrimary, 'minor', 'ctr', 1.15, 2), paras: para('Contact details') }),
    },
    { // 9 Blank
      type: 'blank', showMaster: true, rels: [], tree: sldNum(2),
    },
  ];
  layouts.forEach((l, i) => {
    const attrs = `${l.type ? ` type="${l.type}"` : ''} preserve="1"${l.type ? '' : ' userDrawn="1"'}${l.showMaster ? '' : ' showMasterSp="0"'}`;
    add(`ppt/slideLayouts/slideLayout${i + 1}.xml`, `${XML}<p:sldLayout ${NS}${attrs}><p:cSld name="${esc(LAYOUTS[i])}">${l.bg ?? ''}<p:spTree>${groupHead}${l.tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
    add(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, rels([
      { id: 'rId1', type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' },
      ...l.rels.map((r) => ({ id: r.id, type: 'image', target: mediaTarget(r.key) })),
    ]));
  });

  /* ---- sample slides */
  const T = (text: string) => para(text);
  const bullets = (items: (string | [string, number])[]) => items.map((x) => (Array.isArray(x) ? para(x[0], {}, { level: x[1] }) : para(x))).join('');
  const fontNote = b.fonts.headline === b.fonts.body ? `Everything is set in ${b.fonts.headline}.` : `Headlines are set in ${b.fonts.headline}, text in ${b.fonts.body}.`;
  const names = b.palette.map((s) => s.name).filter(Boolean);
  const listNames = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'the brand colours';
  interface Slide { layout: number; tree: string }
  const slides: Slide[] = [
    { layout: 1, tree: ph({ id: 2, name: 'Title 1', type: 'ctrTitle', paras: T('Presentation title') }) + ph({ id: 3, name: 'Subtitle 2', type: 'subTitle', idx: 1, paras: T(`${b.name}  ·  ${b.date}`) }) },
    { layout: 2, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Agenda') }) + ph({ id: 3, name: 'Content Placeholder 2', idx: 1, paras: bullets(['Where we are', 'What we propose', 'How it looks', 'Next steps']) }) + ph({ id: 4, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 3, tree: ph({ id: 3, name: 'Section number', type: 'body', idx: 1, paras: T('01') }) + ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Where we are') }) },
    { layout: 2, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Using this template') }) + ph({ id: 3, name: 'Content Placeholder 2', idx: 1, paras: bullets([
      'Every slide uses a layout from the slide master: change it with Home › Layout.',
      `${fontNote} Install them before editing, or the slides fall back to a system font.`,
      `The theme colours are the brand’s: ${listNames}. They head every colour menu.`,
      'The logo lives on the master (View › Slide Master). Don’t redraw, stretch or recolour it.',
      ['Delete these sample slides when you start your own.', 1],
    ]) }) + ph({ id: 4, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 4, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Two columns') })
      + ph({ id: 3, name: 'Content Placeholder 2', idx: 1, paras: para('What we heard', { bold: true }, { bullet: false }) + bullets(['A point that needs a little room', 'Another, kept to one line', 'A third, to close the list']) })
      + ph({ id: 4, name: 'Content Placeholder 3', idx: 2, paras: para('What we’ll do', { bold: true }, { bullet: false }) + bullets(['The answer to the first point', 'The answer to the second', 'And to the third']) })
      + ph({ id: 5, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 5, tree: ph({ id: 2, name: 'Statement', type: 'title', paras: T(`“${b.tagline || b.name}”`) }) + ph({ id: 3, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 6, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Key numbers') })
      + [['48 %', 'A figure that matters, with a line on what it means'], ['3×', 'A comparison: faster, larger, more often'], ['120k', 'A count: customers, units, visitors']].map(([n, t], i) => {
        const w = (SW - 2 * M - 2 * 0.5) / 3, x = M + i * (w + 0.5);
        return rect(10 + i, `Rule ${i + 1}`, { x, y: 2.25, w, h: 0.04 }, strong)
          + textBox(20 + i, `Number ${i + 1}`, { x, y: 2.5, w, h: 1.6 }, para(n, { size: 66, color: strong, font: 'major' }, { lineSpacing: 0.9 }))
          + textBox(30 + i, `Caption ${i + 1}`, { x, y: 4.2, w: w - 0.3, h: 1.4 }, para(t, { size: 16, color: ink, font: 'minor' }, { lineSpacing: 1.1 }));
      }).join('')
      + ph({ id: 4, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 7, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('A picture and a caption') })
      + ph({ id: 3, name: 'Picture Placeholder 2', type: 'pic', idx: 13, paras: para('') })
      + ph({ id: 4, name: 'Text Placeholder 3', type: 'body', idx: 1, paras: T('Click the icon in the frame to place a photo: it crops to fill. Keep captions to two or three lines.') })
      + ph({ id: 5, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 6, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Our colours') })
      + (() => {
        const sw = b.palette.slice(0, 6);
        const gap = 0.25, w = (SW - 2 * M - gap * (sw.length - 1)) / Math.max(1, sw.length);
        return sw.map((s, i) => {
          const on = onColor(s.hex);
          const x = M + i * (w + gap), y = 2.1, h = 3.9;
          const edge = lum(s.hex) > 0.85;
          // The swatch, then its name and hex in a box of their own near its foot.
          return rect(10 + i, s.name || `Colour ${i + 1}`, { x, y, w, h }, s.hex)
            .replace('<a:ln><a:noFill/></a:ln>', edge ? `<a:ln w="9525">${fill(mixHex(s.hex, ink, 0.15))}</a:ln>` : '<a:ln><a:noFill/></a:ln>')
            + textBox(20 + i, `${s.name || `Colour ${i + 1}`} label`, { x: x + 0.16, y: y + h - 0.8, w: w - 0.32, h: 0.66 },
              para(s.name, { size: 16, bold: true, color: on, font: 'minor' }) + para(`#${hex(s.hex)}`, { size: 12, color: on, font: 'minor' }, { before: 2 }));
        }).join('');
      })()
      + ph({ id: 4, name: 'Slide Number', type: 'sldNum', sz: 'quarter', idx: 4, paras: SLD_NUM_FIELD({}) }) },
    { layout: 3, tree: ph({ id: 3, name: 'Section number', type: 'body', idx: 1, paras: T('02') }) + ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Next steps') }) },
    { layout: 8, tree: ph({ id: 2, name: 'Title 1', type: 'title', paras: T('Thank you') }) + ph({ id: 3, name: 'Text Placeholder 2', type: 'body', idx: 1, paras: (b.contact.length ? b.contact : [b.name]).map((l) => T(l)).join('') }) },
  ];
  slides.forEach((s, i) => {
    add(`ppt/slides/slide${i + 1}.xml`, `${XML}<p:sld ${NS}><p:cSld><p:spTree>${groupHead}${s.tree.replace('<a:t>‹#›</a:t>', `<a:t>${i + 1}</a:t>`)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    add(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([{ id: 'rId1', type: 'slideLayout', target: `../slideLayouts/slideLayout${s.layout}.xml` }]));
  });

  /* ---- presentation */
  add('ppt/presentation.xml', `${XML}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>`
    + `<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst>`
    + `<p:sldSz cx="${E(SW)}" cy="${E(SH)}"/><p:notesSz cx="6858000" cy="9144000"/>`
    + '<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-GB"/></a:defPPr><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:defaultTextStyle>'
    + '</p:presentation>');
  const n = slides.length;
  add('ppt/_rels/presentation.xml.rels', rels([
    { id: 'rId1', type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' },
    ...slides.map((_, i) => ({ id: `rId${i + 2}`, type: 'slide', target: `slides/slide${i + 1}.xml` })),
    { id: `rId${n + 2}`, type: 'presProps', target: 'presProps.xml' },
    { id: `rId${n + 3}`, type: 'viewProps', target: 'viewProps.xml' },
    { id: `rId${n + 4}`, type: 'theme', target: 'theme/theme1.xml' },
    { id: `rId${n + 5}`, type: 'tableStyles', target: 'tableStyles.xml' },
  ]));
  add('ppt/presProps.xml', `${XML}<p:presentationPr ${NS}/>`);
  add('ppt/viewProps.xml', `${XML}<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
  add('ppt/tableStyles.xml', `${XML}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);

  /* ---- package */
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(b.name)} presentation template</dc:title><dc:creator>${esc(b.name)}</dc:creator><cp:lastModifiedBy>Branding Studio</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  add('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Branding Studio</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>${n}</Slides></Properties>`);
  add('_rels/.rels', rels([
    { id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' },
    { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
    { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' },
  ]));
  const CT = 'application/vnd.openxmlformats-officedocument.presentationml';
  add('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    + `<Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentation.main+xml"/>`
    + `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.slideMaster+xml"/>`
    + layouts.map((_, i) => `<Override PartName="/ppt/slideLayouts/slideLayout${i + 1}.xml" ContentType="${CT}.slideLayout+xml"/>`).join('')
    + slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${CT}.slide+xml"/>`).join('')
    + '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
    + `<Override PartName="/ppt/presProps.xml" ContentType="${CT}.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="${CT}.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="${CT}.tableStyles+xml"/>`
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + '</Types>');
  // [Content_Types].xml first, as Office writes it.
  return [files[files.length - 1], ...files.slice(0, -1)];
}
