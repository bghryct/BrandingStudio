/**
 * Identity › Naming: brand name ideas from a short brief (what it is, a few keywords, a category
 * and one or two personality words), sorted the way a naming studio presents a long list: real
 * words, compounds, blends, borrowed words, coined names and descriptive names. Each idea says
 * why it might work; the user stars the ones worth keeping and can try any of them as the name.
 *
 * The brief and the shortlist are saved with the project (project.naming).
 */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronUp, Search, ShieldCheck, Shuffle, Sparkles, Star, X } from 'lucide-react';
import { useStore } from '../store/store';
import type { BrandKit, NamingBrief } from '../model/types';
import { renameKit } from '../model/brandOps';
import { brandCopy } from '../model/brands';
import { cssFamily } from '../engine/fonts';
import { CATEGORIES, PERSONALITIES, type Personality } from '../engine/directions';
import { NAME_KINDS, guessCategory, nameIdeas, type NameIdea, type NameKind } from '../engine/naming';
import { Button } from './controls';
import { NameCheck } from './NameCheck';

const chip = (on: boolean) => clsx(
  'rounded-full border px-3 py-1 text-[12px] transition',
  on ? 'border-rubric bg-rubric/15 text-ink-100' : 'border-ink-600 text-ink-300 hover:border-ink-400',
);

const field = 'w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-1.5 text-[13px] text-ink-100 outline-none placeholder:text-ink-500 focus:border-rubric';

const caption = 'mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-400';

/** A web search for the name, to see who already uses it. */
const searchUrl = (name: string) => `https://www.google.com/search?q=${encodeURIComponent(`"${name}"`)}`;

/** The name as the wordmark would set it: the headline face, the logo's weight, case and spacing. */
function wordmarkStyle(kit: BrandKit): React.CSSProperties {
  return {
    fontFamily: cssFamily(kit.fonts.headline),
    fontWeight: kit.logo.weight,
    letterSpacing: `${kit.logo.tracking / 1000}em`,
    textTransform: kit.logo.uppercase ? 'uppercase' : 'none',
  };
}

function IdeaCard({ idea, kit, starred, current, onStar, onUse }: {
  idea: NameIdea; kit: BrandKit; starred: boolean; current: boolean; onStar: () => void; onUse: () => void;
}) {
  return (
    <div className={clsx('group flex flex-col rounded-xl border p-3 transition', current ? 'border-rubric/60 bg-rubric/[0.06]' : 'border-ink-700 hover:border-ink-500')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 break-words leading-tight text-ink-100" style={{ ...wordmarkStyle(kit), fontSize: idea.name.length <= 8 ? 22 : idea.name.length <= 11 ? 18 : 15 }}>{idea.name}</div>
        <button type="button" onClick={onStar} title={starred ? 'Take off the shortlist' : 'Add to the shortlist'}
          className={clsx('mt-1 shrink-0 rounded p-0.5 transition', starred ? 'text-[#f2b84b]' : 'text-ink-500 opacity-0 hover:text-ink-200 group-hover:opacity-100 focus:opacity-100')}>
          <Star size={14} fill={starred ? 'currentColor' : 'none'} />
        </button>
      </div>
      <p className="mt-1.5 flex-1 text-[11.5px] leading-snug text-ink-300">{idea.why}</p>
      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="flex-1 text-[10.5px] tabular-nums text-ink-500">{idea.letters} letters · {idea.syllables} {idea.syllables === 1 ? 'syllable' : 'syllables'}</span>
        <a href={searchUrl(idea.name)} target="_blank" rel="noreferrer noopener" title="Search the web for this name"
          className="rounded p-1 text-ink-500 transition hover:bg-ink-700 hover:text-ink-200"><Search size={12} /></a>
        {current
          ? <span className="inline-flex h-6 items-center gap-1 px-1.5 text-[11px] text-rubric"><Check size={11} /> Current</span>
          : <Button className="!h-6 !px-2" title="Make this the brand's name (⌘Z to undo)" onClick={onUse}>Use</Button>}
      </div>
    </div>
  );
}

export function NamingCard() {
  const kit = useStore((st) => st.project.brand);
  const project = useStore((st) => st.project);
  const brief = useStore((st) => st.project.naming) ?? {};
  const s = useStore.getState;
  const [seed, setSeed] = useState(0);
  const [kind, setKind] = useState<NameKind | 'all'>('all');
  const [open, setOpen] = useState(false);
  /** The name being checked (domains, trademarks, handles); null: the check is folded away. */
  const [checking, setChecking] = useState<string | null>(null);

  const setBrief = (patch: Partial<NamingBrief>) => s().update((d) => { d.naming = { ...d.naming, ...patch }; }, { history: false });
  const traits = (brief.personalities ?? []) as Personality[];
  const shortlist = brief.shortlist ?? [];
  const descriptor = brandCopy(kit).descriptor;
  const what = brief.what ?? descriptor;
  // No category picked yet: the one the products and the descriptor point to.
  const category = brief.category ?? guessCategory(project);

  const ideas = useMemo(() => {
    const base = { what, keywords: brief.keywords, category, personalities: traits };
    // Three rounds merged, so every kind has a full row (and one kind alone a dozen).
    const seen = new Set<string>();
    const count = new Map<NameKind, number>();
    const cap = kind === 'all' ? 4 : 12;
    return [0, 1, 2].flatMap((i) => nameIdeas({ ...base, seed: seed * 3 + i }))
      .filter((n) => (kind === 'all' || n.kind === kind) && !seen.has(n.name.toLowerCase()) && (seen.add(n.name.toLowerCase()), true))
      .filter((n) => { const c = count.get(n.kind) ?? 0; count.set(n.kind, c + 1); return c < cap; });
  }, [what, brief.keywords, category, traits.join(','), seed, kind]);

  const toggleTrait = (p: Personality) => setBrief({ personalities: traits.includes(p) ? traits.filter((x) => x !== p) : [...traits, p].slice(-2) });
  const toggleStar = (name: string) => setBrief({ shortlist: shortlist.includes(name) ? shortlist.filter((n) => n !== name) : [...shortlist, name] });
  const use = (name: string) => {
    s().update((d) => { renameKit(d.brand as BrandKit, name); });
    s().notify(`The brand is now ${name}: the logo and every {brand} text follow — ⌘Z to undo.`);
  };

  if (!open) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-ink-700 bg-ink-850 px-5 py-4">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Naming</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">
            Looking for a name, or a second opinion on this one? Get ideas from a short brief: real words, compounds, blends, borrowed words, coined and descriptive names.
            {shortlist.length > 0 && <> Your shortlist: <span className="text-ink-200">{shortlist.join(', ')}</span>.</>}
          </p>
        </div>
        <Button variant="primary" onClick={() => setOpen(true)}><Sparkles size={12} /> Suggest names</Button>
      </section>
    );
  }

  const groups = kind === 'all'
    ? NAME_KINDS.map((k) => ({ ...k, ideas: ideas.filter((n) => n.kind === k.id) })).filter((g) => g.ideas.length)
    : [{ ...NAME_KINDS.find((k) => k.id === kind)!, ideas }];

  return (
    <section className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">Naming</h2>
          <p className="mt-0.5 text-[11.5px] text-ink-400">Name ideas from a short brief, sorted the way a naming studio presents a long list. Star the keepers; try any of them on the logo with Use.</p>
        </div>
        <Button onClick={() => setChecking(checking == null ? kit.name || shortlist[0] || '' : null)} title="Domains, trademark searches, social handles and how close it is to the competition"><ShieldCheck size={12} /> {checking == null ? 'Check a name' : 'Hide the check'}</Button>
        <Button onClick={() => setSeed((v) => v + 1)} title="New ideas from the same brief"><Shuffle size={12} /> More ideas</Button>
        <Button variant="ghost" onClick={() => setOpen(false)} title="Fold the naming card away"><ChevronUp size={12} /></Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className={caption}>What is it?</span>
          <input value={what} onChange={(e) => setBrief({ what: e.target.value })} placeholder="e.g. Sparkling green tea" maxLength={80} className={field} />
        </label>
        <label className="block">
          <span className={caption}>Keywords <span className="normal-case tracking-normal text-ink-500">ideas, places, feelings</span></span>
          <input value={brief.keywords ?? ''} onChange={(e) => setBrief({ keywords: e.target.value })} placeholder="e.g. morning, coast, citrus" maxLength={80} className={field} />
        </label>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <span className={caption}>Category</span>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => <button key={c.id} type="button" className={chip(category === c.id)} onClick={() => setBrief({ category: c.id })}>{c.label}</button>)}
          </div>
        </div>
        <div>
          <span className={caption}>Personality <span className="normal-case tracking-normal text-ink-500">(one or two)</span></span>
          <div className="flex flex-wrap gap-1.5">
            {PERSONALITIES.map((p) => <button key={p.id} type="button" title={p.hint} className={chip(traits.includes(p.id))} onClick={() => toggleTrait(p.id)}>{p.label}</button>)}
          </div>
        </div>
      </div>

      {shortlist.length > 0 && (
        <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/60 p-3">
          <span className={caption}>Shortlist</span>
          <div className="flex flex-wrap gap-2">
            {shortlist.map((n) => (
              <div key={n} className={clsx('group flex items-center gap-1 rounded-lg border py-1 pl-2.5 pr-1', n === kit.name ? 'border-rubric/60' : 'border-ink-600')}>
                <button type="button" title={n === kit.name ? 'The current name' : `Make ${n} the brand's name`} onClick={() => n !== kit.name && use(n)}
                  className="text-[15px] text-ink-100" style={wordmarkStyle(kit)}>{n}</button>
                <a href={searchUrl(n)} target="_blank" rel="noreferrer noopener" title="Search the web for this name" className="rounded p-1 text-ink-500 hover:text-ink-200"><Search size={11} /></a>
                <button type="button" title="Check domains, trademarks and handles" onClick={() => setChecking(n)} className={clsx('rounded p-1 hover:text-ink-200', checking === n ? 'text-rubric' : 'text-ink-500')}><ShieldCheck size={11} /></button>
                <button type="button" title="Take off the shortlist" onClick={() => toggleStar(n)} className="rounded p-1 text-ink-500 hover:text-ink-200"><X size={11} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {checking != null && <NameCheck names={[...new Set([kit.name, ...shortlist].filter((n) => n.trim()))]} category={category} initial={checking} />}

      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-ink-700 pt-4">
        <button type="button" className={chip(kind === 'all')} onClick={() => setKind('all')}>All kinds</button>
        {NAME_KINDS.map((k) => <button key={k.id} type="button" title={k.hint} className={chip(kind === k.id)} onClick={() => setKind(k.id)}>{k.label}</button>)}
      </div>

      <div className="mt-3 space-y-4">
        {groups.map((g) => (
          <div key={g.id}>
            <div className="mb-1.5 flex items-baseline gap-2">
              <span className="text-[12px] font-semibold text-ink-100">{g.label}</span>
              <span className="text-[11px] text-ink-500">{g.hint}</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {g.ideas.map((n) => (
                <IdeaCard key={n.name} idea={n} kit={kit} starred={shortlist.includes(n.name)} current={n.name === kit.name}
                  onStar={() => toggleStar(n.name)} onUse={() => use(n.name)} />
              ))}
            </div>
          </div>
        ))}
        {!groups.length && <p className="text-[12px] text-ink-400">No ideas from this brief yet: add a keyword or two.</p>}
      </div>
      <p className="mt-4 text-[11px] text-ink-500">Ideas, not clearances: run Check a name on the ones you like (domains, trademark searches, handles), then have a trademark lawyer clear the one you choose.</p>
    </section>
  );
}
