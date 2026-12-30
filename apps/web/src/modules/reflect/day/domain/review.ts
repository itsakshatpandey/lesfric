import { shares } from '../../../../shared/lib/shares';
import type { Plan, WeekChoice, WeekReview, WeekTarget } from '@lesfric/contracts';
import { hoursText } from './format';

export const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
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

/** What happened to a target, one line for each change after it was set. */
export function changeLines(target: WeekTarget, dayOf: (iso: string) => string): string[] {
  return target.changes.flatMap((c) => {
    const when = `${dayOf(c.at)}, ${hoursText(c.doneMinutes)} done`;
    if (c.kind === 'removed') return [`Dropped on ${when}`];
    if (c.kind !== 'changed') return [];
    const up = (c.toMinutes ?? 0) > (c.fromMinutes ?? 0);
    return [
      `${up ? 'Raised' : 'Cut'} ${hoursText(c.fromMinutes ?? 0)} → ${hoursText(c.toMinutes ?? 0)} on ${when}`,
    ];
  });
}

/** Every addition, change and removal of a week's targets, newest first. */
export function changeLog(
  targets: readonly WeekTarget[],
  dayOf: (iso: string) => string,
): { key: string; name: string; line: string }[] {
  return targets
    .flatMap((target) =>
      target.changes.map((c, i) => {
        const to = c.toMinutes === null ? '' : ` at ${hoursText(c.toMinutes)}`;
        const line =
          c.kind === 'added'
            ? `Added${to} on ${dayOf(c.at)}`
            : changeLines({ ...target, changes: [c] }, dayOf)[0];
        return { key: `${target.id}-${String(i)}`, at: c.at, name: target.name, line: line ?? '' };
      }),
    )
    .filter((e) => e.line !== '')
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ key, name, line }) => ({ key, name, line }));
}

/** The part of a total that was reached, in percent. */
export const percent = (done: number, target: number): number =>
  target > 0 ? Math.round((done / target) * 100) : 0;

/** The week as it stood at the end of one of its days, 1 to 7. */
export function asOf(review: WeekReview, day: number): WeekReview {
  if (day >= 7) return review;
  const upTo = (byDay: readonly number[]) => byDay.slice(0, day).reduce((a, b) => a + b, 0);
  const then = (c: WeekChoice): WeekChoice => ({ ...c, focusedMinutes: upTo(c.byDay) });
  const goals = review.goals.map(then);
  const categories = review.categories.map(then);
  const focused = new Map([...goals, ...categories].map((c) => [c.id, c.focusedMinutes]));
  return {
    ...review,
    goals,
    categories,
    targets: review.targets.map((t) => ({ ...t, focusedMinutes: focused.get(t.id) ?? 0 })),
    people: review.people.map((p) => ({ ...p, seen: p.days.some((d) => d <= day) })),
    total: {
      ...review.total,
      countedMinutes: Math.min(
        review.total.countedMinutes,
        upTo(review.days.map((d) => d.planned)),
      ),
      unplannedMinutes: upTo(review.days.map((d) => d.unplanned)),
    },
  };
}

/** What one day of the week was: the goals it went to, and who was seen. */
export function dayStory(review: WeekReview, day: number) {
  const on = (g: WeekChoice) => g.byDay[day - 1] ?? 0;
  const busy = review.goals.filter((g) => on(g) > 0);
  // Only the goals the time was really on, not the ones above them.
  const parents = new Set(busy.map((g) => g.parentId));
  return {
    goals: busy
      .filter((g) => !parents.has(g.id))
      .sort((a, b) => on(b) - on(a))
      .map((g) => ({ name: g.name, minutes: on(g) })),
    people: review.people.filter((p) => p.days.includes(day)).map((p) => p.name),
  };
}
