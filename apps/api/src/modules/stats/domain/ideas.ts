/**
 * Looking across days and sessions: how a day starts, what a good one holds, what comes before and
 * after a low, what goals and people do for each other, and what goes into focused work.
 */
import { addDays } from '../../../shared/time/dates.js';
import type { DistractionDay } from './data.js';
import { timeline } from './flow.js';
import {
  count,
  dateName,
  hours,
  mean,
  median,
  monthName,
  panel,
  percent,
  row,
  signed,
  sum,
  type StatPanel,
  type StatRow,
} from './format.js';
import type { Day, Model } from './model.js';
import { lowSpells, moreCommon, since } from './moods.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Days with less tracked than this say little about how the day went. */
const FULL_DAY = 4 * HOUR;
/** Open for less than this, it was likely opened out of habit. */
const HABIT = 20_000;
/** What happened this close before a session may have carried into it. */
const BEFORE = 2 * HOUR;

type Timeline = ReturnType<typeof timeline>;
type Entry = Timeline['entries'][number];

const sleeps = (t: Timeline, e: Entry) => /^sleep/i.test(t.nameOf(e.categoryId));
const lasted = (list: readonly Entry[]) => sum(list.map((e) => e.end - e.start));
const moodNote = (days: readonly (Day | undefined)[]) => {
  const change = mean(days.flatMap((d) => d?.change ?? []));
  return change === null ? null : `mood ${signed(change)}`;
};
const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(' · ');
const clock = (hour: number) => {
  const minutes = Math.round((hour % 24) * 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
};

function dominoes(model: Model, t: Timeline): StatPanel {
  const groups = new Map<string | null, { day: string; list: Entry[] }[]>();
  for (const [day, list] of t.days) {
    if (lasted(list) < FULL_DAY) continue;
    const first = list.find((e) => !sleeps(t, e));
    if (!first) continue;
    const at = groups.get(first.categoryId) ?? [];
    groups.set(first.categoryId, [...at, { day, list }]);
  }
  return panel(
    'domino',
    'Domino days',
    'The first thing you did, and how the rest of that day tended to go.',
    [...groups]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .map(([id, days]) => {
        const work = mean(days.map((d) => lasted(d.list.filter(t.isWork)))) ?? 0;
        const social = mean(days.map((d) => lasted(d.list.filter(t.isSocial)))) ?? 0;
        return row(id ?? 'none', `Starting with ${t.nameOf(id)}`, `${hours(work)} of work`, {
          note: joined([
            `${hours(social)} on social media`,
            moodNote(days.map((d) => model.days.get(d.day))),
            count(days.length, 'day'),
          ]),
          thin: days.length < model.enough,
        });
      }),
    'Needs days with at least 4 hours tracked.',
  );
}

function goodDay(model: Model, t: Timeline): StatPanel {
  const felt = model.all.filter((d) => d.mood !== null && lasted(t.days.get(d.date) ?? []) > 0);
  const sorted = [...felt].sort((a, b) => (b.mood as number) - (a.mood as number));
  const quarter = Math.ceil(sorted.length / 4);
  const good = sorted.slice(0, quarter);
  const usual = sorted.slice(quarter, sorted.length - quarter);
  const rows: StatRow[] = [];
  const add = (
    id: string,
    label: string,
    of: (d: Day, list: Entry[]) => number | null,
    text: (x: number) => string,
  ) => {
    const get = (days: Day[]) =>
      days.flatMap((d) => of(d, t.days.get(d.date) ?? []) ?? ([] as number[]));
    const x = get(good);
    const y = get(usual);
    if (x.length === 0 || y.length === 0) return;
    if ((mean(x) ?? 0) === 0 && (mean(y) ?? 0) === 0) return;
    rows.push(
      row(id, label, text(median(x)), {
        note: `${text(median(y))} on ordinary days`,
        thin: x.length < model.enough,
      }),
    );
  };
  const average = (
    id: string,
    label: string,
    of: (d: Day, list: Entry[]) => number,
    text: (x: number) => string,
  ) => {
    const x = mean(good.map((d) => of(d, t.days.get(d.date) ?? [])));
    const y = mean(usual.map((d) => of(d, t.days.get(d.date) ?? [])));
    if (x === null || y === null || (x === 0 && y === 0)) return;
    rows.push(
      row(id, label, text(x), {
        note: `${text(y)} on ordinary days`,
        thin: good.length < model.enough,
      }),
    );
  };
  add(
    'start',
    'You get going at',
    (_, list) => list.find((e) => !sleeps(t, e))?.from ?? null,
    clock,
  );
  add(
    'sleep',
    'Sleep tracked the night before',
    (d) => {
      const slept = lasted((t.days.get(addDays(d.date, -1)) ?? []).filter((e) => sleeps(t, e)));
      return slept > 0 ? slept : null;
    },
    hours,
  );
  average('work', 'Work', (_, list) => lasted(list.filter(t.isWork)), hours);
  average('social', 'Social media', (_, list) => lasted(list.filter(t.isSocial)), hours);
  average('people', 'Time with people', (d) => d.socialMs, hours);
  average(
    'faces',
    'People seen',
    (d) => d.people.size,
    (x) => x.toFixed(1),
  );
  return panel(
    'good-day',
    'Your good day',
    `The best quarter of days by feeling against the middle half, ${count(good.length, 'good day')}.`,
    rows,
    'Log feelings on days you track time.',
  );
}

function pullsOut(model: Model): StatPanel {
  const after: Day[] = [];
  const during: Day[] = [];
  for (const s of lowSpells(model).spells) {
    if (s.back === null) continue;
    for (const d of model.all) {
      // The days between the last low one and the better one, and the better one itself.
      if (d.date > s.to && d.date <= addDays(s.to, s.back)) after.push(d);
      else if (d.date >= s.from && d.date <= s.to) during.push(d);
    }
  }
  return panel(
    'pulls-out',
    'What pulls you out of a low',
    'More common as a low stretch ended than while it lasted.',
    moreCommon(model, after, during),
    'Shows up once a low stretch has ended.',
  );
}

function warning(model: Model, t: Timeline): StatPanel {
  const lows = lowSpells(model).spells;
  const before = new Set(lows.flatMap((s) => [1, 2, 3].map((n) => addDays(s.from, -n))));
  const inLow = (day: string) => lows.some((s) => day >= s.from && day <= s.to);
  const tracked = [...t.days].filter(([day, list]) => lasted(list) >= FULL_DAY && !inLow(day));
  const early = tracked.filter(([day]) => before.has(day));
  const other = tracked.filter(([day]) => !before.has(day));
  // Null where it wasn't tracked, which isn't the same as none.
  const measures: [string, string, (day: string, list: Entry[]) => number | null][] = [
    ['sleep', 'Sleep tracked', (_, list) => lasted(list.filter((e) => sleeps(t, e))) || null],
    ['social', 'Social media', (_, list) => lasted(list.filter(t.isSocial))],
    ['people', 'Time with people', (day) => model.days.get(day)?.socialMs ?? 0],
    ['work', 'Work', (_, list) => lasted(list.filter(t.isWork))],
  ];
  return panel(
    'warning',
    'Early warning',
    'The three days before a low stretch began, against other days. An average, not a forecast.',
    early.length === 0 || other.length === 0
      ? []
      : measures.flatMap(([id, label, of]) => {
          const got = (days: typeof early) =>
            days.flatMap(([day, list]) => of(day, list) ?? ([] as number[]));
          const a = got(early);
          const x = mean(a) ?? 0;
          const y = mean(got(other)) ?? 0;
          if (a.length === 0 || (x === 0 && y === 0)) return [];
          return [
            row(id, label, hours(x), {
              note: `${hours(y)} on other days · ${count(a.length, 'day')} before a low`,
              score: (x - y) / Math.max(x, y),
              thin: a.length < model.enough,
            }),
          ];
        }),
    'Needs tracked days just before a low stretch.',
  );
}

function goalTruth(model: Model): StatPanel {
  const goals = model.data.goals
    .filter((g) => g.status === 'active')
    .map((g) => {
      const on = model.all.filter((d) => (d.goals.get(g.id) ?? 0) > 0);
      return {
        g,
        ms: sum(on.map((d) => d.goals.get(g.id) ?? 0)),
        changes: on.flatMap((d) => d.change ?? []),
      };
    })
    .filter((x) => x.ms > 0 && x.changes.length > 0);
  const middle = median(goals.map((x) => x.ms));
  return panel(
    'goal-truth',
    'Goal truth',
    'How your mood moves on the days you work on a goal, next to the time it gets.',
    goals
      .map((x) => ({ ...x, change: mean(x.changes) ?? 0 }))
      .sort((a, b) => b.change - a.change)
      .map(({ g, ms, changes, change }) => {
        const verdict =
          change >= 0.1 && ms < middle
            ? 'lifts you, gets little time'
            : change <= -0.1 && ms >= middle
              ? 'gets a lot of time, days feel worse'
              : null;
        return row(g.id, g.name, signed(change), {
          note: joined([verdict, `${hours(ms)} over ${count(changes.length, 'day')} compared`]),
          score: Math.max(-1, Math.min(1, change / 3)),
          thin: changes.length < model.enough,
        });
      }),
    'Log feelings on days you work on a goal.',
  );
}

const mondayOf = (date: string) =>
  addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

function peopleAndGoals(model: Model): StatPanel {
  const weeks = new Map<string, Day[]>();
  for (const d of model.all) {
    const monday = mondayOf(d.date);
    weeks.set(monday, [...(weeks.get(monday) ?? []), d]);
  }
  // The week still going would look stalled.
  weeks.delete(mondayOf(model.today));
  const full = [...weeks.values()].filter((w) => w.filter((d) => d.ms > 0).length >= 3);
  const names = new Map(model.data.people.map((p) => [p.id, p.name]));
  const found = model.data.goals
    .filter((g) => g.status === 'active' && !g.parentGoalId)
    .flatMap((g) => {
      const times = full.map((w) => sum(w.map((d) => d.goals.get(g.id) ?? 0)));
      const usual = median(times);
      const moved = full.filter((_, i) => (times[i] ?? 0) > usual);
      const stalled = full.filter((_, i) => (times[i] ?? 0) <= usual);
      if (moved.length === 0 || stalled.length === 0) return [];
      const share = (list: Day[][], id: string) =>
        list.filter((w) => w.some((d) => d.people.has(id))).length / list.length;
      return [...names.keys()].map((id) => ({
        g,
        id,
        a: share(moved, id),
        b: share(stalled, id),
        weeks: Math.min(moved.length, stalled.length),
      }));
    })
    .filter((x) => Math.abs(x.a - x.b) >= 0.3)
    .sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b))
    .slice(0, 8);
  return panel(
    'people-goals',
    'People and goals',
    'Who you see in weeks a goal gets more time than usual, and in weeks it gets less.',
    found.map((x) =>
      row(`${x.g.id}:${x.id}`, `${names.get(x.id) ?? 'Someone'} · ${x.g.name}`, percent(x.a), {
        note: `of weeks it moved, ${percent(x.b)} of weeks it didn’t`,
        score: x.a - x.b,
        thin: x.weeks < 4,
        personId: x.id,
      }),
    ),
    'Needs a few finished weeks with time on a goal.',
  );
}

function fading(model: Model): StatPanel {
  const month = since(model, 30);
  const start = since(model, 90);
  const now = model.all.filter((d) => d.date >= month && d.ms > 0);
  const then = model.all.filter((d) => d.date >= start && d.date < month && d.ms > 0);
  const kinds: [string, { id: string; name: string }[], (d: Day, id: string) => number][] = [
    ['c', model.data.categories, (d, id) => d.categories.get(id) ?? 0],
    ['g', model.data.goals, (d, id) => d.goals.get(id) ?? 0],
    ['p', model.data.people, (d, id) => (d.people.has(id) ? 1 : 0)],
  ];
  const found =
    now.length === 0 || then.length === 0
      ? []
      : kinds.flatMap(([kind, list, of]) =>
          list.flatMap(({ id, name }) => {
            const changes = model.all.filter((d) => of(d, id) > 0).flatMap((d) => d.change ?? []);
            const lift = mean(changes) ?? 0;
            const a = mean(now.map((d) => of(d, id))) ?? 0;
            const b = mean(then.map((d) => of(d, id))) ?? 0;
            return lift >= 0.1 && b > 0 && a <= b * 0.7
              ? [{ kind, id, name, lift, a, b, n: changes.length }]
              : [];
          }),
        );
  return panel(
    'fading',
    'Quietly fading',
    'Things and people your mood rises with, getting less of the last 30 days than of the 60 before.',
    found
      .sort((x, y) => y.lift * (1 - y.a / y.b) - x.lift * (1 - x.a / x.b))
      .slice(0, 8)
      .map((x) => {
        const text = (v: number) =>
          x.kind === 'p' ? `${percent(v)} of days` : `${hours(v)} a day`;
        return row(`${x.kind}:${x.id}`, x.name, text(x.a), {
          note: `${text(x.b)} before · mood ${signed(x.lift)} on ${count(x.n, 'day')}`,
          score: x.a / x.b - 1,
          thin: x.n < model.enough,
          ...(x.kind === 'p' && { personId: x.id }),
        });
      }),
    'Nothing you enjoy has dropped off, or there is under a month behind you.',
  );
}

/** How alike two days are, from 0 to 1: the time they share by category, and who was there. */
function likeness(a: Day, b: Day): number {
  const ids = new Set([...a.categories.keys(), ...b.categories.keys()]);
  let apart = 0;
  let all = 0;
  for (const id of ids) {
    const x = a.categories.get(id) ?? 0;
    const y = b.categories.get(id) ?? 0;
    apart += Math.abs(x - y);
    all += x + y;
  }
  const time = all > 0 ? 1 - apart / all : 0;
  const people = new Set([...a.people, ...b.people]);
  if (people.size === 0) return time;
  const both = [...a.people].filter((p) => b.people.has(p)).length;
  return 0.75 * time + 0.25 * (both / people.size);
}

function twin(model: Model): StatPanel {
  // Today once enough of it is tracked, otherwise the last day that was.
  const day = [...model.all].reverse().find((d) => d.ms >= FULL_DAY);
  const match = day
    ? model.all
        .filter((d) => d.ms >= FULL_DAY && d.date <= addDays(day.date, -7))
        .map((d) => ({ d, alike: likeness(day, d) }))
        .sort((a, b) => b.alike - a.alike)[0]
    : undefined;
  const names = new Map(model.data.categories.map((c) => [c.id, c.name]));
  const mostly = (d: Day) =>
    [...d.categories]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, ms]) => `${names.get(id) ?? 'other'} ${hours(ms)}`)
      .join(', ');
  const rows: StatRow[] = [];
  if (day && match) {
    const next = model.days.get(addDays(match.d.date, 1));
    const mood = (d: Day) => (d.mood === null ? null : `mood ${signed(d.mood)}`);
    rows.push(
      row('twin', dateName(match.d.date), `${percent(match.alike)} alike`, {
        note: joined([mostly(match.d), mood(match.d)]),
      }),
    );
    if (next)
      rows.push(
        row('next', 'The day after it', next.mood === null ? '–' : signed(next.mood), {
          note: mostly(next) || 'nothing tracked',
        }),
      );
  }
  return panel(
    'twin',
    'Twin day',
    day
      ? `The past day most like ${day.date === model.today ? 'today' : dateName(day.date)}, and what came next.`
      : 'The past day most like today, and what came next.',
    rows,
    'Needs a full day that has another at least a week before it.',
  );
}

function oneLine(model: Model): StatPanel {
  const month = model.today.slice(0, 7);
  const previous = addDays(`${month}-01`, -1).slice(0, 7);
  const inMonth = (m: string) => model.all.filter((d) => d.date.startsWith(m) && d.ms > 0);
  const a = inMonth(month);
  const b = inMonth(previous);
  const rows: StatRow[] = [];
  if (a.length && b.length) {
    const perDay = (days: Day[], id: string) =>
      sum(days.map((d) => d.categories.get(id) ?? 0)) / days.length;
    const moves = model.data.categories
      .filter((c) => !/^sleep/i.test(c.name))
      .map((c) => ({ name: c.name, by: perDay(a, c.id) - perDay(b, c.id) }))
      .sort((x, y) => y.by - x.by);
    const up = moves[0];
    const down = moves.at(-1);
    const moodOf = (days: Day[]) => mean(days.flatMap((d) => d.mood ?? []));
    const x = moodOf(a);
    const y = moodOf(b);
    const line = [
      up && up.by >= 10 * MINUTE && `more ${up.name}`,
      down && down.by <= -10 * MINUTE && `less ${down.name}`,
      x !== null &&
        y !== null &&
        (Math.abs(x - y) < 0.05
          ? 'mood level'
          : `mood ${x > y ? 'up' : 'down'} ${Math.abs(x - y).toFixed(1)}`),
    ]
      .filter(Boolean)
      .join(', ');
    if (line)
      rows.push(
        row('line', line.charAt(0).toUpperCase() + line.slice(1), monthName(month).slice(0, 3), {
          note: `against ${monthName(previous)}, per tracked day`,
          thin: Math.min(a.length, b.length) < model.enough,
        }),
      );
  }
  return panel(
    'one-line',
    'This month in one line',
    'The biggest changes from last month.',
    rows,
    'Needs a month behind this one.',
  );
}

export const chronicleIdeas = (model: Model): StatPanel[] => [dominoes(model, timeline(model))];
export const reflectIdeas = (model: Model): StatPanel[] => {
  const t = timeline(model);
  return [oneLine(model), goodDay(model, t), fading(model), twin(model)];
};
export const captureIdeas = (model: Model): StatPanel[] => [
  pullsOut(model),
  warning(model, timeline(model)),
];
export const commitIdeas = (model: Model): StatPanel[] => [goalTruth(model), peopleAndGoals(model)];

export function collectIdeas(model: Model, log: readonly DistractionDay[]): StatPanel[] {
  const t = timeline(model);
  const visits = log
    .flatMap((d) => d.visits)
    .map((v) => ({ start: v.start.getTime(), end: v.end.getTime(), label: v.label }))
    .sort((a, b) => a.start - b.start);
  // A day turns at 4am here too.
  const dayOf = (at: number) => model.dateOf(new Date(at - 4 * HOUR));
  const byDay = new Map<string, typeof visits>();
  for (const v of visits) {
    const day = dayOf(v.start);
    if (day > model.today || (model.since !== null && day < model.since)) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), v]);
  }

  const firstHour = () => {
    const days = [...byDay].flatMap(([day, list]) => {
      const woke = (t.days.get(day) ?? []).find((e) => !sleeps(t, e));
      if (!woke) return [];
      const until = woke.start + HOUR;
      const later = list.filter((v) => v.start >= until);
      return [
        {
          day,
          early: list.some((v) => v.start >= woke.start - 15 * MINUTE && v.start < until),
          lost: sum(later.map((v) => v.end - v.start)),
          opens: later.length,
        },
      ];
    });
    return [
      { id: 'early', label: 'Opened one in the first hour', early: true },
      { id: 'not', label: 'Left them alone at first', early: false },
    ].flatMap(({ id, label, early }) => {
      const list = days.filter((d) => d.early === early);
      if (list.length === 0) return [];
      return [
        row(id, label, `${hours(median(list.map((d) => d.lost)))} lost later`, {
          note: joined([
            `typically ${String(Math.round(median(list.map((d) => d.opens))))} opens after that hour`,
            moodNote(list.map((d) => model.days.get(d.day))),
            count(list.length, 'day'),
          ]),
          thin: list.length < model.enough,
        }),
      ];
    });
  };

  const habit = () => {
    const all = [...byDay.values()].flat();
    const apps = new Map<string, typeof all>();
    for (const v of all) apps.set(v.label, [...(apps.get(v.label) ?? []), v]);
    const line = (id: string, label: string, list: typeof all) => {
      const quick = list.filter((v) => v.end - v.start < HABIT).length;
      return row(id, label, percent(quick / list.length), {
        note: `${String(quick)} of ${count(list.length, 'open')} were under 20 seconds`,
        score: quick / list.length,
        thin: list.length < model.enough,
      });
    };
    if (all.length === 0) return [];
    return [
      line('all', 'All distractions', all),
      ...[...apps]
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 8)
        .map(([label, list]) => line(`app:${label}`, label, list)),
    ];
  };

  const sessions = t.entries.filter(
    (e) => t.isWork(e) && e.focus !== null && e.end - e.start >= 10 * MINUTE,
  );
  const focusOf = (list: readonly Entry[]) =>
    sum(list.map((e) => (e.end - e.start) * (e.focus ?? 0))) / 100 / lasted(list);
  const share = (id: string, label: string, list: Entry[], personId?: string) =>
    row(id, label, percent(focusOf(list)), {
      note: `${count(list.length, 'session')} · ${percent(focusOf(sessions))} across all`,
      score: focusOf(list),
      thin: list.length < model.enough,
      ...(personId && { personId }),
    });
  /** What ran in the two hours before a session, work itself left out. */
  const priors = (e: Entry) =>
    t.entries.filter(
      (x) => x !== e && !t.isWork(x) && x.end <= e.start + MINUTE && x.end > e.start - BEFORE,
    );
  const rested = (e: Entry) =>
    !t.entries.some((x) => x !== e && x.start < e.start && x.end > e.start - 30 * MINUTE);

  const withWhom = () =>
    model.data.people
      .map(({ id, name }) => ({
        id,
        name,
        list: sessions.filter((e) =>
          model.meetings.some(
            (m) =>
              m.personIds.includes(id) &&
              m.span &&
              m.span.end <= e.start + MINUTE &&
              m.span.end > e.start - BEFORE,
          ),
        ),
      }))
      .filter((x) => x.list.length > 0)
      .sort((a, b) => b.list.length - a.list.length)
      .slice(0, 8)
      .sort((a, b) => focusOf(b.list) - focusOf(a.list))
      .map((x) => share(x.id, x.name, x.list, x.id));

  const fuel = () => {
    const after = new Map<string, Entry[]>();
    for (const e of sessions) {
      for (const id of new Set(priors(e).map((x) => x.categoryId))) {
        const key = `After ${t.nameOf(id)}`;
        after.set(key, [...(after.get(key) ?? []), e]);
      }
      if (rested(e)) {
        const key = 'After 30 minutes with nothing tracked';
        after.set(key, [...(after.get(key) ?? []), e]);
      }
    }
    return [...after]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8)
      .sort((a, b) => focusOf(b[1]) - focusOf(a[1]))
      .map(([label, list]) => share(label, label, list));
  };

  const recipe = () => {
    if (sessions.length < 2) return [];
    // Best is the most focused time, so that a short clean one doesn't beat a long good one.
    const best = [...sessions]
      .sort((a, b) => (b.end - b.start) * (b.focus ?? 0) - (a.end - a.start) * (a.focus ?? 0))
      .slice(0, Math.ceil(sessions.length / 4));
    const thin = best.length < model.enough;
    const common = (values: string[]) => {
      const n = new Map<string, number>();
      for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
      return [...n].sort((a, b) => b[1] - a[1])[0];
    };
    const task = new Map(model.data.tasks.map((x) => [x.id, x.name]));
    const of = `of ${count(best.length, 'session')}`;
    const named = (id: string, label: string, values: string[]) => {
      const top = common(values);
      return top ? [row(id, label, top[0], { note: `${String(top[1])} ${of}`, thin })] : [];
    };
    return [
      row('start', 'Starts around', clock(median(best.map((e) => e.from))), {
        note: `${count(best.length, 'best session')} of ${String(sessions.length)}`,
        thin,
      }),
      row('length', 'Lasts', hours(median(best.map((e) => e.end - e.start))), {
        note: `${percent(focusOf(best))} focus`,
        thin,
      }),
      ...named(
        'category',
        'Usually on',
        best.map((e) => t.nameOf(e.categoryId)),
      ),
      ...named(
        'task',
        'Usual task',
        best.flatMap((e) => task.get(e.taskId ?? '') ?? []),
      ),
      ...named(
        'before',
        'Comes after',
        best.map((e) => {
          const last = priors(e).at(-1);
          return last ? t.nameOf(last.categoryId) : 'nothing tracked';
        }),
      ),
    ];
  };

  const measured = 'Needs work entries whose focus was measured.';
  return [
    panel(
      'first-hour',
      'The first hour effect',
      'What happens later on days you open a distraction within an hour of getting going.',
      firstHour(),
      'Needs days with both time and distractions tracked.',
    ),
    panel(
      'habit',
      'Autopilot opens',
      'Opens so short they are likely habit.',
      habit(),
      'Collect has not seen any distractions yet.',
    ),
    panel(
      'focus-people',
      'Focus after people',
      'Focus in work that began within 2 hours of seeing them.',
      withWhom(),
      'Needs measured work soon after time with someone.',
    ),
    panel('fuel', 'Focus fuel', 'Focus by what you did in the 2 hours before.', fuel(), measured),
    panel(
      'recipe',
      'Your best session',
      'What the best quarter of your work sessions share, by focused time.',
      recipe(),
      measured,
    ),
  ];
}
