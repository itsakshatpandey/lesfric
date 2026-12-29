/**
 * Patterns computed from what has been recorded. Pure functions over days: the caller turns
 * instants into local dates first.
 */
import { addDays, zonedParts } from '../../../../shared/lib/dates';
import { shares } from '../../../../shared/lib/shares';

/** How many days with feelings it takes before any mood pattern is shown. */
export const MIN_DAYS = 14;
/** How many days each side of a comparison needs. */
export const MIN_SIDE = 5;

export interface RawEntry {
  start: string;
  end: string | null;
  categoryId: string | null;
  tasks: { id: string; goalId: string | null; shareCategoryId: string | null; share: number }[];
}
export interface RawFeeling {
  at: string;
  feelingTypeId: string;
  /** The time of day is not known: `at` holds a stand-in. */
  untimed?: boolean;
}
export interface RawInteraction {
  date: string | null;
  start: string | null;
  personIds: string[];
}
interface RawGoal {
  id: string;
  name: string;
  parentGoalId: string | null;
  priority: number;
  status: string;
}

export interface Day {
  date: string;
  /** Average tone of the day's feelings, or null if none were logged. */
  mood: number | null;
  ms: number;
  socialMs: number;
  categories: Map<string, number>;
  /** Time per top-level goal. */
  goals: Map<string, number>;
  people: Set<string>;
}

const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Every goal's top-level ancestor. */
export function rootsOf(goals: RawGoal[]): Map<string, string> {
  const parent = new Map(goals.map((g) => [g.id, g.parentGoalId]));
  const out = new Map<string, string>();
  for (const goal of goals) {
    let id = goal.id;
    for (let up = parent.get(id); up; up = parent.get(id)) id = up;
    out.set(goal.id, id);
  }
  return out;
}

export function buildDays(
  data: {
    entries: (RawEntry & { personIds: string[] })[];
    feelings: RawFeeling[];
    feelingTypes: { id: string; tone: number }[];
    interactions: RawInteraction[];
    goals: RawGoal[];
  },
  timezone: string,
  now: number,
): Map<string, Day> {
  const days = new Map<string, Day>();
  const day = (date: string): Day => {
    let d = days.get(date);
    if (!d) {
      d = {
        date,
        mood: null,
        ms: 0,
        socialMs: 0,
        categories: new Map(),
        goals: new Map(),
        people: new Set(),
      };
      days.set(date, d);
    }
    return d;
  };
  const dateOf = (iso: string) => zonedParts(new Date(iso), timezone).date;
  const roots = rootsOf(data.goals);
  const bump = (map: Map<string, number>, key: string, ms: number) => {
    map.set(key, (map.get(key) ?? 0) + ms);
  };

  for (const e of data.entries) {
    // An entry counts towards the day it started on.
    const d = day(dateOf(e.start));
    const ms = Math.max(0, (e.end ? Date.parse(e.end) : now) - Date.parse(e.start));
    d.ms += ms;
    if (e.personIds.length > 0) d.socialMs += ms;
    for (const share of shares(e)) {
      if (share.categoryId) bump(d.categories, share.categoryId, ms * share.weight);
      const root = share.task?.goalId ? roots.get(share.task.goalId) : undefined;
      if (root) bump(d.goals, root, ms * share.weight);
    }
  }
  for (const i of data.interactions) {
    const date = i.start ? dateOf(i.start) : i.date;
    if (date) for (const id of i.personIds) day(date).people.add(id);
  }
  const tones = new Map(data.feelingTypes.map((t) => [t.id, t.tone]));
  const felt = new Map<string, number[]>();
  for (const f of data.feelings) {
    const tone = tones.get(f.feelingTypeId);
    if (tone === undefined) continue;
    const date = dateOf(f.at);
    felt.set(date, [...(felt.get(date) ?? []), tone]);
  }
  for (const [date, xs] of felt) day(date).mood = average(xs);
  return days;
}

export interface Factor {
  key: string;
  name: string;
  kind: 'category' | 'goal' | 'person';
}

function factorsOf(day: Day, names: Names): Factor[] {
  const out: Factor[] = [];
  for (const id of day.categories.keys()) {
    const name = names.categories.get(id);
    if (name) out.push({ key: `c:${id}`, name, kind: 'category' });
  }
  for (const id of day.goals.keys()) {
    const name = names.goals.get(id);
    if (name) out.push({ key: `g:${id}`, name, kind: 'goal' });
  }
  for (const id of day.people) {
    const name = names.people.get(id);
    if (name) out.push({ key: `p:${id}`, name, kind: 'person' });
  }
  return out;
}

export interface Names {
  categories: Map<string, string>;
  goals: Map<string, string>;
  people: Map<string, string>;
}

export interface Lift extends Factor {
  with: number;
  without: number;
  withDays: number;
  withoutDays: number;
}

/** How the average day felt with and without each category, goal and person. */
export function liftsAndDrains(days: Map<string, Day>, names: Names): Lift[] {
  const rated = [...days.values()].flatMap((d) => (d.mood === null ? [] : [{ d, mood: d.mood }]));
  if (rated.length < MIN_DAYS) return [];
  const seen = new Map<string, { factor: Factor; dates: Set<string> }>();
  for (const { d } of rated) {
    for (const factor of factorsOf(d, names)) {
      const s = seen.get(factor.key) ?? { factor, dates: new Set<string>() };
      s.dates.add(d.date);
      seen.set(factor.key, s);
    }
  }
  const out: Lift[] = [];
  for (const { factor, dates } of seen.values()) {
    const yes = rated.filter((r) => dates.has(r.d.date)).map((r) => r.mood);
    const no = rated.filter((r) => !dates.has(r.d.date)).map((r) => r.mood);
    if (yes.length < MIN_SIDE || no.length < MIN_SIDE) continue;
    out.push({
      ...factor,
      with: average(yes),
      without: average(no),
      withDays: yes.length,
      withoutDays: no.length,
    });
  }
  return out.sort((a, b) => Math.abs(b.with - b.without) - Math.abs(a.with - a.without));
}

export interface Bucket {
  label: string;
  average: number | null;
  count: number;
}

const hourLabels = ['Night', 'Early morning', 'Morning', 'Afternoon', 'Evening', 'Late evening'];
const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Feelings averaged by time of day and by weekday. Null until there are enough days. */
export function moodRhythm(
  feelings: RawFeeling[],
  types: { id: string; tone: number }[],
  timezone: string,
): { hours: Bucket[]; weekdays: Bucket[]; days: number } {
  const tones = new Map(types.map((t) => [t.id, t.tone]));
  const hours: number[][] = hourLabels.map(() => []);
  const weekdays: number[][] = weekdayLabels.map(() => []);
  const dates = new Set<string>();
  for (const f of feelings) {
    const tone = tones.get(f.feelingTypeId);
    if (tone === undefined) continue;
    const { date, minutes } = zonedParts(new Date(f.at), timezone);
    dates.add(date);
    if (!f.untimed) hours[Math.floor(minutes / 240)]?.push(tone);
    weekdays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]?.push(tone);
  }
  const bucket = (labels: string[], xs: number[][]): Bucket[] =>
    labels.map((label, i) => {
      const x = xs[i] ?? [];
      return { label, count: x.length, average: x.length > 0 ? average(x) : null };
    });
  return {
    hours: bucket(hourLabels, hours),
    weekdays: bucket(weekdayLabels, weekdays),
    days: dates.size,
  };
}

export interface Precursor extends Factor {
  /** Share of bad days that had this the day before, 0 to 1. */
  beforeBad: number;
  beforeOther: number;
  badDays: number;
  otherDays: number;
}

/** What is more, or less, common on the day before a low day than before other days. */
export function beforeBadDays(days: Map<string, Day>, names: Names): Precursor[] {
  const rated = [...days.values()].filter((d) => d.mood !== null);
  if (rated.length < MIN_DAYS) return [];
  const bad = rated.filter((d) => (d.mood ?? 0) < -0.66);
  const other = rated.filter((d) => (d.mood ?? 0) >= -0.66);
  if (bad.length < MIN_SIDE || other.length < MIN_SIDE) return [];
  const count = (group: Day[]) => {
    const out = new Map<string, { factor: Factor; n: number }>();
    for (const d of group) {
      const prev = days.get(addDays(d.date, -1));
      if (!prev) continue;
      for (const factor of factorsOf(prev, names)) {
        const c = out.get(factor.key) ?? { factor, n: 0 };
        c.n += 1;
        out.set(factor.key, c);
      }
    }
    return out;
  };
  const b = count(bad);
  const o = count(other);
  const out: Precursor[] = [];
  for (const key of new Set([...b.keys(), ...o.keys()])) {
    const factor = (b.get(key) ?? o.get(key))?.factor;
    if (!factor) continue;
    const beforeBad = (b.get(key)?.n ?? 0) / bad.length;
    const beforeOther = (o.get(key)?.n ?? 0) / other.length;
    if (Math.abs(beforeBad - beforeOther) < 0.2) continue;
    out.push({ ...factor, beforeBad, beforeOther, badDays: bad.length, otherDays: other.length });
  }
  return out.sort(
    (x, y) => Math.abs(y.beforeBad - y.beforeOther) - Math.abs(x.beforeBad - x.beforeOther),
  );
}

export interface SayDo {
  id: string;
  name: string;
  /** 1 is the goal ranked first. */
  rank: number;
  minutes: number;
  share: number;
}

/** Each goal in play, in priority order, with its share of the time given to goals. */
export function sayVsDo(days: Map<string, Day>, goals: RawGoal[], since: string): SayDo[] {
  const ms = new Map<string, number>();
  for (const d of days.values()) {
    if (d.date < since) continue;
    for (const [id, x] of d.goals) ms.set(id, (ms.get(id) ?? 0) + x);
  }
  const roots = goals
    .filter((g) => !g.parentGoalId && (g.status === 'active' || g.status === 'paused'))
    .sort((a, b) => a.priority - b.priority);
  const total = roots.reduce((sum, g) => sum + (ms.get(g.id) ?? 0), 0);
  return roots.map((g, i) => ({
    id: g.id,
    name: g.name,
    rank: i + 1,
    minutes: Math.round((ms.get(g.id) ?? 0) / 60_000),
    share: total > 0 ? (ms.get(g.id) ?? 0) / total : 0,
  }));
}

export interface Follow {
  planned: number;
  done: number;
  byLoad: { label: string; days: number; planned: number; done: number }[];
}

interface Scheduled {
  date: string;
  done: boolean;
  task: { id: string; kind: string };
}

/** Of the tasks put on past days, how many were done on that day. */
export function intendedVsActual(
  scheduled: Scheduled[],
  tasks: { id: string; completedAt: string | null }[],
  today: string,
  timezone: string,
): Follow {
  const completed = new Map(
    tasks.flatMap((t) =>
      t.completedAt ? [[t.id, zonedParts(new Date(t.completedAt), timezone).date] as const] : [],
    ),
  );
  // One task counts once per day, however many blocks it was given.
  const byDay = new Map<string, Map<string, boolean>>();
  for (const s of scheduled) {
    if (s.date >= today) continue;
    const done = s.task.kind === 'recurring' ? s.done : completed.get(s.task.id) === s.date;
    const day = byDay.get(s.date) ?? new Map<string, boolean>();
    day.set(s.task.id, done);
    byDay.set(s.date, day);
  }
  const byLoad = [
    { label: '1–2 tasks', max: 2, days: 0, planned: 0, done: 0 },
    { label: '3–4 tasks', max: 4, days: 0, planned: 0, done: 0 },
    { label: '5 or more', max: Infinity, days: 0, planned: 0, done: 0 },
  ];
  let planned = 0;
  let done = 0;
  for (const day of byDay.values()) {
    const d = [...day.values()].filter(Boolean).length;
    planned += day.size;
    done += d;
    const bucket = byLoad.find((b) => day.size <= b.max);
    if (bucket) {
      bucket.days += 1;
      bucket.planned += day.size;
      bucket.done += d;
    }
  }
  return { planned, done, byLoad: byLoad.map(({ max: _max, ...b }) => b) };
}

export interface Avoided {
  id: string;
  name: string;
  days: number;
  minutes: number;
}

/** Open tasks that were put on three or more past days and got under half an hour. */
export function avoidedTasks(
  scheduled: Scheduled[],
  tasks: { id: string; name: string; kind: string; status: string }[],
  taskMinutes: Map<string, number>,
  today: string,
): Avoided[] {
  const days = new Map<string, Set<string>>();
  for (const s of scheduled) {
    if (s.date >= today) continue;
    days.set(s.task.id, (days.get(s.task.id) ?? new Set<string>()).add(s.date));
  }
  return tasks
    .filter((t) => t.kind === 'one_off' && t.status !== 'completed' && t.status !== 'cancelled')
    .map((t) => ({
      id: t.id,
      name: t.name,
      days: days.get(t.id)?.size ?? 0,
      minutes: Math.round(taskMinutes.get(t.id) ?? 0),
    }))
    .filter((t) => t.days >= 3 && t.minutes < 30)
    .sort((a, b) => b.days - a.days);
}

export function minutesPerTask(entries: RawEntry[], now: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries.flatMap((entry) => shares(entry))) {
    if (!e.task) continue;
    const minutes = ((e.end ? Date.parse(e.end) : now) - Date.parse(e.start)) / 60_000;
    out.set(e.task.id, (out.get(e.task.id) ?? 0) + minutes * e.weight);
  }
  return out;
}

export interface GoalFeel {
  id: string;
  name: string;
  average: number;
  days: number;
  overall: number;
}

/** How days with time on each top-level goal felt, next to how days feel overall. */
export function howGoalsFeel(days: Map<string, Day>, names: Names): GoalFeel[] {
  const rated = [...days.values()].flatMap((d) => (d.mood === null ? [] : [{ d, mood: d.mood }]));
  if (rated.length === 0) return [];
  const overall = average(rated.map((r) => r.mood));
  const out: GoalFeel[] = [];
  for (const [id, name] of names.goals) {
    const xs = rated.filter((r) => r.d.goals.has(id)).map((r) => r.mood);
    if (xs.length < MIN_SIDE) continue;
    out.push({ id, name, average: average(xs), days: xs.length, overall });
  }
  return out.sort((a, b) => b.average - a.average);
}

export interface Chapter {
  month: string;
  hours: number;
  socialHours: number;
  mood: number | null;
  moodDays: number;
  top: string | null;
  /** What changed sharply from the month before. */
  shifts: string[];
}

/** Month by month, newest first, for every month that has anything recorded. */
export function chapters(days: Map<string, Day>, names: Names): Chapter[] {
  const months = new Map<string, Day[]>();
  for (const d of days.values()) {
    const m = d.date.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), d]);
  }
  const sorted = [...months.keys()].sort();
  let previous: Chapter | null = null;
  const out: Chapter[] = [];
  for (const month of sorted) {
    const list = months.get(month) ?? [];
    const moods = list.flatMap((d) => (d.mood === null ? [] : [d.mood]));
    const categories = new Map<string, number>();
    for (const d of list) {
      for (const [id, ms] of d.categories) categories.set(id, (categories.get(id) ?? 0) + ms);
    }
    const top = [...categories].sort((a, b) => b[1] - a[1])[0];
    const chapter: Chapter = {
      month,
      hours: Math.round(list.reduce((s, d) => s + d.ms, 0) / 3_600_000),
      socialHours: Math.round(list.reduce((s, d) => s + d.socialMs, 0) / 3_600_000),
      mood: moods.length > 0 ? average(moods) : null,
      moodDays: moods.length,
      top: top ? (names.categories.get(top[0]) ?? null) : null,
      shifts: [],
    };
    if (previous) {
      const change = (now: number, before: number, what: string) => {
        if (before < 5 && now < 5) return;
        if (now >= before * 1.5) chapter.shifts.push(`${what} up from ${String(before)}h`);
        else if (now <= before / 1.5) chapter.shifts.push(`${what} down from ${String(before)}h`);
      };
      change(chapter.hours, previous.hours, 'Tracked time');
      change(chapter.socialHours, previous.socialHours, 'Time with people');
      if (
        chapter.mood !== null &&
        previous.mood !== null &&
        chapter.moodDays >= MIN_SIDE &&
        previous.moodDays >= MIN_SIDE &&
        Math.abs(chapter.mood - previous.mood) >= 0.75
      ) {
        chapter.shifts.push(
          chapter.mood > previous.mood ? 'Felt clearly better' : 'Felt clearly worse',
        );
      }
    }
    out.push(chapter);
    previous = chapter;
  }
  return out.reverse();
}

/** '+1.2', '−0.4', '0.0' */
export function signed(x: number): string {
  const text = Math.abs(x).toFixed(1);
  if (text === '0.0') return text;
  return x > 0 ? `+${text}` : `−${text}`;
}
