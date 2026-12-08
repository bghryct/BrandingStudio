/**
 * The brand's invoice template (.xlsx, for Excel, Numbers and Google Sheets): the brand facts and
 * logo gathered here in the browser, the file written by xlsx.ts.
 */
import type { Project } from '../model/types';
import { invoiceFiles, type InvoiceFile } from './xlsx';
import { officeBrand } from './officeBrand';
import { mix } from '../lib/color';
import { zipFiles } from '../lib/zip';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The template's files (before zipping). */
export async function brandInvoiceFiles(project: Project): Promise<InvoiceFile[]> {
  const b = await officeBrand(project);
  const c = b.colors;
  const now = new Date();
  return invoiceFiles({
    name: b.name,
    colors: { ink: c.ink, heading: c.heading, muted: c.muted, head: c.primary, headInk: c.onPrimary, tint: mix(c.primary, '#ffffff', 0.93), line: mix(c.ink, '#ffffff', 0.86) },
    fonts: b.fonts,
    contact: b.contact,
    page: b.page,
    logo: b.logo,
    today: { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() },
  });
}

/** The template as an .xlsx file. */
export async function brandInvoiceTemplate(project: Project): Promise<Blob> {
  const zip = await zipFiles((await brandInvoiceFiles(project)).map((f) => ({ name: f.name, data: f.data })));
  return new Blob([zip], { type: XLSX_TYPE });
}
