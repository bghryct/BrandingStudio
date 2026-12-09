/**
 * The launch kit: everything the launch plan needs in one ZIP. Every artwork it uses once (PNG,
 * or the motion version for Reels and TikTok), the calendar (.ics) to import into Google, Apple
 * or Outlook calendars, the spreadsheet (.csv) for a scheduling tool, and the run sheet, day by
 * day. The file names in the calendar and spreadsheet are the ones in the Artwork folder.
 */
import type { Project } from '../model/types';
import { artFileName, planArtwork, planCsv, planIcs, planText, type Slot } from '../engine/launchPlan';
import { zipFiles, type ZipData } from '../lib/zip';

const slug = (s: string) => (s || 'brand').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'brand';

export const launchFileBase = (project: Project) => `${slug(project.brand.name)}-launch`;

const README = (name: string, ext: string) => `${name} · launch kit

  run-sheet.txt        The plan, day by day: what goes out, where, when, with which artwork and words.
  calendar.ics         The plan as calendar events. Import it into Google Calendar (Settings ›
                       Import & export), Apple Calendar (File › Import) or Outlook (Add calendar ›
                       Upload from file). Times are local to wherever the calendar is.
  plan.csv             The plan as a spreadsheet: date, time, channel, artwork file and words, for
                       Excel, Numbers, Google Sheets or a scheduling tool's bulk upload.
  Artwork/             Each image once, at the platform's size (PNG), and the motion version of
                       the story artwork for Reels and TikTok (${ext.toUpperCase()}).
`;

export async function launchKitZip(project: Project, slots: Slot[], onProgress?: (text: string) => void, signal?: AbortSignal): Promise<Blob> {
  const { getVideoSupport } = await import('./video');
  const support = await getVideoSupport();
  const fmt = support.mp4 ? 'mp4' : support.webm ? 'webm' : 'gif';
  const art = planArtwork(project, slots);
  const files: { name: string; data: ZipData; compress?: boolean }[] = [];
  const total = art.reduce((n, a) => n + (a.still ? 1 : 0) + (a.video ? 1 : 0), 0);
  let done = 0;
  const tick = () => onProgress?.(`Artwork ${Math.min(total, done + 1)} of ${total}…`);
  const { exportSocialImage } = await import('./social');
  for (const a of art) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (a.still) {
      tick();
      const r = await exportSocialImage(project, a.product, { format: 'png', scale: 1 });
      files.push({ name: `Artwork/${artFileName(project, a.product, 'png')}`, data: r.blob, compress: false });
      done++;
    }
    if (a.video) {
      tick();
      const { exportPostMotion } = await import('./postMotion');
      const r = await exportPostMotion(project, a.product, { style: 'rise', seconds: 6, ending: 'hold', format: fmt, signal });
      files.push({ name: `Artwork/${artFileName(project, a.product, fmt)}`, data: r.blob, compress: false });
      done++;
    }
  }
  onProgress?.('Packing…');
  const name = project.brand.name.trim() || 'Brand';
  files.unshift(
    { name: 'README.txt', data: README(name, fmt) },
    { name: 'run-sheet.txt', data: planText(project, slots, fmt) },
    { name: 'calendar.ics', data: planIcs(project, slots, fmt) },
    { name: 'plan.csv', data: planCsv(project, slots, fmt) },
  );
  return zipFiles(files, `${name} launch kit`);
}
