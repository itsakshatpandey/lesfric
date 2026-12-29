/** A calendar date as `YYYY-MM-DD`. All maths is done in UTC, so DST never affects it. */
export type DateString = string;

const DAY_MS = 86_400_000;

function toUtcMs(d: DateString): number {
  const [y = 0, m = 1, day = 1] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** toDateStringInZone(2027-01-01T20:00Z, 'Asia/Kolkata') → '2027-01-02' */
export function toDateStringInZone(instant: Date, tz: string): DateString {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

export function todayIn(tz: string, clock: { now(): Date }): DateString {
  return toDateStringInZone(clock.now(), tz);
}

/** addDays('2027-01-31', 1) → '2027-02-01' */
export function addDays(d: DateString, n: number): DateString {
  return new Date(toUtcMs(d) + n * DAY_MS).toISOString().slice(0, 10);
}

/** daysBetween('2027-01-01', '2027-01-08') → 7 */
export function daysBetween(a: DateString, b: DateString): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** 1 = Monday … 7 = Sunday */
export function dayOfWeek(d: DateString): number {
  return new Date(toUtcMs(d)).getUTCDay() || 7;
}

export function compareDates(a: DateString, b: DateString): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export const minDate = (a: DateString, b: DateString): DateString => (a <= b ? a : b);
export const maxDate = (a: DateString, b: DateString): DateString => (a >= b ? a : b);

/** Every date from `from` to `to`, both included. Empty if `to < from`. */
export function* eachDay(from: DateString, to: DateString): Generator<DateString> {
  for (let d = from; d <= to; d = addDays(d, 1)) yield d;
}

/** How far `tz` is ahead of UTC at the given instant, in milliseconds. */
function offsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * The instant at which the date `d` begins in `tz`. Days are 23 or 25 hours long around
 * DST changes, so this can't be computed by adding 24-hour steps.
 */
export function startOfDayInZone(d: DateString, tz: string): Date {
  const utc = toUtcMs(d);
  let guess = utc - offsetMs(utc, tz);
  guess = utc - offsetMs(guess, tz);
  return new Date(guess);
}

export type PeriodRange = 'week' | 'month' | 'year';

export interface Days {
  from: DateString;
  to: DateString;
}

/** The calendar week (Monday first), month or year `offset` periods from the one `today` is in. */
export function periodDays(range: PeriodRange, offset: number, today: DateString): Days {
  const year = Number(today.slice(0, 4));
  const first = (y: number, month: number) =>
    new Date(Date.UTC(y, month, 1)).toISOString().slice(0, 10);
  if (range === 'week') {
    const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    const from = addDays(today, 7 * offset - sinceMonday);
    return { from, to: addDays(from, 6) };
  }
  if (range === 'month') {
    const month = Number(today.slice(5, 7)) - 1 + offset;
    return { from: first(year, month), to: addDays(first(year, month + 1), -1) };
  }
  return { from: first(year + offset, 0), to: addDays(first(year + offset + 1, 0), -1) };
}

/**
 * A period stopping at today, and the one to compare it with: the period before, cut to as many
 * days while the current one is still under way.
 */
export function periodAndPrevious(range: PeriodRange, offset: number, today: DateString) {
  const whole = periodDays(range, offset, today);
  const current = { from: whole.from, to: whole.to > today ? today : whole.to };
  const before = periodDays(range, offset - 1, today);
  if (offset < 0) return { current, previous: before };
  const same = addDays(before.from, daysBetween(current.from, current.to));
  return { current, previous: { from: before.from, to: same < before.to ? same : before.to } };
}
