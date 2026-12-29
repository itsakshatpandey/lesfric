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

/** A target changed this soon after it was added is a correction, not a change of mind. */
const SETTLE_MS = 10 * 60_000;

/** What the week's target for one goal was first set to, from its changes, oldest first. */
export function firstTarget(changes: readonly StoredChange[]): number {
  const added = changes.find((c) => c.kind === 'added');
  if (!added) return 0;
  let first = added.toMinutes ?? 0;
  for (const c of changes) {
    if (c.kind !== 'changed' || Date.parse(c.at) - Date.parse(added.at) > SETTLE_MS) continue;
    first = c.toMinutes ?? first;
  }
  return first;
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
