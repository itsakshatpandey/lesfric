/**
 * How one part of a day leads to the next: late nights, what comes before social media, how long
 * work and focus last, what breaks focus, and what that costs.
 */
import { addDays, daysBetween } from '../../../shared/time/dates.js';
import type { DistractionDay } from './data.js';
import {
  count,
  hours,
  mean,
  median,
  panel,
  percent,
  row,
  signed,
  sum,
  type StatPanel,
  type StatRow,
} from './format.js';
import type { Model } from './model.js';

const HOUR = 3_600_000;
const MINUTE = 60_000;
/** The hour a day turns into the next one: what runs past midnight belongs to the day before. */
const DAY_STARTS = 4;
/** Up past this hour counts as a late night. */
const LATE = 26;
/** Days with less tracked than this say little about how the day went. */
const FULL_DAY = 4 * HOUR;
/** A long stretch of work. */
const LONG = 90 * MINUTE;
/** Two entries further apart than this don't lead into each other. */
const NEXT_WITHIN = 20 * MINUTE;
/** Work this close to the last of it carries straight on. */
const JOINED_WITHIN = 5 * MINUTE;
/** This long without a distraction and you are back at work. */
const SETTLED = 10 * MINUTE;
/** A look at something shorter than this doesn't break a stretch of work. */
const GLANCE = 30_000;

interface Entry {
  start: number;
  end: number;
  categoryId: string | null;
  taskId: string | null;
  /** The day it belongs to, and its hours counted from that day's midnight. */
  day: string;
  from: number;
  to: number;
  focus: number | null;
}

/** The finished entries of the range, oldest first, and what counts as work among them. */
export function timeline(model: Model) {
  const { categories, tasks } = model.data;
  const named = (test: RegExp) =>
    new Set(categories.filter((c) => test.test(c.name)).map((c) => c.id));
  const social = named(/^social media$/i);
  const sleep = named(/^sleep/i);
  // The user's own list of what is work. Having a goal under a category doesn't make it one.
  const work = named(/^(upskilling|work|job search|ai driven development)$/i);
  const task = new Map(tasks.map((t) => [t.id, t]));
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: model.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const entries: Entry[] = [];
  for (const e of model.data.entries) {
    if (!e.end || e.end <= e.start) continue;
    const date = model.dateOf(e.start);
    if (date > model.today || (model.since !== null && date < model.since)) continue;
    const [h = 0, m = 0] = clock.format(e.start).split(':').map(Number);
    const hour = h + m / 60;
    const early = hour < DAY_STARTS;
    const from = early ? hour + 24 : hour;
    entries.push({
      start: e.start.getTime(),
      end: e.end.getTime(),
      categoryId: task.get(e.taskIds[0] ?? '')?.categoryId ?? e.categoryId,
      taskId: e.taskIds[0] ?? null,
      day: early ? addDays(date, -1) : date,
      from,
      to: from + (e.end.getTime() - e.start.getTime()) / HOUR,
      focus: e.focus,
    });
  }
  entries.sort((a, b) => a.start - b.start);
  const days = new Map<string, Entry[]>();
  for (const e of entries) {
    const list = days.get(e.day);
    if (list) list.push(e);
    else days.set(e.day, [e]);
  }
  const isWork = (e: Entry) => e.categoryId !== null && work.has(e.categoryId);
  const isSocial = (e: Entry) => e.categoryId !== null && social.has(e.categoryId);
  /** Whether the night before a day ran late. Null when nothing is known of it. */
  const lateBefore = (day: string): boolean | null => {
    const awake = (days.get(addDays(day, -1)) ?? []).filter(
      (e) => !(e.categoryId !== null && sleep.has(e.categoryId)),
    );
    if (awake.length === 0) return null;
    const end = Math.max(...awake.map((e) => e.to));
    return end >= LATE && end < DAY_STARTS + 24 + 2;
  };
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const nameOf = (id: string | null) => (id === null ? 'No category' : (names.get(id) ?? 'Other'));
  return { entries, days, isWork, isSocial, lateBefore, nameOf };
}

type Timeline = ReturnType<typeof timeline>;

const clockTime = (hour: number) => {
  const minutes = Math.round((hour % 24) * 60);
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

function lateNights(model: Model, t: Timeline): StatRow[] {
  const kinds = [
    { id: 'late', label: 'After a late night', late: true },
    { id: 'other', label: 'After other nights', late: false },
  ];
  return kinds.flatMap(({ id, label, late }) => {
    const days = [...t.days].filter(
      ([day, list]) =>
        t.lateBefore(day) === late && sum(list.map((e) => e.end - e.start)) >= FULL_DAY,
    );
    if (days.length === 0) return [];
    const worked = days.map(([, list]) => sum(list.filter(t.isWork).map((e) => e.end - e.start)));
    const starts = days.flatMap(([, list]) => list.find(t.isWork)?.from ?? []);
    return [
      row(id, label, `${hours(mean(worked) ?? 0)} of work`, {
        note: [
          starts.length > 0 && `starting around ${clockTime(median(starts))}`,
          count(days.length, 'day'),
        ]
          .filter(Boolean)
          .join(' · '),
        thin: days.length < model.enough,
      }),
    ];
  });
}

function beforeSocial(model: Model, t: Timeline): StatRow[] {
  const led = new Map<string | null, { n: number; hits: number }>();
  const total = { n: 0, hits: 0 };
  t.entries.forEach((e, i) => {
    const next = t.entries[i + 1];
    if (!next || t.isSocial(e) || next.categoryId === e.categoryId) return;
    const gap = next.start - e.end;
    if (gap < 0 || gap > NEXT_WITHIN) return;
    const at = led.get(e.categoryId) ?? { n: 0, hits: 0 };
    const hit = Number(t.isSocial(next));
    led.set(e.categoryId, { n: at.n + 1, hits: at.hits + hit });
    total.n += 1;
    total.hits += hit;
  });
  if (total.hits === 0) return [];
  const share = (x: { n: number; hits: number }) => x.hits / x.n;
  const line = (id: string, label: string, x: { n: number; hits: number }) =>
    row(id, label, percent(share(x)), {
      note: `${String(x.hits)} of ${count(x.n, 'time')}`,
      thin: x.n < model.enough,
    });

  // How long until work again, on the same day.
  const backs = t.entries.flatMap((e, i) => {
    if (!t.isSocial(e)) return [];
    const work = t.entries.slice(i + 1).find((x) => x.day !== e.day || t.isWork(x));
    return work?.day === e.day ? [Math.max(0, work.start - e.end)] : [];
  });
  return [
    line('any', 'After anything', total),
    ...[...led]
      .filter(([, x]) => x.hits > 0 && x.n >= 3)
      .sort(
        (a, b) =>
          Number(a[1].n < model.enough) - Number(b[1].n < model.enough) ||
          share(b[1]) - share(a[1]),
      )
      .slice(0, 6)
      .map(([id, x]) => line(id ?? 'none', `After ${t.nameOf(id)}`, x)),
    ...(backs.length
      ? [
          row('back', 'Typical time until you work again', hours(median(backs)), {
            note: `${count(backs.length, 'time')} you did the same day`,
            thin: backs.length < model.enough,
          }),
        ]
      : []),
  ];
}

const parts = [
  { id: 'early', label: 'Before 9', from: DAY_STARTS, to: 9 },
  { id: 'morning', label: '9 to 12', from: 9, to: 12 },
  { id: 'afternoon', label: '12 to 17', from: 12, to: 17 },
  { id: 'evening', label: '17 to 21', from: 17, to: 21 },
  { id: 'night', label: 'After 21', from: 21, to: DAY_STARTS + 24 },
];

/** Work entries, with those that carry straight on joined into one stretch. */
function stretches(t: Timeline): Entry[] {
  const out: Entry[] = [];
  for (const e of t.entries) {
    if (!t.isWork(e)) continue;
    const last = out.at(-1);
    if (last?.categoryId === e.categoryId && e.start - last.end <= JOINED_WITHIN) {
      last.end = Math.max(last.end, e.end);
    } else out.push({ ...e });
  }
  return out;
}

function longWork(model: Model, t: Timeline): StatRow[] {
  const all = stretches(t);
  return parts.flatMap(({ id, label, from, to }) => {
    const list = all.filter((e) => e.from >= from && e.from < to);
    if (list.length === 0) return [];
    const long = list.filter((e) => e.end - e.start >= LONG).length;
    return [
      row(id, `Started ${label.toLowerCase()}`, percent(long / list.length), {
        note: `${count(list.length, 'stretch', 'stretches')} · typically ${hours(median(list.map((e) => e.end - e.start)))}`,
        score: long / list.length,
        thin: list.length < model.enough,
      }),
    ];
  });
}

/** Fewer week-to-week moves than this and any two things look linked. */
const MIN_MOVES = 8;

function squeezed(model: Model, t: Timeline): StatRow[] {
  const weeks = new Map<string, { days: Set<string>; ms: Map<string, number> }>();
  for (const e of t.entries) {
    if (e.categoryId === null) continue;
    const monday = addDays(e.day, -((new Date(`${e.day}T00:00:00Z`).getUTCDay() + 6) % 7));
    const week = weeks.get(monday) ?? { days: new Set<string>(), ms: new Map<string, number>() };
    week.days.add(e.day);
    week.ms.set(e.categoryId, (week.ms.get(e.categoryId) ?? 0) + e.end - e.start);
    weeks.set(monday, week);
  }
  const full = [...weeks]
    .filter(([, w]) => w.days.size >= 5)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const steps = full.flatMap(([monday, w], i) => {
    const before = full[i - 1];
    return before && daysBetween(before[0], monday) === 7 ? [{ before: before[1], now: w }] : [];
  });
  if (steps.length < MIN_MOVES) return [];
  const totals = new Map<string, number>();
  for (const [, w] of full) for (const [id, ms] of w.ms) totals.set(id, (totals.get(id) ?? 0) + ms);
  const ids = [...totals]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id]) => id);
  const perDay = (w: { days: Set<string>; ms: Map<string, number> }, id: string) =>
    (w.ms.get(id) ?? 0) / w.days.size;
  const moves = new Map(
    ids.map((id) => [id, steps.map((s) => perDay(s.now, id) - perDay(s.before, id))]),
  );
  return ids
    .flatMap((a, i) =>
      ids.slice(i + 1).map((b) => {
        const x = moves.get(a) ?? [];
        const y = moves.get(b) ?? [];
        const against = x.filter((v, k) => v * (y[k] ?? 0) < 0).length;
        return { a, b, r: correlation(x, y), against };
      }),
    )
    .filter((p) => p.r <= -0.3)
    .sort((p, q) => p.r - q.r)
    .slice(0, 5)
    .map((p) =>
      row(
        `${p.a}:${p.b}`,
        `${t.nameOf(p.a)} against ${t.nameOf(p.b)}`,
        percent(p.against / steps.length),
        {
          note: `of ${count(steps.length, 'week')} one went up as the other went down · ${p.r <= -0.5 ? 'strong' : 'moderate'} link`,
          thin: steps.length < model.enough,
        },
      ),
    );
}

function correlation(x: readonly number[], y: readonly number[]): number {
  const mx = mean(x) ?? 0;
  const my = mean(y) ?? 0;
  const xy = sum(x.map((v, i) => (v - mx) * ((y[i] ?? 0) - my)));
  const size = Math.sqrt(sum(x.map((v) => (v - mx) ** 2)) * sum(y.map((v) => (v - my) ** 2)));
  return size > 0 ? xy / size : 0;
}

export function flowPanels(model: Model): StatPanel[] {
  const t = timeline(model);
  return [
    panel(
      'late',
      'What a late night costs',
      'The day after being up past 2am, against other days.',
      lateNights(model, t),
    ),
    panel(
      'before-social',
      'What leads you to social media',
      'How often it was the next thing you did, by what came before.',
      beforeSocial(model, t),
      'Shows up once social media follows something you tracked.',
    ),
    panel(
      'long',
      'When long work happens',
      'How many stretches of work lasted 90 minutes or more, by when they began.',
      longWork(model, t),
      'Track time under Upskilling, Work, Job search or AI Driven Development.',
    ),
    panel(
      'squeezed',
      'What gets squeezed',
      'Pairs where more of one tends to mean less of the other, week to week.',
      squeezed(model, t),
      'Nothing clear yet. This needs about two months of well tracked weeks.',
    ),
  ];
}

/**
 * How long until half the stretches had been broken. Those never broken still count for as long
 * as they lasted, so that short clean ones don't make it look worse. Null if fewer than half were.
 */
export function halfBroken(list: readonly { ms: number; broken: boolean }[]): number | null {
  let left = 1;
  for (const { ms } of list.filter((x) => x.broken).sort((a, b) => a.ms - b.ms)) {
    left *= 1 - 1 / list.filter((x) => x.ms >= ms).length;
    if (left <= 0.5) return ms;
  }
  return null;
}

interface Span {
  start: number;
  end: number;
}

/** From opening a distraction to being back at work. */
interface Episode {
  /** What was opened first, which all of it is put down to. */
  label: string;
  start: number;
  /** The whole of it, and how much of that was spent in distractions. */
  cost: number;
  inside: number;
  /** How long the first visit was. */
  first: number;
  /** Whether work went on for long enough afterwards, before it ended. */
  back: boolean;
}

/** The distractions in a stretch of work, oldest first, with those close together as one. */
export function episodes(
  work: Span,
  visits: readonly (Span & { label: string })[],
  settled = SETTLED,
): Episode[] {
  const out: (Episode & { until: number })[] = [];
  for (const v of visits) {
    const end = Math.min(v.end, work.end);
    const last = out.at(-1);
    if (last && v.start - last.until < settled) {
      // Two devices can be on distractions at once: that time is only counted once.
      last.inside += Math.max(0, end - Math.max(v.start, last.until));
      last.until = Math.max(last.until, end);
    } else {
      const ms = end - v.start;
      out.push({
        label: v.label,
        start: v.start,
        cost: 0,
        inside: ms,
        first: ms,
        back: false,
        until: end,
      });
    }
  }
  return out.map(({ until, ...e }) => {
    const back = work.end - until >= settled;
    return { ...e, back, cost: (back ? until : work.end) - e.start };
  });
}

const visitLengths = [
  { id: 'under2', label: 'Under 2 minutes', from: 0, to: 2 * MINUTE },
  { id: 'under5', label: '2 to 5 minutes', from: 2 * MINUTE, to: 5 * MINUTE },
  { id: 'under10', label: '5 to 10 minutes', from: 5 * MINUTE, to: 10 * MINUTE },
  { id: 'over10', label: 'Over 10 minutes', from: 10 * MINUTE, to: Infinity },
];

function costPanels(
  model: Model,
  t: Timeline,
  visits: readonly (Span & { label: string })[],
): StatPanel[] {
  const during = (e: Span) => visits.filter((v) => v.start >= e.start && v.start < e.end);
  const stretches: (Span & { day: string })[] = [];
  for (const e of t.entries) {
    // A visit shows it was being watched, even if its focus was never worked out.
    if (!t.isWork(e) || (e.focus === null && during(e).length === 0)) continue;
    const last = stretches.at(-1);
    if (last && e.start - last.end <= JOINED_WITHIN) last.end = Math.max(last.end, e.end);
    else stretches.push({ start: e.start, end: e.end, day: e.day });
  }
  const measured = stretches.map((s) => ({ ...s, episodes: episodes(s, during(s)) }));
  const all = measured.flatMap((s) => s.episodes);

  const total = (id: string, label: string, list: typeof measured): StatRow[] => {
    const found = list.flatMap((s) => s.episodes);
    if (list.length === 0) return [];
    const cost = sum(found.map((e) => e.cost));
    const inside = sum(found.map((e) => e.inside));
    return [
      row(id, label, hours(cost), {
        note: `of ${hours(sum(list.map((s) => s.end - s.start)))} of work · ${hours(inside)} in the apps, ${hours(cost - inside)} broken up · ${count(found.length, 'time')}`,
        thin: new Set(list.map((s) => s.day)).size < model.enough,
      }),
    ];
  };
  const byApp = new Map<string, Episode[]>();
  for (const e of all) byApp.set(e.label, [...(byApp.get(e.label) ?? []), e]);
  const costOf = (list: readonly Episode[]) => sum(list.map((e) => e.cost));
  const week = addDays(model.today, -6);

  return [
    panel(
      'cost',
      'What a distraction really costs',
      'From opening it until 10 minutes in a row without one, or until work ended. Everything in between is put down to the app you opened first.',
      all.length
        ? [
            ...total('all', 'All measured work', measured),
            ...total(
              'week',
              'The last 7 days',
              measured.filter((s) => s.day >= week),
            ),
            ...[...byApp]
              .sort((a, b) => costOf(b[1]) - costOf(a[1]))
              .slice(0, 8)
              .map(([label, list]) =>
                row(`app:${label}`, label, `${hours(median(list.map((e) => e.cost)))} each time`, {
                  note: `typically ${hours(median(list.map((e) => e.inside)))} in the apps · ${count(list.length, 'time')}, ${hours(costOf(list))} in all`,
                  thin: list.length < model.enough,
                }),
              ),
          ]
        : [],
      'No distractions during measured work yet.',
    ),
    panel(
      'return',
      'The point of no return',
      'How often you got back to work before it ended, by how long you first stayed.',
      visitLengths.flatMap(({ id, label, from, to }) => {
        const list = all.filter((e) => e.first >= from && e.first < to);
        const back = list.filter((e) => e.back);
        if (list.length === 0) return [];
        return [
          row(id, label, percent(back.length / list.length), {
            note: [
              `back ${String(back.length)} of ${count(list.length, 'time')}`,
              back.length > 0 && `typically after ${hours(median(back.map((e) => e.cost)))}`,
            ]
              .filter(Boolean)
              .join(' · '),
            score: back.length / list.length,
            thin: list.length < model.enough,
          }),
        ];
      }),
      'No distractions during measured work yet.',
    ),
  ];
}

export function focusPanels(model: Model, log: readonly DistractionDay[]): StatPanel[] {
  const t = timeline(model);
  const visits = log
    .flatMap((d) => d.visits)
    .map((v) => ({ start: v.start.getTime(), end: v.end.getTime(), label: v.label }))
    .filter((v) => v.end - v.start >= GLANCE)
    .sort((a, b) => a.start - b.start);
  // Without a measured focus, a stretch with no distractions may only be one nothing watched.
  const work = t.entries
    .filter((e) => t.isWork(e) && e.focus !== null && e.end - e.start >= 10 * MINUTE)
    .map((e) => ({ ...e, visits: visits.filter((v) => v.start >= e.start && v.start < e.end) }));
  const groups = new Map<string | null, typeof work>();
  for (const e of work) groups.set(e.categoryId, [...(groups.get(e.categoryId) ?? []), e]);

  const lasts = (id: string, label: string, list: typeof work) => {
    const spans = list.map((e) => {
      const first = e.visits[0];
      return { ms: (first?.start ?? e.end) - e.start, broken: first !== undefined };
    });
    const half = halfBroken(spans);
    const broken = spans.filter((x) => x.broken).length;
    return row(id, label, half === null ? 'mostly unbroken' : hours(half), {
      note: `${String(broken)} of ${count(list.length, 'entry', 'entries')} had a distraction`,
      thin: list.length < model.enough,
    });
  };

  const breakers = [...groups].flatMap(([id, list]) => {
    const by = new Map<string, number>();
    for (const v of list.flatMap((e) => e.visits)) by.set(v.label, (by.get(v.label) ?? 0) + 1);
    const [top, ...rest] = [...by].sort((a, b) => b[1] - a[1]);
    if (!top) return [];
    const all = sum([...by.values()]);
    return [
      {
        all,
        row: row(id ?? 'none', t.nameOf(id), top[0], {
          note: [
            `${String(top[1])} of ${count(all, 'distraction')}`,
            rest.length > 0 &&
              `then ${rest
                .slice(0, 2)
                .map(([label]) => label)
                .join(', ')}`,
          ]
            .filter(Boolean)
            .join(' · '),
          thin: all < model.enough,
        }),
      },
    ];
  });

  const focused = (id: string, label: string, list: typeof work): StatRow[] => {
    if (list.length === 0) return [];
    const ms = sum(list.map((e) => e.end - e.start));
    const share = sum(list.map((e) => ((e.end - e.start) * (e.focus ?? 0)) / 100)) / ms;
    const days = new Set(list.map((e) => e.day)).size;
    return [
      row(id, label, percent(share), {
        note: `${hours(ms)} over ${count(days, 'day')}`,
        score: share,
        thin: days < model.enough,
      }),
    ];
  };
  const withPeople = (e: (typeof work)[number]) => {
    const before = t.entries.filter((x) => x.end <= e.start && x.end > e.start - 2 * HOUR);
    return before.some((x) => /talking|hanging/i.test(t.nameOf(x.categoryId)));
  };

  return [
    ...costPanels(model, t, visits),
    panel(
      'lasts',
      'How long your focus lasts',
      'The time into a stretch of work by which half had met their first distraction.',
      work.length
        ? [
            lasts('all', 'All work', work),
            ...[...groups]
              .sort((a, b) => b[1].length - a[1].length)
              .map(([id, list]) => lasts(id ?? 'none', t.nameOf(id), list)),
          ]
        : [],
      'Needs work entries whose focus was measured.',
    ),
    panel(
      'breaks',
      'What breaks your focus',
      'The distraction that came up most in each kind of work.',
      breakers.sort((a, b) => b.all - a.all).map((b) => b.row),
      'No distractions during measured work yet.',
    ),
    panel(
      'focus-when',
      'What your focus goes with',
      'Focus while working, by the night before and what came first.',
      [
        ...focused(
          'late',
          'After a late night',
          work.filter((e) => t.lateBefore(e.day) === true),
        ),
        ...focused(
          'rested',
          'After other nights',
          work.filter((e) => t.lateBefore(e.day) === false),
        ),
        ...focused('people', 'Within 2 hours of hanging out', work.filter(withPeople)),
        ...parts.flatMap((p) =>
          focused(
            p.id,
            `Started ${p.label.toLowerCase()}`,
            work.filter((e) => e.from >= p.from && e.from < p.to),
          ),
        ),
      ],
      'Needs work entries whose focus was measured.',
    ),
  ];
}

/** What is written about each person, next to how the days with them went apart from that. */
export function writtenPanel(model: Model): StatPanel {
  const usual = mean(model.all.flatMap((d) => d.mood ?? [])) ?? 0;
  const rows = model.data.people.flatMap(({ id, name }) => {
    const about: number[] = [];
    const days: number[] = [];
    for (const d of model.all) {
      const felt = model.felt.get(d.date) ?? [];
      const meetings = new Set(d.meetings.filter((m) => m.personIds.includes(id)).map((m) => m.id));
      const theirs = felt.filter(
        (f) => f.personIds.includes(id) || f.interactionIds.some((i) => meetings.has(i)),
      );
      about.push(...theirs.map((f) => f.tone));
      if (!d.people.has(id)) continue;
      // Left out, so that what was written isn't compared with itself.
      const rest = mean(felt.filter((f) => !theirs.includes(f)).map((f) => f.tone));
      const before = model.baseline(d.date);
      if (rest !== null && before !== null) days.push(rest - before);
    }
    const written = mean(about);
    const lived = mean(days);
    return about.length >= 3 && written !== null && lived !== null
      ? [{ id, name, about, days, written, lived }]
      : [];
  });
  return panel(
    'written',
    'What you write, how days go',
    `How days with them went against the week before, leaving out what you wrote about them. Your feelings average ${signed(usual)}.`,
    rows
      .sort((a, b) => b.about.length - a.about.length)
      .slice(0, 10)
      .map((p) =>
        row(p.id, p.name, signed(p.lived), {
          note: `${count(p.about.length, 'feeling')} about them, averaging ${signed(p.written)} · ${count(p.days.length, 'day')} compared`,
          score: Math.max(-1, Math.min(1, p.lived / 3)),
          thin: Math.min(p.about.length, p.days.length) < model.enough,
          personId: p.id,
        }),
      ),
    'Log a few feelings about someone, and others on days you see them.',
  );
}
