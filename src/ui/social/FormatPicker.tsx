import React from 'react';
import { Check, Plus } from 'lucide-react';
import { SOCIAL_FORMATS, SOCIAL_KIT, type SocialGroup } from '../../products/social';
import { AspectGlyph } from './PostPreview';

export const GROUPS: SocialGroup[] = [...new Set(SOCIAL_FORMATS.map((f) => f.group))];

/** Every format, grouped by platform; formats already in the project are ticked. */
export function FormatPicker({ onPick, have }: { onPick: (id: string) => void; have: Set<string> }) {
  return (
    <div className="p-0.5">
      {GROUPS.map((g) => (
        <div key={g} className="mb-1">
          <div className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-500">{g}</div>
          {SOCIAL_FORMATS.filter((f) => f.group === g).map((f) => (
            <button key={f.id} type="button" onClick={() => onPick(f.id)}
              className="group flex w-full items-center gap-2.5 rounded-[5px] px-2 py-1.5 text-left hover:bg-ink-700">
              <AspectGlyph w={f.w} h={f.h} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-ink-100">{f.label}</span>
                <span className="block font-mono text-[10px] tabular-nums text-ink-500">{f.w} × {f.h} px{SOCIAL_KIT.includes(f.id) ? ' · in the kit' : ''}</span>
              </span>
              {have.has(f.id) && <Check size={13} className="shrink-0 text-teal" aria-label="Already added" />}
              <Plus size={14} className="shrink-0 text-ink-500 group-hover:text-ink-100" />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
