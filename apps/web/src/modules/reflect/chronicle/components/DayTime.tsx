import { shares } from '../../../../shared/lib/shares';
import { DayCard } from '../../../../shared/ui/DayCard';
import { dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { addDays, zonedParts } from '../../../../shared/lib/dates';
import type { Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { duration, entryLabel, timeWithin } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useCategories, useEntries, useNow } from '../hooks/queries';
import s from './day-time.module.css';

interface Group {
  name: string;
  ms: number;
  color: string | null;
  items: Map<string, number>;
}

/** Where one day's tracked time went: by goal and task, and by category for the rest. */
export function DayTime({ date }: { date: string }) {
  const { timezone } = useChronicleDeps();
  const now = useNow(30_000);
  const entries = useEntries(date, date);
  const categories = useCategories();

  const goals = new Map<string, Group>();
  const other = new Map<string, Group>();
  let total = 0;
  const add = (
    into: Map<string, Group>,
    key: string,
    group: Omit<Group, 'ms' | 'items'>,
    entry: Entry,
    ms: number,
  ) => {
    const g = into.get(key) ?? { ...group, ms: 0, items: new Map<string, number>() };
    const label = entry.task?.name ?? entryLabel(entry);
    g.items.set(label, (g.items.get(label) ?? 0) + ms);
    g.ms += ms;
    into.set(key, g);
  };
  for (const entry of (entries.data ?? []).flatMap((e) => shares(e))) {
    const ms = timeWithin(entry, date, timezone, now) * entry.weight;
    if (ms <= 0) continue;
    total += ms;
    if (entry.task?.goalId) {
      add(goals, entry.task.goalId, { name: entry.task.goalName, color: null }, entry, ms);
    } else {
      const c = categories.data?.find((x) => x.id === entry.categoryId);
      add(
        other,
        c?.id ?? '',
        { name: c?.name ?? 'No category', color: c ? categoryColors[c.color] : NO_CATEGORY },
        entry,
        ms,
      );
    }
  }

  const render = (title: string, groups: Map<string, Group>) =>
    groups.size > 0 && (
      <>
        <h4 className={s.label}>{title}</h4>
        <ul className={d.list}>
          {[...groups.entries()]
            .sort((a, b) => b[1].ms - a[1].ms)
            .map(([key, g]) => (
              <li key={key} className={s.group}>
                <div className={s.head}>
                  {g.color && <i style={{ background: g.color }} />}
                  <b>{g.name}</b>
                  <span className="mono">{duration(g.ms)}</span>
                </div>
                <div className={s.bar}>
                  <i style={{ width: `${String((g.ms / total) * 100)}%` }} />
                </div>
                {[...g.items]
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, ms]) => (
                    <div key={name} className={s.item}>
                      <span>{name}</span>
                      <span className="mono">{duration(ms)}</span>
                    </div>
                  ))}
              </li>
            ))}
        </ul>
      </>
    );

  return (
    <DayCard
      title="Time"
      action={total > 0 && <b className={`${s.total ?? ''} mono`}>{duration(total)}</b>}
    >
      <ErrorNote error={entries.error} />
      {entries.data && total === 0 && <p className={d.empty}>No time tracked.</p>}
      {render('Goals and tasks', goals)}
      {render('Everything else', other)}
    </DayCard>
  );
}

/** Tracked milliseconds per local day in the range. Days with nothing are left out. */
export function useDailyTracked(from: string, to: string): Map<string, number> {
  const { timezone } = useChronicleDeps();
  const now = useNow(60_000);
  const entries = useEntries(from, to);
  const out = new Map<string, number>();
  for (const entry of entries.data ?? []) {
    const first = zonedParts(new Date(entry.start), timezone).date;
    // An entry is at most 24 hours, so it touches its first day and at most the next.
    for (const day of [first, addDays(first, 1)]) {
      if (day < from || day > to) continue;
      const ms = timeWithin(entry, day, timezone, now);
      if (ms > 0) out.set(day, (out.get(day) ?? 0) + ms);
    }
  }
  return out;
}
