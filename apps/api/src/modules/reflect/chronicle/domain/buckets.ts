import {
  addDays,
  daysBetween,
  periodDays,
  type DateString,
  type PeriodRange,
} from '../../../../shared/time/dates.js';

export type BucketUnit = 'day' | 'month' | 'year';

const monthStart = (y: number, month: number) =>
  new Date(Date.UTC(y, month, 1)).toISOString().slice(0, 10);

/**
 * The local dates that start each bucket, plus the date that ends the last one. Weeks and
 * months come in days, a year in months, and all time in months or, past three years, years.
 * Nothing starts after `today`.
 */
export function bucketEdges(
  range: PeriodRange | 'all',
  offset: number,
  today: DateString,
  /** The first day with anything on it. Only all time looks at it. */
  earliest: DateString = today,
): { unit: BucketUnit; dates: DateString[] } {
  const span = range === 'all' ? { from: earliest, to: today } : periodDays(range, offset, today);
  const to = span.to > today ? today : span.to;
  const year = Number(span.from.slice(0, 4));
  const month = Number(span.from.slice(5, 7)) - 1;
  const months = (Number(to.slice(0, 4)) - year) * 12 + Number(to.slice(5, 7)) - month;
  if (range === 'week' || range === 'month') {
    const days = daysBetween(span.from, to) + 1;
    return {
      unit: 'day',
      dates: Array.from({ length: days + 1 }, (_, i) => addDays(span.from, i)),
    };
  }
  if (range === 'all' && months > 36) {
    const years = Number(to.slice(0, 4)) - year + 1;
    return {
      unit: 'year',
      dates: Array.from({ length: years + 1 }, (_, i) => monthStart(year + i, 0)),
    };
  }
  return {
    unit: 'month',
    dates: Array.from({ length: months + 1 }, (_, i) => monthStart(year, month + i)),
  };
}

export type Span = { start: Date; end: Date | null };

/**
 * Focus over the time where it was measured: time tracked, less time distracted, over time
 * tracked. Entries without a measure are left out.
 */
export function focusOver(spans: readonly { ms: number; focus: number | null }[]): {
  focus: number | null;
  measuredMs: number;
  distractedMs: number;
} {
  let measuredMs = 0;
  let distractedMs = 0;
  for (const s of spans) {
    if (s.focus === null) continue;
    measuredMs += s.ms;
    distractedMs += s.ms * (1 - s.focus / 100);
  }
  const focus = measuredMs ? Math.round(((measuredMs - distractedMs) / measuredMs) * 100) : null;
  return { focus, measuredMs, distractedMs };
}

/** How many milliseconds of `span` fall inside [from, to). A running span counts up to `now`. */
export function msWithin(span: Span, from: Date, to: Date, now: Date): number {
  const end = Math.min((span.end ?? now).getTime(), to.getTime(), now.getTime());
  return Math.max(0, end - Math.max(span.start.getTime(), from.getTime()));
}
