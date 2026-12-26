import type { GoalStatsResponse, StatsQuery, TaskTotalsResponse } from '@lesfric/contracts';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { startOfDayInZone, todayIn, type DateString } from '../../../../shared/time/dates.js';
import type { CommitApi } from '../../commit/index.js';
import { bucketEdges, focusOver, msWithin, type StatsRange } from '../domain/buckets.js';
import type { EntryRepository } from '../repositories/entry.repository.js';

function label(date: DateString, range: StatsRange): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    ...(range !== 'year' && { day: 'numeric' }),
  }).format(Date.parse(`${date}T00:00:00Z`));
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

  /** Time spent on every task in the goal's subtree, over time and by where it went. */
  async forGoal(
    ctx: RequestContext,
    goalId: string,
    { range }: StatsQuery,
  ): Promise<GoalStatsResponse> {
    const scope = await this.commit.goalScope(ctx, goalId);
    const now = this.clock.now();
    const dates = bucketEdges(range, todayIn(ctx.timezone, this.clock));
    const edges = dates.map((d) => startOfDayInZone(d, ctx.timezone));
    const from = edges[0] as Date;
    const to = edges.at(-1) as Date;

    const taskIds = [...scope.tasks.map((t) => t.id), ...scope.children.flatMap((c) => c.taskIds)];
    const entries = await this.entries.listForTasks(ctx.userId, taskIds, from, to);

    const series = dates.slice(0, -1).map((date, i) => {
      const parts = entries.map((e) => ({
        ms: msWithin(e, edges[i] as Date, edges[i + 1] as Date, now),
        focus: e.focus,
      }));
      return {
        label: label(date, range),
        minutes: minutes(parts.reduce((sum, p) => sum + p.ms, 0)),
        focus: focusOver(parts).focus,
      };
    });
    const overall = focusOver(
      entries.map((e) => ({ ms: msWithin(e, from, to, now), focus: e.focus })),
    );

    const perTask = new Map<string, number>();
    let total = 0;
    for (const entry of entries) {
      const ms = msWithin(entry, from, to, now);
      total += ms;
      if (entry.taskId) perTask.set(entry.taskId, (perTask.get(entry.taskId) ?? 0) + ms);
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
