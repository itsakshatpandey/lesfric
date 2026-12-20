import { addDays, zonedInstant } from '../../../../shared/lib/dates';

/** '45m', '2h', '3h 05m' */
export function duration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${String(m)}m`;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m).padStart(2, '0')}m`;
}

/** '0:07:09' */
export function elapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(Math.floor(total / 3600))}:${two(Math.floor(total / 60) % 60)}:${two(total % 60)}`;
}

/** Minutes past midnight as 'HH:MM'. */
export function clock(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** Reads '9', '930', '9:30', '21.15' or '9:30 pm' as minutes past midnight. */
export function parseClock(text: string): number | null {
  const match = /^\s*(\d{1,2})(?:[:. ]?(\d{2}))?\s*(am|pm)?\s*$/i.exec(text);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2] ?? 0);
  const half = match[3]?.toLowerCase();
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === 'pm' ? 12 : 0);
  }
  return h < 24 && m < 60 ? h * 60 + m : null;
}

export function entryLabel(entry: { title: string | null; task: { name: string } | null }): string {
  return entry.title ?? entry.task?.name ?? 'No description';
}

interface Placed {
  start: number;
  end: number;
}

/**
 * Puts blocks that share time side by side: each gets a column and the number of
 * columns its group needs.
 */
export function inColumns<T extends Placed>(blocks: T[]): (T & { col: number; cols: number })[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: (T & { col: number; cols: number })[] = [];
  let group: (T & { col: number; cols: number })[] = [];
  let ends: number[] = [];
  let groupEnd = -Infinity;
  const close = () => {
    for (const b of group) b.cols = ends.length;
    out.push(...group);
    group = [];
    ends = [];
  };
  for (const block of sorted) {
    if (block.start >= groupEnd) close();
    let col = ends.findIndex((end) => end <= block.start);
    if (col === -1) col = ends.push(block.end) - 1;
    else ends[col] = block.end;
    group.push({ ...block, col, cols: 1 });
    groupEnd = Math.max(groupEnd, block.end);
  }
  close();
  return out;
}

/** How many milliseconds of the entry fall on the given local date. */
export function timeWithin(
  entry: { start: string; end: string | null },
  date: string,
  timezone: string,
  now: number,
): number {
  const from = Math.max(Date.parse(entry.start), zonedInstant(date, 0, timezone).getTime());
  const to = Math.min(
    entry.end ? Date.parse(entry.end) : now,
    zonedInstant(addDays(date, 1), 0, timezone).getTime(),
  );
  return Math.max(0, to - from);
}

/**
 * The free time around `at` between two entries: from where the one before ends to where the one
 * after starts. Null unless there is an entry on both sides.
 */
export function gapAt(
  entries: { start: string; end: string | null }[],
  at: number,
  now: number,
): { start: number; end: number } | null {
  let start = -Infinity;
  let end = Infinity;
  for (const entry of entries) {
    const from = Date.parse(entry.start);
    const to = entry.end ? Date.parse(entry.end) : now;
    if (to <= at) start = Math.max(start, to);
    else if (from >= at) end = Math.min(end, from);
    else return null;
  }
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
}

/** The Monday of the week the date is in. */
export function weekStart(date: string): string {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}
