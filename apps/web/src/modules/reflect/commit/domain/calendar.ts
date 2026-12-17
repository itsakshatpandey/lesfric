const toUtc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const shift = (d: string, n: number) =>
  new Date(toUtc(d) + n * 86_400_000).toISOString().slice(0, 10);

/** The Monday on or before `d`. */
export function weekStart(d: string): string {
  const day = new Date(toUtc(d)).getUTCDay();
  return shift(d, -((day + 6) % 7));
}

/** The dates a week or month view shows. A month is padded to whole weeks. */
export function visibleDates(view: 'week' | 'month', anchor: string): string[] {
  if (view === 'week') {
    const first = weekStart(anchor);
    return Array.from({ length: 7 }, (_, i) => shift(first, i));
  }
  const first = weekStart(`${anchor.slice(0, 7)}-01`);
  const dates: string[] = [];
  for (let d = first; d.slice(0, 7) <= anchor.slice(0, 7) || dates.length % 7 !== 0;) {
    dates.push(d);
    d = shift(d, 1);
  }
  return dates;
}

export function addMonths(d: string, n: number): string {
  const date = new Date(toUtc(`${d.slice(0, 7)}-01`));
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 10);
}

export function clockOf(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${String(h).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Minutes after midnight for '9:30', '0930' or '24:00'. Null if it isn't a time. */
export function minutesOf(text: string): number | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && minutes <= 1440 ? minutes : null;
}
