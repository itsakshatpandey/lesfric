import { shares } from '../../../../shared/lib/shares';
import type { GoalPace, Plan } from '@lesfric/contracts';
import { hoursText } from './format';

const hours = (h: number) => hoursText(Math.round(h * 60));

/** "2h of 6h · usually 4h by now" */
export function paceLine(goal: GoalPace): string {
  const done = hoursText(goal.minutes);
  const first = goal.aim?.hours ? `${done} of ${hours(goal.aim.hours)}` : `${done} this week`;
  return goal.usualByNowMinutes === null
    ? first
    : `${first} · usually ${hoursText(goal.usualByNowMinutes)} by now`;
}

/** How full the goal's bar is: against the aim, or a typical week. Null with neither. */
export function paceShare(goal: GoalPace): number | null {
  const target = goal.aim?.hours ? goal.aim.hours * 60 : goal.usualMinutes;
  return target ? Math.min(1, goal.minutes / target) : null;
}

/** Goals worth a line: in play, and with an aim, time this week or a habit of getting some. */
export function inPlay(goals: readonly GoalPace[]): GoalPace[] {
  return goals.filter(
    (g) => g.status === 'active' && (g.aim !== null || g.minutes > 0 || (g.usualMinutes ?? 0) > 0),
  );
}

export interface Suggestion {
  goal: GoalPace;
  why: string;
  /** The smaller aim on offer, in hours. */
  lowerTo: number | null;
}

/** Goals that keep falling short: of their aim for two weeks or more. */
export function suggestions(goals: readonly GoalPace[]): Suggestion[] {
  return goals.flatMap((goal) => {
    if (goal.status !== 'active' || goal.shortWeeks < 2 || !goal.aim?.hours) return [];
    const usual = goal.usualMinutes === null ? null : goal.usualMinutes / 60;
    const lower = Math.max(0.5, Math.round((usual ?? goal.aim.hours / 2) * 2) / 2);
    return [
      {
        goal,
        why: `${goal.name} has been short ${String(goal.shortWeeks)} weeks running`,
        lowerTo: lower < goal.aim.hours ? lower : null,
      },
    ];
  });
}

/** Aimed hours across the goals. Only goals with no aimed goal above them, so none count twice. */
export function aimedMinutes(goals: readonly GoalPace[]): number {
  const byId = new Map(goals.map((g) => [g.goalId, g]));
  const covered = (g: GoalPace) => {
    for (let up = g.parentGoalId; up; up = byId.get(up)?.parentGoalId ?? null) {
      if (byId.get(up)?.aim?.hours) return true;
    }
    return false;
  };
  return goals.reduce(
    (sum, g) => sum + (g.status === 'active' && !covered(g) ? (g.aim?.hours ?? 0) * 60 : 0),
    0,
  );
}

const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const two = (n: number) => String(n).padStart(2, '0');
export const clockOfMinute = (m: number) => `${two(Math.floor(m / 60))}:${two(m % 60)}`;

export function planWhen(plan: Plan, category: (id: string) => string): string {
  if (plan.trigger === 'after') return `After ${category(plan.afterCategoryId ?? '')}`;
  const days =
    plan.days.length === 7
      ? 'every day'
      : [...plan.days]
          .sort((a, b) => a - b)
          .map((d) => dayNames[d - 1])
          .join(', ');
  return `At ${clockOfMinute(plan.minute ?? 0)}, ${days}`;
}

interface Block {
  start: number | null;
  end: number | null;
  task: { id: string; name: string };
}

interface Tracked {
  start: string;
  end: string | null;
  tasks: { id: string; shareCategoryId: string | null; share: number }[];
  categoryId: string | null;
}

export interface Compared {
  taskId: string;
  name: string;
  planned: number;
  actual: number;
}

/** Each task given a time on the calendar, next to the time actually tracked on it. */
export function plannedVsActual(
  blocks: readonly Block[],
  entries: readonly Tracked[],
  now: number,
): Compared[] {
  const out = new Map<string, Compared>();
  for (const b of blocks) {
    if (b.start === null || b.end === null) continue;
    const row = out.get(b.task.id) ?? {
      taskId: b.task.id,
      name: b.task.name,
      planned: 0,
      actual: 0,
    };
    row.planned += b.end - b.start;
    out.set(b.task.id, row);
  }
  for (const e of entries.flatMap((entry) => shares(entry))) {
    const row = e.task ? out.get(e.task.id) : undefined;
    if (!row) continue;
    row.actual += (((e.end ? Date.parse(e.end) : now) - Date.parse(e.start)) / 60_000) * e.weight;
  }
  return [...out.values()].map((r) => ({ ...r, actual: Math.round(r.actual) }));
}

/**
 * How long tasks take next to how long they were given: the typical ratio over past days that
 * had a time on the calendar and some tracked time. Null until there are five of them.
 */
export function estimateRatio(
  scheduled: readonly (Block & { date: string })[],
  entries: readonly Tracked[],
  dateOf: (iso: string) => string,
  today: string,
): { ratio: number; samples: number } | null {
  const tracked = new Map<string, number>();
  for (const e of entries.flatMap((entry) => shares(entry))) {
    if (!e.task || !e.end) continue;
    const key = `${dateOf(e.start)} ${e.task.id}`;
    const minutes = ((Date.parse(e.end) - Date.parse(e.start)) / 60_000) * e.weight;
    tracked.set(key, (tracked.get(key) ?? 0) + minutes);
  }
  const planned = new Map<string, number>();
  for (const s of scheduled) {
    if (s.date >= today || s.start === null || s.end === null) continue;
    const key = `${s.date} ${s.task.id}`;
    planned.set(key, (planned.get(key) ?? 0) + s.end - s.start);
  }
  const ratios = [...planned]
    .flatMap(([key, minutes]) => {
      const actual = tracked.get(key);
      return actual ? [actual / minutes] : [];
    })
    .sort((a, b) => a - b);
  if (ratios.length < 5) return null;
  const mid = Math.floor(ratios.length / 2);
  const ratio =
    ratios.length % 2
      ? (ratios[mid] as number)
      : ((ratios[mid - 1] as number) + (ratios[mid] as number)) / 2;
  return { ratio, samples: ratios.length };
}

export interface PaceNode {
  goal: GoalPace;
  children: PaceNode[];
}

/**
 * The goals worth a line, under the goals they belong to. A goal in the middle of a chain is
 * left out when the goal above it, itself and its one goal below all got the same time: it says
 * nothing the two ends don't. One with an aim of its own stays.
 */
export function paceTree(goals: readonly GoalPace[]): PaceNode[] {
  const byId = new Map(goals.map((g) => [g.goalId, g]));
  const shown = new Set<string>();
  for (const goal of inPlay(goals)) {
    for (let g: GoalPace | undefined = goal; g && !shown.has(g.goalId);) {
      shown.add(g.goalId);
      g = g.parentGoalId ? byId.get(g.parentGoalId) : undefined;
    }
  }
  const below = new Map<string | null, GoalPace[]>();
  for (const g of goals) {
    if (!shown.has(g.goalId)) continue;
    const parent = g.parentGoalId && shown.has(g.parentGoalId) ? g.parentGoalId : null;
    below.set(parent, [...(below.get(parent) ?? []), g]);
  }
  const same = (a: GoalPace, b: GoalPace) => Math.round(a.minutes) === Math.round(b.minutes);
  const childrenOf = (id: string) =>
    [...(below.get(id) ?? [])].sort((a, b) => b.minutes - a.minutes);
  const node = (goal: GoalPace): PaceNode => ({
    goal,
    children: childrenOf(goal.goalId).map((child) => {
      let next = child;
      for (;;) {
        const [only, ...others] = childrenOf(next.goalId);
        if (!only || others.length > 0 || next.aim) break;
        if (!same(goal, next) || !same(next, only)) break;
        next = only;
      }
      return node(next);
    }),
  });
  return [...(below.get(null) ?? [])].sort((a, b) => b.minutes - a.minutes).map(node);
}

/** A goal's part of all the time tracked in the week, in percent. */
export const weekShare = (minutes: number, totalMinutes: number): number =>
  totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0;
