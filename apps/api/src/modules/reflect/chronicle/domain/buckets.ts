import { addDays, type DateString } from '../../../../shared/time/dates.js';

export type StatsRange = 'week' | 'month' | 'year';

/**
 * The local dates that start each bucket of a range ending at `today`, plus the date
 * that ends the last one. A week is 7 days, a month 30 days and a year 12 calendar months.
 */
export function bucketEdges(range: StatsRange, today: DateString): DateString[] {
  if (range === 'year') {
    const [y = 0, m = 1] = today.split('-').map(Number);
    return Array.from({ length: 13 }, (_, i) =>
      new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 10),
    );
  }
  const days = range === 'week' ? 7 : 30;
  return Array.from({ length: days + 1 }, (_, i) => addDays(today, i + 1 - days));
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
