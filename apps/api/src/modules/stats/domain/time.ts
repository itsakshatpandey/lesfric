import { addDays, daysBetween } from '../../../shared/time/dates.js';
import type { DistractionDay, NoteInfo } from './data.js';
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
import type { Day, Model } from './model.js';
import { changeBy, factorsOf, since } from './moods.js';

const timeOf = (days: Day[], of: (d: Day) => Map<string, number>) => {
  const out = new Map<string, number>();
  for (const d of days) for (const [id, ms] of of(d)) out.set(id, (out.get(id) ?? 0) + ms);
  return out;
};

export function chroniclePanels(model: Model): StatPanel[] {
  const { categories } = model.data;
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const totals = timeOf(model.all, (d) => d.categories);
  const biggest = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 6);

  const doses = biggest.flatMap(([id]) => {
    const bands: [string, (ms: number) => boolean][] = [
      ['none', (ms) => ms === 0],
      ['under 1h', (ms) => ms > 0 && ms < 3_600_000],
      ['1 to 3h', (ms) => ms >= 3_600_000 && ms < 10_800_000],
      ['3h or more', (ms) => ms >= 10_800_000],
    ];
    return bands.flatMap(([label, test]) => {
      const changes = model.all
        .filter((d) => d.change !== null && d.ms > 0 && test(d.categories.get(id) ?? 0))
        .map((d) => d.change as number);
      return changes.length
        ? [
            changeRow(
              model.enough,
              `${id}:${label}`,
              `${names.get(id) ?? 'Category'} · ${label}`,
              changes,
            ),
          ]
        : [];
    });
  });

  const month = since(model, 30);
  const lastMonth = model.all.filter((d) => d.date >= month);
  const tracked = lastMonth.filter((d) => d.ms > 0).length;
  const steady = biggest.flatMap(([id]) => {
    const on = lastMonth.filter((d) => (d.categories.get(id) ?? 0) > 0);
    return on.length
      ? [
          row(id, names.get(id) ?? 'Category', `${String(on.length)} of 30 days`, {
            note: `typically ${hours(median(on.map((d) => d.categories.get(id) ?? 0)))} on those days`,
            score: on.length / 30,
          }),
        ]
      : [];
  });

  // Entry names, to see what was started and what was dropped.
  const recent = since(model, 30);
  const before = since(model, 120);
  const activity = new Map<string, { label: string; now: number; then: number; first: string }>();
  for (const e of [...model.data.entries].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const date = model.dateOf(e.start);
    const key = e.label.toLowerCase();
    const at = activity.get(key) ?? { label: e.label, now: 0, then: 0, first: date };
    if (date >= recent) at.now += 1;
    else if (date >= before) at.then += 1;
    activity.set(key, at);
  }
  const started = [...activity]
    .filter(([, a]) => a.first >= recent && a.label !== 'Untitled')
    .sort((a, b) => b[1].now - a[1].now)
    .slice(0, 6)
    .map(([k, a]) =>
      row(k, a.label, count(a.now, 'time'), {
        note: `first on ${dateName(a.first)}`,
        thin: a.now < 3,
      }),
    );
  const dropped = [...activity]
    .filter(([, a]) => a.now === 0 && a.then >= 3 && a.label !== 'Untitled')
    .sort((a, b) => b[1].then - a[1].then)
    .slice(0, 6)
    .map(([k, a]) =>
      row(k, a.label, count(a.then, 'time'), {
        note: 'in the 90 days before this month, none since',
      }),
    );

  const focus = new Map<string, { ms: number; lost: number; n: number }>();
  for (const e of model.data.entries) {
    if (e.focus === null || !e.end || !e.categoryId) continue;
    if (model.since && model.dateOf(e.start) < model.since) continue;
    const ms = e.end.getTime() - e.start.getTime();
    const at = focus.get(e.categoryId) ?? { ms: 0, lost: 0, n: 0 };
    focus.set(e.categoryId, {
      ms: at.ms + ms,
      lost: at.lost + (ms * (100 - e.focus)) / 100,
      n: at.n + 1,
    });
  }

  return [
    panel(
      'mood',
      'Mood change by category',
      'How mood moved on days with time on each, against the week before.',
      changeBy(model, categories, (d, id) => (d.categories.get(id) ?? 0) > 0),
    ),
    panel(
      'dose',
      'How much is too much',
      'Mood change by how long a day gave each of your biggest categories.',
      doses,
    ),
    panel(
      'steady',
      'How steady you are',
      `Days with time on each in the last 30, of ${String(tracked)} days tracked.`,
      steady,
    ),
    panel('started', 'New this month', 'Names that first appeared in the last 30 days.', started),
    panel('dropped', 'Gone quiet', 'Done at least three times before, not at all lately.', dropped),
    panel(
      'focus',
      'Focus by category',
      'Over the time whose focus was measured.',
      [...focus]
        .map(([id, f]) => ({ id, share: f.ms ? 1 - f.lost / f.ms : 1, ...f }))
        .sort((a, b) => b.share - a.share)
        .map((f) =>
          row(f.id, names.get(f.id) ?? 'Category', percent(f.share), {
            note: `${hours(f.lost)} lost of ${hours(f.ms)} · ${count(f.n, 'entry', 'entries')}`,
            score: f.share,
            thin: f.n < model.enough,
          }),
        ),
      'Focus shows up once entries have it measured.',
    ),
  ];
}

export function commitPanels(model: Model): StatPanel[] {
  const { goals, tasks, progress, scheduled } = model.data;
  const month = since(model, 30);
  const earlier = since(model, 60);
  const lastOn = new Map<string, string>();
  const now = new Map<string, number>();
  const then = new Map<string, number>();
  const ever = new Map<string, number>();
  const perTask = new Map<string, number>();
  for (const p of model.parts) {
    if (p.taskId) perTask.set(p.taskId, (perTask.get(p.taskId) ?? 0) + p.ms);
    if (!p.goalId) continue;
    for (const g of model.lineage(p.goalId)) {
      if ((lastOn.get(g) ?? '') < p.date) lastOn.set(g, p.date);
      ever.set(g, (ever.get(g) ?? 0) + p.ms);
      if (p.date >= month) now.set(g, (now.get(g) ?? 0) + p.ms);
      else if (p.date >= earlier) then.set(g, (then.get(g) ?? 0) + p.ms);
    }
  }
  const measured = new Map<string, { ms: number; focused: number }>();
  for (const p of model.parts) {
    if (!p.goalId || p.focus === null) continue;
    for (const g of model.lineage(p.goalId)) {
      const at = measured.get(g) ?? { ms: 0, focused: 0 };
      measured.set(g, { ms: at.ms + p.ms, focused: at.focused + (p.ms * p.focus) / 100 });
    }
  }
  const active = goals.filter((g) => g.status === 'active');
  const quiet = active
    .map((g) => {
      const last = lastOn.get(g.id);
      return { g, last, idle: last ? daysBetween(last, model.today) : null };
    })
    .filter((x) => x.idle === null || x.idle >= 7)
    .sort((a, b) => (b.idle ?? Infinity) - (a.idle ?? Infinity));

  const done = tasks.filter((t) => t.status === 'completed' && perTask.has(t.id));
  const doneBy = new Map<string, number[]>();
  for (const t of done) {
    const key = t.goalId ?? '';
    doneBy.set(key, [...(doneBy.get(key) ?? []), perTask.get(t.id) ?? 0]);
  }
  const goalName = new Map(goals.map((g) => [g.id, g.name]));
  const notes = new Map<string, number>();
  for (const p of progress) {
    if (model.since && p.date < model.since) continue;
    for (const id of new Set(p.goalIds.flatMap((g) => model.lineage(g)))) {
      notes.set(id, (notes.get(id) ?? 0) + 1);
    }
  }
  const past = scheduled.filter((s) => s.date < model.today);
  const completedOn = new Map(
    tasks.flatMap((t) => (t.completedAt ? [[t.id, model.dateOf(t.completedAt)] as const] : [])),
  );
  const kept = past.filter((s) => s.done || completedOn.get(s.taskId) === s.date);

  return [
    panel(
      'mood',
      'Mood change by goal',
      'How mood moved on days with time on each goal or its sub-goals.',
      changeBy(model, goals, (d, id) => (d.goals.get(id) ?? 0) > 0),
    ),
    panel(
      'momentum',
      'Momentum',
      'Time in the last 30 days against the 30 before.',
      goals
        .filter((g) => now.has(g.id) || then.has(g.id))
        .map((g) => ({ g, a: now.get(g.id) ?? 0, b: then.get(g.id) ?? 0 }))
        .sort((x, y) => y.a - x.a)
        .map(({ g, a, b }) =>
          row(g.id, g.name, hours(a), {
            note: `${hours(b)} before`,
            score: a + b > 0 ? (a - b) / (a + b) : 0,
          }),
        ),
    ),
    panel(
      'focused',
      'Focused hours',
      'What is left of each goal’s time once distractions are taken out, where it was measured.',
      goals
        .flatMap((g) => {
          const m = measured.get(g.id);
          return m && m.ms > 0 ? [{ g, ...m }] : [];
        })
        .sort((a, b) => b.focused - a.focused)
        .map(({ g, ms, focused }) =>
          row(g.id, g.name, hours(focused), {
            note: `${percent(focused / ms)} of ${hours(ms)} measured · ${hours(ever.get(g.id) ?? 0)} in all`,
            score: focused / ms,
          }),
        ),
      'Focus shows up once entries have it measured.',
    ),
    panel(
      'quiet',
      'Going quiet',
      'Active goals with no time for a week or more.',
      quiet.map(({ g, idle }) =>
        row(g.id, g.name, idle === null ? 'never' : count(idle, 'day'), {
          note:
            idle === null
              ? 'no time tracked in this range'
              : `since time was last tracked · ${hours(ever.get(g.id) ?? 0)} in all`,
        }),
      ),
      'Every active goal has had time this week.',
    ),
    panel(
      'finish',
      'What a finished task takes',
      'The typical tracked time of completed tasks.',
      done.length
        ? [
            row(
              'all',
              'All finished tasks',
              hours(median(done.map((t) => perTask.get(t.id) ?? 0))),
              {
                note: count(done.length, 'task'),
                thin: done.length < model.enough,
              },
            ),
            ...[...doneBy]
              .filter(([id]) => id)
              .sort((a, b) => b[1].length - a[1].length)
              .map(([id, xs]) =>
                row(id, goalName.get(id) ?? 'Goal', hours(median(xs)), {
                  note: count(xs.length, 'task'),
                  thin: xs.length < model.enough,
                }),
              ),
          ]
        : [],
    ),
    panel(
      'progress',
      'Progress against time',
      'Progress notes written, next to the time it took.',
      goals
        .filter((g) => notes.has(g.id))
        .map((g) =>
          row(g.id, g.name, count(notes.get(g.id) ?? 0, 'note'), {
            note: `${hours(ever.get(g.id) ?? 0)} tracked`,
            thin: (notes.get(g.id) ?? 0) < model.enough,
          }),
        ),
      'Write progress against a goal and it shows up here.',
    ),
    panel(
      'planned',
      'Planned and done',
      'Tasks put on the calendar that were done that day.',
      past.length
        ? [
            row('done', 'Done on the day', percent(kept.length / past.length), {
              note: `${String(kept.length)} of ${String(past.length)}`,
              score: kept.length / past.length,
              thin: past.length < 20,
            }),
          ]
        : [],
      'Put tasks on your calendar and this fills in once those days pass.',
    ),
  ];
}

export function reflectPanels(model: Model): StatPanel[] {
  const month = model.today.slice(0, 7);
  const previous = addDays(`${month}-01`, -1).slice(0, 7);
  const inMonth = (m: string) => model.all.filter((d) => d.date.startsWith(m));
  const a = inMonth(month);
  const b = inMonth(previous);
  const moodOf = (days: Day[]) => mean(days.flatMap((d) => d.mood ?? []));
  const figure = (
    id: string,
    label: string,
    of: (days: Day[]) => number | null,
    text: (x: number) => string,
  ) => {
    const x = of(a);
    const y = of(b);
    return row(id, label, x === null ? '–' : text(x), {
      note: y === null ? 'nothing last month' : `${text(y)} last month`,
    });
  };
  const names = new Map(model.data.categories.map((c) => [c.id, c.name]));
  const people = new Map(model.data.people.map((p) => [p.id, p.name]));
  // Compared per day, so a month that has only begun isn't short on everything.
  const perDay = (days: Day[], id: string) =>
    days.length ? sum(days.map((d) => d.categories.get(id) ?? 0)) / days.length : 0;
  const moved = [...names.keys()]
    .map((id) => ({ id, x: perDay(a, id), y: perDay(b, id) }))
    .filter((m) => Math.abs(m.x - m.y) >= 600_000)
    .sort((p, q) => Math.abs(q.x - q.y) - Math.abs(p.x - p.y))
    .slice(0, 5)
    .map((m) =>
      row(
        m.id,
        names.get(m.id) ?? 'Category',
        `${m.x > m.y ? '+' : '−'}${hours(Math.abs(m.x - m.y))} a day`,
        {
          note: `${hours(m.x)} a day now · ${hours(m.y)} before`,
          score: (m.x - m.y) / Math.max(m.x, m.y),
        },
      ),
    );
  const seenIn = (days: Day[], id: string) => days.filter((d) => d.people.has(id)).length;
  const faces = [...people.keys()]
    .map((id) => ({ id, x: seenIn(a, id), y: seenIn(b, id) }))
    .filter((m) => m.x !== m.y)
    .sort((p, q) => Math.abs(q.x - q.y) - Math.abs(p.x - p.y))
    .slice(0, 5)
    .map((m) =>
      row(m.id, people.get(m.id) ?? 'Someone', count(m.x, 'day'), {
        note: `${count(m.y, 'day')} last month`,
        personId: m.id,
        score: (m.x - m.y) / Math.max(m.x, m.y),
      }),
    );

  const felt = model.all.filter((d) => d.mood !== null);
  const sorted = [...felt].sort((x, y) => (y.mood as number) - (x.mood as number));
  const size = Math.ceil(sorted.length / 10);
  const best = sorted.slice(0, size);
  const worst = sorted.slice(-size);
  const compare: StatRow[] = [];
  if (sorted.length >= 2) {
    const avg = (days: Day[], of: (d: Day) => number) => mean(days.map(of)) ?? 0;
    const add = (
      id: string,
      label: string,
      of: (d: Day) => number,
      text: (x: number) => string,
    ) => {
      const x = avg(best, of);
      const y = avg(worst, of);
      if (x === 0 && y === 0) return;
      compare.push(
        row(id, label, text(x), {
          note: `${text(y)} on the worst days`,
          thin: size < model.enough,
        }),
      );
    };
    add('tracked', 'Time tracked', (d) => d.ms, hours);
    add('social', 'Time with people', (d) => d.socialMs, hours);
    add(
      'people',
      'People seen',
      (d) => d.people.size,
      (x) => x.toFixed(1),
    );
    add(
      'thoughts',
      'Thoughts written',
      (d) => d.thoughts,
      (x) => x.toFixed(1),
    );
    const top = [...timeOf(model.all, (d) => d.categories)].sort((x, y) => y[1] - x[1]).slice(0, 5);
    for (const [id] of top)
      add(id, names.get(id) ?? 'Category', (d) => d.categories.get(id) ?? 0, hours);
  }

  const factors = factorsOf(model);
  const changes = new Map<string, { name: string; xs: number[] }>();
  for (const d of model.all) {
    if (d.change === null) continue;
    for (const f of factors(d)) {
      const at = changes.get(f.key) ?? { name: f.name, xs: [] };
      at.xs.push(d.change);
      changes.set(f.key, at);
    }
  }
  const strongest = [...changes]
    .filter(([, v]) => v.xs.length >= model.enough)
    .sort((x, y) => (mean(y[1].xs) as number) - (mean(x[1].xs) as number));
  const patterns = [...strongest.slice(0, 5), ...strongest.slice(5).slice(-5)].map(([k, v]) =>
    changeRow(model.enough, k, v.name, v.xs),
  );

  const months = new Map<string, Day[]>();
  for (const d of model.all)
    months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
  const chapters = [...months]
    .sort((x, y) => (x[0] < y[0] ? 1 : -1))
    .map(([m, days]) => {
      const mood = moodOf(days);
      const top = [...timeOf(days, (d) => d.categories)].sort((x, y) => y[1] - x[1])[0];
      return row(m, monthName(m), mood === null ? '–' : signed(mood), {
        note: [
          `${hours(sum(days.map((d) => d.ms)))} tracked`,
          `${hours(sum(days.map((d) => d.socialMs)))} with people`,
          top && `mostly ${names.get(top[0]) ?? 'other things'}`,
        ]
          .filter(Boolean)
          .join(' · '),
        score: mood === null ? null : mood / 4,
        thin: days.filter((d) => d.mood !== null).length < model.enough,
      });
    });

  return [
    panel('month', `${monthName(month)} so far`, 'Against the month before.', [
      figure('mood', 'Mood', moodOf, signed),
      figure('tracked', 'Tracked a day', (d) => mean(d.map((x) => x.ms)), hours),
      figure('social', 'With people a day', (d) => mean(d.map((x) => x.socialMs)), hours),
    ]),
    panel(
      'moved',
      'What changed in your time',
      'The biggest shifts per day from last month.',
      moved,
    ),
    panel('faces', 'What changed in your company', 'Who you saw more or less of.', faces),
    panel(
      'best-worst',
      'Best days against worst days',
      `Your top and bottom tenth by feeling, ${count(size, 'day')} each.`,
      compare,
    ),
    panel(
      'patterns',
      'What goes with your mood',
      'The strongest rises and dips, over the whole range.',
      patterns,
    ),
    panel('chapters', 'Every month', 'Mood, and where the time went.', chapters),
  ];
}

export function collectPanels(model: Model, log: DistractionDay[]): StatPanel[] {
  const oldest = since(model, 56);
  const used = log
    .filter((d) => d.trackedSeconds > 0 && d.date >= oldest)
    .map((d) => {
      const by = new Map<string, number>();
      for (const v of d.visits) {
        const seconds = (v.end.getTime() - v.start.getTime()) / 1000;
        by.set(v.label, (by.get(v.label) ?? 0) + seconds);
      }
      return { ...d, by, lostSeconds: sum([...by.values()]) };
    });
  type Used = (typeof used)[number];
  const share = (d: Used) => Math.min(1, d.lostSeconds / d.trackedSeconds);
  const weeks = new Map<string, Used[]>();
  for (const d of used) {
    const monday = addDays(d.date, -((new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7));
    weeks.set(monday, [...(weeks.get(monday) ?? []), d]);
  }
  const labels = new Map<string, number>();
  for (const d of used)
    for (const [label, seconds] of d.by) labels.set(label, (labels.get(label) ?? 0) + seconds);
  const most = Math.max(1, ...labels.values());
  const middle = median(used.map(share));
  const moodRows = [
    { id: 'more', label: 'More distracted days', list: used.filter((d) => share(d) > middle) },
    { id: 'less', label: 'Less distracted days', list: used.filter((d) => share(d) <= middle) },
  ].flatMap(({ id, label, list }) => {
    const changes = list.flatMap((d) => model.days.get(d.date)?.change ?? []);
    return changes.length ? [changeRow(model.enough, id, label, changes)] : [];
  });
  return [
    panel(
      'weeks',
      'Distraction by week',
      'The share of tracked device time that went to distractions, over the last 8 weeks.',
      [...weeks]
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .map(([monday, list]) => {
          const lost = sum(list.map((d) => d.lostSeconds));
          const all = sum(list.map((d) => d.trackedSeconds));
          return row(monday, `Week of ${dateName(monday)}`, percent(Math.min(1, lost / all)), {
            note: `${hours(lost * 1000)} of ${hours(all * 1000)} · ${count(list.length, 'day')}`,
            score: -Math.min(1, lost / all),
            thin: list.length < 3,
          });
        }),
      'Collect has not tracked anything yet.',
    ),
    panel(
      'sources',
      'What takes your attention',
      'Over the same 8 weeks.',
      [...labels]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, s]) => row(label, label, hours(s * 1000), { score: s / most })),
    ),
    panel(
      'mood',
      'Distraction and mood',
      'Mood change on your more and less distracted days.',
      moodRows,
      'Log feelings on days Collect is tracking.',
    ),
  ];
}

export function recordPanels(model: Model, notes: NoteInfo[]): StatPanel[] {
  const hoursOn = new Map<string, number>();
  for (const p of model.parts) {
    if (!p.goalId) continue;
    for (const g of model.lineage(p.goalId)) hoursOn.set(g, (hoursOn.get(g) ?? 0) + p.ms);
  }
  const written = new Map<string, number>();
  const months = new Map<string, number>();
  for (const n of notes) {
    const date = model.dateOf(n.updatedAt);
    if (model.since && date < model.since) continue;
    months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) ?? 0) + 1);
    for (const id of new Set(n.goalIds.flatMap((g) => model.lineage(g)))) {
      written.set(id, (written.get(id) ?? 0) + 1);
    }
  }
  const { goals } = model.data;
  const most = Math.max(1, ...months.values());
  return [
    panel(
      'goals',
      'Notes and time by goal',
      'Notes linked to each goal, next to the time tracked on it.',
      goals
        .filter((g) => written.has(g.id))
        .sort((a, b) => (written.get(b.id) ?? 0) - (written.get(a.id) ?? 0))
        .map((g) =>
          row(g.id, g.name, count(written.get(g.id) ?? 0, 'note'), {
            note: `${hours(hoursOn.get(g.id) ?? 0)} tracked`,
            thin: (written.get(g.id) ?? 0) < 3,
          }),
        ),
      'Link notes to goals and they show up here.',
    ),
    panel(
      'unwritten',
      'Time with no notes',
      'Goals with hours on them and nothing written.',
      goals
        .filter((g) => !written.has(g.id) && (hoursOn.get(g.id) ?? 0) > 0)
        .sort((a, b) => (hoursOn.get(b.id) ?? 0) - (hoursOn.get(a.id) ?? 0))
        .slice(0, 8)
        .map((g) => row(g.id, g.name, hours(hoursOn.get(g.id) ?? 0))),
    ),
    panel(
      'months',
      'Notes by month',
      'Counted in the month each was last changed.',
      [...months]
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .slice(0, 12)
        .map(([m, n]) => row(m, monthName(m), count(n, 'note'), { score: n / most })),
    ),
  ];
}
