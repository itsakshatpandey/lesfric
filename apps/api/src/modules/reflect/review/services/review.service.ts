import type {
  PlanRequest,
  TargetChange,
  TargetRequestSchema,
  WeekChoice,
  WeekPerson,
  WeekReview,
  WeekTarget,
} from '@lesfric/contracts';
import type { z } from 'zod';
import { ConflictError, NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  addDays,
  dayOfWeek,
  startOfDayInZone,
  todayIn,
  toDateStringInZone,
} from '../../../../shared/time/dates.js';
import {
  categoryShares,
  chains,
  median,
  minutesIn,
  type Minutes,
  type Span,
} from '../domain/pace.js';
import { byDay, covered, lineOf, related } from '../domain/targets.js';
import type { StoredChange, StoredTarget } from '../domain/types.js';
import type { ReviewChronicle, ReviewCommit, ReviewConnect } from '../ports.js';
import type { ReviewRepository } from '../repositories/review.repository.js';

/** How many earlier weeks a typical week is worked out from. */
const HISTORY = 4;
/** With fewer weeks than this behind it, there is no "usual" yet. */
const MIN_WEEKS = 2;
/** How far back seeing someone is looked at. */
const PEOPLE_DAYS = 84;
/** No person is offered before Thursday. */
const PEOPLE_FROM_DAY = 4;
/** With fewer past targets than this, there is no usual share of them reached. */
const MIN_TARGETS = 4;
/** No reminders are offered before Wednesday. */
const OFFER_FROM_DAY = 3;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** A paused goal can still be planned for; an achieved or abandoned one can't. */
const unfinished = (status: string | undefined) => status === 'active' || status === 'paused';

export const mondayOf = (date: string) => addDays(date, 1 - dayOfWeek(date));

export class ReviewService {
  constructor(
    private readonly repo: ReviewRepository,
    private readonly commit: ReviewCommit,
    private readonly chronicle: ReviewChronicle,
    private readonly connect: ReviewConnect,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async week(ctx: RequestContext, date: string): Promise<WeekReview> {
    const week = mondayOf(date);
    const lastWeek = addDays(week, -7);
    const today = todayIn(ctx.timezone, this.clock);
    const now = this.clock.now().getTime();
    const firstWeek = addDays(week, -7 * HISTORY);
    const [goals, categories, openTasks, people, met, targets, changes, reviewed, plans, written] =
      await Promise.all([
        this.commit.outline(ctx.userId),
        this.chronicle.categories(ctx),
        this.commit.openTasks(ctx.userId),
        this.connect.people(ctx.userId),
        this.connect.interactions(ctx.userId),
        this.repo.targets(ctx.userId, firstWeek, week),
        this.repo.changes(ctx.userId, firstWeek, week),
        this.repo.isReviewed(ctx.userId, lastWeek),
        this.repo.plans(ctx.userId),
        this.repo.written(ctx.userId, lastWeek, week),
      ]);
    const start = (monday: string) => startOfDayInZone(monday, ctx.timezone).getTime();
    const spans = await this.spans(ctx, addDays(week, -PEOPLE_DAYS), week);
    const taskGoals = chains(goals);
    const byId = new Map(goals.map((g) => [g.id, g]));
    const weekOf = (monday: string): Minutes =>
      minutesIn(spans, taskGoals, start(monday), start(monday) + WEEK_MS);
    const categoryOf = categoryShares(spans, byId, taskGoals, start);

    const earlier = Array.from({ length: HISTORY }, (_, i) => addDays(week, -7 * (i + 1)));
    // Newest first. A week with nothing tracked at all is a week the app wasn't used.
    const past = new Map(
      earlier.map((monday) => [monday, { goals: weekOf(monday), categories: categoryOf(monday) }]),
    );
    const known = [...past.values()].filter((w) => w.goals.total > 0);
    const usual = (of: (w: (typeof known)[number]) => number) =>
      known.length < MIN_WEEKS ? null : Math.round(median(known.map(of)));
    const current = weekOf(week);
    const currentCategories = categoryOf(week);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    const daily = dates.map((d) => ({
      goals: minutesIn(spans, taskGoals, start(d), start(d) + DAY_MS).focused,
      categories: categoryOf(d, 1),
    }));
    const done = (
      kind: string,
      id: string,
      w = { goals: current, categories: currentCategories },
    ) =>
      kind === 'category' ? (w.categories.get(id)?.focused ?? 0) : (w.goals.focused.get(id) ?? 0);

    const thisWeek = targets.filter(
      (t) =>
        t.week === week &&
        (t.kind === 'goal'
          ? byId.has(t.goalId)
          : t.kind === 'category'
            ? categories.some((c) => c.id === t.goalId)
            : t.kind === 'person'
              ? people.some((p) => p.id === t.goalId)
              : true),
    );
    const nameOf = (kind: string, id: string) =>
      kind === 'goal'
        ? byId.get(id)?.name
        : kind === 'category'
          ? categories.find((c) => c.id === id)?.name
          : kind === 'person'
            ? people.find((p) => p.id === id)?.name
            : 'Time with people';
    const kindOf = (id: string): StoredTarget['kind'] =>
      id === 'people'
        ? 'people'
        : byId.has(id)
          ? 'goal'
          : categories.some((c) => c.id === id)
            ? 'category'
            : 'person';

    // People: who was around on which days.
    const personDays = new Map<string, Set<string>>();
    const personMs = new Map<string, number>();
    const personGoals = new Map<string, Set<string>>();
    const together: { start: number; end: number }[] = [];
    const weekStart = start(week);
    const weekEnd = weekStart + WEEK_MS;
    const addDay = (personId: string, day: string) => {
      personDays.set(personId, (personDays.get(personId) ?? new Set()).add(day));
    };
    const dayOf = (at: number) => toDateStringInZone(new Date(at), ctx.timezone);
    const timed = (ids: readonly string[], a: number, b: number) => {
      if (ids.length === 0) return;
      together.push({ start: a, end: b });
      const inWeek = Math.min(b, weekEnd) - Math.max(a, weekStart);
      for (const id of ids) {
        addDay(id, dayOf(a));
        if (inWeek > 0) personMs.set(id, (personMs.get(id) ?? 0) + inWeek);
      }
    };
    for (const s of spans) {
      timed(s.personIds, s.start, s.end);
      if (s.end <= weekStart || s.start >= weekEnd) continue;
      for (const id of s.personIds) {
        const shared = personGoals.get(id) ?? new Set<string>();
        for (const taskId of s.taskIds) {
          const goalId = taskGoals.get(taskId)?.[0];
          if (goalId) shared.add(goalId);
        }
        personGoals.set(id, shared);
      }
    }
    for (const i of met) {
      if (i.start) timed(i.personIds, i.start.getTime(), (i.end ?? i.start).getTime());
      else if (i.date) for (const id of i.personIds) addDay(id, i.date);
    }
    const sunday = addDays(week, 6);
    const seenBy = sunday < today ? sunday : today;
    const since = addDays(seenBy, -PEOPLE_DAYS);
    const daysBetween = (a: string, b: string) =>
      Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
    const persons: WeekPerson[] = people.map((p) => {
      const days = [...(personDays.get(p.id) ?? [])].filter((d) => d > since && d <= seenBy).sort();
      const gaps = days.slice(1).map((d, i) => daysBetween(days[i] as string, d));
      const last = days.at(-1);
      return {
        id: p.id,
        name: p.name,
        seen: days.some((d) => d >= week),
        days: days.filter((d) => d >= week).map((d) => dayOfWeek(d)),
        goalIds: [...(personGoals.get(p.id) ?? [])],
        minutes: Math.round((personMs.get(p.id) ?? 0) / 60_000),
        timesSeen: days.length,
        daysSince: last ? daysBetween(last, seenBy) : null,
        usualGapDays: gaps.length >= 2 ? Math.round(median(gaps)) : null,
      };
    });
    const peopleMinutes = (monday: string) =>
      Math.round(
        covered(
          together.map((t) => ({
            start: Math.max(t.start, start(monday)),
            end: Math.max(
              Math.max(t.start, start(monday)),
              Math.min(t.end, start(monday) + WEEK_MS),
            ),
          })),
        ) / 60_000,
      );
    const peopleKnown = [...past]
      .filter(([, w]) => w.goals.total > 0)
      .map(([m]) => peopleMinutes(m));
    const usualPeople = peopleKnown.length < MIN_WEEKS ? null : Math.round(median(peopleKnown));
    const withPeople = peopleMinutes(week);

    const logOf = (monday: string, id: string) =>
      changes.filter((c) => c.week === monday && c.goalId === id && c.kind !== 'dismissed');
    const daysOf = (monday: string, id: string) =>
      byDay(logOf(monday, id), (at) => dayOf(Date.parse(at)));
    const kept = thisWeek.map((t) => t.goalId);
    const dropped = [...new Set(changes.filter((c) => c.week === week).map((c) => c.goalId))]
      .filter((id) => !kept.includes(id) && daysOf(week, id).days.length > 0)
      .filter((id) => nameOf(kindOf(id), id) !== undefined);
    const shortWeeks = (kind: string, id: string) => {
      let run = 0;
      for (const [monday, minutes] of past) {
        const t = targets.find((x) => x.week === monday && x.goalId === id);
        if (!t?.minutes || done(kind, id, minutes) >= t.minutes) break;
        run += 1;
      }
      return run;
    };
    const view = (id: string): WeekTarget => {
      const target = thisWeek.find((t) => t.goalId === id);
      const kind = target?.kind ?? kindOf(id);
      const log = daysOf(week, id);
      const tracked =
        kind === 'goal'
          ? (current.byGoal.get(id) ?? 0)
          : kind === 'category'
            ? (currentCategories.get(id)?.tracked ?? 0)
            : kind === 'people'
              ? withPeople
              : (persons.find((p) => p.id === id)?.minutes ?? 0);
      return {
        kind,
        id,
        name: nameOf(kind, id) ?? '',
        minutes: target?.minutes ?? 0,
        firstMinutes: log.first,
        lines: target?.lines ?? [],
        main: target?.main ?? false,
        dropped: !target,
        trackedMinutes: Math.round(tracked),
        focusedMinutes: Math.round(
          kind === 'goal' || kind === 'category' ? done(kind, id) : tracked,
        ),
        shortWeeks: shortWeeks(kind, id),
        changes: log.days.map(({ at, kind: change, fromMinutes, toMinutes, doneMinutes }) => ({
          at,
          kind: change as TargetChange['kind'],
          fromMinutes,
          toMinutes,
          doneMinutes,
        })),
      };
    };
    const views = [...kept, ...dropped].map(view);

    const goalPicks = thisWeek.filter((t) => t.kind === 'goal').map((t) => t.goalId);
    const categoryPicks = new Set(
      thisWeek.filter((t) => t.kind === 'category').map((t) => t.goalId),
    );
    // Nothing is counted twice: not under a targeted category, nor under another targeted goal.
    const counted = views.filter(
      (t) =>
        !t.dropped &&
        (t.kind === 'category' ||
          (t.kind === 'goal' &&
            !categoryPicks.has(byId.get(t.id)?.categoryId ?? '') &&
            !goalPicks.some((g) => g !== t.id && lineOf(byId, t.id).includes(g)))),
    );
    const sum = (of: (t: WeekTarget) => number) => counted.reduce((a, t) => a + of(t), 0);
    const split = dates.map(() => ({ planned: 0, unplanned: 0 }));
    const pieces = spans.flatMap((s) =>
      dates.flatMap((d, i) => {
        const minutes = (Math.min(s.end, start(d) + DAY_MS) - Math.max(s.start, start(d))) / 60_000;
        return minutes > 0 ? [{ s, minutes, day: split[i] as (typeof split)[number] }] : [];
      }),
    );
    for (const { s, minutes, day: own } of pieces) {
      for (const [i, taskId] of s.taskIds.entries()) {
        const chain = taskGoals.get(taskId);
        if (!chain) continue;
        const targeted =
          chain.some((id) => goalPicks.includes(id)) ||
          categoryPicks.has(byId.get(chain[0] as string)?.categoryId ?? '');
        own[targeted ? 'planned' : 'unplanned'] +=
          minutes * (s.taskWeights[i] ?? 0) * ((s.focus ?? 100) / 100);
      }
    }

    const reached = [...past].flatMap(([monday, minutes]) =>
      [...new Set(changes.filter((c) => c.week === monday).map((c) => c.goalId))].flatMap((id) => {
        const { first } = daysOf(monday, id);
        const kind = kindOf(id);
        return first && (kind === 'goal' || kind === 'category')
          ? [(done(kind, id, minutes) / first) * 100]
          : [];
      }),
    );

    const lastTargets = targets.filter((t) => t.week === lastWeek);
    const taskName = new Map(openTasks.map((t) => [t.id, t.name]));
    const latestTask = (under: (taskId: string) => boolean) => {
      let found: { id: string; name: string } | null = null;
      let at = -Infinity;
      for (const s of spans) {
        if (s.start <= at) continue;
        const id = s.taskIds.find((t) => taskName.has(t) && under(t));
        if (!id) continue;
        found = { id, name: taskName.get(id) as string };
        at = s.start;
      }
      return found;
    };
    const suggested = (id: string, usualMinutes: number | null) => {
      const before = lastTargets.find((t) => t.goalId === id)?.minutes;
      return before ?? Math.max(60, Math.round((usualMinutes ?? 0) / 30) * 30);
    };
    const goalChoices: WeekChoice[] = goals
      .filter((g) => unfinished(g.status) || goalPicks.includes(g.id))
      .map((g) => {
        const usualMinutes = usual((w) => w.goals.byGoal.get(g.id) ?? 0);
        return {
          id: g.id,
          name: g.name,
          parentId: g.parentGoalId,
          categoryId: g.categoryId,
          trackedMinutes: Math.round(current.byGoal.get(g.id) ?? 0),
          focusedMinutes: Math.round(current.focused.get(g.id) ?? 0),
          byDay: daily.map((d) => Math.round(d.goals.get(g.id) ?? 0)),
          usualMinutes,
          suggestedMinutes: suggested(g.id, usualMinutes),
          blockedBy: goalPicks.find((id) => related(byId, id, g.id)) ?? null,
          task: latestTask((t) => taskGoals.get(t)?.includes(g.id) ?? false),
        };
      });
    const categoryChoices: WeekChoice[] = categories.map((c) => {
      const usualMinutes = usual((w) => w.categories.get(c.id)?.tracked ?? 0);
      return {
        id: c.id,
        name: c.name,
        parentId: null,
        categoryId: c.id,
        trackedMinutes: Math.round(currentCategories.get(c.id)?.tracked ?? 0),
        focusedMinutes: Math.round(currentCategories.get(c.id)?.focused ?? 0),
        byDay: daily.map((d) => Math.round(d.categories.get(c.id)?.focused ?? 0)),
        usualMinutes,
        suggestedMinutes: suggested(c.id, usualMinutes),
        blockedBy: null,
        task: null,
      };
    });

    const previous = lastTargets
      .filter((t) => !kept.includes(t.goalId) && nameOf(t.kind, t.goalId) !== undefined)
      .filter(
        (t) =>
          t.kind !== 'goal' ||
          (unfinished(byId.get(t.goalId)?.status) &&
            !goalPicks.some((id) => related(byId, id, t.goalId))),
      )
      .map((t) => ({
        kind: t.kind,
        id: t.goalId,
        name: nameOf(t.kind, t.goalId) ?? '',
        minutes: t.minutes,
        // Words carry over, ticks don't.
        lines: t.lines.map((l) => ({ text: l.text, done: false })),
      }));

    const day = Math.min(7, Math.max(1, Math.floor((now - weekStart) / DAY_MS) + 1));
    const tomorrow = addDays(today, 1);
    const open = (id: string) =>
      !changes.some((c) => c.week === week && c.goalId === id && c.kind === 'dismissed');
    const usualMinute = (own: readonly Span[]) => {
      const starts = own.map((s) =>
        Math.floor((s.start - startOfDayInZone(dayOf(s.start), ctx.timezone).getTime()) / 60_000),
      );
      return starts.length ? Math.round(median(starts) / 15) * 15 : null;
    };
    const offers: WeekReview['offers'] = [];
    if (week === mondayOf(today) && day < 7) {
      for (const t of counted) {
        const kind = t.kind === 'category' ? 'category' : 'goal';
        const behind = t.focusedMinutes < (t.minutes * (now - weekStart)) / WEEK_MS / 2;
        const planned = plans.some(
          (p) =>
            (p.goalId === t.id || p.label === `Work on ${t.name}`) &&
            p.until !== null &&
            p.until >= today,
        );
        if (day < OFFER_FROM_DAY || !behind || !open(t.id) || planned) continue;
        const under = (taskId: string) => taskGoals.get(taskId)?.includes(t.id) ?? false;
        offers.push({
          kind,
          id: t.id,
          name: t.name,
          targetMinutes: t.minutes,
          focusedMinutes: t.focusedMinutes,
          usualMinute: usualMinute(spans.filter((s) => s.taskIds.some(under))),
          taskId: latestTask(under)?.id ?? null,
          date: tomorrow,
        });
      }
      for (const t of views.filter((v) => v.kind === 'person' && !v.dropped)) {
        const person = persons.find((p) => p.id === t.id);
        const planned = plans.some(
          (p) => p.label === `Make time for ${t.name}` && p.until !== null && p.until >= today,
        );
        if (day < PEOPLE_FROM_DAY || person?.seen || !open(t.id) || planned) continue;
        offers.push({
          kind: 'person',
          id: t.id,
          name: t.name,
          targetMinutes: 0,
          focusedMinutes: 0,
          usualMinute: usualMinute(spans.filter((s) => s.personIds.includes(t.id))),
          taskId: null,
          date: tomorrow,
        });
      }
    }

    const writtenIn = (monday: string) =>
      written
        .filter((w) => w.week === monday && categories.some((c) => c.id === w.categoryId))
        .map(({ categoryId, text }) => ({ categoryId, text }));

    // Nothing to review in a week with no targets and nothing tracked.
    const worthReviewing =
      lastTargets.length > 0 ||
      written.some((w) => w.week === lastWeek) ||
      (past.get(lastWeek)?.goals.total ?? 0) > 0;

    return {
      week,
      day: now >= weekEnd ? 7 : day,
      targets: views,
      total: {
        targetMinutes: sum((t) => t.minutes),
        countedMinutes: sum((t) => Math.min(t.minutes, t.focusedMinutes)),
        trackedMinutes: sum((t) => t.trackedMinutes),
        unplannedMinutes: Math.round(split.reduce((a, d) => a + d.unplanned, 0)),
      },
      days: split.map((d) => ({
        planned: Math.round(d.planned),
        unplanned: Math.round(d.unplanned),
      })),
      goals: goalChoices,
      categories: categoryChoices,
      people: persons,
      peopleTime: { minutes: withPeople, usualMinutes: usualPeople },
      totalMinutes: Math.round(current.total),
      usualMinutes: usual((w) => w.goals.onGoals),
      usualShare: reached.length < MIN_TARGETS ? null : Math.round(median(reached)),
      previous,
      written: writtenIn(week),
      writtenBefore: writtenIn(lastWeek),
      offers,
      last: { week: lastWeek, pending: !reviewed && worthReviewing },
    };
  }

  private async spans(ctx: RequestContext, from: string, lastMonday: string) {
    const now = this.clock.now().getTime();
    const entries = await this.chronicle.listEntries(ctx, {
      from: startOfDayInZone(from, ctx.timezone),
      to: startOfDayInZone(addDays(lastMonday, 7), ctx.timezone),
    });
    return entries.map((e) => ({
      start: e.start.getTime(),
      end: e.end?.getTime() ?? now,
      focus: e.focus,
      categoryId: e.categoryId,
      personIds: e.personIds,
      taskIds: e.taskIds,
      taskWeights: e.taskWeights,
    }));
  }

  /** Focused minutes on a pick in a week so far, to log beside a change. */
  private async focusedOn(ctx: RequestContext, id: string, week: string) {
    const [goals, spans] = await Promise.all([
      this.commit.outline(ctx.userId),
      this.spans(ctx, week, week),
    ]);
    const start = (monday: string) => startOfDayInZone(monday, ctx.timezone).getTime();
    const chain = chains(goals);
    const minutes = minutesIn(spans, chain, start(week), start(week) + WEEK_MS);
    const category = categoryShares(spans, new Map(goals.map((g) => [g.id, g])), chain, start);
    return Math.round(minutes.focused.get(id) ?? category(week).get(id)?.focused ?? 0);
  }

  private async log(
    ctx: RequestContext,
    change: Omit<StoredChange, 'at' | 'doneMinutes'>,
  ): Promise<void> {
    await this.repo.logChange(ctx.userId, this.ids.next(), {
      ...change,
      at: this.clock.now().toISOString(),
      doneMinutes: await this.focusedOn(ctx, change.goalId, change.week),
    });
  }

  private async targetOf(ctx: RequestContext, id: string, week: string) {
    const all = await this.repo.targets(ctx.userId, week, week);
    return { all, own: all.find((t) => t.goalId === id) };
  }

  async setTarget(
    ctx: RequestContext,
    id: string,
    date: string,
    input: z.output<typeof TargetRequestSchema>,
  ) {
    const week = mondayOf(date);
    const { all, own } = await this.targetOf(ctx, id, week);
    if (input.kind === 'goal') {
      await this.commit.assertGoalsExist(ctx.userId, [id]);
      const goals = new Map((await this.commit.outline(ctx.userId)).map((g) => [g.id, g]));
      const clash = all.find((t) => t.kind === 'goal' && related(goals, t.goalId, id));
      if (clash) {
        throw new ConflictError(
          'related_target',
          `“${goals.get(clash.goalId)?.name ?? 'Another goal'}” is already picked this week. ` +
            'A goal and one above or below it can’t both be.',
        );
      }
    } else if (input.kind === 'category') {
      const found = (await this.chronicle.categories(ctx)).some((c) => c.id === id);
      if (!found) throw new NotFoundError('Category', id);
    } else if (input.kind === 'person') {
      const found = (await this.connect.people(ctx.userId)).some((p) => p.id === id);
      if (!found) throw new NotFoundError('Person', id);
    }
    if (input.main) await this.repo.clearMain(ctx.userId, week);
    await this.repo.saveTarget(ctx.userId, this.ids.next(), { goalId: id, week, ...input });
    if (own && own.minutes === input.minutes) return;
    await this.log(ctx, {
      goalId: id,
      week,
      kind: own ? 'changed' : 'added',
      fromMinutes: own?.minutes ?? null,
      toMinutes: input.minutes,
    });
  }

  async removeTarget(ctx: RequestContext, id: string, date: string) {
    const week = mondayOf(date);
    const { own } = await this.targetOf(ctx, id, week);
    if (!own) throw new NotFoundError('Target', id);
    await this.log(ctx, {
      goalId: id,
      week,
      kind: 'removed',
      fromMinutes: own.minutes,
      toMinutes: null,
    });
    await this.repo.deleteTarget(ctx.userId, id, week);
  }

  /** Saves what is planned for a category in words, or clears it. */
  async write(ctx: RequestContext, categoryId: string, date: string, text: string) {
    const week = mondayOf(date);
    if (!text) {
      await this.repo.deleteWritten(ctx.userId, categoryId, week);
      return;
    }
    const found = (await this.chronicle.categories(ctx)).some((c) => c.id === categoryId);
    if (!found) throw new NotFoundError('Category', categoryId);
    await this.repo.saveWritten(ctx.userId, this.ids.next(), { categoryId, week, text });
  }

  async dismissOffer(ctx: RequestContext, id: string, date: string) {
    await this.log(ctx, {
      goalId: id,
      week: mondayOf(date),
      kind: 'dismissed',
      fromMinutes: null,
      toMinutes: null,
    });
  }

  async finishReview(ctx: RequestContext, date: string) {
    await this.repo.markReviewed(
      ctx.userId,
      this.ids.next(),
      mondayOf(date),
      this.clock.now().toISOString(),
    );
  }

  plans(ctx: RequestContext) {
    return this.repo.plans(ctx.userId);
  }

  addPlan(ctx: RequestContext, plan: PlanRequest) {
    return this.repo.addPlan(ctx.userId, this.ids.next(), plan);
  }

  async updatePlan(ctx: RequestContext, id: string, plan: PlanRequest) {
    const saved = await this.repo.updatePlan(ctx.userId, id, plan);
    if (!saved) throw new NotFoundError('Plan', id);
    return saved;
  }

  async deletePlan(ctx: RequestContext, id: string) {
    if (!(await this.repo.deletePlan(ctx.userId, id))) throw new NotFoundError('Plan', id);
  }

  /** The local date now, for callers that have none. */
  today(ctx: RequestContext) {
    return toDateStringInZone(this.clock.now(), ctx.timezone);
  }
}
