import { shares } from '../../../../shared/lib/shares';
import { shortDate, todayIn } from '../../../../shared/lib/dates';
import type { Category, Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { duration } from '../domain/entries';
import { focusStats } from '../domain/focus';
import type { Range } from '../domain/stats';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useCategories, useEntries, useNow } from '../hooks/queries';
import s from './focus.module.css';

/** Focus over a range of dates, from all entries in it. Shows nothing until some was measured. */
export function FocusPanel({ from, to }: Range) {
  const entries = useEntries(from, to);
  const categories = useCategories();
  return (
    <FocusView
      entries={entries.data ?? []}
      categories={categories.data ?? []}
      range={{ from, to }}
    />
  );
}

export function FocusView({
  entries,
  categories,
  range,
}: {
  entries: Entry[];
  categories: Category[];
  range: Range;
}) {
  const { timezone } = useChronicleDeps();
  const now = useNow(60_000);
  // Time spent resting or having fun isn't work to stay focused on.
  const leisure = new Set(categories.filter((c) => c.leisure).map((c) => c.id));
  const work = entries
    .flatMap((e) => shares(e))
    .filter((e) => !(e.categoryId && leisure.has(e.categoryId)));
  const stats = focusStats(work, { range, timezone, now });
  if (stats.focus === null) return null;

  const today = todayIn(timezone);
  const hours = stats.hours.filter((h) => h.focus !== null);
  const days = stats.days.filter((d) => d.focus !== null);
  // An hour with a few minutes in it says little about that time of day.
  const solid = hours.filter((h) => h.measured >= 20 * 60_000);
  const best = [...solid].sort((a, b) => (b.focus ?? 0) - (a.focus ?? 0))[0];
  const hourName = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return (
    <section className={s.panel} aria-label="Focus">
      <header>
        <h3>Focus</h3>
        <span>
          measured on {duration(stats.measured)} of {duration(stats.tracked)}
        </span>
      </header>
      <div className={s.figures}>
        <div>
          <b className="mono">{stats.focus}%</b>
          <span>focus</span>
        </div>
        <div>
          <b className="mono">{duration(stats.measured - stats.distracted)}</b>
          <span>focused</span>
        </div>
        <div>
          <b className="mono">{duration(stats.distracted)}</b>
          <span>distracted</span>
        </div>
        {best && (
          <div>
            <b className="mono">{hourName(best.hour)}</b>
            <span>best hour, {best.focus}%</span>
          </div>
        )}
      </div>
      {days.length > 1 && stats.days.length <= 92 && (
        <Bars
          title="By day"
          bars={stats.days.map((d) => ({
            key: d.date,
            value: d.focus,
            title: `${shortDate(d.date, today)} · ${d.focus === null ? 'not measured' : `${String(d.focus)}%`}`,
          }))}
        />
      )}
      <Bars
        title="By hour of the day"
        bars={stats.hours.map((h) => ({
          key: String(h.hour),
          value: h.focus,
          title: `${hourName(h.hour)} · ${h.focus === null ? 'not measured' : `${String(h.focus)}%`}`,
        }))}
      />
      <ul className={s.categories}>
        {stats.categories.map((c) => {
          const category = categories.find((x) => x.id === c.id);
          return (
            <li key={c.id}>
              <i style={{ background: category ? categoryColors[category.color] : NO_CATEGORY }} />
              <span>{category?.name ?? 'No category'}</span>
              <small>{duration(c.distracted)} distracted</small>
              <b className="mono">{c.focus}%</b>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Bars({
  title,
  bars,
}: {
  title: string;
  bars: { key: string; value: number | null; title: string }[];
}) {
  return (
    <div className={s.chart}>
      <small>{title}</small>
      <div
        role="img"
        aria-label={`${title}: ${bars
          .filter((b) => b.value !== null)
          .map((b) => b.title)
          .join(', ')}`}
      >
        {bars.map((b) => (
          <span key={b.key} title={b.title}>
            <i style={{ height: `${String(b.value ?? 0)}%` }} />
          </span>
        ))}
      </div>
    </div>
  );
}
