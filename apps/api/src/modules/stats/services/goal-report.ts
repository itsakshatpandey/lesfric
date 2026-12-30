import type { GoalReportResponse } from '@lesfric/contracts';
import { addDays, daysBetween } from '../../../shared/time/dates.js';
import { count, dateName, hours, monthName, row, sum } from '../domain/format.js';
import type { Model } from '../domain/model.js';

interface Spent {
  ms: number;
  focused: number;
}

/** Time on each goal, counting towards every goal above it too, and on goals altogether. */
function onGoals(model: Model) {
  const goals = new Map<string, Spent>();
  const days = new Map<string, number>();
  let ms = 0;
  let focused = 0;
  for (const p of model.parts) {
    if (!p.goalId) continue;
    const worth = (p.ms * (p.focus ?? 100)) / 100;
    ms += p.ms;
    focused += worth;
    days.set(p.date, (days.get(p.date) ?? 0) + worth);
    for (const id of model.lineage(p.goalId)) {
      const at = goals.get(id) ?? { ms: 0, focused: 0 };
      goals.set(id, { ms: at.ms + p.ms, focused: at.focused + worth });
    }
  }
  return { goals, days, ms, focused };
}

const minutes = (ms: number) => Math.round(ms / 60_000);

/** Days up to a month, months beyond. */
function series(days: ReadonlyMap<string, number>, from: string, to: string) {
  if (daysBetween(from, to) < 31) {
    return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
      const date = addDays(from, i);
      return { label: dateName(date), minutes: minutes(days.get(date) ?? 0) };
    });
  }
  const months = new Map<string, number>();
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const month = date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + (days.get(date) ?? 0));
  }
  return [...months].map(([month, ms]) => ({ label: monthName(month), minutes: minutes(ms) }));
}

/**
 * The report for `now`, the period asked about. `ever` covers everything up to its end, to say
 * how long a goal has been left alone.
 */
export function goalReport(
  now: Model,
  before: Model | null,
  ever: Model,
  from: string,
  to: string,
): GoalReportResponse {
  const { goals, tasks } = now.data;
  const spent = onGoals(now);
  const past = before && onGoals(before);
  const byId = new Map(goals.map((g) => [g.id, g]));
  const tracked = sum(now.parts.map((p) => p.ms));

  const worked = [...spent.goals]
    .flatMap(([id, at]) => {
      const goal = byId.get(id);
      return goal ? [{ goal, at }] : [];
    })
    .sort((a, b) => b.at.focused - a.at.focused);
  const most = worked[0]?.at.focused || 1;

  const lastOn = new Map<string, string>();
  for (const p of ever.parts) {
    if (!p.goalId) continue;
    for (const id of ever.lineage(p.goalId)) {
      if ((lastOn.get(id) ?? '') < p.date) lastOn.set(id, p.date);
    }
  }
  const active = goals.filter((g) => g.status === 'active');
  const idle = (id: string) => {
    const last = lastOn.get(id);
    return last ? daysBetween(last, now.today) : Infinity;
  };
  const untouched = active
    .filter((g) => !spent.goals.has(g.id))
    .sort((a, b) => idle(b.id) - idle(a.id));

  const due = active
    .flatMap((g) => (g.deadline ? [{ g, left: daysBetween(now.today, g.deadline) }] : []))
    .sort((a, b) => a.left - b.left);

  const done = tasks
    .flatMap((t) => {
      if (!t.completedAt) return [];
      const date = now.dateOf(t.completedAt);
      return date >= from && date <= to ? [{ t, date }] : [];
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    focusedMinutes: minutes(spent.focused),
    trackedMinutes: minutes(spent.ms),
    previousFocusedMinutes: past ? minutes(past.focused) : null,
    share: tracked > 0 ? Math.round((spent.ms / tracked) * 100) : null,
    daysWorked: spent.days.size,
    days: daysBetween(from, to) + 1,
    tasksDone: done.length,
    series: series(spent.days, from, to),
    panels: [
      {
        id: 'goal-time',
        title: 'Where it went',
        hint: 'Focused time on each goal, its sub-goals included.',
        empty: 'No time on any goal in this period.',
        rows: worked.map(({ goal, at }) => {
          const parent = goal.parentGoalId ? byId.get(goal.parentGoalId)?.name : undefined;
          const change = past ? at.focused - (past.goals.get(goal.id)?.focused ?? 0) : null;
          const notes = [
            parent ? `in ${parent}` : null,
            at.ms > 0 ? `${String(Math.round((at.focused / at.ms) * 100))}% focus` : null,
            change === null || Math.abs(change) < 60_000
              ? null
              : `${hours(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than before`,
          ];
          return row(goal.id, goal.name, hours(at.focused), {
            note: notes.filter(Boolean).join(' · ') || null,
            score: at.focused / most,
          });
        }),
      },
      {
        id: 'goal-untouched',
        title: 'Left alone',
        hint: 'Active goals with no time in this period.',
        empty: 'Every active goal got some time.',
        rows: untouched.map((g) => {
          const days = idle(g.id);
          return row(
            g.id,
            g.name,
            days === Infinity ? 'never worked on' : `${count(days, 'day')} ago`,
          );
        }),
      },
      {
        id: 'goal-deadlines',
        title: 'Deadlines',
        hint: 'Active goals with a date, the closest first.',
        empty: 'No active goal has a deadline.',
        rows: due.map(({ g, left }) =>
          row(
            g.id,
            g.name,
            left < 0 ? `${count(-left, 'day')} over` : `${count(left, 'day')} left`,
            { note: `${hours(spent.goals.get(g.id)?.focused ?? 0)} in this period` },
          ),
        ),
      },
      {
        id: 'goal-done',
        title: 'Finished',
        hint: 'Tasks completed in this period.',
        empty: 'No task was completed.',
        rows: done.map(({ t, date }) =>
          row(t.id, t.name, dateName(date), {
            note: (t.goalId && byId.get(t.goalId)?.name) || null,
          }),
        ),
      },
    ],
  };
}
