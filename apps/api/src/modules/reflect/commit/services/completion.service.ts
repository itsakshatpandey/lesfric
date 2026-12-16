import type { CompletionListQuery, CreateCompletionRequest } from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { todayIn, type DateString } from '../../../../shared/time/dates.js';
import { missedDates, scheduledDates } from '../domain/recurrence.js';
import type { Recurrence, Task, TaskCompletion } from '../domain/types.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';
import type { ActivityService } from './activity.service.js';

type RecurringTask = Task & { recurrence: Recurrence; startsOn: DateString };

export interface CompletionHistory {
  completions: TaskCompletion[];
  scheduledDates: DateString[];
  missedDates: DateString[];
}

export class CompletionService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly activity: ActivityService,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(
    ctx: RequestContext,
    taskId: string,
    { from, to }: CompletionListQuery,
  ): Promise<CompletionHistory> {
    const task = await this.loadRecurring(ctx, taskId);
    const completions = await this.completions.list(ctx.userId, taskId, from, to);
    const scheduled = scheduledDates(task.recurrence, task.startsOn, from, to);
    const done = new Set(completions.map((c) => c.date));
    return {
      completions,
      scheduledDates: scheduled,
      missedDates: missedDates(scheduled, done, todayIn(ctx.timezone, this.clock)),
    };
  }

  /** The date doesn't have to be a scheduled day: doing it on another day still counts. */
  async create(
    ctx: RequestContext,
    taskId: string,
    input: CreateCompletionRequest,
  ): Promise<TaskCompletion> {
    const today = todayIn(ctx.timezone, this.clock);
    const date = input.date ?? today;
    return this.uow.run(async (tx) => {
      const task = await this.loadRecurring(ctx, taskId, tx);
      if (task.status === 'cancelled') {
        throw new ConflictError('TASK_CANCELLED', 'This task is cancelled');
      }
      if (date > today) {
        throw new ValidationError('A task cannot be completed in the future', {
          reason: 'DATE_IN_FUTURE',
        });
      }
      if (date < task.startsOn) {
        throw new ValidationError('The date is before the task starts', {
          reason: 'DATE_BEFORE_START',
        });
      }
      const completion = await this.completions.create(
        { id: this.ids.next(), userId: ctx.userId, taskId, date, note: input.note ?? null },
        tx,
      );
      await this.refreshCache(ctx, taskId, tx);
      await this.activity.recordForTask(ctx, taskId, this.clock.now(), tx);
      return completion;
    });
  }

  /** Undoing a completion doesn't undo the goal reactivation it may have caused. */
  async delete(ctx: RequestContext, taskId: string, date: DateString): Promise<void> {
    await this.uow.run(async (tx) => {
      await this.loadRecurring(ctx, taskId, tx);
      if (!(await this.completions.delete(ctx.userId, taskId, date, tx))) {
        throw new NotFoundError('Completion');
      }
      await this.refreshCache(ctx, taskId, tx);
    });
  }

  private async refreshCache(ctx: RequestContext, taskId: string, tx: Tx): Promise<void> {
    const { count, lastDate } = await this.completions.stats(ctx.userId, taskId, tx);
    await this.tasks.setCompletionCache(
      ctx.userId,
      taskId,
      { completionCount: count, lastCompletedOn: lastDate },
      tx,
    );
  }

  private async loadRecurring(ctx: RequestContext, id: string, tx?: Tx): Promise<RecurringTask> {
    const task = await this.tasks.findById(ctx.userId, id, tx);
    if (!task) throw new NotFoundError('Task', id);
    const { recurrence, startsOn } = task;
    if (task.kind !== 'recurring' || !recurrence || !startsOn) {
      throw new ConflictError('NOT_RECURRING', 'This task is not a recurring task');
    }
    return { ...task, recurrence, startsOn };
  }
}
