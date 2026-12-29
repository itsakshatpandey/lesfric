import type {
  GoalNotesResponse,
  GoalStatsResponse,
  StatsQuery,
  TaskTotalsResponse,
} from '@lesfric/contracts';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  startOfDayInZone,
  toDateStringInZone,
  todayIn,
  type DateString,
} from '../../../../shared/time/dates.js';
import type { CommitApi } from '../../commit/index.js';
import { bucketEdges, focusOver, msWithin, type BucketUnit } from '../domain/buckets.js';
import { taskWeights } from '../domain/shares.js';
import type { TimeEntry } from '../domain/types.js';
import type { EntryRepository } from '../repositories/entry.repository.js';

function label(date: DateString, unit: BucketUnit): string {
  if (unit === 'year') return date.slice(0, 4);
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    ...(unit === 'day' ? { day: 'numeric' } : { year: '2-digit' }),
  }).format(Date.parse(`${date}T00:00:00Z`));
  // "Dec ’26", which can't be read as the 26th.
  return unit === 'day' ? name : name.replace(' ', ' ’');
}

const minutes = (ms: number) => Math.round(ms / 60_000);

export class StatsService {
  constructor(
    private readonly entries: EntryRepository,
    private readonly commit: CommitApi,
    private readonly clock: Clock,
  ) {}

  /** All the time ever tracked on each task, which is what goal progress is measured in. */
  async taskTotals(ctx: RequestContext): Promise<TaskTotalsResponse> {
    const totals = await this.entries.msPerTask(ctx.userId, this.clock.now());
    return [...totals].map(([taskId, ms]) => ({ taskId, minutes: minutes(ms) }));
  }

  /** What was written on the time spent on any task in the goal's subtree. */
  async notesForGoal(ctx: RequestContext, goalId: string): Promise<GoalNotesResponse> {
    const scope = await this.commit.goalScope(ctx, goalId);
    const taskIds = [...scope.tasks.map((t) => t.id), ...scope.children.flatMap((c) => c.taskIds)];
    const now = this.clock.now();
    const written = (await this.entries.listForTasks(ctx.userId, taskIds, new Date(0), now))
      .filter((e) => e.description?.trim())
      .sort((a, b) => b.start.getTime() - a.start.getTime());
    const inScope = new Set(taskIds);
    const tasks = await this.commit.describeTasks(
      ctx,
      written.flatMap((e) => e.taskIds.filter((id) => inScope.has(id))),
    );
    return written.map((e) => ({
      id: e.id,
      start: e.start.toISOString(),
      end: e.end?.toISOString() ?? null,
      title: e.title,
      description: e.description ?? '',
      // Only this goal's share of an entry that was also on other work.
      tasks: e.taskIds.flatMap((id) => {
        const task = inScope.has(id) ? tasks.get(id) : undefined;
        return task ? [{ id, name: task.name, goalName: task.goalName }] : [];
      }),
    }));
  }

  /** Time spent on every task in the goal's subtree, over time and by where it went. */
  async forGoal(
    ctx: RequestContext,
    goalId: string,
    { range, offset }: StatsQuery,
  ): Promise<GoalStatsResponse> {
    const scope = await this.commit.goalScope(ctx, goalId);
    const now = this.clock.now();
    const today = todayIn(ctx.timezone, this.clock);
    const taskIds = [...scope.tasks.map((t) => t.id), ...scope.children.flatMap((c) => c.taskIds)];

    const inScope = new Set(taskIds);
    /** The part of an entry's time that is this goal's: each of its tasks has an equal share. */
    const shareOf = (entry: TimeEntry) =>
      taskWeights(entry).reduce(
        (sum, weight, i) => sum + (inScope.has(entry.taskIds[i] ?? '') ? weight : 0),
        0,
      );
    // All time starts at the first record, so it has to be read before the buckets are known.
    const everything =
      range === 'all'
        ? await this.entries.listForTasks(ctx.userId, taskIds, new Date(0), now)
        : null;
    const earliest = everything?.reduce((min, e) => (e.start < min ? e.start : min), now);
    const { unit, dates } = bucketEdges(
      range,
      offset,
      today,
      earliest && toDateStringInZone(earliest, ctx.timezone),
    );
    const edges = dates.map((d) => startOfDayInZone(d, ctx.timezone));
    const from = edges[0] as Date;
    const to = edges.at(-1) as Date;
    const entries = everything ?? (await this.entries.listForTasks(ctx.userId, taskIds, from, to));

    const series = dates.slice(0, -1).map((date, i) => {
      const parts = entries.map((e) => ({
        ms: msWithin(e, edges[i] as Date, edges[i + 1] as Date, now) * shareOf(e),
        focus: e.focus,
      }));
      return {
        label: label(date, unit),
        minutes: minutes(parts.reduce((sum, p) => sum + p.ms, 0)),
        focus: focusOver(parts).focus,
      };
    });
    const overall = focusOver(
      entries.map((e) => ({
        ms: msWithin(e, from, to, now) * shareOf(e),
        focus: e.focus,
      })),
    );

    const perTask = new Map<string, number>();
    let total = 0;
    for (const entry of entries) {
      const ms = msWithin(entry, from, to, now);
      total += ms * shareOf(entry);
      const weights = taskWeights(entry);
      entry.taskIds.forEach((id, i) => {
        perTask.set(id, (perTask.get(id) ?? 0) + ms * (weights[i] ?? 0));
      });
    }
    const sumOf = (ids: string[]) => ids.reduce((sum, id) => sum + (perTask.get(id) ?? 0), 0);
    const slices =
      scope.children.length > 0
        ? [
            ...scope.children.map((c) => ({ id: c.id, name: c.name, ms: sumOf(c.taskIds) })),
            { id: goalId, name: 'Directly on this goal', ms: sumOf(scope.tasks.map((t) => t.id)) },
          ]
        : scope.tasks.map((t) => ({ id: t.id, name: t.name, ms: perTask.get(t.id) ?? 0 }));

    return {
      totalMinutes: minutes(total),
      series,
      focus: overall.focus,
      distractedMinutes: minutes(overall.distractedMs),
      measuredMinutes: minutes(overall.measuredMs),
      breakdown: slices
        .map(({ id, name, ms }) => ({ id, name, minutes: minutes(ms) }))
        .filter((s) => s.minutes > 0)
        .sort((a, b) => b.minutes - a.minutes),
    };
  }
}
