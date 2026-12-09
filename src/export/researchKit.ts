/**
 * The research kit as a Word document (.docx, for Word, Pages and Google Docs), in the brand's
 * typefaces with its logo: the interview guide with room for notes, the survey with its answer
 * options, the shelf-visit sheet with a table to fill in on the shop floor, and, once there are
 * findings, what was heard, theme by theme.
 */
import type { Project } from '../model/types';
import { brandDocFiles, type DocBlock } from './docx';
import { officeBrand } from './officeBrand';
import { DOCX_TYPE } from './letterTemplate';
import { zipFiles } from '../lib/zip';
import { mix } from '../lib/color';
import { getFamily } from '../engine/fonts';
import { KIND_LABEL, interviewGuide, shelfSheet, surveyQuestions, themesOf, unquote } from '../engine/research';

export function researchKitBlocks(project: Project): DocBlock[] {
  const name = project.brand.name || 'The brand';
  const g = interviewGuide(project);
  const survey = surveyQuestions(project);
  const shelf = shelfSheet(project);
  const themes = themesOf(project.research);
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const out: DocBlock[] = [
    { t: 'title', text: 'Research kit', sub: `${name}   ·   ${date}` },
    { t: 'p', text: `Three ways to test ${name}’s strategy with real people before it is signed off: an hour’s conversation with a customer, a survey to put online, and a visit to the shelf where the brand will sit. Bring back what you hear, word for word where you can, and sort it into themes.` },
  ];

  // Interview guide
  out.push({ t: 'h1', text: 'Interview guide', aside: `${g.minutes} minutes` });
  out.push({ t: 'h2', text: 'What it must answer' }, { t: 'bullets', items: g.objectives });
  out.push({ t: 'h2', text: 'Who to talk to' }, { t: 'bullets', items: g.recruit });
  let n = 0;
  for (const sec of g.sections) {
    out.push({ t: 'h2', text: `${sec.title}   ·   ${sec.minutes} min` });
    if (sec.note) out.push({ t: 'note', text: sec.note });
    for (const q of sec.questions) out.push({ t: 'q', n: ++n, text: q.q, probes: q.probes, lines: 2 });
  }

  // Survey
  out.push({ t: 'h1', text: 'Survey', aside: `${survey.length} questions · about four minutes`, newPage: true });
  out.push({ t: 'note', text: 'Put it online (Google Forms, Typeform, SurveyMonkey) and send it to people who buy the category, not only to people who know the brand. A hundred answers say a lot; thirty start to.' });
  survey.forEach((x, i) => {
    if (x.note) out.push({ t: 'note', text: x.note });
    out.push({
      t: 'q', n: i + 1, text: x.q,
      options: x.kind === 'one' || x.kind === 'many' ? x.options : undefined, multi: x.kind === 'many',
      scale: x.kind === 'scale' && x.options ? [x.options[0], x.options[1]] : undefined,
      lines: x.kind === 'open' ? 2 : 0,
    });
  });

  // Shelf visit
  out.push({ t: 'h1', text: 'Shelf visit', aside: 'One sheet per shop', newPage: true });
  out.push({ t: 'fields', items: ['Shop and town', 'Date and time', 'Visited by'] });
  out.push({ t: 'h2', text: 'Where to go' }, { t: 'bullets', items: shelf.places });
  out.push({ t: 'h2', text: 'On the shelf' }, { t: 'check', items: shelf.checklist });
  const blank = shelf.columns.map(() => '');
  out.push({ t: 'table', head: shelf.columns, rows: [...shelf.rows.map((r) => [r, ...blank.slice(1)]), blank, blank, blank], widths: [2.4, 1, 1.5, 1, 1.2, 1.3, 2.6], rowH: 11 });
  out.push({ t: 'h2', text: 'After the visit' });
  shelf.questions.forEach((q, i) => out.push({ t: 'q', n: i + 1, text: q, lines: 3 }));

  // What we heard
  if (themes.length) {
    out.push({ t: 'h1', text: 'What we heard', aside: `${project.research?.notes.length ?? 0} notes`, newPage: true });
    for (const th of themes) {
      out.push({ t: 'h2', text: `${th.name}   ·   ${th.notes.length}` });
      if (th.insight) out.push({ t: 'note', text: th.insight });
      out.push({ t: 'bullets', items: th.notes.map((x) => `${x.quote ? `“${unquote(x.text)}”` : x.text}${x.source.trim() ? `  (${x.source.trim()}, ${KIND_LABEL[x.kind].toLowerCase()})` : ''}`) });
    }
  }
  return out;
}

export async function researchKitDocx(project: Project): Promise<Blob> {
  const b = await officeBrand(project);
  const files = brandDocFiles({
    name: b.name,
    colors: { ink: b.colors.ink, heading: b.colors.heading, rule: b.colors.rule, muted: b.colors.muted, tint: mix(b.colors.heading, '#ffffff', 0.86) },
    fonts: b.fonts, page: b.page, logo: b.logo,
    fontKinds: { [b.fonts.headline]: getFamily(project.brand.fonts.headline).category, [b.fonts.body]: getFamily(project.brand.fonts.body).category },
  }, 'Research kit', researchKitBlocks(project));
  const zip = await zipFiles(files.map((f) => ({ name: f.name, data: f.data })));
  return new Blob([zip], { type: DOCX_TYPE });
}
