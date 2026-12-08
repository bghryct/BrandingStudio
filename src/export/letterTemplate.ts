/**
 * The brand's letter template (.docx, for Word, Pages and Google Docs): the brand facts and logo
 * gathered here in the browser, the file written by docx.ts.
 */
import type { Project } from '../model/types';
import { docxFiles, type LetterFile } from './docx';
import { officeBrand } from './officeBrand';
import { zipFiles } from '../lib/zip';

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** The template's files (before zipping). */
export async function brandLetterFiles(project: Project): Promise<LetterFile[]> {
  const b = await officeBrand(project);
  return docxFiles({
    name: b.name,
    colors: { ink: b.colors.ink, rule: b.colors.rule, heading: b.colors.heading, muted: b.colors.muted },
    fonts: b.fonts,
    contact: b.contact,
    page: b.page,
    logo: b.logo,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  });
}

/** The template as a .docx file. */
export async function brandLetterTemplate(project: Project): Promise<Blob> {
  const zip = await zipFiles((await brandLetterFiles(project)).map((f) => ({ name: f.name, data: f.data })));
  return new Blob([zip], { type: DOCX_TYPE });
}
