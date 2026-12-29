import type { Piece } from './types.js';

/** Pulls attention whether or not a rule says so. */
const KNOWN =
  /instagram|reddit|youtube|facebook|linkedin|snapchat|tiktok|musically|twitter|^x\.com$|netflix|primevideo|hotstar|twitch|9gag|pinterest|threads/i;

/** Whatever is filed under `socialId`, the well-known ones nothing has been said about, and chats
 * kept as interactions. */
export function isDistraction(p: Piece, socialId: string | null): boolean {
  if (p.allowed) return false;
  if (p.aside) return true;
  return p.rule ? socialId !== null && p.categoryId === socialId : KNOWN.test(p.match.value);
}

/** One visit to a distraction. */
export interface Visit {
  start: number;
  end: number;
  label: string;
  device: string;
}

/** Every visit between `from` and `to`, oldest first. A break under a minute doesn't end one. */
export function visits(
  pieces: readonly Piece[],
  socialId: string | null,
  from: number,
  to: number,
): Visit[] {
  const out: Visit[] = [];
  /** What was on screen a moment ago, if it was a distraction. */
  let open = false;
  for (const p of pieces) {
    const start = Math.max(p.start, from);
    const end = Math.min(p.end, to);
    if (end <= start) continue;
    if (!isDistraction(p, socialId)) {
      open = false;
      continue;
    }
    const last = out.at(-1);
    if (open && last && last.label === p.label && start - last.end <= 60_000) last.end = end;
    else out.push({ start, end, label: p.label, device: p.device });
    open = true;
  }
  return out;
}

/** A day's visits as they are kept. */
export interface DistractionLog {
  date: string;
  trackedSeconds: number;
  visits: { start: Date; end: Date; label: string }[];
}

export interface Distraction {
  label: string;
  ms: number;
  /** How many separate times it was gone to. */
  visits: number;
}

/** Visits added up per app or site, longest first. */
export function totals(list: readonly Visit[]): Distraction[] {
  const out = new Map<string, Distraction>();
  for (const v of list) {
    const row = out.get(v.label) ?? { label: v.label, ms: 0, visits: 0 };
    row.ms += v.end - v.start;
    row.visits += 1;
    out.set(v.label, row);
  }
  return [...out.values()].sort((a, b) => b.ms - a.ms);
}

/** Time tracked, less time distracted, over time tracked: for one entry from `start` to `end`. */
export function focusAfter(start: number, end: number, lost: number): number {
  return Math.round((Math.max(0, end - start - lost) / (end - start)) * 100);
}
