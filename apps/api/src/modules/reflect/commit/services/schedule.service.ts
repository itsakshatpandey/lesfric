import type {
  CalendarResponse,
  CreateScheduledTaskRequest,
  PatchScheduledTaskRequest,
  ScheduledTaskResponse,
  ScheduleQuery,
} from '@lesfric/contracts';
import { NotFoundError, ValidationError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import { eachDay } from '../../../../shared/time/dates.js';
import { isScheduledOn } from '../domain/recurrence.js';
import { timesProblem, type ScheduledTask } from '../domain/schedule.js';
import { isTaskFinished } from '../domain/status.js';
import type { Task } from '../domain/types.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { ScheduleRepository } from '../repositories/schedule.repository.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';

export type ScheduledTaskView = Omit<ScheduledTaskResponse, 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};
export type CalendarView = Omit<CalendarResponse, 'scheduled'> & {
  scheduled: ScheduledTaskView[];
};

type Info = ScheduledTaskResponse['task'];

function assertTimes(start: number | null, end: number | null): void {
  const problem = timesProblem(start, end);
  if (problem) throw new ValidationError(problem, { reason: 'INVALID_TIMES' });
}

/** Tasks put on days, and the calendar that shows them next to deadlines and repeats. */
export class ScheduleService {
  constructor(
    private readonly schedule: ScheduleRepository,
    private readonly tasks: TaskRepository,
    private readonly goals: GoalRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly ids: IdGenerator,
  ) {}

  async calendar(ctx: RequestContext, { from, to }: ScheduleQuery): Promise<CalendarView> {
    const [items, all] = await Promise.all([
      this.schedule.listBetween(ctx.userId, from, to),
      this.tasks.listAll(ctx.userId),
    ]);
    const infos = await this.describe(ctx, all);
    const days = [...eachDay(from, to)];
    const recurringIds = all.filter((t) => t.kind === 'recurring').map((t) => t.id);
    const done = new Map<string, Set<string>>();
    if (recurringIds.length > 0) {
      await Promise.all(
        days.map(async (day) => {
          done.set(day, await this.completions.existsOn(ctx.userId, recurringIds, day));
        }),
      );
    }

    const byId = new Map(all.map((t) => [t.id, t]));
    const scheduled = items.flatMap((item) => {
      const task = byId.get(item.taskId);
      const info = infos.get(item.taskId);
      if (!task || !info) return [];
      const isDone =
        task.kind === 'recurring'
          ? (done.get(item.date)?.has(task.id) ?? false)
          : task.status === 'completed';
      return [this.toView(item, info, isDone)];
    });

    const deadlines: CalendarView['deadlines'] = [];
    const recurring: CalendarView['recurring'] = [];
    for (const task of all) {
      const info = infos.get(task.id);
      if (!info || isTaskFinished(task.status)) continue;
      if (task.kind === 'one_off') {
        if (task.deadline && task.deadline >= from && task.deadline <= to) {
          deadlines.push({ date: task.deadline, task: info });
        }
      } else if (task.status === 'started' && task.recurrence && task.startsOn) {
        for (const day of days) {
          if (isScheduledOn(task.recurrence, task.startsOn, day)) {
            recurring.push({ date: day, done: done.get(day)?.has(task.id) ?? false, task: info });
          }
        }
      }
    }
    return { scheduled, deadlines, recurring };
  }

  async create(ctx: RequestContext, input: CreateScheduledTaskRequest): Promise<ScheduledTaskView> {
    const start = input.start ?? null;
    const end = input.end ?? null;
    assertTimes(start, end);
    const task = await this.tasks.findById(ctx.userId, input.taskId);
    if (!task) throw new NotFoundError('Task', input.taskId);
    // Picking a task for a day twice is the same as picking it once.
    const existing =
      start === null ? await this.schedule.findAllDay(ctx.userId, task.id, input.date) : null;
    const item =
      existing ??
      (await this.schedule.create({
        id: this.ids.next(),
        userId: ctx.userId,
        taskId: task.id,
        date: input.date,
        start,
        end,
        source: 'app',
        externalId: null,
      }));
    return this.view(ctx, item, task);
  }

  async patch(
    ctx: RequestContext,
    id: string,
    input: PatchScheduledTaskRequest,
  ): Promise<ScheduledTaskView> {
    const current = await this.schedule.findById(ctx.userId, id);
    if (!current) throw new NotFoundError('Scheduled task', id);
    assertTimes(
      input.start !== undefined ? input.start : current.start,
      input.end !== undefined ? input.end : current.end,
    );
    const updated = await this.schedule.update(ctx.userId, id, {
      ...(input.date !== undefined && { date: input.date }),
      ...(input.start !== undefined && { start: input.start }),
      ...(input.end !== undefined && { end: input.end }),
    });
    if (!updated) throw new NotFoundError('Scheduled task', id);
    const task = await this.tasks.findById(ctx.userId, updated.taskId);
    if (!task) throw new NotFoundError('Task', updated.taskId);
    return this.view(ctx, updated, task);
  }

  async delete(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.schedule.delete(ctx.userId, id))) {
      throw new NotFoundError('Scheduled task', id);
    }
  }

  private async view(ctx: RequestContext, item: ScheduledTask, task: Task) {
    const info = (await this.describe(ctx, [task])).get(task.id);
    if (!info) throw new Error('Task was not described');
    const done =
      task.kind === 'recurring'
        ? (await this.completions.existsOn(ctx.userId, [task.id], item.date)).has(task.id)
        : task.status === 'completed';
    return this.toView(item, info, done);
  }

  private toView(item: ScheduledTask, task: Info, done: boolean): ScheduledTaskView {
    const { id, date, start, end, source, createdAt, updatedAt } = item;
    return { id, date, start, end, source, task, done, createdAt, updatedAt };
  }

  private async describe(ctx: RequestContext, tasks: Task[]): Promise<Map<string, Info>> {
    const goalIds = [...new Set(tasks.flatMap((t) => t.goalId ?? []))];
    const goals = goalIds.length > 0 ? await this.goals.findByIds(ctx.userId, goalIds) : [];
    const names = new Map(goals.map((g) => [g.id, g.name]));
    return new Map(
      tasks.map((t) => [
        t.id,
        {
          id: t.id,
          name: t.name,
          kind: t.kind,
          status: t.status,
          goalId: t.goalId,
          goalName: (t.goalId && names.get(t.goalId)) || '',
          categoryId: t.categoryId,
        },
      ]),
    );
  }
}
