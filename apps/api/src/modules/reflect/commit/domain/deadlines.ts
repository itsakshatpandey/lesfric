import type { DateString } from '../../../../shared/time/dates.js';
import type { DeadlineConflict, Goal } from './types.js';

export interface EffectiveDeadline {
  deadline: DateString | null;
  /** The ancestor the deadline comes from, or null if it is the item's own (or there is none). */
  inheritedFrom: { id: string; name: string } | null;
}

export function effectiveDeadline(
  own: DateString | null,
  ancestorsNearestFirst: readonly Pick<Goal, 'id' | 'name' | 'deadline'>[],
): EffectiveDeadline {
  if (own) return { deadline: own, inheritedFrom: null };
  for (const a of ancestorsNearestFirst) {
    if (a.deadline) return { deadline: a.deadline, inheritedFrom: { id: a.id, name: a.name } };
  }
  return { deadline: null, inheritedFrom: null };
}

/** The latest date anything under this chain of goals may have. */
export function limitFor(chainNearestFirst: readonly Pick<Goal, 'deadline'>[]): DateString | null {
  return chainNearestFirst.find((g) => g.deadline)?.deadline ?? null;
}

export function exceeds(own: DateString | null, limit: DateString | null): boolean {
  return own != null && limit != null && own > limit;
}

export function findConflicts(
  items: readonly {
    type: 'goal' | 'task';
    id: string;
    name: string;
    deadline: DateString | null;
  }[],
  limit: DateString | null,
): DeadlineConflict[] {
  const out: DeadlineConflict[] = [];
  for (const { type, id, name, deadline } of items) {
    if (deadline && exceeds(deadline, limit)) out.push({ type, id, name, deadline });
  }
  return out;
}

export function isOverdue(effective: DateString | null, today: DateString, finished: boolean) {
  return !finished && effective != null && effective < today;
}

/** A child that was inheriting the deleted goal's own deadline keeps that date as its own. */
export function deadlineToKeepOnReparent(
  child: Pick<Goal, 'deadline'>,
  deletedGoal: Pick<Goal, 'deadline'>,
): DateString | undefined {
  return child.deadline == null && deletedGoal.deadline != null ? deletedGoal.deadline : undefined;
}
