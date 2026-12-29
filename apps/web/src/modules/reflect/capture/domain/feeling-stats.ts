import { addDays, daysBetween, zonedParts } from '../../../../shared/lib/dates';

/** The parts of a feeling the statistics look at. */
export interface Felt {
  at: string;
  feelingTypeId: string;
  moment: 'start' | 'day' | 'end';
  /** The time of day is not known. */
  untimed: boolean;
  personIds: readonly string[];
  eventIds: readonly string[];
  interactionIds: readonly string[];
}

export interface Span {
  from: string;
  to: string;
}

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const timeBlocks = ['00–04', '04–08', '08–12', '12–16', '16–20', '20–24'];

export type Unit = 'day' | 'week' | 'month' | 'year';

export interface Average {
  label: string;
  count: number;
  average: number | null;
}

export interface OverTime extends Average {
  from: string;
  positive: number;
  neutral: number;
  negative: number;
}

export interface TypeStats {
  id: string;
  count: number;
  share: number;
  previous: number;
  /** The last date it was logged on. */
  last: string;
  /** Typical days between the days it is felt, once there are three of them. */
  everyDays: number | null;
  /** The weekday and time it comes up most, once there are three to go on. */
  weekday: string | null;
  time: string | null;
}

interface Point {
  id: string;
  date: string;
  minutes: number;
  at: number;
  tone: number;
  felt: Felt;
}

const mean = (values: readonly number[]) =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** The index that comes up most, if there is enough to say so. */
function usual(indices: readonly number[], labels: readonly string[]): string | null {
  if (indices.length < 3) return null;
  const counts = labels.map((_, i) => indices.filter((x) => x === i).length);
  return labels[counts.indexOf(Math.max(...counts))] ?? null;
}

function points(
  feelings: readonly Felt[],
  tones: ReadonlyMap<string, number>,
  timezone: string,
): Point[] {
  return feelings
    .flatMap((felt) => {
      const tone = tones.get(felt.feelingTypeId);
      if (tone === undefined) return [];
      const { date, minutes } = zonedParts(new Date(felt.at), timezone);
      return [{ id: felt.feelingTypeId, date, minutes, at: Date.parse(felt.at), tone, felt }];
    })
    .sort((a, b) => a.at - b.at);
}

const block = (p: Point) => Math.min(5, Math.floor(p.minutes / 240));

const summary = (label: string, list: readonly Point[]): Average => ({
  label,
  count: list.length,
  average: mean(list.map((p) => p.tone)),
});

function overTime(all: readonly Point[], span: Span): { unit: Unit; buckets: OverTime[] } {
  const length = daysBetween(span.from, span.to) + 1;
  const unit: Unit =
    length <= 45 ? 'day' : length <= 190 ? 'week' : length <= 1100 ? 'month' : 'year';
  const keyOf = (d: string) => {
    if (unit === 'day') return d;
    if (unit === 'week') return addDays(d, -weekdayOf(d));
    return unit === 'month' ? `${d.slice(0, 7)}-01` : `${d.slice(0, 4)}-01-01`;
  };
  const groups = new Map<string, Point[]>();
  for (let i = 0; i < length; i++) {
    const key = keyOf(addDays(span.from, i));
    if (!groups.has(key)) groups.set(key, []);
  }
  for (const p of all) groups.get(keyOf(p.date))?.push(p);
  return {
    unit,
    buckets: [...groups].map(([from, list]) => ({
      ...summary(from, list),
      from,
      positive: list.filter((p) => p.tone > 0).length,
      neutral: list.filter((p) => p.tone === 0).length,
      negative: list.filter((p) => p.tone < 0).length,
    })),
  };
}

export function feelingStats(input: {
  feelings: readonly Felt[];
  /** The period before, to compare with. Empty for all time. */
  previous: readonly Felt[];
  types: readonly { id: string; tone: number }[];
  span: Span;
  timezone: string;
}) {
  const { span, timezone } = input;
  const tones = new Map(input.types.map((t) => [t.id, t.tone]));
  const all = points(input.feelings, tones, timezone);
  const before = points(input.previous, tones, timezone);
  const share = (test: (tone: number) => boolean) =>
    all.length === 0 ? 0 : all.filter((p) => test(p.tone)).length / all.length;

  const byDay = new Map<string, Point[]>();
  for (const p of all) byDay.set(p.date, [...(byDay.get(p.date) ?? []), p]);
  const days = [...byDay]
    .map(([date, list]) => ({ date, average: mean(list.map((p) => p.tone)) ?? 0 }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  let streak = 0;
  let run = 0;
  days.forEach((day, i) => {
    const last = days[i - 1];
    run = last && daysBetween(last.date, day.date) === 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
  });
  const ranked = [...days].sort((a, b) => b.average - a.average);
  const average = mean(all.map((p) => p.tone));
  /** How far a feeling usually sits from the average: low is steady, high is up and down. */
  const swing =
    average === null || all.length < 2
      ? null
      : Math.sqrt(mean(all.map((p) => (p.tone - average) ** 2)) ?? 0);

  const types: TypeStats[] = [...new Set(all.map((p) => p.id))]
    .map((id) => {
      const list = all.filter((p) => p.id === id);
      const dates = [...new Set(list.map((p) => p.date))];
      return {
        id,
        count: list.length,
        share: list.length / all.length,
        previous: before.filter((p) => p.id === id).length,
        last: dates.at(-1) ?? span.to,
        everyDays:
          dates.length < 3
            ? null
            : median(dates.slice(1).map((d, i) => daysBetween(dates[i] ?? d, d))),
        weekday: usual(
          list.map((p) => weekdayOf(p.date)),
          weekdays,
        ),
        time: usual(list.filter((p) => !p.felt.untimed).map(block), timeBlocks),
      };
    })
    .sort((a, b) => b.count - a.count);

  const timed = all.filter((p) => !p.felt.untimed);

  const personIds = [...new Set(all.flatMap((p) => p.felt.personIds))];
  const people = personIds
    .map((id) => {
      const list = all.filter((p) => p.felt.personIds.includes(id));
      const counts = new Map<string, number>();
      for (const p of list) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
      const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      return { id, count: list.length, average: mean(list.map((p) => p.tone)) ?? 0, top };
    })
    .sort((a, b) => b.count - a.count);

  // What tends to be logged next on the same day.
  const pairs = new Map<string, { from: string; to: string; count: number }>();
  let lows = 0;
  let recovered = 0;
  all.forEach((p, i) => {
    const next = all[i + 1];
    if (next?.date === p.date && next.id !== p.id) {
      const key = `${p.id} ${next.id}`;
      const pair = pairs.get(key) ?? { from: p.id, to: next.id, count: 0 };
      pairs.set(key, { ...pair, count: pair.count + 1 });
    }
    // Whether the next thing logged, within a day, was a good one.
    if (p.tone < 0 && next && daysBetween(p.date, next.date) <= 1) {
      lows += 1;
      if (next.tone > 0) recovered += 1;
    }
  });

  return {
    total: all.length,
    previousTotal: before.length,
    average,
    previousAverage: mean(before.map((p) => p.tone)),
    daysLogged: days.length,
    days: daysBetween(span.from, span.to) + 1,
    perDay: days.length === 0 ? 0 : all.length / days.length,
    positive: share((t) => t > 0),
    neutral: share((t) => t === 0),
    negative: share((t) => t < 0),
    swing,
    streak,
    best: days.length > 1 ? ranked[0] : undefined,
    worst: days.length > 1 ? ranked.at(-1) : undefined,
    overTime: overTime(all, span),
    types,
    weekdays: weekdays.map((label, i) =>
      summary(
        label,
        all.filter((p) => weekdayOf(p.date) === i),
      ),
    ),
    times: timeBlocks.map((label, i) =>
      summary(
        label,
        timed.filter((p) => block(p) === i),
      ),
    ),
    untimed: all.length - timed.length,
    moments: (
      [
        ['start', 'Start of the day'],
        ['day', 'During the day'],
        ['end', 'End of the day'],
      ] as const
    ).map(([moment, label]) =>
      summary(
        label,
        all.filter((p) => p.felt.moment === moment),
      ),
    ),
    heat: weekdays.map((_, day) =>
      timeBlocks.map(
        (_, i) => timed.filter((p) => weekdayOf(p.date) === day && block(p) === i).length,
      ),
    ),
    about: [
      summary(
        'About someone',
        all.filter((p) => p.felt.personIds.length > 0),
      ),
      summary(
        'About an event or interaction',
        all.filter((p) => p.felt.eventIds.length + p.felt.interactionIds.length > 0),
      ),
      summary(
        'On its own',
        all.filter(
          (p) =>
            p.felt.personIds.length + p.felt.eventIds.length + p.felt.interactionIds.length === 0,
        ),
      ),
    ],
    people,
    follows: [...pairs.values()]
      .filter((p) => p.count > 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    recovery: lows >= 3 ? { lows, share: recovered / lows } : null,
  };
}

export type FeelingStats = ReturnType<typeof feelingStats>;
