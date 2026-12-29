import { zonedParts } from '../../../../shared/lib/dates';
import { shares } from '../../../../shared/lib/shares';
import { timeByDay } from './entries';
import { datesIn, type Range } from './stats';

interface Entry {
  weight?: number;
  tasks: { shareCategoryId: string | null; share: number }[];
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
  const indexOf = new Map(dates.map((date, i) => [date, i]));
  const total = sum();
  let tracked = 0;

  for (const e of entries.flatMap((entry) => shares(entry))) {
    let t = Date.parse(e.start);
    const end = e.end ? Date.parse(e.end) : now;
    for (const { date, ms } of timeByDay(e, range, timezone, now)) {
      tracked += ms * e.weight;
      if (e.focus === null) continue;
      add(total, ms * e.weight, e.focus);
      add(days[indexOf.get(date) as number] as Sum, ms * e.weight, e.focus);
      const key = e.categoryId ?? '';
      const category = categories.get(key) ?? sum();
      add(category, ms * e.weight, e.focus);
      categories.set(key, category);
    }
    if (e.focus === null) continue;
    // One hour of the clock at a time.
    while (t < end) {
      const { date, minutes } = zonedParts(new Date(t), timezone);
      const next = Math.floor(t / 60_000) * 60_000 + (60 - (minutes % 60)) * 60_000;
      const until = Math.min(end, next);
      if (date >= range.from && date <= range.to) {
        add(hours[Math.floor(minutes / 60)] as Sum, (until - t) * e.weight, e.focus);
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
