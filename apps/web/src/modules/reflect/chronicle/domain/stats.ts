import { addDays, daysBetween, zonedParts } from '../../../../shared/lib/dates';
import { categoryColors, NO_CATEGORY } from './colors';
import { entryLabel, timeWithin, weekStart } from './entries';

/** The parts of a time entry the statistics look at. */
interface Entry {
  start: string;
  end: string | null;
  title: string | null;
  description: string | null;
  categoryId: string | null;
  task: { id: string; name: string; goalId: string | null; goalName: string } | null;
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

export const presets = [
  { value: 'week', label: 'This week' },
  { value: 'last-week', label: 'Last week' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom dates' },
] as const;
export type Preset = (typeof presets)[number]['value'];

/** The dates a preset stands for. Nothing reaches past today. */
export function presetRange(preset: Exclude<Preset, 'custom'>, today: string): Range {
  const monday = weekStart(today);
  const first = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case 'week':
      return { from: monday, to: today };
    case 'last-week':
      return { from: addDays(monday, -7), to: addDays(monday, -1) };
    case 'month':
      return { from: first, to: today };
    case 'last-month': {
      const to = addDays(first, -1);
      return { from: `${to.slice(0, 7)}-01`, to };
    }
    case '30':
      return { from: addDays(today, -29), to: today };
    case '90':
      return { from: addDays(today, -89), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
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
  return datesIn(range).reduce((sum, d) => sum + timeWithin(entry, d, timezone, now), 0);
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
  const perDate = datesIn(ctx.range).map((d) =>
    entries.reduce((sum, e) => sum + timeWithin(e, d, ctx.timezone, ctx.now), 0),
  );
  const total = perDate.reduce((a, b) => a + b, 0);
  const lengths = entries.map((e) => inRange(e, ctx)).filter((ms) => ms > 0);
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
  unit: 'day' | 'week' | 'month';
  total: number;
  /** Time per category id ('' for none), in the order given by `categories`. */
  parts: { id: string; ms: number }[];
}

/** Time over the range in days, weeks or months (whichever keeps the chart readable). */
export function buckets(entries: Entry[], categories: Category[], ctx: Context): Bucket[] {
  const dates = datesIn(ctx.range);
  const unit = dates.length <= 45 ? 'day' : dates.length <= 190 ? 'week' : 'month';
  const keyOf = (d: string) =>
    unit === 'day' ? d : unit === 'week' ? weekStart(d) : `${d.slice(0, 7)}-01`;
  const order = [...categories.map((c) => c.id), ''];
  const map = new Map<string, Map<string, number>>();
  for (const d of dates) {
    const bucket = map.get(keyOf(d)) ?? new Map<string, number>();
    map.set(keyOf(d), bucket);
    for (const e of entries) {
      const ms = timeWithin(e, d, ctx.timezone, ctx.now);
      if (ms > 0) {
        const id = e.categoryId ?? '';
        bucket.set(id, (bucket.get(id) ?? 0) + ms);
      }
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
  for (const entry of entries) {
    const ms = inRange(entry, ctx);
    if (ms <= 0) continue;
    const id = keyFor(entry, by, categories);
    const group = groups.get(id.key) ?? { ...id, ms: 0, entries: 0, children: [], members: [] };
    group.ms += ms;
    group.entries += 1;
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
        if (row) row[hour] = (row[hour] ?? 0) + (until - t);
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
  const rows = [...entries]
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((e) => [
      stamp(e.start),
      e.end ? stamp(e.end) : '',
      e.end ? String(Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000)) : '',
      e.title ?? '',
      e.task?.name ?? '',
      e.task?.goalName ?? '',
      categories.find((c) => c.id === e.categoryId)?.name ?? '',
      e.description ?? '',
    ]);
  const head = ['Start', 'End', 'Minutes', 'Description', 'Task', 'Goal', 'Category', 'Notes'];
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
