/**
 * Identity › Naming › Name check: domains looked up live, the trademark classes and searches for
 * the category, social handles to open, and screening against the competitors on the strategy
 * map. For the current name or any shortlisted one.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, Check, CircleCheck, Copy, ExternalLink, Globe, Info, Loader2, RefreshCw, ShieldCheck, AtSign } from 'lucide-react';
import { useStore } from '../store/store';
import { strategyOf } from '../engine/strategy';
import {
  BY_HAND, COUNTRY_TLDS, GENERIC_TLDS, checkDomains, domainKey, forgetDomains, domainVariants, handleLinks, handleOf, screenName,
  trademarkClasses, trademarkSearches, type DomainStatus,
} from '../engine/nameCheck';
import { Button } from './controls';

const caption = 'mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400';
const chip = (on: boolean) => clsx(
  'rounded-full border px-2.5 py-0.5 text-[11.5px] transition',
  on ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-300 hover:border-ink-400',
);

function Status({ s }: { s: DomainStatus | 'checking' | undefined }) {
  if (s === 'checking' || s === undefined) return <span className="flex items-center gap-1 text-ink-500"><Loader2 size={11} className="animate-spin" /> Checking</span>;
  if (s === 'free') return <span className="flex items-center gap-1 font-medium text-[#6fd39a]"><CircleCheck size={11} /> Looks free</span>;
  if (s === 'taken') return <span className="text-ink-400">Taken</span>;
  return <span className="text-ink-500" title="The registry didn’t answer: try again in a minute">Couldn’t check</span>;
}

export function NameCheck({ names, category, initial }: { names: string[]; category: string; initial?: string }) {
  const project = useStore((st) => st.project);
  const [name, setName] = useState(initial ?? names[0] ?? '');
  const [country, setCountry] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, DomainStatus | 'checking'>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const run = useRef<AbortController | null>(null);
  const lastRound = useRef(0);

  useEffect(() => { if (initial) setName(initial); }, [initial]);

  const key = domainKey(name);
  const variants = useMemo(() => domainVariants(name, category), [name, category]);
  const domains = useMemo(() => key ? [...[...GENERIC_TLDS, ...country].map((t) => `${key}.${t}`), ...variants.map((v) => `${v}.com`)] : [], [key, country, variants]);
  const competitors = strategyOf(project).competitors.map((c) => c.name);
  const screening = useMemo(() => screenName(name, competitors), [name, competitors.join('|')]);
  const handle = handleOf(name);

  // Look the domains up when the name or the markets change (after a pause while typing).
  useEffect(() => {
    if (!domains.length) return;
    run.current?.abort();
    const ac = new AbortController();
    run.current = ac;
    const again = round !== lastRound.current;
    lastRound.current = round;
    if (again) forgetDomains(domains);
    const t = setTimeout(() => {
      setResults((r) => ({ ...r, ...Object.fromEntries(domains.filter((d) => again || !r[d] || r[d] === 'unknown').map((d) => [d, 'checking' as const])) }));
      void checkDomains(domains, (d, s) => { if (!ac.signal.aborted) setResults((r) => ({ ...r, [d]: s })); }, ac.signal);
    }, 450);
    return () => { clearTimeout(t); ac.abort(); };
  }, [domains.join('|'), round]);

  const copyName = (label: string) => {
    void navigator.clipboard.writeText(name.trim()).then(() => { setCopied(label); setTimeout(() => setCopied(null), 1800); });
  };
  const main = `${key}.com`;
  const others = domains.filter((d) => d.startsWith(`${key}.`) && d !== main);
  const alts = variants.map((v) => `${v}.com`);
  const free = domains.filter((d) => results[d] === 'free').length;
  const pending = domains.some((d) => results[d] === 'checking' || results[d] === undefined);

  return (
    <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-100"><ShieldCheck size={14} className="text-rubric" /> Name check</span>
        <div className="flex flex-wrap gap-1">
          {names.map((n) => <button key={n} type="button" className={chip(n === name)} onClick={() => setName(n)}>{n}</button>)}
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Any name"
          className="ml-auto w-44 rounded-lg border border-ink-600 bg-ink-900 px-2.5 py-1 text-[12px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric" />
        <Button variant="ghost" onClick={() => setRound((v) => v + 1)} title="Look the domains up again"><RefreshCw size={12} /></Button>
      </div>

      {!key ? <p className="mt-3 text-[12px] text-ink-400">Type a name to check it.</p> : (
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {/* Domains */}
          <div>
            <span className={caption}><Globe size={10} className="mr-1 inline -translate-y-px" />Domains {!pending && <span className="normal-case tracking-normal text-ink-500">· {free} of {domains.length} look free</span>}</span>
            <div className={clsx('flex items-center gap-3 rounded-lg border px-3 py-2', results[main] === 'free' ? 'border-[#6fd39a]/50 bg-[#6fd39a]/[0.06]' : 'border-ink-700')}>
              <span className="min-w-0 flex-1 truncate font-mono text-[14px] text-ink-100">{main}</span>
              <span className="text-[11.5px]"><Status s={results[main]} /></span>
              {results[main] === 'taken' && <a href={`https://${main}`} target="_blank" rel="noreferrer noopener" title="See who has it" className="rounded p-1 text-ink-500 hover:bg-ink-700 hover:text-ink-200"><ExternalLink size={11} /></a>}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              {others.map((d) => (
                <div key={d} className="flex items-center gap-2 text-[11.5px]">
                  <span className="min-w-0 flex-1 truncate font-mono text-ink-300">.{d.slice(key.length + 1)}</span>
                  <Status s={results[d]} />
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[10.5px] text-ink-500">Selling in</span>
              {COUNTRY_TLDS.map((c) => (
                <button key={c.tld} type="button" className={chip(country.includes(c.tld))} title={`Check .${c.tld}`}
                  onClick={() => setCountry((v) => (v.includes(c.tld) ? v.filter((x) => x !== c.tld) : [...v, c.tld]))}>{c.label}</button>
              ))}
            </div>
            {alts.length > 0 && (
              <div className="mt-3">
                <span className="text-[10.5px] text-ink-500">If {main} is gone</span>
                <div className="mt-1 space-y-0.5">
                  {alts.map((d) => <div key={d} className="flex items-center gap-2 text-[11.5px]"><span className="min-w-0 flex-1 truncate font-mono text-ink-300">{d}</span><Status s={results[d]} /></div>)}
                </div>
              </div>
            )}
            <p className="mt-2.5 text-[10.5px] leading-snug text-ink-500">
              No public lookup for {BY_HAND.map((b, i) => <span key={b.tld}>{i ? ', ' : ''}<a href={b.url} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:text-ink-200 hover:underline">.{b.tld}</a></span>)}: check those at the registry. A domain that looks free can still be reserved or sold at a premium.
            </p>
          </div>

          {/* Trademarks, handles, screening */}
          <div className="space-y-4">
            <div>
              <span className={caption}>Trademarks</span>
              <div className="flex flex-wrap gap-1.5">
                {trademarkClasses(category).map((c) => (
                  <span key={c.n} className="rounded-md border border-ink-600 px-2 py-0.5 text-[11px] text-ink-300"><b className="font-semibold text-ink-100">Class {c.n}</b> {c.what}</span>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {trademarkSearches(name.trim()).map((t) => (
                  <a key={t.label} href={t.url} target="_blank" rel="noreferrer noopener" onClick={() => { if (t.copy) copyName(t.label); }}
                    title={t.copy ? `Opens ${t.label}’s search and copies the name: paste it into the search box` : `Search ${t.label} for ${name.trim()}`}
                    className="group flex items-center gap-2 rounded-lg border border-ink-700 px-2.5 py-1.5 transition hover:border-ink-500">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-medium text-ink-100">{t.label}</span>
                      <span className="block truncate text-[10.5px] text-ink-500">{copied === t.label ? 'Name copied: paste it in' : t.where}</span>
                    </span>
                    {copied === t.label ? <Check size={12} className="text-[#6fd39a]" /> : t.copy ? <Copy size={11} className="text-ink-500 group-hover:text-ink-200" /> : <ExternalLink size={11} className="text-ink-500 group-hover:text-ink-200" />}
                  </a>
                ))}
              </div>
              <p className="mt-1.5 text-[10.5px] leading-snug text-ink-500">Search the classes above in every market you sell in. A clear search is where a trademark lawyer starts, not a clearance.</p>
            </div>

            <div>
              <span className={caption}><AtSign size={10} className="mr-1 inline -translate-y-px" />Handles <span className="font-mono normal-case tracking-normal text-ink-300">@{handle}</span></span>
              <div className="flex flex-wrap gap-1">
                {handleLinks(handle).map((h) => (
                  <a key={h.label} href={h.url} target="_blank" rel="noreferrer noopener" title={`Open ${h.url} to see whether it’s taken`}
                    className="flex items-center gap-1 rounded-full border border-ink-600 px-2.5 py-0.5 text-[11.5px] text-ink-300 transition hover:border-ink-400 hover:text-ink-100">{h.label} <ExternalLink size={9} /></a>
                ))}
              </div>
            </div>

            <div>
              <span className={caption}>Screening</span>
              <ul className="space-y-1">
                {screening.map((sc, i) => (
                  <li key={i} className="flex gap-2 text-[11.5px] leading-snug">
                    {sc.level === 'warn' ? <AlertTriangle size={12} className="mt-px shrink-0 text-[#f2b84b]" /> : sc.level === 'ok' ? <CircleCheck size={12} className="mt-px shrink-0 text-[#6fd39a]" /> : <Info size={12} className="mt-px shrink-0 text-ink-500" />}
                    <span className={sc.level === 'warn' ? 'text-ink-100' : 'text-ink-300'}>{sc.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
