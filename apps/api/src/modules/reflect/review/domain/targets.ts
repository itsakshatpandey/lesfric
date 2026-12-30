import type { GoalNode } from './pace.js';
import type { StoredChange } from './types.js';

/** The goal and every goal above it. */
export function lineOf(goals: ReadonlyMap<string, GoalNode>, goalId: string): string[] {
  const line: string[] = [];
  for (let id: string | null = goalId; id && !line.includes(id);) {
    line.push(id);
    id = goals.get(id)?.parentGoalId ?? null;
  }
  return line;
}

/** Whether one of the two goals is above the other. */
export const related = (goals: ReadonlyMap<string, GoalNode>, a: string, b: string) =>
  a !== b && (lineOf(goals, a).includes(b) || lineOf(goals, b).includes(a));

/**
 * A target's changes, oldest first, taken a day at a time: only where each day left it counts.
 * `first` is what it was set to by the end of the first day it was there, and `days` has one
 * change for each day that ended differently from the one before.
 */
export function byDay(
  changes: readonly StoredChange[],
  dayOf: (at: string) => string,
): { first: number; days: StoredChange[] } {
  const ends = new Map<string, StoredChange>();
  for (const c of changes) ends.set(dayOf(c.at), c);
  const days: StoredChange[] = [];
  let first: number | null = null;
  let had = false;
  let minutes: number | null = null;
  for (const last of ends.values()) {
    const has = last.kind !== 'removed';
    const to = has ? last.toMinutes : null;
    if (has && !had) {
      days.push({ ...last, kind: 'added', fromMinutes: null, toMinutes: to });
      first ??= to ?? 0;
    } else if (had && !has) {
      days.push({ ...last, kind: 'removed', fromMinutes: minutes, toMinutes: null });
    } else if (has && to !== minutes) {
      days.push({ ...last, kind: 'changed', fromMinutes: minutes, toMinutes: to });
    }
    had = has;
    minutes = to;
  }
  return { first: first ?? 0, days };
}

/** The total length of the spans, counting time covered twice once. */
export function covered(spans: readonly { start: number; end: number }[]): number {
  let total = 0;
  let upTo = -Infinity;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    total += Math.max(0, s.end - Math.max(s.start, upTo));
    upTo = Math.max(upTo, s.end);
  }
  return total;
}
