import type { TargetRequest, WeekPerson, WeekReview, WeekTarget } from '@lesfric/contracts';
import { useDropTarget, useSetTarget } from '../../hooks/review';

/** The picks still in the week, with the main one first. */
export const picksOf = (review: WeekReview): WeekTarget[] =>
  review.targets.filter((t) => !t.dropped).sort((a, b) => Number(b.main) - Number(a.main));

/** What is saved for a pick, with `change` applied. */
export const requestOf = (t: WeekTarget, change: Partial<TargetRequest> = {}): TargetRequest => ({
  kind: t.kind,
  minutes: t.kind === 'person' ? null : t.minutes,
  lines: t.lines,
  main: t.main,
  ...change,
});

export function usePickActions(week: string) {
  const save = useSetTarget(week);
  const remove = useDropTarget(week);
  return { save, remove };
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase();

/** The picked goals above or below this one, which keep it from being picked. */
export function inTheWay(
  review: WeekReview,
  goalId: string,
): { above: WeekTarget[]; below: WeekTarget[] } {
  const parent = new Map(review.goals.map((g) => [g.id, g.parentId]));
  const isAbove = (top: string, id: string) => {
    for (let up = parent.get(id); up; up = parent.get(up)) if (up === top) return true;
    return false;
  };
  const goals = picksOf(review).filter((t) => t.kind === 'goal');
  return {
    above: goals.filter((t) => isAbove(t.id, goalId)),
    below: goals.filter((t) => isAbove(goalId, t.id)),
  };
}

/** Not seen for much longer than usual. */
export const overdue = (p: WeekPerson) =>
  p.daysSince !== null && p.usualGapDays !== null && p.daysSince > p.usualGapDays * 1.5;

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
