/**
 * Identity › Research: the fieldwork behind the strategy. An interview guide, a survey and a
 * shelf-visit sheet written for the brand (from its category, personas, competitors, map, claim
 * and tone), to copy or download as one Word document; and the findings: notes of what was heard
 * or seen, sorted into themes, each with what it means for the brand. A quote can become a
 * persona's quote; the themes make the brand book's "What we heard" page.
 */
import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronUp, ClipboardList, Copy, FileDown, Mic, Plus, Quote, Store, X } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandResearch, ResearchKind, ResearchNote } from '../model/types';
import {
  KIND_LABEL, guideText, interviewGuide, isArchetype, looksQuoted, researchReach, shelfSheet, shelfText, suggestedThemes,
  surveyQuestions, surveyText, themesOf, unquote,
} from '../engine/research';
import { strategyOf, type ResolvedStrategy } from '../engine/strategy';
import { uid } from '../lib/random';
import { Button, Segmented } from './controls';
import { downloadBlob, safeName } from './projectIO';

type Tab = 'guide' | 'survey' | 'shelf' | 'heard';
const caption = 'mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400';
const field = 'rounded-lg border border-ink-600 bg-ink-900 px-3 py-1.5 text-[13px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric';
const KINDS: ResearchKind[] = ['interview', 'survey', 'shelf', 'desk'];
const SHORT: Record<ResearchKind, string> = { interview: 'Interview', survey: 'Survey', shelf: 'Shelf', desk: 'Desk' };
const SOURCE_HINT: Record<ResearchKind, string> = {
  interview: 'Who said it (Ana, 34, runs a café)', survey: 'Which survey (Online, 120 people)', shelf: 'Where (Mercadona, Valencia)', desk: 'Where it’s from (a report, a review)',
};

function CopyButton({ text, label }: { text: () => string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button onClick={() => { void navigator.clipboard.writeText(text()).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }); }}>
      {done ? <Check size={12} /> : <Copy size={12} />} {done ? 'Copied' : label}
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/* The kits                                                                    */
/* -------------------------------------------------------------------------- */

function GuideTab() {
  const project = useStore((st) => st.project);
  const g = useMemo(() => interviewGuide(project), [project]);
  let n = 0;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div>
          <span className={caption}>What it must answer</span>
          <ul className="space-y-1.5 text-[12px] leading-snug text-ink-200">{g.objectives.map((o, i) => <li key={i} className="flex gap-2"><span className="text-rubric">{i + 1}</span><span>{o}</span></li>)}</ul>
        </div>
        <div>
          <span className={caption}>Who to talk to</span>
          <ul className="space-y-1.5 text-[12px] leading-snug text-ink-300">{g.recruit.map((o, i) => <li key={i} className="flex gap-2"><span className="text-ink-500">•</span><span>{o}</span></li>)}</ul>
        </div>
        <CopyButton text={() => guideText(useStore.getState().project)} label="Copy the guide" />
      </div>
      <ol className="relative space-y-4 border-l border-ink-700 pl-5">
        {g.sections.map((sec) => (
          <li key={sec.title} className="relative">
            <span className="absolute -left-[25px] top-1 h-2 w-2 rounded-full bg-rubric ring-4 ring-ink-850" />
            <div className="flex items-baseline gap-2">
              <span className="text-[13px] font-semibold text-ink-100">{sec.title}</span>
              <span className="text-[11px] tabular-nums text-ink-500">{sec.minutes} min</span>
            </div>
            {sec.note && <p className="mt-1 rounded-md border-l-2 border-ink-600 pl-2 text-[11.5px] italic leading-snug text-ink-400">{sec.note}</p>}
            <ol className="mt-1.5 space-y-1.5">
              {sec.questions.map((q) => (
                <li key={q.q} className="flex gap-2 text-[12.5px] leading-snug text-ink-100">
                  <span className="w-4 shrink-0 text-right tabular-nums text-ink-500">{++n}</span>
                  <span>{q.q}{q.probes && <span className="mt-0.5 block text-[11.5px] text-ink-400">{q.probes.join('  ·  ')}</span>}</span>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SurveyTab() {
  const project = useStore((st) => st.project);
  const qs = useMemo(() => surveyQuestions(project), [project]);
  const kind = { one: 'Choose one', many: 'Choose any', scale: '1 to 5', open: 'Short answer' } as const;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="flex-1 text-[11.5px] text-ink-400">Ten questions, about four minutes. Paste it into Google Forms, Typeform or SurveyMonkey and send it to people who buy the category, not only to people who know the brand.</p>
        <CopyButton text={() => surveyText(useStore.getState().project)} label="Copy for a form" />
      </div>
      <ol className="grid gap-2 md:grid-cols-2">
        {qs.map((x, i) => (
          <li key={i} className="rounded-xl border border-ink-700 bg-ink-900/40 p-3">
            <div className="flex gap-2">
              <span className="text-[12px] font-semibold tabular-nums text-rubric">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium leading-snug text-ink-100">{x.q}</div>
                <div className="mt-0.5 text-[10.5px] uppercase tracking-[0.1em] text-ink-500">{kind[x.kind]}</div>
                {x.note && <p className="mt-1 text-[11px] italic leading-snug text-ink-400">{x.note}</p>}
                {x.kind === 'scale' && x.options && (
                  <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-ink-400">
                    <span>{x.options[0]}</span>
                    {[1, 2, 3, 4, 5].map((v) => <span key={v} className="grid h-5 w-5 place-items-center rounded-full border border-ink-600 text-[10px] text-ink-300">{v}</span>)}
                    <span>{x.options[1]}</span>
                  </div>
                )}
                {(x.kind === 'one' || x.kind === 'many') && x.options && (
                  <div className="mt-2 flex flex-wrap gap-1">{x.options.map((o) => <span key={o} className={clsx('border border-ink-600 px-2 py-0.5 text-[11px] text-ink-300', x.kind === 'one' ? 'rounded-full' : 'rounded')}>{o}</span>)}</div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ShelfTab() {
  const project = useStore((st) => st.project);
  const sh = useMemo(() => shelfSheet(project), [project]);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div>
          <span className={caption}>Where to go</span>
          <div className="flex flex-wrap gap-1">{sh.places.map((p) => <span key={p} className="rounded-full border border-ink-600 px-2.5 py-0.5 text-[11.5px] text-ink-200">{p}</span>)}</div>
        </div>
        <div>
          <span className={caption}>On the shelf</span>
          <ul className="space-y-1.5 text-[12px] leading-snug text-ink-300">{sh.checklist.map((c) => <li key={c} className="flex gap-2"><span className="mt-[3px] h-3 w-3 shrink-0 rounded-[3px] border border-ink-500" /><span>{c}</span></li>)}</ul>
        </div>
        <CopyButton text={() => shelfText(useStore.getState().project)} label="Copy the sheet" />
      </div>
      <div className="min-w-0 space-y-4">
        <div className="overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full min-w-[560px] border-collapse text-left text-[11.5px]">
            <thead><tr className="bg-ink-800">{sh.columns.map((c) => <th key={c} className="border-b border-ink-700 px-2.5 py-1.5 font-semibold text-ink-200">{c}</th>)}</tr></thead>
            <tbody>
              {[...sh.rows, ''].map((r, i) => (
                <tr key={i} className="border-b border-ink-800 last:border-0">
                  <td className={clsx('px-2.5 py-2', r ? 'text-ink-100' : 'text-ink-600')}>{r ? (isArchetype(r.replace(/ \(name it\)$/, '')) ? <>{r.replace(/ \(name it\)$/, '')} <span className="text-ink-500">(name it)</span></> : r) : 'Another brand'}</td>
                  {sh.columns.slice(1).map((c) => <td key={c} className="px-2.5 py-2"><span className="block h-px w-full bg-ink-700" /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <span className={caption}>After the visit</span>
          <ol className="space-y-1.5">{sh.questions.map((q, i) => <li key={i} className="flex gap-2 text-[12.5px] leading-snug text-ink-100"><span className="w-4 shrink-0 text-right tabular-nums text-ink-500">{i + 1}</span><span>{q}</span></li>)}</ol>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* What we heard                                                               */
/* -------------------------------------------------------------------------- */

const KIND_ICON: Record<ResearchKind, typeof Mic> = { interview: Mic, survey: ClipboardList, shelf: Store, desk: FileDown };

function NoteCard({ n, themes, personas, onTheme, onRemove, onPersona }: {
  n: ResearchNote; themes: string[]; personas: string[];
  onTheme: (t: string) => void; onRemove: () => void; onPersona: (i: number) => void;
}) {
  const Icon = KIND_ICON[n.kind];
  return (
    <div className="group rounded-lg border border-ink-700 bg-ink-900 p-2.5">
      <p className={clsx('text-[12.5px] leading-snug text-ink-100', n.quote && 'italic')}>{n.quote ? `“${unquote(n.text)}”` : n.text}</p>
      <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-ink-500">
        <Icon size={11} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate" title={`${KIND_LABEL[n.kind]}${n.source ? ` · ${n.source}` : ''}`}>{n.source || KIND_LABEL[n.kind]}</span>
        <select value={n.theme} onChange={(e) => onTheme(e.target.value)} title="Sort it under a theme"
          className="max-w-[110px] rounded border border-transparent bg-transparent text-[10.5px] text-ink-400 outline-none hover:border-ink-600 focus:border-rubric">
          <option value="">Not sorted</option>
          {themes.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        {n.quote && personas.length > 0 && (
          <select value="" onChange={(e) => { if (e.target.value !== '') onPersona(Number(e.target.value)); }} title="Make it a persona’s quote (Strategy)"
            className="w-6 appearance-none rounded border border-transparent bg-transparent text-center text-[10.5px] text-ink-400 opacity-0 outline-none transition hover:border-ink-600 focus:opacity-100 group-hover:opacity-100">
            <option value="">❝</option>
            {personas.map((p, i) => <option key={i} value={i}>{`${p}’s quote`}</option>)}
          </select>
        )}
        <button type="button" onClick={onRemove} title="Remove this note (⌘Z to undo)"
          className="rounded p-0.5 opacity-0 transition hover:bg-ink-700 hover:text-ink-200 focus:opacity-100 group-hover:opacity-100"><X size={11} /></button>
      </div>
    </div>
  );
}

function HeardTab() {
  const project = useStore((st) => st.project);
  const s = useStore.getState;
  const r = project.research;
  const notes = r?.notes ?? [];
  const themes = useMemo(() => themesOf(r), [r]);
  const strat = useMemo(() => strategyOf(project), [project]);
  const name = project.brand.name || 'the brand';
  const reach = researchReach(r);
  const themeNames = useMemo(() => [...new Set([...themes.map((t) => t.name), ...suggestedThemes(project)])], [themes, project]);
  const personas = strat.personas.map((p) => p.name.trim() || 'Unnamed');

  const [kind, setKindRaw] = useState<ResearchKind>('interview');
  const [verbatim, setVerbatim] = useState(true);
  const setKind = (k: ResearchKind) => { setKindRaw(k); setVerbatim(k === 'interview'); };
  const [source, setSource] = useState('');
  const [text, setText] = useState('');
  const [theme, setTheme] = useState('');
  const textRef = useRef<HTMLTextAreaElement>(null);

  const edit = (fn: (d: BrandResearch) => void) => s().update((d) => {
    if (!d.research) d.research = { notes: [] };
    fn(d.research);
    if (!d.research.notes.length && !Object.values(d.research.insights ?? {}).some((v) => v.trim())) delete d.research;
  });
  const add = () => {
    const t = text.trim();
    if (!t) return;
    const note: ResearchNote = { id: uid('rn_'), kind, source: source.trim(), text: looksQuoted(t) ? unquote(t) : t, quote: looksQuoted(t) || verbatim, theme: theme.trim() };
    edit((d) => { d.notes.push(note); });
    setText('');
    textRef.current?.focus();
  };
  const setPersonaQuote = (i: number, quote: string) => {
    const next: ResolvedStrategy = structuredClone(strategyOf(s().project));
    if (!next.personas[i]) return;
    next.personas[i].quote = quote;
    s().update((d) => { d.strategy = next; });
    s().notify(`${next.personas[i].name || 'The persona'} now says it, in Strategy and the brand book — ⌘Z to undo.`);
  };

  const unsorted = notes.filter((n) => !n.theme.trim());
  const groups = [...(unsorted.length ? [{ name: '', notes: unsorted, insight: '' }] : []), ...themes];

  return (
    <div>
      {/* Add a note */}
      <div className="rounded-xl border border-ink-700 bg-ink-900/40 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-[280px]"><Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: SHORT[k], title: KIND_LABEL[k] }))} /></div>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder={SOURCE_HINT[kind]} maxLength={80} className={clsx(field, 'min-w-[200px] flex-1 !py-1 text-[12px]')} />
          <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Theme (optional)" list="research-themes" maxLength={40} className={clsx(field, 'w-48 !py-1 text-[12px]')} />
          <datalist id="research-themes">{themeNames.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div className="mt-2 flex items-end gap-2">
          <textarea ref={textRef} value={text} rows={2} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } }}
            placeholder={kind === 'interview' ? 'What they said, word for word where you can' : kind === 'survey' ? 'What the answers say (“62% pick taste first”)' : kind === 'shelf' ? 'What you saw (“Every pack is white and green”)' : 'What you found'}
            className={clsx(field, 'min-w-0 flex-1 resize-y text-[12.5px] leading-snug')} />
          <button type="button" onClick={() => setVerbatim((v) => !v)} aria-pressed={verbatim} title="Said word for word: set in quotation marks, and can become a persona’s quote"
            className={clsx('flex h-7 items-center gap-1 rounded-[5px] border px-2 text-[11px] transition', verbatim ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-400 hover:text-ink-200')}>
            <Quote size={11} /> Word for word
          </button>
          <Button variant="primary" onClick={add} disabled={!text.trim()} title="Add the note (⌘↵)"><Plus size={12} /> Add</Button>
        </div>
        <p className="mt-1.5 text-[10.5px] text-ink-500">Sort each note under a theme: what comes up again and again is what matters.</p>
      </div>

      {notes.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-ink-600 px-5 py-8 text-center">
          <Quote size={18} className="mx-auto text-ink-500" />
          <p className="mx-auto mt-2 max-w-md text-[12px] leading-snug text-ink-400">
            Nothing yet. Run the interviews and shelf visits, put the survey out, then write down what you hear and see here. The themes and the best quotes make the brand book’s “What we heard” page.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[11.5px] text-ink-400">
            {reach.interview > 0 && <span><b className="text-[15px] font-semibold text-ink-100">{reach.interview}</b> {reach.interview === 1 ? 'person' : 'people'} interviewed</span>}
            {reach.shelf > 0 && <span><b className="text-[15px] font-semibold text-ink-100">{reach.shelf}</b> {reach.shelf === 1 ? 'shop' : 'shops'} visited</span>}
            {reach.survey > 0 && <span><b className="text-[15px] font-semibold text-ink-100">{reach.survey}</b> survey {reach.survey === 1 ? 'finding' : 'findings'}</span>}
            {reach.desk > 0 && <span><b className="text-[15px] font-semibold text-ink-100">{reach.desk}</b> from desk research</span>}
            <span className="ml-auto">{themes.length} {themes.length === 1 ? 'theme' : 'themes'}{unsorted.length ? `, ${unsorted.length} not sorted yet` : ''}</span>
          </div>
          <div className="mt-3 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => (
              <div key={g.name || '_unsorted'} className={clsx('flex flex-col gap-2 rounded-xl border p-3', g.name ? 'border-ink-700 bg-ink-800/40' : 'border-dashed border-ink-600')}>
                <div className="flex items-baseline gap-2">
                  <span className={clsx('text-[13px] font-semibold', g.name ? 'text-ink-100' : 'text-ink-400')}>{g.name || 'Not sorted yet'}</span>
                  <span className="text-[11px] tabular-nums text-ink-500">{g.notes.length}</span>
                </div>
                {g.name && (
                  <textarea value={r?.insights?.[g.name] ?? ''} rows={2} placeholder={`What it means for ${name}`}
                    onChange={(e) => edit((d) => { d.insights = { ...(d.insights ?? {}), [g.name]: e.target.value }; })}
                    className="w-full resize-none rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[12px] leading-snug text-rubric outline-none placeholder:text-ink-500 hover:border-ink-600 focus:border-rubric focus:bg-ink-900" />
                )}
                {g.notes.map((n) => (
                  <NoteCard key={n.id} n={n} themes={themeNames} personas={personas}
                    onTheme={(t) => edit((d) => { const x = d.notes.find((k) => k.id === n.id); if (x) x.theme = t; })}
                    onRemove={() => edit((d) => { d.notes = d.notes.filter((k) => k.id !== n.id); })}
                    onPersona={(i) => setPersonaQuote(i, unquote(n.text))} />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The card                                                                    */
/* -------------------------------------------------------------------------- */

export function ResearchCard() {
  const project = useStore((st) => st.project);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('guide');
  const [busy, setBusy] = useState(false);
  const name = project.brand.name || 'the brand';
  const notes = project.research?.notes.length ?? 0;
  const themes = themesOf(project.research).length;

  const download = async () => {
    setBusy(true);
    try {
      const { researchKitDocx } = await import('../export/researchKit');
      const p = useStore.getState().project;
      downloadBlob(await researchKitDocx(p), `${safeName(p.brand.name)}-research-kit.docx`);
    } catch (e) {
      console.error(e);
      useStore.getState().notify('Couldn’t write the research kit.', 'error');
    } finally { setBusy(false); }
  };

  if (!open) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-ink-700 bg-ink-850 px-5 py-4">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Research</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">
            Test the strategy with real people: an interview guide, a survey and a shelf-visit sheet written for {name}, and a place to sort what you hear into themes.
            {notes > 0 && <> <span className="text-ink-200">{notes} {notes === 1 ? 'note' : 'notes'}{themes ? ` in ${themes} ${themes === 1 ? 'theme' : 'themes'}` : ''}.</span></>}
          </p>
        </div>
        <Button variant="primary" onClick={() => { setOpen(true); if (notes) setTab('heard'); }}><Mic size={12} /> {notes ? 'Open research' : 'Plan research'}</Button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Research</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">Written from the strategy as it stands: change the personas, competitors or map and the questions follow. Download the kit to edit it in Word, Pages or Google Docs, or to print it for fieldwork.</p>
        </div>
        <Button onClick={() => void download()} disabled={busy} title="The interview guide, survey and shelf-visit sheet, with what you’ve heard so far (.docx)"><FileDown size={12} /> {busy ? 'Writing…' : 'Research kit'}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)} title="Fold the research card away"><ChevronUp size={12} /></Button>
      </div>
      <div className="mb-4 max-w-[560px]">
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'guide', label: <><Mic size={11} /> Interview guide</> },
          { value: 'survey', label: <><ClipboardList size={11} /> Survey</> },
          { value: 'shelf', label: <><Store size={11} /> Shelf visit</> },
          { value: 'heard', label: <><Quote size={11} /> What we heard{notes ? ` · ${notes}` : ''}</> },
        ]} />
      </div>
      {tab === 'guide' && <GuideTab />}
      {tab === 'survey' && <SurveyTab />}
      {tab === 'shelf' && <ShelfTab />}
      {tab === 'heard' && <HeardTab />}
    </section>
  );
}
