import { addDays, daysBetween } from '../../../shared/time/dates.js';
import {
  byEvidence,
  changeRow,
  count,
  dateName,
  mean,
  median,
  panel,
  percent,
  row,
  signed,
  type StatPanel,
  type StatRow,
} from './format.js';
import type { Day, Model } from './model.js';

export interface Factor {
  key: string;
  name: string;
}

/** What a day had in it: the people seen, and what time went on. */
export function factorsOf(model: Model): (day: Day) => Factor[] {
  const names = (list: { id: string; name: string }[]) => new Map(list.map((x) => [x.id, x.name]));
  const categories = names(model.data.categories);
  const goals = names(model.data.goals.filter((g) => !g.parentGoalId));
  const people = names(model.data.people);
  return (d) => [
    ...[...d.categories.keys()].flatMap((id) => {
      const name = categories.get(id);
      return name ? [{ key: `c:${id}`, name }] : [];
    }),
    ...[...d.goals.keys()].flatMap((id) => {
      const name = goals.get(id);
      return name ? [{ key: `g:${id}`, name: `Goal: ${name}` }] : [];
    }),
    ...[...d.people].flatMap((id) => {
      const name = people.get(id);
      return name ? [{ key: `p:${id}`, name }] : [];
    }),
  ];
}

/** Logged days in a row, each well under the usual, with no gap of over two days. */
export function lowSpells(model: Model) {
  const felt = model.all.filter((d) => d.mood !== null);
  const usual = mean(felt.map((d) => d.mood as number)) ?? 0;
  const spells: { from: string; to: string; days: number; back: number | null }[] = [];
  let open: (typeof spells)[number] | null = null;
  for (const d of felt) {
    const low = (d.mood as number) <= usual - 1;
    if (open && daysBetween(open.to, d.date) > 2) {
      spells.push(open);
      open = null;
    }
    if (low) {
      if (open) {
        open.to = d.date;
        open.days += 1;
      } else open = { from: d.date, to: d.date, days: 1, back: null };
    } else if (open) {
      open.back = daysBetween(open.to, d.date);
      spells.push(open);
      open = null;
    }
  }
  if (open) spells.push(open);
  return { spells, usual };
}

/** What was more common on one group of days than on all the others. */
export function moreCommon(model: Model, chosen: Day[], others: Day[]): StatRow[] {
  if (chosen.length === 0 || others.length === 0) return [];
  const factors = factorsOf(model);
  const tally = (days: Day[]) => {
    const out = new Map<string, { name: string; n: number }>();
    for (const d of days) {
      for (const f of factors(d)) {
        out.set(f.key, { name: f.name, n: (out.get(f.key)?.n ?? 0) + 1 });
      }
    }
    return out;
  };
  const inChosen = tally(chosen);
  const inOthers = tally(others);
  return [...inChosen]
    .map(([key, { name, n }]) => {
      const a = n / chosen.length;
      const b = (inOthers.get(key)?.n ?? 0) / others.length;
      return { key, name, n, a, b };
    })
    .filter((x) => x.a - x.b >= 0.05)
    .sort((x, y) => y.a - y.b - (x.a - x.b))
    .slice(0, 8)
    .map((x) =>
      row(x.key, x.name, percent(x.a), {
        note: `against ${percent(x.b)} of other days · ${count(x.n, 'day')}`,
        score: x.a - x.b,
        thin: x.n < model.enough,
      }),
    );
}

export function capturePanels(model: Model): StatPanel[] {
  const changed = model.all.filter((d) => d.change !== null);
  const sorted = [...changed].sort((a, b) => (b.change ?? 0) - (a.change ?? 0));
  const size = Math.ceil(sorted.length / 4);
  const rises = sorted.slice(0, size).filter((d) => (d.change ?? 0) > 0);
  const falls = sorted.slice(-size).filter((d) => (d.change ?? 0) < 0);
  const rest = (chosen: Day[]) => changed.filter((d) => !chosen.includes(d));

  const { spells, usual } = lowSpells(model);
  const backs = spells.flatMap((s) => s.back ?? []);
  const lows: StatRow[] = spells.length
    ? [
        row('count', 'Low stretches', String(spells.length), {
          note: `days at ${signed(usual - 1)} or lower`,
        }),
        row(
          'length',
          'Typical length',
          count(Math.round(median(spells.map((s) => s.days))), 'logged day'),
        ),
        ...(backs.length
          ? [
              row('back', 'Typical time to a better day', count(Math.round(median(backs)), 'day'), {
                thin: backs.length < model.enough,
              }),
            ]
          : []),
        ...[...spells]
          .sort((a, b) => b.days - a.days || (a.from < b.from ? 1 : -1))
          .slice(0, 3)
          .map((s) =>
            row(s.from, `From ${dateName(s.from)}`, count(s.days, 'day'), {
              note: `to ${dateName(s.to)}`,
            }),
          ),
      ]
    : [];

  const split = (label: string, test: (d: Day) => boolean) => {
    const days = changed.filter(test);
    return days.length
      ? [
          changeRow(
            model.enough,
            label,
            label,
            days.map((d) => d.change as number),
          ),
        ]
      : [];
  };

  const events = model.data.events
    .flatMap((e) => {
      const d = model.days.get(model.dateOf(e.at));
      return d && d.change !== null ? [{ e, date: d.date, change: d.change }] : [];
    })
    .sort((a, b) => b.change - a.change);
  const eventRow = (x: (typeof events)[number]) =>
    row(x.e.id, x.e.description.slice(0, 120), signed(x.change), {
      note: dateName(x.date),
      score: Math.max(-1, Math.min(1, x.change / 3)),
    });

  return [
    panel(
      'rises',
      'Before your biggest rises',
      'More common on the quarter of days your mood rose most.',
      moreCommon(model, rises, rest(rises)),
    ),
    panel(
      'falls',
      'Before your biggest drops',
      'More common on the quarter of days your mood fell most.',
      moreCommon(model, falls, rest(falls)),
    ),
    panel('lows', 'How long lows last', 'Stretches of days well below your usual.', lows),
    panel('thoughts', 'Thoughts and moments', 'Mood change on days with them and without.', [
      ...split('Days with thoughts written', (d) => d.thoughts > 0),
      ...split('Days with no thoughts', (d) => d.thoughts === 0),
      ...split('Days with a moment noted', (d) => d.events > 0),
      ...split('Days with no moments', (d) => d.events === 0),
    ]),
    panel(
      'events-up',
      'Moments on your best turns',
      'Noted on days your mood rose most.',
      events
        .filter((x) => x.change > 0)
        .slice(0, 5)
        .map(eventRow),
    ),
    panel(
      'events-down',
      'Moments on your hardest turns',
      'Noted on days your mood fell most.',
      events
        .filter((x) => x.change < 0)
        .slice(-5)
        .reverse()
        .map(eventRow),
    ),
  ];
}

/** Days with something, and how mood changed on them. */
export function changeBy(
  model: Model,
  list: { id: string; name: string }[],
  has: (d: Day, id: string) => boolean,
): StatRow[] {
  const changed = model.all.filter((d) => d.change !== null);
  return byEvidence(
    model.enough,
    list
      .map(({ id, name }) => ({
        id,
        name,
        changes: changed.filter((d) => has(d, id)).map((d) => d.change as number),
      }))
      .filter((x) => x.changes.length > 0),
  ).map((x) => changeRow(model.enough, x.id, x.name, x.changes));
}

export const since = (model: Model, days: number) => addDays(model.today, 1 - days);
