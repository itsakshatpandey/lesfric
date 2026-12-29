import {
  addDays,
  daysBetween,
  startOfDayInZone,
  toDateStringInZone,
  type DateString,
} from '../../../../shared/time/dates.js';

type Ref = { id: string; name: string };

export interface CategoryColumn {
  id: string | null;
  name: string;
  color: 'slate' | 'blue' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'violet' | null;
}

export interface ConnectStats {
  people: (Ref & { minutes: number; previousMinutes: number; interactions: number })[];
  mood: {
    baseline: number | null;
    minSamples: number;
    people: (Ref & { average: number; samples: number })[];
  };
  drifting: (Ref & { usualGapDays: number; daysSince: number })[];
  onYourMind: (Ref & { thoughts: number; feelings: number; minutes: number })[];
  together: {
    trackedMinutes: number;
    togetherMinutes: number;
    moodWithPeople: { average: number | null; days: number };
    moodAlone: { average: number | null; days: number };
  };
  whoForWhat: { categories: CategoryColumn[]; people: (Ref & { minutes: number[] })[] };
}

/** A stretch of time, or a whole day, spent with some people. */
export interface Meeting {
  personIds: string[];
  /** The local date it counts towards. */
  day: DateString;
  /** `null` for an all-day interaction, which has no length. */
  span: { start: Date; end: Date } | null;
  categoryId: string | null;
}

export interface StatsInput {
  /** The last day of the period: today, unless an earlier period is being looked at. */
  today: DateString;
  firstDay: DateString;
  /** The days to compare the time with. `null` for all time. */
  previous: { from: DateString; to: DateString } | null;
  timezone: string;
  now: Date;
  people: { id: string; name: string }[];
  /** Every interaction ever, standalone and tracked. */
  meetings: Meeting[];
  /** Every tracked entry in the range, with or without people. */
  tracked: { start: Date; end: Date }[];
  /** The stretches of tracked time that were spent with someone. */
  together: { start: Date; end: Date }[];
  feelings: { at: Date; tone: number; personIds: string[] }[];
  thoughts: { at: Date; personIds: string[] }[];
  categories: CategoryColumn[];
}

const MIN_MOOD_SAMPLES = 3;
/** Fewer days together than this says nothing about how often you usually meet. */
const MIN_DAYS_FOR_GAP = 3;

const average = (values: number[]) =>
  values.length === 0
    ? null
    : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;

const minutes = (ms: number) => Math.round(ms / 60_000);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function clippedMs(span: { start: Date; end: Date }, from: Date, to: Date): number {
  return Math.max(
    0,
    Math.min(span.end.getTime(), to.getTime()) - Math.max(span.start.getTime(), from.getTime()),
  );
}

/** The time covered by at least one of the spans, inside [from, to). */
function unionMs(spans: { start: Date; end: Date }[], from: Date, to: Date): number {
  let total = 0;
  let reached = from.getTime();
  for (const span of [...spans].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const start = Math.max(span.start.getTime(), reached);
    const end = Math.min(span.end.getTime(), to.getTime());
    if (end > start) {
      total += end - start;
      reached = end;
    }
  }
  return total;
}

export function computeStats(input: StatsInput): ConnectStats {
  const { today, firstDay, previous, timezone } = input;
  const from = startOfDayInZone(firstDay, timezone);
  const end = startOfDayInZone(addDays(today, 1), timezone);
  const to = input.now < end ? input.now : end;
  const previousFrom = previous ? startOfDayInZone(previous.from, timezone) : from;
  const previousTo = previous ? startOfDayInZone(addDays(previous.to, 1), timezone) : from;
  const inRange = (day: DateString) => day >= firstDay && day <= today;

  const feelings = input.feelings.filter((f) => f.at >= from && f.at < to);
  const thoughts = input.thoughts.filter((t) => t.at >= from && t.at < to);

  const people: ConnectStats['people'] = [];
  const mood: ConnectStats['mood']['people'] = [];
  const drifting: ConnectStats['drifting'] = [];
  const onYourMind: ConnectStats['onYourMind'] = [];
  const perCategory: { id: string; name: string; minutes: number[] }[] = [];

  for (const { id, name } of input.people) {
    const theirs = input.meetings.filter((m) => m.personIds.includes(id));
    let ms = 0;
    let previousMs = 0;
    let interactions = 0;
    const byCategory = input.categories.map(() => 0);
    for (const meeting of theirs) {
      if (inRange(meeting.day)) interactions++;
      if (!meeting.span) continue;
      const here = clippedMs(meeting.span, from, to);
      ms += here;
      previousMs += clippedMs(meeting.span, previousFrom, previousTo);
      const index = input.categories.findIndex((c) => c.id === meeting.categoryId);
      if (index >= 0) byCategory[index] = (byCategory[index] ?? 0) + here;
    }
    if (interactions > 0 || ms > 0 || previousMs > 0) {
      people.push({
        id,
        name,
        minutes: minutes(ms),
        previousMinutes: minutes(previousMs),
        interactions,
      });
    }
    if (byCategory.some((v) => v > 0)) {
      perCategory.push({ id, name, minutes: byCategory.map(minutes) });
    }

    const tones = feelings.filter((f) => f.personIds.includes(id)).map((f) => f.tone);
    const avg = average(tones);
    if (avg !== null && tones.length >= MIN_MOOD_SAMPLES) {
      mood.push({ id, name, average: avg, samples: tones.length });
    }

    // How often you usually see them is judged on the last year.
    const seen = [...new Set(theirs.map((m) => m.day))]
      .filter((day) => day <= today && day > addDays(today, -365))
      .sort();
    const last = seen.at(-1);
    if (last && seen.length >= MIN_DAYS_FOR_GAP) {
      const usual = median(seen.slice(1).map((day, i) => daysBetween(seen[i] ?? day, day)));
      const since = daysBetween(last, today);
      if (since >= 7 && since > usual * 2) {
        drifting.push({ id, name, usualGapDays: Math.round(usual), daysSince: since });
      }
    }

    const thoughtCount = thoughts.filter((t) => t.personIds.includes(id)).length;
    if (thoughtCount + tones.length >= 2 && interactions <= 1) {
      onYourMind.push({
        id,
        name,
        thoughts: thoughtCount,
        feelings: tones.length,
        minutes: minutes(ms),
      });
    }
  }

  const meetingDays = new Set(input.meetings.map((m) => m.day));
  const withPeople: number[] = [];
  const alone: number[] = [];
  const withDays = new Set<string>();
  const aloneDays = new Set<string>();
  for (const feeling of feelings) {
    const day = toDateStringInZone(feeling.at, timezone);
    const together = meetingDays.has(day);
    (together ? withPeople : alone).push(feeling.tone);
    (together ? withDays : aloneDays).add(day);
  }

  return {
    people: people.sort((a, b) => b.minutes - a.minutes || b.interactions - a.interactions),
    mood: {
      baseline: average(feelings.map((f) => f.tone)),
      minSamples: MIN_MOOD_SAMPLES,
      people: mood.sort((a, b) => b.average - a.average),
    },
    drifting: drifting.sort((a, b) => b.daysSince / b.usualGapDays - a.daysSince / a.usualGapDays),
    onYourMind: onYourMind.sort((a, b) => b.thoughts + b.feelings - (a.thoughts + a.feelings)),
    together: {
      trackedMinutes: minutes(unionMs(input.tracked, from, to)),
      togetherMinutes: minutes(unionMs(input.together, from, to)),
      moodWithPeople: { average: average(withPeople), days: withDays.size },
      moodAlone: { average: average(alone), days: aloneDays.size },
    },
    whoForWhat: {
      categories: input.categories,
      people: perCategory,
    },
  };
}
