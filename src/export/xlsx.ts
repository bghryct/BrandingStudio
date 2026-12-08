/**
 * The brand's invoice template as SpreadsheetML (.xlsx), which Excel, Numbers and Google Sheets
 * open: the logo and the word "Invoice" in the brand's headline face, the sender's details, a
 * bill-to block, line items whose amounts, subtotal, tax and total are live formulas, payment
 * notes, the brand's colours on the table head and the total's rule, and a page set up to print
 * on one sheet of A4 or US Letter.
 *
 * Pure XML: no DOM. The caller supplies the brand facts and the logo as PNG bytes and zips the
 * files it returns. Formulas carry their computed values too, so previews that don't calculate
 * (Quick Look, mail attachments) show the totals.
 */

export interface InvoiceImage { png: Uint8Array; w: number; h: number }

export interface InvoiceBrand {
  name: string;
  /** '#rrggbb': type, the title, small labels, the table head and its type, stripes and rules. */
  colors: { ink: string; heading: string; muted: string; head: string; headInk: string; tint: string; line: string };
  fonts: { headline: string; body: string };
  contact: { name: string; title: string; phone: string; email: string; address: string; web: string };
  page: 'a4' | 'letter';
  /** Full-colour logo (transparent). */
  logo: InvoiceImage;
  /** The invoice date. */
  today: { y: number; m: number; d: number };
}

export interface InvoiceFile { name: string; data: string | Uint8Array }

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const argb = (c: string) => {
  let h = c.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  return `FF${/^[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : '000000'}`;
};
const emu = (mm: number) => Math.round(mm * 36000);
/** Excel's date serial (days since 1899-12-30). */
const serial = (t: { y: number; m: number; d: number }) => Date.UTC(t.y, t.m - 1, t.d) / 86400000 + 25569;

/* ---- styles: fonts, fills, borders and formats registered on first use */

interface FontSpec { face: string; size: number; color: string; bold?: boolean }
interface XfSpec { font: FontSpec; fill?: string; border?: 'line' | 'total' | 'head'; fmt?: number; h?: 'left' | 'right' | 'center'; v?: 'top' | 'center' | 'bottom'; indent?: number; wrap?: boolean }

class Styles {
  private fonts: string[] = [];
  private fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private borders: string[] = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  private xfs: string[] = [];
  private keys = new Map<string, number>();
  constructor(private c: InvoiceBrand['colors'], base: FontSpec) {
    this.xf({ font: base });
  }
  private index(list: string[], xml: string) {
    const i = list.indexOf(xml);
    if (i >= 0) return i;
    list.push(xml);
    return list.length - 1;
  }
  xf(s: XfSpec): number {
    const key = JSON.stringify(s);
    const have = this.keys.get(key);
    if (have != null) return have;
    const f = s.font;
    const font = this.index(this.fonts, `<font>${f.bold ? '<b/>' : ''}<sz val="${f.size}"/><color rgb="${argb(f.color)}"/><name val="${esc(f.face)}"/></font>`);
    const fill = s.fill ? this.index(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const side = (st: string, col: string) => `<${st.split(':')[0]} style="${st.split(':')[1]}"><color rgb="${argb(col)}"/></${st.split(':')[0]}>`;
    const border = s.border === 'line' ? this.index(this.borders, `<border><left/><right/><top/>${side('bottom:thin', this.c.line)}<diagonal/></border>`)
      : s.border === 'total' ? this.index(this.borders, `<border><left/><right/>${side('top:medium', this.c.heading)}<bottom/><diagonal/></border>`)
      : s.border === 'head' ? this.index(this.borders, `<border><left/><right/><top/>${side('bottom:medium', this.c.heading)}<diagonal/></border>`)
      : 0;
    const align = s.h || s.v || s.indent || s.wrap ? `<alignment${s.h ? ` horizontal="${s.h}"` : ''} vertical="${s.v ?? 'center'}"${s.indent ? ` indent="${s.indent}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/>` : '<alignment vertical="center"/>';
    this.xfs.push(`<xf numFmtId="${s.fmt ?? 0}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`);
    this.keys.set(key, this.xfs.length - 1);
    return this.xfs.length - 1;
  }
  xml(): string {
    const fmts = [[164, '#,##0.00'], [165, 'd mmmm yyyy'], [166, '"Tax "0%']] as const;
    return `${XML}<styleSheet xmlns="${MAIN}">`
      + `<numFmts count="${fmts.length}">${fmts.map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${esc(code)}"/>`).join('')}</numFmts>`
      + `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>`
      + `<fills count="${this.fills.length}">${this.fills.join('')}</fills>`
      + `<borders count="${this.borders.length}">${this.borders.join('')}</borders>`
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>`
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>'
      + '</styleSheet>';
  }
}

/* ---- the sheet */

type Value = string | number | null;
interface Cell { v: Value; s: number; f?: string }

const COLS = ['A', 'B', 'C', 'D'] as const;
/** Line items: rows FIRST..LAST. */
const FIRST = 16, LAST = 25;

export function invoiceFiles(b: InvoiceBrand): InvoiceFile[] {
  const c = b.colors;
  const body = (size: number, color = c.ink, bold = false): FontSpec => ({ face: b.fonts.body, size, color, bold });
  const st = new Styles(c, body(10));
  const S = {
    text: st.xf({ font: body(10) }),
    strong: st.xf({ font: body(10, c.ink, true) }),
    muted: st.xf({ font: body(10, c.muted) }),
    brand: st.xf({ font: { face: b.fonts.headline, size: 12, color: c.ink, bold: true } }),
    title: st.xf({ font: { face: b.fonts.headline, size: 26, color: c.heading }, h: 'right' }),
    label: st.xf({ font: body(8, c.muted, true) }),
    metaLabel: st.xf({ font: body(9, c.muted) }),
    metaValue: st.xf({ font: body(10), h: 'right' }),
    metaDate: st.xf({ font: body(10), h: 'right', fmt: 165 }),
    head: st.xf({ font: body(9, c.headInk, true), fill: c.head, indent: 1 }),
    headR: st.xf({ font: body(9, c.headInk, true), fill: c.head, h: 'right', indent: 1 }),
    item: st.xf({ font: body(10), border: 'line', indent: 1 }),
    itemQty: st.xf({ font: body(10), border: 'line', h: 'right', indent: 1, fmt: 3 }),
    itemNum: st.xf({ font: body(10), border: 'line', h: 'right', indent: 1, fmt: 164 }),
    itemZ: st.xf({ font: body(10), border: 'line', fill: c.tint, indent: 1 }),
    itemQtyZ: st.xf({ font: body(10), border: 'line', fill: c.tint, h: 'right', indent: 1, fmt: 3 }),
    itemNumZ: st.xf({ font: body(10), border: 'line', fill: c.tint, h: 'right', indent: 1, fmt: 164 }),
    sumLabel: st.xf({ font: body(10, c.muted), h: 'right' }),
    taxLabel: st.xf({ font: body(10, c.muted), h: 'right', fmt: 166 }),
    sum: st.xf({ font: body(10), h: 'right', indent: 1, fmt: 164 }),
    totalLabel: st.xf({ font: body(12, c.ink, true), border: 'total', h: 'right' }),
    total: st.xf({ font: body(12, c.ink, true), border: 'total', h: 'right', indent: 1, fmt: 164 }),
    thanks: st.xf({ font: { face: b.fonts.headline, size: 14, color: c.heading } }),
  };

  const rows = new Map<number, Map<string, Cell>>();
  const heights = new Map<number, number>();
  const set = (ref: string, v: Value, s: number, f?: string) => {
    const m = /^([A-Z])(\d+)$/.exec(ref)!;
    const r = Number(m[2]);
    if (!rows.has(r)) rows.set(r, new Map());
    rows.get(r)!.set(m[1], { v, s, f });
  };
  const merges: string[] = [];

  const ct = b.contact;
  const date = serial(b.today);
  const items: [string, number, number][] = [
    ['Description of the goods or service', 2, 120],
    ['A second line item', 1, 450],
    ['Delivery', 1, 15],
  ];

  // Head: the logo (a drawing over A2) and the title.
  heights.set(1, 8);
  heights.set(2, 46);
  set('C2', 'Invoice', S.title);
  merges.push('C2:D2');
  heights.set(3, 14);

  // The sender, and the invoice's number and dates.
  const from = [[b.name, S.brand], [ct.address, S.text], [ct.email, S.text], [ct.phone, S.text], [ct.web, S.text]] as const;
  from.filter(([t]) => t && t.trim()).forEach(([t, s], i) => set(`A${4 + i}`, t, s));
  set('C4', 'Invoice no.', S.metaLabel); set('D4', 'INV-0001', S.metaValue);
  set('C5', 'Date', S.metaLabel); set('D5', date, S.metaDate);
  set('C6', 'Due', S.metaLabel); set('D6', date + 30, S.metaDate, 'D5+30');
  set('C7', 'Reference', S.metaLabel); set('D7', 'PO / project', S.metaValue);
  heights.set(9, 12);

  // The client.
  set('A10', 'BILL TO', S.label);
  set('A11', 'Client name', S.strong);
  set('A12', 'Street and number', S.text);
  set('A13', 'Postcode and city', S.text);
  heights.set(14, 18);

  // Line items: amount = quantity × unit price, blank while the row is.
  heights.set(15, 24);
  set('A15', 'DESCRIPTION', S.head); set('B15', 'QTY', S.headR); set('C15', 'UNIT PRICE', S.headR); set('D15', 'AMOUNT', S.headR);
  let subtotal = 0;
  for (let r = FIRST; r <= LAST; r++) {
    const it = items[r - FIRST];
    const z = (r - FIRST) % 2 === 1;
    heights.set(r, 22);
    set(`A${r}`, it ? it[0] : null, z ? S.itemZ : S.item);
    set(`B${r}`, it ? it[1] : null, z ? S.itemQtyZ : S.itemQty);
    set(`C${r}`, it ? it[2] : null, z ? S.itemNumZ : S.itemNum);
    const amount = it ? it[1] * it[2] : '';
    if (it) subtotal += it[1] * it[2];
    set(`D${r}`, amount, z ? S.itemNumZ : S.itemNum, `IF(OR(B${r}="",C${r}=""),"",B${r}*C${r})`);
  }
  const tax = Math.round(subtotal * 0.2 * 100) / 100;
  heights.set(LAST + 1, 10);
  const R = LAST + 2;
  set(`C${R}`, 'Subtotal', S.sumLabel); set(`D${R}`, subtotal, S.sum, `SUM(D${FIRST}:D${LAST})`);
  // The tax rate is the label cell itself ("Tax 20%"): type 0.1 for 10%.
  set(`C${R + 1}`, 0.2, S.taxLabel); set(`D${R + 1}`, tax, S.sum, `ROUND(D${R}*C${R + 1},2)`);
  heights.set(R + 2, 26);
  set(`C${R + 2}`, 'Total due', S.totalLabel); set(`D${R + 2}`, subtotal + tax, S.total, `D${R}+D${R + 1}`);

  // Payment, and thanks.
  const P = R + 4;
  set(`A${P}`, 'PAYMENT', S.label);
  set(`A${P + 1}`, 'By bank transfer within 30 days, quoting the invoice number.', S.text);
  set(`A${P + 2}`, 'Account name · Bank · Account number or IBAN', S.muted);
  heights.set(P + 3, 20);
  set(`A${P + 4}`, 'Thank you.', S.thanks);
  heights.set(P + 4, 24);
  const END = P + 4;

  // Shared strings.
  const strings: string[] = [];
  const sIndex = new Map<string, number>();
  const sid = (t: string) => {
    let i = sIndex.get(t);
    if (i == null) { i = strings.length; strings.push(t); sIndex.set(t, i); }
    return i;
  };
  const cellXml = (ref: string, cell: Cell) => {
    const { v, s, f } = cell;
    if (f) {
      if (typeof v === 'number') return `<c r="${ref}" s="${s}"><f>${esc(f)}</f><v>${v}</v></c>`;
      return `<c r="${ref}" s="${s}" t="str"><f>${esc(f)}</f><v>${esc(String(v ?? ''))}</v></c>`;
    }
    if (v == null || v === '') return `<c r="${ref}" s="${s}"/>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${s}" t="s"><v>${sid(v)}</v></c>`;
  };
  let sheetData = '';
  for (let r = 1; r <= END; r++) {
    const cells = rows.get(r);
    const ht = heights.get(r);
    const attrs = `r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}`;
    if (!cells) { sheetData += ht ? `<row ${attrs}/>` : ''; continue; }
    sheetData += `<row ${attrs}>${COLS.filter((k) => cells.has(k)).map((k) => cellXml(`${k}${r}`, cells.get(k)!)).join('')}</row>`;
  }

  // The logo: 13 mm tall (at most 70 mm wide), over A2.
  let lh = 13, lw = (lh * b.logo.w) / Math.max(1, b.logo.h);
  if (lw > 70) { lh *= 70 / lw; lw = 70; }
  const footer = [b.name, ct.web].filter((x) => x && x.trim()).join('  ·  ');
  const letter = b.page === 'letter';
  const sheet = `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}">`
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + `<dimension ref="A1:D${END}"/>`
    + '<sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"><selection activeCell="A11" sqref="A11"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="16" customHeight="1"/>'
    + '<cols><col min="1" max="1" width="50" customWidth="1"/><col min="2" max="2" width="9" customWidth="1"/><col min="3" max="3" width="15" customWidth="1"/><col min="4" max="4" width="17" customWidth="1"/></cols>'
    + `<sheetData>${sheetData}</sheetData>`
    + `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    + '<printOptions horizontalCentered="1"/>'
    + '<pageMargins left="0.6" right="0.6" top="0.6" bottom="0.75" header="0.3" footer="0.35"/>'
    + `<pageSetup paperSize="${letter ? 1 : 9}" orientation="portrait" fitToWidth="1" fitToHeight="0"/>`
    + `<headerFooter><oddFooter>${esc(`&L&8${footer.replace(/&/g, '&&')}&R&8Page &P of &N`)}</oddFooter></headerFooter>`
    + '<drawing r:id="rId1"/>'
    + '</worksheet>';

  const files: InvoiceFile[] = [];
  const add = (name: string, data: string | Uint8Array) => files.push({ name, data });
  const rels = (list: { id: string; type: string; target: string }[]) => `${XML}<Relationships xmlns="${PKG_REL}">${list.map((r) => `<Relationship Id="${r.id}" Type="${r.type.startsWith('http') ? r.type : `${REL}/${r.type}`}" Target="${r.target}"/>`).join('')}</Relationships>`;

  add('xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="17600"/></bookViews>`
    + '<sheets><sheet name="Invoice" sheetId="1" r:id="rId1"/></sheets>'
    + `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Invoice!$A$1:$D$${END}</definedName></definedNames>`
    + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  add('xl/_rels/workbook.xml.rels', rels([
    { id: 'rId1', type: 'worksheet', target: 'worksheets/sheet1.xml' },
    { id: 'rId2', type: 'styles', target: 'styles.xml' },
    { id: 'rId3', type: 'sharedStrings', target: 'sharedStrings.xml' },
  ]));
  add('xl/worksheets/sheet1.xml', sheet);
  add('xl/worksheets/_rels/sheet1.xml.rels', rels([{ id: 'rId1', type: 'drawing', target: '../drawings/drawing1.xml' }]));
  add('xl/drawings/drawing1.xml', `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">`
    + `<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>${emu(1.5)}</xdr:rowOff></xdr:from><xdr:ext cx="${emu(lw)}" cy="${emu(lh)}"/>`
    + `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo" descr="${esc(b.name)} logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
    + '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
    + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(lw)}" cy="${emu(lh)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`
    + '<xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>');
  add('xl/drawings/_rels/drawing1.xml.rels', rels([{ id: 'rId1', type: 'image', target: '../media/logo.png' }]));
  add('xl/media/logo.png', b.logo.png);
  add('xl/styles.xml', st.xml());
  // Strings are collected while the sheet is written, so this comes after it.
  add('xl/sharedStrings.xml', `${XML}<sst xmlns="${MAIN}" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`);

  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(b.name)} invoice template</dc:title><dc:creator>${esc(b.name)}</dc:creator><cp:lastModifiedBy>Branding Studio</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  add('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Branding Studio</Application></Properties>`);
  add('_rels/.rels', rels([
    { id: 'rId1', type: 'officeDocument', target: 'xl/workbook.xml' },
    { id: 'rId2', type: `${PKG_REL}/metadata/core-properties`, target: 'docProps/core.xml' },
    { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' },
  ]));
  const SM = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  add('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    + `<Override PartName="/xl/workbook.xml" ContentType="${SM}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SM}.worksheet+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="${SM}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${SM}.sharedStrings+xml"/>`
    + '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + '</Types>');
  return [files[files.length - 1], ...files.slice(0, -1)];
}
