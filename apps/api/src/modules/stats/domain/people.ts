import { daysBetween, addDays } from '../../../shared/time/dates.js';
import {
  changeRow,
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
import { fitPeople, sureness, type Estimate, type Observation } from './fit.js';
import type { Change, Model } from './model.js';

/** A brief meeting has no length, so it counts as a quarter of an hour. */
const BRIEF_MS = 900_000;

type Dated = Omit<Observation, 'trust'> & { date: string };

interface Person {
  id: string;
  name: string;
  /** Days they were seen, oldest first. */
  dates: string[];
  moments: (Change & { date: string })[];
  changes: number[];
  /** Their part in how mood changed, once everyone seen on the same days has had theirs. */
  estimate: Estimate;
}

/** How much a day counts when looking back from another. */
function trust(fade: number, date: string, from: string): number {
  return fade === 0 ? 1 : 0.5 ** (daysBetween(date, from) / fade);
}

/** Everyone's part as it stood on a date, from the days up to it. */
function fitAt(model: Model, all: readonly Dated[], date: string): Map<string, Estimate> {
  return fitPeople(
    all
      .filter((o) => o.date <= date)
      .map((o) => ({ ...o, trust: trust(model.fade, o.date, date) })),
  );
}

function personDays(model: Model): Person[] {
  const by = new Map<string, Map<string, Model['meetings']>>();
  for (const m of model.meetings) {
    for (const id of m.personIds) {
      const dates = by.get(id) ?? new Map<string, Model['meetings']>();
      const list = dates.get(m.date);
      if (list) list.push(m);
      else dates.set(m.date, [m]);
      by.set(id, dates);
    }
  }
  const people = model.data.people.flatMap(({ id, name }) => {
    const theirs = by.get(id);
    if (!theirs) return [];
    const dates = [...theirs.keys()].sort();
    const moments = dates.flatMap((date) => {
      const found = model.around(date, id, theirs.get(date) ?? []);
      return found ? [{ ...found, date }] : [];
    });
    return [{ id, name, dates, moments, changes: moments.map((m) => m.change) }];
  });
  const fitted = fitAt(model, observations(people, by), model.today);
  return people.map((p) => ({ ...p, estimate: fitted.get(p.id) ?? { effect: 0, error: 0 } }));
}

/**
 * One observation for each day, shared between the people seen by how long each was there, and
 * one more for each feeling that was logged about a person, which is theirs alone.
 */
function observations(
  people: readonly Pick<Person, 'id' | 'moments'>[],
  by: ReadonlyMap<string, ReadonlyMap<string, Model['meetings']>>,
): Dated[] {
  const days = new Map<string, { id: string; ms: number; change: number }[]>();
  const own: Dated[] = [];
  for (const p of people) {
    for (const m of p.moments) {
      const ms = sum(
        (by.get(p.id)?.get(m.date) ?? []).map((x) =>
          x.span ? x.span.end - x.span.start : BRIEF_MS,
        ),
      );
      const list = days.get(m.date) ?? [];
      list.push({ id: p.id, ms: Math.max(ms, 60_000), change: m.change });
      days.set(m.date, list);
      if (m.tagged) {
        own.push({ date: m.date, weights: new Map([[p.id, 1]]), value: m.change });
      }
    }
  }
  const shared = [...days].map(([date, list]) => {
    const total = sum(list.map((x) => x.ms));
    return {
      date,
      weights: new Map(list.map((x) => [x.id, Math.sqrt(x.ms / total)])),
      value: mean(list.map((x) => x.change)) as number,
    };
  });
  return [...shared, ...own];
}

/** Those with enough days first, each group from the best part in the mood to the worst. */
function ranked(enough: number, list: readonly Person[]): Person[] {
  return [...list].sort((a, b) => {
    const thin = Number(a.changes.length < enough) - Number(b.changes.length < enough);
    return thin || b.estimate.effect - a.estimate.effect;
  });
}

function usualFeeling(names: (string | null)[]): string | null {
  const seen = new Map<string, number>();
  for (const n of names) if (n) seen.set(n, (seen.get(n) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const personRow =
  (enough: number) =>
  (p: Person): StatRow => {
    const usual = usualFeeling(p.moments.map((m) => m.name));
    const { effect } = p.estimate;
    return row(p.id, p.name, signed(effect), {
      note: [
        sureness(p.estimate),
        `${count(p.changes.length, 'day')} compared`,
        `plain average ${signed(mean(p.changes) ?? 0)}`,
        usual && `mostly ${usual} after`,
        `seen on ${count(p.dates.length, 'day')}`,
        `last ${dateName(p.dates.at(-1) as string)}`,
      ]
        .filter(Boolean)
        .join(' · '),
      score: Math.max(-1, Math.min(1, effect / 1.5)),
      thin: p.changes.length < enough,
      personId: p.id,
    });
  };

/** Everyone, from who changed the mood most for the better to who changed it most for worse. */
export function ranking(model: Model): StatPanel[] {
  const people = personDays(model);
  const rated = ranked(
    model.enough,
    people.filter((p) => p.changes.length > 0),
  );
  const solid = rated.filter((p) => p.changes.length >= model.enough);
  const thin = rated.filter((p) => p.changes.length < model.enough);
  const unknown = people.filter((p) => p.changes.length === 0);
  const how =
    `Each person’s part in how days went against the week before, after others seen on those days have had theirs. Zero is an ordinary day with people. ${model.past ? 'Older feelings are included.' : 'Only feelings from 10 December 2026 are used.'} These happened together, which isn’t the same as one causing the other.`;
  return [
    panel(
      'ranked',
      'Who moved your mood',
      how,
      solid.map(personRow(model.enough)),
      `Nobody has ${String(model.enough)} days with a mood change yet.`,
    ),
    panel(
      'ranked-thin',
      'Too few days to be sure',
      `Fewer than ${String(model.enough)} days, so one odd day can decide it.`,
      thin.map(personRow(model.enough)),
    ),
    panel(
      'unranked',
      'No feelings to go by',
      'Seen, but with no feeling logged around those days.',
      unknown
        .sort((a, b) => b.dates.length - a.dates.length)
        .map((p) =>
          row(p.id, p.name, count(p.dates.length, 'day'), { personId: p.id, thin: true }),
        ),
    ),
  ];
}

export function connectPanels(model: Model): StatPanel[] {
  const people = personDays(model);
  const solid = ranked(
    model.enough,
    people.filter((p) => p.changes.length >= model.enough),
  );
  const top = solid.filter((p) => p.estimate.effect >= 0.05).slice(0, 5);
  const bottom = solid
    .filter((p) => p.estimate.effect <= -0.05)
    .slice(-5)
    .reverse();

  /** Days grouped by something about their meetings, one day counting once in each group. */
  const grouped = (keys: (m: Model['meetings'][number]) => string[]) => {
    const out = new Map<string, Set<string>>();
    for (const m of model.meetings) {
      for (const k of keys(m)) out.set(k, (out.get(k) ?? new Set<string>()).add(m.date));
    }
    return out;
  };
  const changesOn = (dates: Iterable<string>) =>
    [...dates].flatMap((d) => model.days.get(d)?.change ?? []);
  const rows = (groups: Map<string, Set<string>>, label: (k: string) => string, order?: string[]) =>
    (order ?? [...groups.keys()]).flatMap((k) => {
      const dates = groups.get(k);
      if (!dates) return [];
      const changes = changesOn(dates);
      return changes.length ? [changeRow(model.enough, k, label(k), changes)] : [];
    });

  const builtIn: Record<string, string> = {
    in_person: 'In person',
    call: 'Call',
    video_call: 'Video call',
    text: 'Text',
    other: 'Other',
  };
  const mediums = new Map(model.data.mediums.map((m) => [m.id, m.name]));
  const sizes = ['One person', 'Two or three', 'Four or more'];
  const lengths = [
    'Only here and there',
    'Under 30 minutes',
    '30 minutes to 2 hours',
    'Over 2 hours',
  ];
  const lengthOfDay = (date: string) => {
    const ms = (model.days.get(date)?.meetings ?? []).reduce(
      (s, m) => s + (m.span ? m.span.end - m.span.start : 0),
      0,
    );
    if (ms === 0) return lengths[0] as string;
    return lengths[ms < 1_800_000 ? 1 : ms <= 7_200_000 ? 2 : 3] as string;
  };
  const byLength = new Map<string, Set<string>>();
  for (const date of new Set(model.meetings.map((m) => m.date))) {
    const key = lengthOfDay(date);
    byLength.set(key, (byLength.get(key) ?? new Set<string>()).add(date));
  }

  const recent = addDays(model.today, -89);
  const earlier = addDays(model.today, -179);
  const moves = people
    .map((p) => {
      const now = p.dates.filter((d) => d >= recent).length;
      const before = p.dates.filter((d) => d >= earlier && d < recent).length;
      return { p, now, before, move: now - before };
    })
    .filter((x) => x.move !== 0)
    .sort((a, b) => Math.abs(b.move) - Math.abs(a.move))
    .slice(0, 8);

  const usual = people
    .flatMap((p) => {
      if (p.dates.length < 3) return [];
      const gap = median(p.dates.slice(1).map((d, i) => daysBetween(p.dates[i] ?? d, d)));
      return [{ p, gap, since: daysBetween(p.dates.at(-1) ?? model.today, model.today) }];
    })
    .sort((a, b) => a.gap - b.gap);

  const initiated = model.meetings.filter((m) => m.initiatedBy.length > 0);
  const mine = initiated.filter((m) => m.initiatedBy.includes('me'));
  const started = (label: string, list: typeof initiated) => {
    const changes = changesOn(new Set(list.map((m) => m.date)));
    return row(label, label, percent(list.length / initiated.length), {
      note: `${count(list.length, 'interaction')}${changes.length ? ` · mood ${signed(mean(changes) ?? 0)}` : ''}`,
      thin: list.length < model.enough,
    });
  };

  return [
    panel(
      'lifts',
      'Who lifted you most',
      'The top of the full ranking.',
      top.map(personRow(model.enough)),
    ),
    panel(
      'drains',
      'Who your mood dipped around',
      'The bottom of the full ranking.',
      bottom.map(personRow(model.enough)),
    ),
    panel(
      'medium',
      'How you met',
      'Mood change on days with each way of interacting.',
      rows(
        grouped((m) => (m.medium ? [m.medium] : [])),
        (k) => builtIn[k] ?? mediums.get(k) ?? 'Other',
      ),
      'Set how you met on an interaction and it shows up here.',
    ),
    panel(
      'group',
      'One to one or a group',
      'Mood change by how many people were there.',
      rows(
        grouped((m) => [
          sizes[m.personIds.length === 1 ? 0 : m.personIds.length <= 3 ? 1 : 2] as string,
        ]),
        (k) => k,
        sizes,
      ),
    ),
    panel(
      'length',
      'How long you were together',
      'Mood change by the total time with people that day.',
      rows(byLength, (k) => k, lengths),
    ),
    panel(
      'trend',
      'Seeing more, seeing less',
      'Days you saw them in the last 90, against the 90 before.',
      moves.map((x) =>
        row(x.p.id, x.p.name, `${x.move > 0 ? '+' : '−'}${String(Math.abs(x.move))}`, {
          note: `${count(x.now, 'day')} lately · ${String(x.before)} before`,
          score: Math.max(-1, Math.min(1, x.move / 20)),
          personId: x.p.id,
        }),
      ),
    ),
    panel(
      'rhythm',
      'Your usual rhythm',
      'The typical days between seeing someone, and how long it has been.',
      usual.slice(0, 12).map((x) =>
        row(x.p.id, x.p.name, `every ${count(Math.max(1, Math.round(x.gap)), 'day')}`, {
          note: x.since === 0 ? 'seen today' : `${count(x.since, 'day')} ago`,
          thin: x.p.dates.length < model.enough,
          personId: x.p.id,
        }),
      ),
    ),
    panel(
      'initiated',
      'Who reaches out',
      'Of the interactions where it is noted.',
      initiated.length
        ? [
            started('You', mine),
            started(
              'Them',
              initiated.filter((m) => !m.initiatedBy.includes('me')),
            ),
          ]
        : [],
      'Note who reached out on an interaction and it shows up here.',
    ),
  ];
}

/** One person's part at the end of each of the last twelve months they had been seen by. */
function history(model: Model, people: readonly Person[], p: Person): StatRow[] {
  const by = new Map<string, Map<string, Model['meetings']>>();
  for (const m of model.meetings) {
    for (const id of m.personIds) {
      const dates = by.get(id) ?? new Map<string, Model['meetings']>();
      dates.set(m.date, [...(dates.get(m.date) ?? []), m]);
      by.set(id, dates);
    }
  }
  const all = observations(people, by);
  const rows: StatRow[] = [];
  let end = model.today;
  for (let i = 0; i < 12; i++) {
    const date = end;
    const seen = p.moments.filter((m) => m.date <= date).length;
    if (seen === 0) break;
    const estimate = fitAt(model, all, date).get(p.id);
    if (estimate) {
      rows.push(
        row(date, monthName(date.slice(0, 7)), signed(estimate.effect), {
          note: `${sureness(estimate)} · ${count(seen, 'day')} compared by then`,
          score: Math.max(-1, Math.min(1, estimate.effect / 1.5)),
          thin: seen < model.enough,
        }),
      );
    }
    end = addDays(`${date.slice(0, 7)}-01`, -1);
  }
  return rows;
}

export function personPanels(model: Model, id: string): StatPanel[] {
  const all = personDays(model);
  const p = all.find((x) => x.id === id);
  if (!p) return [];
  const order = ranked(
    model.enough,
    all.filter((x) => x.changes.length >= model.enough),
  );
  const place = order.findIndex((x) => x.id === id);
  const summary = p.changes.length
    ? [
        {
          ...personRow(model.enough)(p),
          id: 'change',
          label: 'Their part in your mood',
          personId: null,
        },
        row(
          'level',
          'Feeling after, on average',
          signed(mean(p.moments.map((m) => m.after)) ?? 0),
          {
            note: 'from −4 to +4',
            thin: p.changes.length < model.enough,
          },
        ),
        ...(place < 0
          ? []
          : [
              row(
                'rank',
                'Place in the ranking',
                `${String(place + 1)} of ${String(order.length)}`,
              ),
            ]),
      ]
    : [];
  const months = new Map<string, number[]>();
  for (const m of p.moments) {
    const key = m.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), m.change]);
  }
  const best = [...p.moments].sort((a, b) => b.change - a.change);
  const moment = (m: Person['moments'][number]) =>
    row(m.date, dateName(m.date), signed(m.change), {
      note: m.name,
      score: Math.max(-1, Math.min(1, m.change / 3)),
    });
  const ms = model.meetings
    .filter((m) => m.personIds.includes(id) && m.span)
    .reduce((s, m) => s + (m.span ? m.span.end - m.span.start : 0), 0);
  return [
    panel('summary', 'Your mood and them', 'Against how the week before had been.', [
      ...summary,
      row('time', 'Time together', hours(ms), { note: `over ${count(p.dates.length, 'day')}` }),
    ]),
    panel(
      'over-time',
      'Their part over time',
      'What the ranking would have said at the end of each month.',
      history(model, all, p),
    ),
    panel(
      'months',
      'Month by month',
      'Mood change around them in each month.',
      [...months]
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .slice(0, 12)
        .map(([m, xs]) => changeRow(model.enough, m, monthName(m), xs)),
    ),
    panel(
      'best',
      'Best days',
      'Where your mood rose most.',
      best
        .filter((m) => m.change > 0)
        .slice(0, 5)
        .map(moment),
    ),
    panel(
      'worst',
      'Hardest days',
      'Where your mood fell most.',
      best
        .filter((m) => m.change < 0)
        .slice(-5)
        .reverse()
        .map(moment),
    ),
  ];
}
