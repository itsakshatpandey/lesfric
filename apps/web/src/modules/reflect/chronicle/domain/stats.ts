import { addDays, daysBetween, zonedParts } from '../../../../shared/lib/dates';
import { shares } from '../../../../shared/lib/shares';
import { categoryColors, NO_CATEGORY } from './colors';
import { entryLabel, goalNames, timeByDay, weekStart } from './entries';

/** The parts of a time entry the statistics look at. */
interface Task {
  id: string;
  name: string;
  goalId: string | null;
  goalName: string;
  shareCategoryId: string | null;
  share: number;
}

interface Entry {
  id: string;
  /** The part of the entry's time that counts, when it has been split between tasks. */
  weight?: number;
  tasks: Task[];
  start: string;
  end: string | null;
  title: string | null;
  description: string | null;
  categoryId: string | null;
  task: Omit<Task, 'shareCategoryId' | 'share'> | null;
}

interface Category {
  id: string;
  name: string;
  color: keyof typeof categoryColors;
}

export interface Range {
  from: string;
  to: string;
}

export function dayCount(range: Range): number {
  return daysBetween(range.from, range.to) + 1;
}

/** The same number of days, ending the day before the range starts. */
export function previousRange(range: Range): Range {
  return { from: addDays(range.from, -dayCount(range)), to: addDays(range.from, -1) };
}

export function datesIn(range: Range): string[] {
  return Array.from({ length: dayCount(range) }, (_, i) => addDays(range.from, i));
}

interface Context {
  range: Range;
  timezone: string;
  now: number;
}

/** How much of the entry falls inside the range. */
function inRange(entry: Entry, { range, timezone, now }: Context): number {
  const ms = timeByDay(entry, range, timezone, now).reduce((sum, day) => sum + day.ms, 0);
  return ms * (entry.weight ?? 1);
}

export interface Totals {
  total: number;
  perDay: number;
  daysTracked: number;
  entries: number;
  average: number;
  longest: number;
}

export function totals(entries: Entry[], ctx: Context): Totals {
  const byDate = new Map(datesIn(ctx.range).map((d) => [d, 0]));
  for (const e of entries) {
    for (const { date, ms } of timeByDay(e, ctx.range, ctx.timezone, ctx.now)) {
      byDate.set(date, (byDate.get(date) ?? 0) + ms * (e.weight ?? 1));
    }
  }
  const perDate = [...byDate.values()];
  const total = perDate.reduce((a, b) => a + b, 0);
  const byEntry = new Map<string, number>();
  for (const e of entries) byEntry.set(e.id, (byEntry.get(e.id) ?? 0) + inRange(e, ctx));
  const lengths = [...byEntry.values()].filter((ms) => ms > 0);
  return {
    total,
    perDay: total / perDate.length,
    daysTracked: perDate.filter((ms) => ms > 0).length,
    entries: lengths.length,
    average: lengths.length ? total / lengths.length : 0,
    longest: lengths.reduce((a, b) => Math.max(a, b), 0),
  };
}

export interface Bucket {
  /** First date in the bucket. */
  from: string;
  unit: 'day' | 'week' | 'month' | 'year';
  total: number;
  /** Time per category id ('' for none), in the order given by `categories`. */
  parts: { id: string; ms: number }[];
}

/** Time over the range in days, weeks, months or years (whichever keeps the chart readable). */
export function buckets(entries: Entry[], categories: Category[], ctx: Context): Bucket[] {
  const dates = datesIn(ctx.range);
  const unit =
    dates.length <= 45
      ? 'day'
      : dates.length <= 190
        ? 'week'
        : dates.length <= 1100
          ? 'month'
          : 'year';
  const keyOf = (d: string) => {
    if (unit === 'day') return d;
    if (unit === 'week') return weekStart(d);
    return unit === 'month' ? `${d.slice(0, 7)}-01` : `${d.slice(0, 4)}-01-01`;
  };
  const order = [...categories.map((c) => c.id), ''];
  const map = new Map<string, Map<string, number>>();
  for (const d of dates) {
    if (!map.has(keyOf(d))) map.set(keyOf(d), new Map());
  }
  for (const e of entries.flatMap(shares)) {
    const id = e.categoryId ?? '';
    for (const { date, ms } of timeByDay(e, ctx.range, ctx.timezone, ctx.now)) {
      const bucket = map.get(keyOf(date));
      bucket?.set(id, (bucket.get(id) ?? 0) + ms * e.weight);
    }
  }
  return [...map].map(([from, parts]) => ({
    from,
    unit,
    total: [...parts.values()].reduce((a, b) => a + b, 0),
    parts: order.flatMap((id) => {
      const ms = parts.get(id);
      return ms ? [{ id, ms }] : [];
    }),
  }));
}

export const groupings = [
  { value: 'category', label: 'Category' },
  { value: 'goal', label: 'Goal' },
  { value: 'task', label: 'Task' },
  { value: 'description', label: 'Description' },
] as const;
export type Grouping = (typeof groupings)[number]['value'];

export interface Group {
  key: string;
  name: string;
  color: string | null;
  ms: number;
  entries: number;
  children: Group[];
}

function keyFor(entry: Entry, by: Grouping, categories: Category[]) {
  switch (by) {
    case 'category': {
      const c = categories.find((c) => c.id === entry.categoryId);
      return c
        ? { key: c.id, name: c.name, color: categoryColors[c.color] as string }
        : { key: '', name: 'No category', color: NO_CATEGORY as string };
    }
    case 'goal':
      return entry.task?.goalId
        ? { key: entry.task.goalId, name: entry.task.goalName, color: null }
        : { key: '', name: 'No goal', color: null };
    case 'task':
      return entry.task
        ? { key: entry.task.id, name: entry.task.name, color: null }
        : { key: '', name: 'No task', color: null };
    case 'description': {
      const name = entryLabel(entry);
      return { key: name.toLowerCase(), name, color: null };
    }
  }
}

const subGrouping: Record<Grouping, Grouping | null> = {
  category: 'goal',
  goal: 'task',
  task: 'description',
  description: null,
};

/** Time grouped by one dimension, biggest first, each group split by the next dimension down. */
export function breakdown(
  entries: Entry[],
  by: Grouping,
  categories: Category[],
  ctx: Context,
  nested = true,
): Group[] {
  const groups = new Map<string, Group & { members: Entry[] }>();
  for (const entry of entries.flatMap(shares)) {
    const ms = inRange(entry, ctx);
    if (ms <= 0) continue;
    const id = keyFor(entry, by, categories);
    const group = groups.get(id.key) ?? { ...id, ms: 0, entries: 0, children: [], members: [] };
    group.ms += ms;
    if (!group.members.some((m) => m.id === entry.id)) group.entries += 1;
    group.members.push(entry);
    groups.set(id.key, group);
  }
  const sub = nested ? subGrouping[by] : null;
  return [...groups.values()]
    .map(({ members, ...group }) => ({
      ...group,
      children: sub ? breakdown(members, sub, categories, ctx, false) : [],
    }))
    .sort((a, b) => b.ms - a.ms);
}

/** Time per weekday (Monday first) and hour of the day. */
export function heatmap(entries: Entry[], { range, timezone, now }: Context): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const entry of entries) {
    let t = Date.parse(entry.start);
    const end = entry.end ? Date.parse(entry.end) : now;
    while (t < end) {
      const { date, minutes } = zonedParts(new Date(t), timezone);
      const nextHour = Math.floor(t / 60_000) * 60_000 + (60 - (minutes % 60)) * 60_000;
      const until = Math.min(end, nextHour);
      if (date >= range.from && date <= range.to) {
        const row = grid[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
        const hour = Math.floor(minutes / 60);
        if (row) row[hour] = (row[hour] ?? 0) + (until - t) * (entry.weight ?? 1);
      }
      t = until;
    }
  }
  return grid;
}

function csvCell(value: string): string {
  // A leading =, +, - or @ would be run as a formula by spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(entries: Entry[], categories: Category[], timezone: string): string {
  const stamp = (iso: string) => {
    const { date, minutes } = zonedParts(new Date(iso), timezone);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${date} ${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  };
  // An entry filtered to some of its tasks arrives as several parts: one row for them.
  const whole = new Map<string, { entry: Entry; weight: number; tasks: Task[] }>();
  for (const e of entries) {
    const row = whole.get(e.id) ?? { entry: e, weight: 0, tasks: [] };
    row.weight += e.weight ?? 1;
    row.tasks.push(...e.tasks);
    whole.set(e.id, row);
  }
  const rows = [...whole.values()]
    .sort((a, b) => Date.parse(a.entry.start) - Date.parse(b.entry.start))
    .map(({ entry: e, weight, tasks }) => [
      stamp(e.start),
      e.end ? stamp(e.end) : '',
      e.end
        ? String(Math.round(((Date.parse(e.end) - Date.parse(e.start)) * weight) / 60_000))
        : '',
      e.title ?? '',
      tasks.map((t) => t.name).join('; '),
      goalNames({ tasks }),
      categories.find((c) => c.id === e.categoryId)?.name ?? '',
      e.description ?? '',
    ]);
  const head = ['Start', 'End', 'Minutes', 'Description', 'Task', 'Goal', 'Category', 'Notes'];
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
