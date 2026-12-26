import type { CategoryPort } from '../ports/category.port.js';
import type {
  BulkReassignRequest,
  CreateTaskRequest,
  GoalTasksQuery,
  OnDeadlineConflict,
  PatchTaskRequest,
  ReorderRequest,
  ReplaceTaskRequest,
  TaskSearchQuery,
} from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../../shared/errors/app-error.js';
import type { EventBus } from '../../../../shared/events/event-bus.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { toDateStringInZone, todayIn } from '../../../../shared/time/dates.js';
import { findConflicts } from '../domain/deadlines.js';
import { isScheduledOn } from '../domain/recurrence.js';
import { checkTaskTransition, initialTaskStatus, isTaskFinished } from '../domain/status.js';
import type { Goal, Task, TaskKind } from '../domain/types.js';
import type { GoalView, TaskView } from '../domain/views.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';
import type { ScheduleRepository } from '../repositories/schedule.repository.js';
import type { TaskPatch, TaskRepository } from '../repositories/task.repository.js';
import type { TimeTrackingPort } from '../ports/time-tracking.port.js';
import type { ActivityService } from './activity.service.js';
import type { DeadlineService } from './deadline.service.js';
import type { ViewResolver } from './view-resolver.js';

type ViewFilter = { dueBefore?: string | undefined; overdue?: boolean | undefined };

function matches(view: TaskView, filter: ViewFilter): boolean {
  if (filter.dueBefore && !(view.effectiveDeadline && view.effectiveDeadline <= filter.dueBefore)) {
    return false;
  }
  return filter.overdue === undefined || view.isOverdue === filter.overdue;
}

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly goals: GoalRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly deadlines: DeadlineService,
    private readonly activity: ActivityService,
    private readonly views: ViewResolver,
    private readonly uow: UnitOfWork,
    private readonly events: EventBus,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly timeTracking: TimeTrackingPort,
    private readonly schedule: ScheduleRepository,
    private readonly categories: CategoryPort,
  ) {}

  async listForGoal(ctx: RequestContext, goalId: string, query: GoalTasksQuery) {
    await this.loadGoal(ctx, goalId);
    const goalIds =
      query.scope === 'subtree' ? await this.goals.getSubtreeIds(ctx.userId, goalId) : [goalId];
    const tasks = await this.tasks.listByGoals(ctx.userId, goalIds, {
      kind: query.kind,
      status: query.status,
    });
    return (await this.views.tasks(ctx, tasks)).filter((v) => matches(v, query));
  }

  async search(ctx: RequestContext, query: TaskSearchQuery): Promise<TaskView[]> {
    let tasks = await this.tasks.listAll(ctx.userId, {
      kind: query.kind,
      status: query.status,
      unparented: query.unparented,
    });
    if (query.open) tasks = tasks.filter((t) => !isTaskFinished(t.status));
    const done = query.completedOn;
    if (done) {
      const recurringDone = await this.completions.existsOn(
        ctx.userId,
        tasks.filter((t) => t.kind === 'recurring').map((t) => t.id),
        done,
      );
      // A recurring task also counts on the day it was completed for good.
      tasks = tasks.filter(
        (t) =>
          recurringDone.has(t.id) ||
          (t.completedAt !== null && toDateStringInZone(t.completedAt, ctx.timezone) === done),
      );
    }
    const on = query.scheduledOn;
    if (on) {
      tasks = tasks.filter(
        (t) =>
          t.status === 'started' &&
          t.recurrence != null &&
          t.startsOn != null &&
          isScheduledOn(t.recurrence, t.startsOn, on),
      );
    }
    const views = (await this.views.tasks(ctx, tasks)).filter((v) => matches(v, query));
    // Soonest deadline first, tasks without one last.
    return views.sort((a, b) => {
      const x = a.effectiveDeadline ?? '9999-99-99';
      const y = b.effectiveDeadline ?? '9999-99-99';
      return x < y ? -1 : x > y ? 1 : a.priority - b.priority;
    });
  }

  async get(ctx: RequestContext, id: string): Promise<TaskView> {
    return this.views.task(ctx, await this.load(ctx, id));
  }

  async create(
    ctx: RequestContext,
    goalId: string | null,
    input: CreateTaskRequest & { categoryId?: string | null | undefined },
  ): Promise<TaskView> {
    const task = await this.uow.run(async (tx) => {
      const goal = goalId ? await this.loadGoal(ctx, goalId, tx) : null;
      const id = this.ids.next();
      const categoryId = goalId ? null : (input.categoryId ?? null);
      if (categoryId) await this.categories.assertUsable(ctx.userId, categoryId, tx);
      const deadline = input.kind === 'one_off' ? (input.deadline ?? null) : null;
      await this.deadlines.assertOwnWithin(
        ctx.userId,
        { type: 'task', id, name: input.name, deadline },
        goal,
        tx,
      );
      return this.tasks.create(
        {
          id,
          userId: ctx.userId,
          goalId,
          categoryId,
          name: input.name,
          description: input.description ?? null,
          kind: input.kind,
          status: initialTaskStatus(input.kind),
          completedAt: null,
          recurrence: input.kind === 'recurring' ? input.recurrence : null,
          startsOn:
            input.kind === 'recurring'
              ? (input.startsOn ?? todayIn(ctx.timezone, this.clock))
              : null,
          completionCount: 0,
          lastCompletedOn: null,
          priority:
            input.priority ?? ((await this.tasks.maxPriority(ctx.userId, goalId, tx)) ?? -1) + 1,
          deadline,
        },
        tx,
      );
    });
    return this.views.task(ctx, task);
  }

  replace(ctx: RequestContext, id: string, input: ReplaceTaskRequest, mode: OnDeadlineConflict) {
    return this.patch(ctx, id, input, mode);
  }

  async patch(
    ctx: RequestContext,
    id: string,
    input: PatchTaskRequest,
    mode: OnDeadlineConflict,
  ): Promise<TaskView> {
    const { updated, reassigned } = await this.uow.run(async (tx) => {
      const task = await this.load(ctx, id, tx);
      const kind = input.kind ?? task.kind;
      const patch: TaskPatch = {
        ...this.kindChange(ctx, task, kind, input),
        ...this.recurrenceChange(kind, input),
      };

      const goalId = input.goalId !== undefined ? input.goalId : task.goalId;
      const moved = goalId !== task.goalId;
      const goal = goalId ? await this.loadGoal(ctx, goalId, tx) : null;

      if (kind === 'recurring') {
        if (input.deadline != null) {
          throw new ValidationError('A recurring task cannot have a deadline', {
            reason: 'DEADLINE_NOT_ALLOWED_FOR_RECURRING',
          });
        }
      } else {
        const deadline = input.deadline !== undefined ? input.deadline : task.deadline;
        const item = { type: 'task' as const, id, name: input.name ?? task.name, deadline };
        if (deadline !== task.deadline) {
          // A date the client is setting right now is never clamped behind their back.
          await this.deadlines.assertOwnWithin(ctx.userId, item, goal, tx);
          patch.deadline = deadline;
        } else if (moved) {
          const limit = await this.deadlines.limitForGoal(ctx.userId, goal, tx);
          await this.deadlines.resolve(ctx.userId, findConflicts([item], limit), limit, mode, tx);
        }
      }

      if (moved) await this.tasks.reassign(ctx.userId, [id], goalId, tx);
      // Ignored under a goal, which brings its own.
      if (input.categoryId !== undefined && !goalId && input.categoryId !== task.categoryId) {
        if (input.categoryId) await this.categories.assertUsable(ctx.userId, input.categoryId, tx);
        patch.categoryId = input.categoryId;
      }

      if (input.name !== undefined) patch.name = input.name;
      if (input.description !== undefined) patch.description = input.description;
      if (input.priority !== undefined) patch.priority = input.priority;
      else if (moved) {
        patch.priority = ((await this.tasks.maxPriority(ctx.userId, goalId, tx)) ?? -1) + 1;
      }

      // A kind change sets its own starting status; a requested status is checked against that.
      const from = patch.status ?? task.status;
      let completing = false;
      if (input.status !== undefined && input.status !== from) {
        const check = checkTaskTransition(kind, from, input.status);
        if (!check.ok) {
          throw new ConflictError(
            check.reason,
            `A ${kind} task cannot go from ${from} to ${input.status}`,
          );
        }
        patch.status = input.status;
        completing = input.status === 'completed';
        patch.completedAt = completing ? this.clock.now() : null;
      }

      const updated = await this.tasks.update(ctx.userId, id, patch, tx);
      if (!updated) throw new NotFoundError('Task', id);
      if (completing) await this.activity.recordForTask(ctx, id, this.clock.now(), tx);
      return { updated, reassigned: moved };
    });

    if (reassigned) {
      this.events.publish('commit.tasks.reassigned', {
        userId: ctx.userId,
        taskIds: [id],
        toGoalId: updated.goalId,
      });
    }
    return this.views.task(ctx, updated);
  }

  async bulkReassign(
    ctx: RequestContext,
    input: BulkReassignRequest,
    mode: OnDeadlineConflict,
  ): Promise<TaskView[]> {
    const { taskIds, goalId } = input;
    const tasks = await this.uow.run(async (tx) => {
      const goal = await this.loadGoal(ctx, goalId, tx);
      const found = await this.tasks.findByIds(ctx.userId, taskIds, tx);
      if (found.length !== taskIds.length) throw new NotFoundError('Task');
      const limit = await this.deadlines.limitForGoal(ctx.userId, goal, tx);
      const conflicts = findConflicts(
        found.map((t) => ({ type: 'task' as const, id: t.id, name: t.name, deadline: t.deadline })),
        limit,
      );
      await this.deadlines.resolve(ctx.userId, conflicts, limit, mode, tx);
      await this.tasks.reassign(ctx.userId, taskIds, goalId, tx);
      return this.tasks.findByIds(ctx.userId, taskIds, tx);
    });
    this.events.publish('commit.tasks.reassigned', {
      userId: ctx.userId,
      taskIds,
      toGoalId: goalId,
    });
    return this.views.tasks(ctx, tasks);
  }

  async reorder(ctx: RequestContext, goalId: string, items: ReorderRequest): Promise<void> {
    await this.uow.run(async (tx) => {
      await this.loadGoal(ctx, goalId, tx);
      const found = await this.tasks.findByIds(
        ctx.userId,
        items.map((i) => i.id),
        tx,
      );
      if (found.length !== items.length || found.some((t) => t.goalId !== goalId)) {
        throw new ValidationError('Every task must belong to this goal', {
          reason: 'TASK_NOT_IN_GOAL',
        });
      }
      await this.tasks.bulkSetPriority(ctx.userId, items, tx);
    });
  }

  async delete(ctx: RequestContext, id: string): Promise<void> {
    await this.uow.run(async (tx) => {
      const task = await this.load(ctx, id, tx);
      const goal = task.goalId ? await this.loadGoal(ctx, task.goalId, tx) : null;
      await this.timeTracking.detachTasks(
        ctx.userId,
        [{ id, name: task.name, categoryId: goal ? goal.categoryId : (task.categoryId ?? null) }],
        tx,
      );
      await this.completions.deleteByTaskIds(ctx.userId, [id], tx);
      await this.schedule.deleteByTaskIds(ctx.userId, [id], tx);
      await this.tasks.deleteMany(ctx.userId, [id], tx);
    });
    this.events.publish('commit.tasks.deleted', { userId: ctx.userId, taskIds: [id] });
  }

  /**
   * Creates a goal named after the task and moves the task into it: a sub-goal of the task's
   * goal, or a top-level goal if the task had none.
   */
  async convertToGoal(ctx: RequestContext, id: string): Promise<GoalView> {
    const goal = await this.uow.run(async (tx) => {
      const task = await this.load(ctx, id, tx);
      const now = this.clock.now();
      const parent = task.goalId ? await this.loadGoal(ctx, task.goalId, tx) : null;
      const created = await this.goals.create(
        {
          id: this.ids.next(),
          userId: ctx.userId,
          name: task.name,
          description: task.description,
          priority: ((await this.goals.maxPriority(ctx.userId, task.goalId, tx)) ?? -1) + 1,
          isRoot: parent === null,
          isFocused: false,
          categoryId: parent ? parent.categoryId : (task.categoryId ?? null),
          deadline: task.deadline,
          status: 'active',
          statusChangedAt: now,
          statusChangedBy: 'user',
          lastActivityAt: now,
          autoPauseMode: 'inherit',
          autoPauseAfterDays: null,
        },
        task.goalId,
        tx,
      );
      await this.tasks.reassign(ctx.userId, [id], created.id, tx);
      // The deadline moved to the new goal; the task now inherits it.
      if (task.deadline) await this.tasks.update(ctx.userId, id, { deadline: null }, tx);
      return created;
    });
    this.events.publish('commit.tasks.reassigned', {
      userId: ctx.userId,
      taskIds: [id],
      toGoalId: goal.id,
    });
    return this.views.goal(ctx, goal);
  }

  private kindChange(
    ctx: RequestContext,
    task: Task,
    kind: TaskKind,
    input: PatchTaskRequest,
  ): TaskPatch {
    if (kind === task.kind) return {};
    if (kind === 'recurring') {
      if (task.status === 'completed') {
        throw new ConflictError(
          'KIND_CHANGE_NOT_ALLOWED',
          'Reopen the task before making it recurring',
        );
      }
      if (!input.recurrence)
        throw new ValidationError('recurrence is required for a recurring task');
      return {
        kind,
        status: initialTaskStatus(kind),
        deadline: null,
        completedAt: null,
        startsOn: input.startsOn ?? todayIn(ctx.timezone, this.clock),
      };
    }
    if (task.completionCount > 0) {
      throw new ConflictError(
        'KIND_CHANGE_NOT_ALLOWED',
        'A recurring task with completions cannot become a one-off task',
      );
    }
    return {
      kind,
      status: initialTaskStatus(kind),
      completedAt: null,
      recurrence: null,
      startsOn: null,
    };
  }

  private recurrenceChange(kind: TaskKind, input: PatchTaskRequest): TaskPatch {
    if (kind === 'one_off') {
      if (input.recurrence != null || input.startsOn != null) {
        throw new ValidationError('recurrence and startsOn are only allowed on recurring tasks');
      }
      return {};
    }
    if (input.recurrence === null || input.startsOn === null) {
      throw new ValidationError('recurrence and startsOn cannot be null on a recurring task');
    }
    return {
      ...(input.recurrence && { recurrence: input.recurrence }),
      ...(input.startsOn && { startsOn: input.startsOn }),
    };
  }

  private async load(ctx: RequestContext, id: string, tx?: Tx): Promise<Task> {
    const task = await this.tasks.findById(ctx.userId, id, tx);
    if (!task) throw new NotFoundError('Task', id);
    return task;
  }

  private async loadGoal(ctx: RequestContext, id: string, tx?: Tx): Promise<Goal> {
    const goal = await this.goals.findById(ctx.userId, id, tx);
    if (!goal) throw new NotFoundError('Goal', id);
    return goal;
  }
}
