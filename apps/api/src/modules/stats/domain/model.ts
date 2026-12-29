/**
 * The data arranged by local day, and how mood changes over it.
 *
 * A change is how a feeling differs from how the week before had been. A single earlier
 * feeling is too noisy to compare with: mood carries over little from one day to the next.
 */
import { addDays } from '../../../shared/time/dates.js';
import type { StatsData } from './data.js';
import { mean } from './format.js';

export type Feeling = StatsData['feelings'][number];

export interface Meeting {
  id: string;
  personIds: string[];
  date: string;
  /** Null for a brief one, logged as all day: it has no length and no time of day. */
  span: { start: number; end: number } | null;
  medium: string | null;
  initiatedBy: string[];
}

export interface Day {
  date: string;
  mood: number | null;
  /** The day's mood against the week before. */
  change: number | null;
  ms: number;
  socialMs: number;
  thoughts: number;
  events: number;
  categories: Map<string, number>;
  /** Time on each goal, counting towards every goal above it too. */
  goals: Map<string, number>;
  meetings: Meeting[];
  people: Set<string>;
}

export interface Change {
  /** Against the average of the week before. */
  change: number;
  /** The feeling it is measured on. */
  after: number;
  name: string | null;
  /** The feeling was logged about this person or the meeting, not only on the same day. */
  tagged: boolean;
}

/** How many days back make up what a day is compared with. */
const BASELINE_DAYS = 7;

/**
 * Feelings before this date are left out unless asked for: they came from how things were logged
 * before this app, which wasn't made for comparing moods, and they skew the results.
 */
const FEELINGS_SINCE = '2026-12-10';

export function dayFormat(timezone: string): (at: Date) => string {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return (at) => format.format(at);
}

const tones = (list: readonly Feeling[]) => list.map((f) => f.tone);

export function buildModel(
  data: StatsData,
  timezone: string,
  now: Date,
  since: string | null,
  /** Fewer days than this says more about those days than about a habit. */
  enough: number,
  /** Days until a day counts half as much towards a person, or 0 for never. */
  fade: number,
  /** Whether feelings from before FEELINGS_SINCE are used too. */
  past: boolean,
) {
  const dateOf = dayFormat(timezone);
  const today = dateOf(now);
  const within = (date: string) => date <= today && (since === null || date >= since);

  const days = new Map<string, Day>();
  const day = (date: string): Day => {
    let d = days.get(date);
    if (!d) {
      d = {
        date,
        mood: null,
        change: null,
        ms: 0,
        socialMs: 0,
        thoughts: 0,
        events: 0,
        categories: new Map(),
        goals: new Map(),
        meetings: [],
        people: new Set(),
      };
      days.set(date, d);
    }
    return d;
  };

  // Every feeling is kept for comparing with, even those from before the range.
  const felt = new Map<string, Feeling[]>();
  for (const f of [...data.feelings].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const date = dateOf(f.at);
    if (!past && date < FEELINGS_SINCE) continue;
    const list = felt.get(date);
    if (list) list.push(f);
    else felt.set(date, [f]);
  }
  const moodOf = (date: string) => mean(tones(felt.get(date) ?? []));

  /** The average of the days with feelings in the week before, or null with none. */
  const baseline = (date: string) =>
    mean(
      Array.from({ length: BASELINE_DAYS }, (_, i) => moodOf(addDays(date, -i - 1))).flatMap(
        (m) => m ?? [],
      ),
    );

  // Meetings: time entries with people, and interactions of their own.
  const meetings: Meeting[] = [];
  for (const e of data.entries) {
    if (e.personIds.length === 0) continue;
    meetings.push({
      id: e.id,
      personIds: e.personIds,
      date: dateOf(e.start),
      span: { start: e.start.getTime(), end: (e.end ?? now).getTime() },
      medium: e.medium,
      initiatedBy: e.initiatedBy,
    });
  }
  for (const i of data.interactions) {
    const date = i.start ? dateOf(i.start) : i.date;
    if (!date) continue;
    meetings.push({
      id: i.id,
      personIds: i.personIds,
      date,
      span: i.start && i.end ? { start: i.start.getTime(), end: i.end.getTime() } : null,
      medium: i.medium,
      initiatedBy: i.initiatedBy,
    });
  }
  for (const m of meetings) {
    if (!within(m.date)) continue;
    const d = day(m.date);
    d.meetings.push(m);
    for (const p of m.personIds) d.people.add(p);
  }

  const tasks = new Map(data.tasks.map((t) => [t.id, t]));
  const parents = new Map(data.goals.map((g) => [g.id, g.parentGoalId]));
  /** A goal and every goal above it. */
  const lineage = (id: string) => {
    const out: string[] = [];
    for (let at: string | null | undefined = id; at && !out.includes(at); at = parents.get(at)) {
      out.push(at);
    }
    return out;
  };
  /**
   * The goal that time in a category belongs to when no task says so: the one that every goal
   * using the category sits under, if there is one.
   */
  const ownerOf = new Map<string, string>();
  const users = new Map<string, string[]>();
  for (const g of data.goals) {
    if (g.categoryId) users.set(g.categoryId, [...(users.get(g.categoryId) ?? []), g.id]);
  }
  for (const [category, [first, ...rest]] of users) {
    const others = rest.map(lineage);
    const owner = lineage(first as string).find((id) => others.every((l) => l.includes(id)));
    if (owner) ownerOf.set(category, owner);
  }
  const bump = (map: Map<string, number>, key: string, ms: number) => {
    map.set(key, (map.get(key) ?? 0) + ms);
  };
  /** The time of each entry, split between its tasks. */
  const parts: {
    date: string;
    ms: number;
    categoryId: string | null;
    taskId: string | null;
    goalId: string | null;
    focus: number | null;
  }[] = [];
  for (const e of data.entries) {
    const date = dateOf(e.start);
    if (!within(date)) continue;
    const ms = Math.max(0, (e.end ?? now).getTime() - e.start.getTime());
    const d = day(date);
    d.ms += ms;
    if (e.personIds.length > 0) d.socialMs += ms;
    const shares = e.taskIds.length
      ? e.taskIds.map((id, i) => ({
          task: tasks.get(id),
          weight: e.taskWeights[i] ?? 1 / e.taskIds.length,
        }))
      : [{ task: undefined, weight: 1 }];
    for (const { task, weight } of shares) {
      const part = {
        date,
        ms: ms * weight,
        categoryId: task?.categoryId ?? e.categoryId,
        taskId: task?.id ?? null,
        goalId: task ? task.goalId : (ownerOf.get(e.categoryId ?? '') ?? null),
        focus: e.focus,
      };
      parts.push(part);
      if (part.categoryId) bump(d.categories, part.categoryId, part.ms);
      if (part.goalId) for (const g of lineage(part.goalId)) bump(d.goals, g, part.ms);
    }
  }
  for (const t of data.thoughts) {
    const date = dateOf(t.at);
    if (within(date)) day(date).thoughts += 1;
  }
  for (const e of data.events) {
    const date = dateOf(e.at);
    if (within(date)) day(date).events += 1;
  }
  for (const [date, list] of felt) {
    if (!within(date)) continue;
    const d = day(date);
    d.mood = mean(tones(list));
    const before = baseline(date);
    d.change = before === null ? null : (d.mood as number) - before;
  }

  /**
   * How things went after seeing someone on a day, against the week before. A feeling logged
   * about them or about the meeting is used first, then the closest one after it, then the
   * day's.
   */
  function around(date: string, personId: string, theirs: Meeting[]): Change | null {
    const list = felt.get(date);
    const before = baseline(date);
    if (!list || before === null) return null;
    const ids = new Set(theirs.map((m) => m.id));
    const tagged = list.filter(
      (f) => f.personIds.includes(personId) || f.interactionIds.some((i) => ids.has(i)),
    );
    const spans = theirs.flatMap((m) => m.span ?? []);
    const end = Math.max(...spans.map((s) => s.end));
    // A feeling without a time only says where in the day it belongs.
    const next = spans.length
      ? list.find((f) => (f.untimed ? f.moment === 'end' : f.at.getTime() >= end))
      : list.filter((f) => f.moment !== 'start').at(-1);
    const used = tagged.length ? tagged : next ? [next] : list;
    const after = mean(tones(used)) as number;
    return {
      change: after - before,
      after,
      name: used.at(-1)?.name ?? null,
      tagged: tagged.length > 0,
    };
  }

  return {
    data,
    timezone,
    today,
    since,
    enough,
    fade,
    past,
    now,
    dateOf,
    days,
    all: [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    meetings: meetings.filter((m) => within(m.date)),
    parts,
    felt,
    around,
    baseline,
    lineage,
  };
}

export type Model = ReturnType<typeof buildModel>;
