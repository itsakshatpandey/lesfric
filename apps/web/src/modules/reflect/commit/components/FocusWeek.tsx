import type { GoalTreeNodeResponse } from '@lesfric/contracts';
import { addDays } from '../../../../shared/lib/dates';
import type { Goal } from '../api/commit-api';
import { hours, upcoming } from '../domain/summary';
import { useToday, useWeekTimes } from '../hooks/queries';
import s from '../pages/goals.module.css';

/** How the pinned goals went this week, and what is coming up in them. */
export function FocusWeek({
  goals,
  top,
  trees,
}: {
  goals: Goal[];
  /** Pinned goals that are not inside another pinned goal, so that no time counts twice. */
  top: ReadonlySet<string>;
  trees: GoalTreeNodeResponse[];
}) {
  const today = useToday();
  const times = useWeekTimes(goals.map((g) => g.id));
  const loaded = times.every((t) => t.data);
  const rows = goals.map((goal, i) => ({ goal, minutes: times[i]?.data?.totalMinutes ?? 0 }));
  // Monday up to today.
  const length = Math.max(1, ...times.map((t) => t.data?.series.length ?? 0));
  const days = Array.from({ length }, (_, day) =>
    goals.reduce(
      (sum, g, i) => sum + (top.has(g.id) ? (times[i]?.data?.series[day]?.minutes ?? 0) : 0),
      0,
    ),
  );
  const most = Math.max(1, ...rows.map((r) => r.minutes));
  const next = upcoming(trees, addDays(today, 7));
  const time = (minutes: number) => (loaded ? hours(minutes) : '–');
  const facts = [
    ['today', time(days.at(-1) ?? 0)],
    ['this week', time(days.reduce((a, b) => a + b, 0))],
    ['days worked', loaded ? `${String(days.filter((m) => m > 0).length)}/${String(length)}` : '–'],
    ['due in 7 days', String(next.dueSoon)],
    ['repeats done today', `${String(next.repeatsDone)}/${String(next.repeats)}`],
  ] as const;

  return (
    <section className={`${s.week ?? ''} rise`} aria-label="This week">
      <h2>This week</h2>
      <dl className={s.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="mono">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className={s.shares}>
        {rows
          .sort((a, b) => b.minutes - a.minutes)
          .map(({ goal, minutes }) => (
            <li key={goal.id}>
              <span>{goal.name}</span>
              <b className="mono">{time(minutes)}</b>
              <div className={s.bar}>
                <i style={{ width: `${String((minutes / most) * 100)}%` }} />
              </div>
            </li>
          ))}
      </ul>
    </section>
  );
}
