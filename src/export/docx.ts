/**
 * The brand's letter template as Word Open XML (.docx), which Word, Pages and Google Docs open:
 * the letterhead in the header and footer of the first page (logo, rule, contact line), a lighter
 * header and a page number on the pages after it, paragraph styles in the brand's typefaces
 * (Normal, Address, Subject, Title, Heading 1–2) and a sample letter laid out the DIN 5008 way,
 * the address where a windowed DL envelope shows it.
 *
 * Pure XML: no DOM. The caller supplies the brand facts and the logo as PNG bytes and zips the
 * files it returns.
 */

export interface LetterImage { png: Uint8Array; w: number; h: number }

export interface LetterBrand {
  name: string;
  /** '#rrggbb': type, the rule and headings. */
  colors: { ink: string; rule: string; heading: string; muted: string };
  fonts: { headline: string; body: string };
  contact: { name: string; title: string; phone: string; email: string; address: string; web: string };
  page: 'a4' | 'letter';
  /** Full-colour logo (transparent). */
  logo: LetterImage;
  /** e.g. "8 December 2026" */
  date: string;
}

export interface LetterFile { name: string; data: string | Uint8Array }

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const hex = (c: string) => {
  let h = c.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  return /^[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : '000000';
};
/** Millimetres to twentieths of a point, and to EMU. */
const tw = (mm: number) => Math.round((mm / 25.4) * 1440);
const emu = (mm: number) => Math.round(mm * 36000);

const fonts = (f: string) => `<w:rFonts w:ascii="${esc(f)}" w:hAnsi="${esc(f)}" w:eastAsia="${esc(f)}" w:cs="${esc(f)}"/>`;

interface Run { text: string; bold?: boolean; color?: string; size?: number; font?: string; caps?: boolean; spacing?: number }
const run = (r: Run) => {
  const rPr = `${r.font ? fonts(r.font) : ''}${r.bold ? '<w:b/><w:bCs/>' : ''}${r.caps ? '<w:caps/>' : ''}${r.color ? `<w:color w:val="${hex(r.color)}"/>` : ''}${r.spacing ? `<w:spacing w:val="${Math.round(r.spacing)}"/>` : ''}${r.size ? `<w:sz w:val="${Math.round(r.size * 2)}"/><w:szCs w:val="${Math.round(r.size * 2)}"/>` : ''}`;
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
};

interface Para { style?: string; align?: 'left' | 'right' | 'center'; before?: number; after?: number; borderTop?: string; borderBottom?: string; runs?: string }
const p = (o: Para) => {
  const border = o.borderTop || o.borderBottom
    ? `<w:pBdr>${o.borderTop ? `<w:top w:val="single" w:sz="6" w:space="6" w:color="${hex(o.borderTop)}"/>` : ''}${o.borderBottom ? `<w:bottom w:val="single" w:sz="6" w:space="8" w:color="${hex(o.borderBottom)}"/>` : ''}</w:pBdr>`
    : '';
  const spacing = o.before != null || o.after != null ? `<w:spacing${o.before != null ? ` w:before="${tw(o.before)}"` : ''}${o.after != null ? ` w:after="${tw(o.after)}"` : ''}/>` : '';
  const pPr = `${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${border}${spacing}${o.align && o.align !== 'left' ? `<w:jc w:val="${o.align === 'center' ? 'center' : 'right'}"/>` : ''}`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${o.runs ?? ''}</w:p>`;
};

/** An inline picture (`id` unique in the document, headers included). */
const picture = (id: number, rid: string, name: string, wMm: number, hMm: number) =>
  `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(wMm)}" cy="${emu(hMm)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="${esc(name)}" descr="${esc(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(wMm)}" cy="${emu(hMm)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

const field = (instr: string, shown: string) => `<w:fldSimple w:instr=" ${instr} "><w:r><w:t>${esc(shown)}</w:t></w:r></w:fldSimple>`;

const rels = (list: { id: string; type: string; target: string }[]) =>
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((r) => `<Relationship Id="${r.id}" Type="${r.type.startsWith('http') ? r.type : `${REL}/${r.type}`}" Target="${esc(r.target)}"/>`).join('')}</Relationships>`;

export function docxFiles(b: LetterBrand): LetterFile[] {
  const files: LetterFile[] = [];
  const add = (name: string, data: string | Uint8Array) => files.push({ name, data });
  const page = b.page === 'letter' ? { w: 215.9, h: 279.4 } : { w: 210, h: 297 };
  const c = b.colors, ct = b.contact;

  /* ---- styles */
  const style = (type: 'paragraph' | 'character', id: string, name: string, body: string, o: { basedOn?: string; next?: string; ui?: number; def?: boolean } = {}) =>
    `<w:style w:type="${type}"${o.def ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${name}"/>${o.basedOn ? `<w:basedOn w:val="${o.basedOn}"/>` : ''}${o.next ? `<w:next w:val="${o.next}"/>` : ''}${o.ui != null ? `<w:uiPriority w:val="${o.ui}"/>` : ''}<w:qFormat/>${body}</w:style>`;
  add('word/styles.xml', `${XML}<w:styles ${W_NS}>`
    + `<w:docDefaults><w:rPrDefault><w:rPr>${fonts(b.fonts.body)}<w:color w:val="${hex(c.ink)}"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${tw(3.2)}" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + style('paragraph', 'Normal', 'Normal', `<w:pPr><w:spacing w:after="${tw(3.2)}" w:line="288" w:lineRule="auto"/></w:pPr>`, { def: true })
    + style('paragraph', 'Address', 'Address', '<w:pPr><w:spacing w:after="0"/></w:pPr>', { basedOn: 'Normal', ui: 10 })
    + style('paragraph', 'Subject', 'Subject', `<w:pPr><w:spacing w:before="${tw(2)}" w:after="${tw(6)}"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:b/><w:bCs/><w:color w:val="${hex(c.heading)}"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 10 })
    + style('paragraph', 'Title', 'Title', `<w:pPr><w:spacing w:after="${tw(5)}"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:color w:val="${hex(c.heading)}"/><w:sz w:val="48"/><w:szCs w:val="48"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 10 })
    + style('paragraph', 'Heading1', 'heading 1', `<w:pPr><w:keepNext/><w:spacing w:before="${tw(6)}" w:after="${tw(2.5)}"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:color w:val="${hex(c.heading)}"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 9 })
    + style('paragraph', 'Heading2', 'heading 2', `<w:pPr><w:keepNext/><w:spacing w:before="${tw(4)}" w:after="${tw(1.5)}"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 9 })
    + style('paragraph', 'Header', 'header', '<w:pPr><w:spacing w:after="0"/></w:pPr>', { basedOn: 'Normal', ui: 99 })
    + style('paragraph', 'Footer', 'footer', `<w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="${hex(c.muted)}"/><w:spacing w:val="8"/><w:sz w:val="15"/><w:szCs w:val="15"/></w:rPr>`, { basedOn: 'Normal', ui: 99 })
    + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
    + `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="${hex(c.heading)}"/><w:u w:val="single"/></w:rPr></w:style>`
    + '</w:styles>');

  /* ---- headers and footers: the full letterhead on page one, a lighter one after */
  const logoW = (hMm: number, maxW: number) => { const w = Math.min(maxW, (hMm * b.logo.w) / b.logo.h); return { w, h: (w * b.logo.h) / b.logo.w }; };
  const big = logoW(12, 60), small = logoW(7, 36);
  const hdr = (body: string) => `${XML}<w:hdr ${W_NS}>${body}</w:hdr>`;
  const ftr = (body: string) => `${XML}<w:ftr ${W_NS}>${body}</w:ftr>`;
  add('word/header1.xml', hdr(p({ style: 'Header', runs: picture(1, 'rIdLogo', `${b.name} logo`, big.w, big.h) }) + p({ style: 'Header', borderBottom: c.rule, before: 2 })));
  add('word/header2.xml', hdr(p({ style: 'Header', runs: picture(2, 'rIdLogo', `${b.name} logo`, small.w, small.h) })));
  const line = [b.name, ct.address, ct.phone, ct.email, ct.web].filter((x) => x && x.trim()).join('   ·   ');
  add('word/footer1.xml', ftr(p({ style: 'Footer', borderTop: c.rule, runs: run({ text: line }) })));
  add('word/footer2.xml', ftr(p({ style: 'Footer', runs: `${run({ text: `${b.name}   ·   Page ` })}${field('PAGE', '2')}${run({ text: ' of ' })}${field('NUMPAGES', '2')}` })));
  for (const n of [1, 2]) add(`word/_rels/header${n}.xml.rels`, rels([{ id: 'rIdLogo', type: 'image', target: 'media/logo.png' }]));
  add('word/media/logo.png', b.logo.png);

  /* ---- the sample letter */
  const first = ct.name.split(' ')[0] || 'Avery';
  const body = [
    ...['Ms Avery Example', '21 Sample Street', 'Springfield 01234'].map((t) => p({ style: 'Address', runs: run({ text: t }) })),
    p({ align: 'right', before: 16, after: 6, runs: run({ text: b.date }) }),
    p({ style: 'Subject', runs: run({ text: 'A note of thanks' }) }),
    p({ runs: run({ text: 'Dear Avery,' }) }),
    p({ runs: run({ text: `Thank you for your letter. This is the ${b.name} letter template: the first page carries the full letterhead, the pages after it a lighter header and the page number.` }) }),
    p({ runs: run({ text: `Type over this text to write your own. The styles on the Home tab (Normal, Address, Subject, Title and the headings) are set in the brand’s typefaces${b.fonts.headline !== b.fonts.body ? `, ${b.fonts.headline} and ${b.fonts.body}` : `, ${b.fonts.body}`}; install them before editing, or the letter is set in a stand-in.` }) }),
    p({ runs: run({ text: 'The address sits where the window of a DL envelope shows it, so a letter folded in three fits without a label.' }) }),
    p({ before: 2, runs: run({ text: 'With best wishes,' }) }),
    p({ before: 14, after: 0, runs: run({ text: ct.name || `${first} Example`, bold: true }) }),
    p({ runs: run({ text: ct.title || b.name, color: c.muted }) }),
  ].join('');
  const sect = `<w:sectPr><w:headerReference w:type="default" r:id="rIdH2"/><w:headerReference w:type="first" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF2"/><w:footerReference w:type="first" r:id="rIdF1"/>`
    + `<w:pgSz w:w="${tw(page.w)}" w:h="${tw(page.h)}"/><w:pgMar w:top="${tw(45)}" w:right="${tw(20)}" w:bottom="${tw(30)}" w:left="${tw(25)}" w:header="${tw(12)}" w:footer="${tw(12)}" w:gutter="0"/><w:cols w:space="708"/><w:titlePg/></w:sectPr>`;
  add('word/document.xml', `${XML}<w:document ${W_NS}><w:body>${body}${sect}</w:body></w:document>`);
  add('word/settings.xml', `${XML}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:zoom w:percent="100"/><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  add('word/_rels/document.xml.rels', rels([
    { id: 'rIdStyles', type: 'styles', target: 'styles.xml' },
    { id: 'rIdSettings', type: 'settings', target: 'settings.xml' },
    { id: 'rIdH1', type: 'header', target: 'header1.xml' },
    { id: 'rIdH2', type: 'header', target: 'header2.xml' },
    { id: 'rIdF1', type: 'footer', target: 'footer1.xml' },
    { id: 'rIdF2', type: 'footer', target: 'footer2.xml' },
  ]));

  /* ---- package */
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(b.name)} letter template</dc:title><dc:creator>${esc(b.name)}</dc:creator><cp:lastModifiedBy>Branding Studio</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  add('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Branding Studio</Application></Properties>`);
  add('_rels/.rels', rels([
    { id: 'rId1', type: 'officeDocument', target: 'word/document.xml' },
    { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
    { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' },
  ]));
  const WT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  add('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    + `<Override PartName="/word/document.xml" ContentType="${WT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WT}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${WT}.settings+xml"/>`
    + [1, 2].map((n) => `<Override PartName="/word/header${n}.xml" ContentType="${WT}.header+xml"/><Override PartName="/word/footer${n}.xml" ContentType="${WT}.footer+xml"/>`).join('')
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + '</Types>');
  return [files[files.length - 1], ...files.slice(0, -1)];
}

/* -------------------------------------------------------------------------- */
/* Brand documents                                                             */
/* -------------------------------------------------------------------------- */

/** A block of a brand document (the research kit and others like it). */
export type DocBlock =
  | { t: 'title'; text: string; sub?: string }
  | { t: 'h1'; text: string; aside?: string; newPage?: boolean }
  | { t: 'h2'; text: string }
  | { t: 'p'; text: string }
  /** Instructions for whoever uses the document (set in italics, muted). */
  | { t: 'note'; text: string }
  /** A numbered question, its probes, answer options and lines to write the answer on. */
  | { t: 'q'; n: number; text: string; probes?: string[]; options?: string[]; multi?: boolean; scale?: [string, string]; lines?: number }
  | { t: 'bullets'; items: string[] }
  | { t: 'check'; items: string[] }
  /** Labelled blanks to fill in ("Where", "Date"). */
  | { t: 'fields'; items: string[] }
  | { t: 'lines'; n: number }
  /** Column widths in parts of the measure; rows of empty strings are blanks to fill in. */
  | { t: 'table'; head: string[]; rows: string[][]; widths: number[]; rowH?: number };

export interface DocBrand {
  name: string;
  colors: { ink: string; heading: string; rule: string; muted: string; tint: string };
  fonts: { headline: string; body: string };
  /** What kind of face each font is (by name), so Word can stand in a similar one when it's missing. */
  fontKinds?: Record<string, 'serif' | 'sans' | 'mono' | 'display' | 'script' | string>;
  page: 'a4' | 'letter';
  logo: LetterImage;
}

/**
 * A document in the brand's typefaces and colours (Word Open XML): the logo in the header of every
 * page, the title and page number in the footer, styles for titles, headings, notes, questions,
 * answer options and writing lines, and tables with a tinted header row.
 */
export function brandDocFiles(b: DocBrand, title: string, blocks: DocBlock[]): LetterFile[] {
  const files: LetterFile[] = [];
  const add = (name: string, data: string | Uint8Array) => files.push({ name, data });
  const page = b.page === 'letter' ? { w: 215.9, h: 279.4 } : { w: 210, h: 297 };
  const mL = 22, mR = 20;
  const measure = page.w - mL - mR;
  const c = b.colors;
  const BOX = 'Segoe UI Symbol';

  const style = (id: string, name: string, body: string, o: { basedOn?: string; next?: string; ui?: number; def?: boolean } = {}) =>
    `<w:style w:type="paragraph"${o.def ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${name}"/>${o.basedOn ? `<w:basedOn w:val="${o.basedOn}"/>` : ''}${o.next ? `<w:next w:val="${o.next}"/>` : ''}${o.ui != null ? `<w:uiPriority w:val="${o.ui}"/>` : ''}<w:qFormat/>${body}</w:style>`;
  const indent = (left: number, hanging = 0) => `<w:ind w:left="${tw(left)}"${hanging ? ` w:hanging="${tw(hanging)}"` : ''}/>`;
  add('word/styles.xml', `${XML}<w:styles ${W_NS}>`
    + `<w:docDefaults><w:rPrDefault><w:rPr>${fonts(b.fonts.body)}<w:color w:val="${hex(c.ink)}"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${tw(2.4)}" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + style('Normal', 'Normal', `<w:pPr><w:spacing w:after="${tw(2.4)}" w:line="276" w:lineRule="auto"/></w:pPr>`, { def: true })
    + style('Title', 'Title', `<w:pPr><w:spacing w:before="${tw(6)}" w:after="${tw(2)}"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:color w:val="${hex(c.heading)}"/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr>`, { basedOn: 'Normal', next: 'Subtitle', ui: 10 })
    + style('Subtitle', 'Subtitle', `<w:pPr><w:spacing w:after="${tw(8)}"/></w:pPr><w:rPr><w:color w:val="${hex(c.muted)}"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 11 })
    + style('Heading1', 'heading 1', `<w:pPr><w:keepNext/><w:pBdr><w:top w:val="single" w:sz="6" w:space="8" w:color="${hex(c.rule)}"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${tw(measure)}"/></w:tabs><w:spacing w:before="${tw(8)}" w:after="${tw(3)}"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:color w:val="${hex(c.heading)}"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 9 })
    + style('Heading2', 'heading 2', `<w:pPr><w:keepNext/><w:spacing w:before="${tw(5)}" w:after="${tw(1.5)}"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr>${fonts(b.fonts.headline)}<w:b/><w:bCs/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 9 })
    + style('Note', 'Note', `<w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${hex(c.rule)}"/></w:pBdr><w:spacing w:before="${tw(1)}" w:after="${tw(3)}"/>${indent(3)}</w:pPr><w:rPr><w:i/><w:iCs/><w:color w:val="${hex(c.muted)}"/></w:rPr>`, { basedOn: 'Normal', next: 'Normal', ui: 12 })
    + style('Question', 'Question', `<w:pPr><w:keepNext/><w:tabs><w:tab w:val="left" w:pos="${tw(8)}"/></w:tabs><w:spacing w:before="${tw(3)}" w:after="${tw(1.2)}"/>${indent(8, 8)}</w:pPr><w:rPr><w:b/><w:bCs/></w:rPr>`, { basedOn: 'Normal', next: 'Probe', ui: 13 })
    + style('Probe', 'Probe', `<w:pPr><w:keepNext/><w:tabs><w:tab w:val="left" w:pos="${tw(13)}"/></w:tabs><w:spacing w:after="${tw(0.8)}"/>${indent(13, 5)}</w:pPr><w:rPr><w:color w:val="${hex(c.muted)}"/></w:rPr>`, { basedOn: 'Normal', ui: 14 })
    + style('Option', 'Answer option', `<w:pPr><w:keepNext/><w:tabs><w:tab w:val="left" w:pos="${tw(14)}"/></w:tabs><w:spacing w:after="${tw(0.8)}"/>${indent(14, 6)}</w:pPr>`, { basedOn: 'Normal', ui: 15 })
    + style('Bullet', 'Bullet', `<w:pPr><w:tabs><w:tab w:val="left" w:pos="${tw(6)}"/></w:tabs><w:spacing w:after="${tw(1.4)}"/>${indent(6, 5)}</w:pPr>`, { basedOn: 'Normal', ui: 16 })
    + style('Line', 'Writing line', `<w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${hex(c.rule)}"/><w:between w:val="single" w:sz="4" w:space="0" w:color="${hex(c.rule)}"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="${tw(8.5)}" w:lineRule="exact"/>${indent(8)}</w:pPr>`, { basedOn: 'Normal', ui: 17 })
    + style('TableText', 'Table text', `<w:pPr><w:spacing w:before="${tw(0.8)}" w:after="${tw(0.8)}" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>`, { basedOn: 'Normal', ui: 18 })
    + style('Header', 'header', '<w:pPr><w:spacing w:after="0"/></w:pPr>', { basedOn: 'Normal', ui: 99 })
    + style('Footer', 'footer', `<w:pPr><w:tabs><w:tab w:val="right" w:pos="${tw(measure)}"/></w:tabs><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="${hex(c.muted)}"/><w:sz w:val="15"/><w:szCs w:val="15"/></w:rPr>`, { basedOn: 'Normal', ui: 99 })
    + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
    + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
    + '</w:styles>');

  const logo = (() => { const h = 8, w = Math.min(44, (h * b.logo.w) / b.logo.h); return { w, h: (w * b.logo.h) / b.logo.w }; })();
  add('word/header1.xml', `${XML}<w:hdr ${W_NS}>${p({ style: 'Header', runs: picture(1, 'rIdLogo', `${b.name} logo`, logo.w, logo.h) })}</w:hdr>`);
  add('word/_rels/header1.xml.rels', rels([{ id: 'rIdLogo', type: 'image', target: 'media/logo.png' }]));
  add('word/media/logo.png', b.logo.png);

  // Tab stops are repeated on each paragraph: Quick Look reads them there, not from the style.
  const TABS: Record<string, string> = {
    Question: `<w:tab w:val="left" w:pos="${tw(8)}"/>`, Probe: `<w:tab w:val="left" w:pos="${tw(13)}"/>`, Option: `<w:tab w:val="left" w:pos="${tw(14)}"/>`,
    Bullet: `<w:tab w:val="left" w:pos="${tw(6)}"/>`, Heading1: `<w:tab w:val="right" w:pos="${tw(measure)}"/>`, Footer: `<w:tab w:val="right" w:pos="${tw(measure)}"/>`,
  };
  const para = (style: string, runs: string, extra = '') => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${extra.startsWith('<w:pageBreakBefore') ? extra : ''}${TABS[style] ? `<w:tabs>${TABS[style]}</w:tabs>` : ''}${extra.startsWith('<w:pageBreakBefore') ? '' : extra}</w:pPr>${runs}</w:p>`;
  add('word/footer1.xml', `${XML}<w:ftr ${W_NS}>${para('Footer', `${run({ text: `${b.name}   ·   ${title}` })}<w:r><w:tab/></w:r>${field('PAGE', '1')}${run({ text: ' / ' })}${field('NUMPAGES', '1')}`)}</w:ftr>`);
  const box = (multi: boolean) => run({ text: multi ? '☐' : '○', font: BOX, color: c.muted });
  const lines = (n: number) => Array.from({ length: n }, () => para('Line', '')).join('');
  const table = (x: Extract<DocBlock, { t: 'table' }>) => {
    const total = x.widths.reduce((a, v) => a + v, 0);
    const cols = x.widths.map((v) => Math.round((tw(measure) * v) / total));
    const border = (k: string) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="${hex(c.rule)}"/>`;
    const cell = (text: string, i: number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${cols[i]}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(c.tint)}"/>` : ''}<w:vAlign w:val="${head ? 'bottom' : 'top'}"/></w:tcPr>${para('TableText', text ? run({ text, bold: head || i === 0, color: head ? c.heading : undefined }) : '')}</w:tc>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a, v) => a + v, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="0020" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>`
      + `<w:tblGrid>${cols.map((v) => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>`
      + `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${x.head.map((h, i) => cell(h, i, true)).join('')}</w:tr>`
      + x.rows.map((r) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${tw(x.rowH ?? 9)}" w:hRule="atLeast"/></w:trPr>${x.head.map((_, i) => cell(r[i] ?? '', i, false)).join('')}</w:tr>`).join('')
      + '</w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>';
  };

  const body = blocks.map((x) => {
    switch (x.t) {
      case 'title': return para('Title', run({ text: x.text })) + (x.sub ? para('Subtitle', run({ text: x.sub })) : '');
      case 'h1': return para('Heading1', run({ text: x.text }) + (x.aside ? `<w:r><w:tab/></w:r>${run({ text: x.aside, color: c.muted, size: 11, font: b.fonts.body })}` : ''), x.newPage ? '<w:pageBreakBefore/>' : '');
      case 'h2': return para('Heading2', run({ text: x.text }));
      case 'p': return para('Normal', run({ text: x.text }));
      case 'note': return para('Note', run({ text: x.text }));
      case 'bullets': return x.items.map((t) => para('Bullet', `${run({ text: '•', color: c.heading })}<w:r><w:tab/></w:r>${run({ text: t })}`)).join('');
      case 'check': return x.items.map((t) => para('Bullet', `${box(true)}<w:r><w:tab/></w:r>${run({ text: t })}`)).join('');
      case 'fields': return x.items.map((t) => para('Line', run({ text: `${t}:`, color: c.muted, size: 9 }), indent(0))).join('');
      case 'lines': return lines(x.n);
      case 'table': return table(x);
      case 'q': {
        let out = para('Question', `${run({ text: `${x.n}.`, color: c.heading })}<w:r><w:tab/></w:r>${run({ text: x.text })}`);
        for (const pr of x.probes ?? []) out += para('Probe', `${run({ text: '–' })}<w:r><w:tab/></w:r>${run({ text: pr })}`);
        if (x.scale) out += para('Option', [1, 2, 3, 4, 5].map((v) => `${box(false)}${run({ text: ` ${v}      ` })}`).join('') + run({ text: `  1 = ${x.scale[0]}, 5 = ${x.scale[1]}`, color: c.muted, size: 8.5 }));
        for (const o of x.options ?? []) out += para('Option', `${box(!!x.multi)}<w:r><w:tab/></w:r>${run({ text: o })}`);
        if (x.lines) out += lines(x.lines);
        return out;
      }
    }
  }).join('');
  const sect = `<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/>`
    + `<w:pgSz w:w="${tw(page.w)}" w:h="${tw(page.h)}"/><w:pgMar w:top="${tw(30)}" w:right="${tw(mR)}" w:bottom="${tw(24)}" w:left="${tw(mL)}" w:header="${tw(12)}" w:footer="${tw(11)}" w:gutter="0"/><w:cols w:space="708"/></w:sectPr>`;
  add('word/document.xml', `${XML}<w:document ${W_NS}><w:body>${body}${sect}</w:body></w:document>`);
  const kind = (f: string) => b.fontKinds?.[f] === 'serif' ? 'roman' : b.fontKinds?.[f] === 'mono' ? 'modern' : b.fontKinds?.[f] === 'script' ? 'script' : 'swiss';
  add('word/fontTable.xml', `${XML}<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${[...new Set([b.fonts.body, b.fonts.headline])].map((f) => `<w:font w:name="${esc(f)}"><w:family w:val="${kind(f)}"/><w:pitch w:val="${kind(f) === 'modern' ? 'fixed' : 'variable'}"/></w:font>`).join('')}<w:font w:name="${BOX}"><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>`);
  add('word/settings.xml', `${XML}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:zoom w:percent="100"/><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  add('word/_rels/document.xml.rels', rels([
    { id: 'rIdStyles', type: 'styles', target: 'styles.xml' },
    { id: 'rIdSettings', type: 'settings', target: 'settings.xml' },
    { id: 'rIdFonts', type: 'fontTable', target: 'fontTable.xml' },
    { id: 'rIdH1', type: 'header', target: 'header1.xml' },
    { id: 'rIdF1', type: 'footer', target: 'footer1.xml' },
  ]));
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(`${b.name} ${title}`)}</dc:title><dc:creator>${esc(b.name)}</dc:creator><cp:lastModifiedBy>Branding Studio</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  add('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Branding Studio</Application></Properties>`);
  add('_rels/.rels', rels([
    { id: 'rId1', type: 'officeDocument', target: 'word/document.xml' },
    { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
    { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' },
  ]));
  const WT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  add('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    + `<Override PartName="/word/document.xml" ContentType="${WT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WT}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${WT}.settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="${WT}.fontTable+xml"/>`
    + `<Override PartName="/word/header1.xml" ContentType="${WT}.header+xml"/><Override PartName="/word/footer1.xml" ContentType="${WT}.footer+xml"/>`
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + '</Types>');
  // [Content_Types].xml first, as Word writes it.
  return [files[files.length - 1], ...files.slice(0, -1)];
}
