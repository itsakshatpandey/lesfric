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
