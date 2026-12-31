import { freeParts } from './ranges.js';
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

interface Range {
  start: number;
  end: number;
}

/**
 * A day's focus: time tracked, less time distracted, over time tracked, with neither counted
 * inside `leftOut`. Null when that leaves nothing.
 */
export function dayFocus(
  tracked: readonly Range[],
  distracted: readonly Range[],
  leftOut: readonly Range[],
): number | null {
  const seconds = (list: readonly Range[]) =>
    list
      .flatMap((x) => freeParts(x, leftOut, 1))
      .reduce((sum, x) => sum + (x.end - x.start) / 1000, 0);
  const all = seconds(tracked);
  if (all < 1) return null;
  return Math.min(100, Math.max(0, Math.round(100 - (seconds(distracted) / all) * 100)));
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

/** Visits of several devices on one line: a moment that two of them claim goes to the earlier. */
export function inOneLine(list: readonly Visit[]): Visit[] {
  const out: Visit[] = [];
  let taken = -Infinity;
  for (const v of [...list].sort((a, b) => a.start - b.start)) {
    const start = Math.max(v.start, taken);
    if (v.end - start >= 1000) out.push({ ...v, start });
    taken = Math.max(taken, v.end);
  }
  return out;
}

/** A stretch in which something pulled attention away, on any device. */
export interface Pull {
  start: number;
  end: number;
  label: string;
  /** False once it was chosen not to count. */
  counted: boolean;
}

export const pullOf = (p: Piece): Pull => ({
  start: p.start,
  end: p.end,
  label: p.source ?? p.label,
  counted: !p.allowed,
});

/** Overlapping stretches joined, oldest first, so that no moment is in two of them. */
function joined(list: readonly { start: number; end: number }[]) {
  const out: { start: number; end: number }[] = [];
  for (const { start, end } of [...list].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else out.push({ start, end });
  }
  return out;
}

const lengthOf = (list: readonly { start: number; end: number }[]) =>
  list.reduce((sum, x) => sum + x.end - x.start, 0);

/**
 * What the pulls come to: per app or site, longest first, and altogether. Two devices at the
 * same moment cost that moment once.
 */
export function chargeOf(pulls: readonly Pull[]) {
  const byLabel = new Map<string, Pull[]>();
  for (const p of pulls) byLabel.set(p.label, [...(byLabel.get(p.label) ?? []), p]);
  const by = [...byLabel]
    .map(([label, list]) => {
      const at = joined(list);
      return { label, at, ms: lengthOf(at), counted: list.some((p) => p.counted) };
    })
    .sort((a, b) => b.ms - a.ms);
  return { by, lost: lengthOf(joined(pulls.filter((p) => p.counted))) };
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
