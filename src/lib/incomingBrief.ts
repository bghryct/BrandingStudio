/**
 * A brief handed over in the link, so another tool can open the studio on a ready-made start:
 * `#brief=<base64url of JSON>`. ClientGrab uses it to show a prospect three directions and a
 * brand book in a few clicks. The fragment never reaches a server, and it is removed from the
 * address bar once read, so a reload doesn't start the brief again.
 *
 *   { "v": 1, "from": "ClientGrab", "name": "Li-Lac Chocolates", "what": "Chocolatier with seven shops",
 *     "category": "coffee", "personalities": ["retro", "luxurious"], "open": "book",
 *     "research": [{ "source": "Design audit", "theme": "Typography", "text": "…" }] }
 */
import { CATEGORIES, PERSONALITIES } from '../engine/directions';

export interface IncomingBrief {
  name: string;
  what?: string;
  /** A start-screen category id (drinks, coffee, fragrance, beauty, beer, fashion). */
  category?: string;
  /** One or two personality ids (bold, calm, playful, luxurious, natural, technical, retro, minimal). */
  personalities?: string[];
  /** Findings that go into Identity › Research when a direction is chosen. */
  research?: { source?: string; theme?: string; text: string }[];
  /** The view to open once a direction is chosen. */
  open?: 'identity' | 'board' | 'book';
  /** The tool that sent it, shown on the start screen. */
  from?: string;
}

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

function decode(b64url: string): unknown {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** The brief in `hash` (default: the page's), checked and trimmed, or null when there is none or it doesn't parse. */
export function parseBrief(hash: string = location.hash): IncomingBrief | null {
  const m = /^#?brief=([A-Za-z0-9_-]+={0,2})$/.exec(hash);
  if (!m) return null;
  let raw: Record<string, unknown>;
  try {
    const v = decode(m[1]);
    if (!v || typeof v !== 'object') return null;
    raw = v as Record<string, unknown>;
  } catch {
    return null;
  }
  const name = str(raw.name, 40);
  if (!name) return null;
  const cat = str(raw.category, 20);
  const pers = Array.isArray(raw.personalities)
    ? raw.personalities.filter((p): p is string => typeof p === 'string' && PERSONALITIES.some((x) => x.id === p)).slice(0, 2)
    : [];
  const research = Array.isArray(raw.research)
    ? raw.research.flatMap((n) => {
        if (!n || typeof n !== 'object') return [];
        const o = n as Record<string, unknown>;
        const text = str(o.text, 600);
        return text ? [{ text, source: str(o.source, 80), theme: str(o.theme, 40) }] : [];
      }).slice(0, 24)
    : [];
  const open = raw.open === 'book' || raw.open === 'board' || raw.open === 'identity' ? raw.open : undefined;
  return {
    name,
    what: str(raw.what, 60),
    category: cat && CATEGORIES.some((c) => c.id === cat) ? cat : undefined,
    personalities: pers,
    research,
    open,
    from: str(raw.from, 40),
  };
}

/** Read the brief from the address bar and take it off, so it is used once. */
export function takeBriefFromLocation(): IncomingBrief | null {
  const brief = parseBrief();
  if (brief) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch { /* sandboxed */ }
  }
  return brief;
}
