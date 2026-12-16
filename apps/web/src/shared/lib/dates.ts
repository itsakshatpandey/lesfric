const DAY_MS = 86_400_000;

const toUtc = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Today as YYYY-MM-DD in the given timezone. */
export function todayIn(timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDays(d: string, n: number): string {
  return new Date(toUtc(d) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** '2027-04-15' → 'Apr 15', with the year when it isn't the current one. */
export function shortDate(d: string, today: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  }).format(toUtc(d));
}

/** '119d left', 'due today', '3d late' */
export function dueIn(d: string, today: string): string {
  const n = daysBetween(today, d);
  if (n === 0) return 'due today';
  return n > 0 ? `${String(n)}d left` : `${String(-n)}d late`;
}

export function ago(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / DAY_MS);
  if (days < 1) return 'today';
  return days === 1 ? 'yesterday' : `${String(days)} days ago`;
}
