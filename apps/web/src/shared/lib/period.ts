import { addDays, daysBetween, shortDate } from './dates';

/** Leaves out what was brought over from other apps. */
export const RECENT = 'after December 2026';
export const RECENT_FROM = '2026-12-01';

export type PeriodUnit = 'week' | 'month' | 'year' | typeof RECENT | 'all time' | 'custom';

/** A calendar week, month or year, `offset` periods from the current one (0, -1, -2…). */
export interface Period {
  unit: PeriodUnit;
  offset: number;
}

export const THIS_WEEK: Period = { unit: 'week', offset: 0 };

/** The week starting on `monday`, as a period counted from the one `today` is in. */
export function weekPeriod(monday: string, today: string): Period {
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return {
    unit: 'week',
    offset: Math.round(daysBetween(addDays(today, -sinceMonday), monday) / 7),
  };
}

export interface Span {
  from: string;
  to: string;
}

/** The whole calendar period, Monday first for weeks. `null` when it has no fixed ends. */
function whole({ unit, offset }: Period, today: string): Span | null {
  const year = Number(today.slice(0, 4));
  const first = (y: number, month: number) =>
    new Date(Date.UTC(y, month, 1)).toISOString().slice(0, 10);
  switch (unit) {
    case 'week': {
      const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
      const from = addDays(today, 7 * offset - sinceMonday);
      return { from, to: addDays(from, 6) };
    }
    case 'month': {
      const month = Number(today.slice(5, 7)) - 1 + offset;
      return { from: first(year, month), to: addDays(first(year, month + 1), -1) };
    }
    case 'year':
      return { from: first(year + offset, 0), to: addDays(first(year + offset + 1, 0), -1) };
    default:
      return null;
  }
}

/** The dates of the period, stopping at today. `null` for all time and custom dates. */
export function periodSpan(period: Period, today: string): Span | null {
  const span = whole(period, today);
  return span && { from: span.from, to: span.to > today ? today : span.to };
}

/**
 * What the period is compared with: the period before it, cut to as many days while the
 * current one is still under way, so three days aren't held against a whole week.
 */
export function previousSpan(period: Period, today: string): Span | null {
  const span = periodSpan(period, today);
  const before = whole({ ...period, offset: period.offset - 1 }, today);
  if (!span || !before) return null;
  if (period.offset < 0) return before;
  const same = addDays(before.from, daysBetween(span.from, span.to));
  return { from: before.from, to: same < before.to ? same : before.to };
}

const monthYear = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

export function periodLabel(period: Period, today: string): string {
  if (period.unit === RECENT) {
    return `${shortDate(RECENT_FROM, today)} – ${shortDate(today, today)}`;
  }
  const span = whole(period, today);
  if (!span) return period.unit === 'custom' ? 'Custom dates' : 'Everything';
  if (period.unit === 'month') return monthYear.format(new Date(`${span.from}T00:00:00Z`));
  if (period.unit === 'year') return span.from.slice(0, 4);
  const dates = `${shortDate(span.from, today)} – ${shortDate(span.to, today)}`;
  if (period.offset === 0) return `This week, ${dates}`;
  return period.offset === -1 ? `Last week, ${dates}` : dates;
}

/** The period as the statistics endpoints name it. */
export function apiRange({ unit }: Period): 'week' | 'month' | 'year' | 'all' {
  return unit === 'week' || unit === 'month' || unit === 'year' ? unit : 'all';
}
