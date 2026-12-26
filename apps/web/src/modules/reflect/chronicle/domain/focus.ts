import { zonedParts } from '../../../../shared/lib/dates';
import { timeWithin } from './entries';
import { datesIn, type Range } from './stats';

interface Entry {
  start: string;
  end: string | null;
  categoryId: string | null;
  focus: number | null;
}

export interface Focus {
  /** (Time tracked − time distracted) ÷ time tracked, as a percentage. */
  focus: number | null;
  measured: number;
  distracted: number;
}

interface Context {
  range: Range;
  timezone: string;
  now: number;
}

const sum = () => ({ measured: 0, distracted: 0 });
type Sum = ReturnType<typeof sum>;

function add(into: Sum, ms: number, focus: number) {
  into.measured += ms;
  into.distracted += ms * (1 - focus / 100);
}

const finish = ({ measured, distracted }: Sum): Focus => ({
  focus: measured ? Math.round(((measured - distracted) / measured) * 100) : null,
  measured,
  distracted,
});

/** Everything the focus figures show. Only entries whose focus was measured count. */
export function focusStats(entries: readonly Entry[], { range, timezone, now }: Context) {
  const dates = datesIn(range);
  const days = dates.map(sum);
  const hours = Array.from({ length: 24 }, sum);
  const categories = new Map<string, Sum>();
  const total = sum();
  let tracked = 0;

  for (const e of entries) {
    let t = Date.parse(e.start);
    const end = e.end ? Date.parse(e.end) : now;
    dates.forEach((date, i) => {
      const ms = timeWithin(e, date, timezone, now);
      tracked += ms;
      if (e.focus === null || ms <= 0) return;
      add(total, ms, e.focus);
      add(days[i] as Sum, ms, e.focus);
      const key = e.categoryId ?? '';
      const category = categories.get(key) ?? sum();
      add(category, ms, e.focus);
      categories.set(key, category);
    });
    if (e.focus === null) continue;
    // One hour of the clock at a time.
    while (t < end) {
      const { date, minutes } = zonedParts(new Date(t), timezone);
      const next = Math.floor(t / 60_000) * 60_000 + (60 - (minutes % 60)) * 60_000;
      const until = Math.min(end, next);
      if (date >= range.from && date <= range.to) {
        add(hours[Math.floor(minutes / 60)] as Sum, until - t, e.focus);
      }
      t = until;
    }
  }
  return {
    ...finish(total),
    tracked,
    days: days.map((d, i) => ({ date: dates[i] as string, ...finish(d) })),
    hours: hours.map((h, hour) => ({ hour, ...finish(h) })),
    /** Least focused first. */
    categories: [...categories]
      .map(([id, c]) => ({ id, ...finish(c) }))
      .sort((a, b) => (a.focus ?? 0) - (b.focus ?? 0)),
  };
}
