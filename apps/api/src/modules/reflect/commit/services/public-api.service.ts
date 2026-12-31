import type { Tx } from '../../../../shared/db/unit-of-work.js';
import { ConflictError, NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import { toDateStringInZone } from '../../../../shared/time/dates.js';
import type { CommitApi, GoalScope, TaskInfo } from '../commit.api.js';
import { initialTaskStatus } from '../domain/status.js';
import type { ScheduleRepository } from '../repositories/schedule.repository.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';
import type { ActivityService } from './activity.service.js';

/** Implements what Commit offers to other modules. */
export class PublicApiService implements CommitApi {
  constructor(
    private readonly goals: GoalRepository,
    private readonly taskRepo: TaskRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly activity: ActivityService,
    private readonly ids: IdGenerator,
    private readonly schedule: ScheduleRepository,
  ) {}

  async tasks(userId: string) {
    const [goals, tasks] = await Promise.all([
      this.goals.listAll(userId),
      this.taskRepo.listAll(userId),
    ]);
    const categories = new Map(goals.map((g) => [g.id, g.categoryId]));
    return tasks.map((t) => ({
      id: t.id,
      name: t.name,
      goalId: t.goalId,
      categoryId: t.goalId ? (categories.get(t.goalId) ?? null) : (t.categoryId ?? null),
      kind: t.kind,
      status: t.status,
      completedAt: t.completedAt,
    }));
  }

  async history(userId: string) {
    const [tasks, items] = await Promise.all([
      this.tasks(userId),
      this.schedule.listBetween(userId, '0000-01-01', '9999-12-31'),
    ]);
    const recurring = tasks.filter((t) => t.kind === 'recurring').map((t) => t.id);
    const done = await this.completions.doneBetween(userId, recurring, '0000-01-01', '9999-12-31');
    return {
      tasks,
      scheduled: items.map((i) => ({
        taskId: i.taskId,
        date: i.date,
        done: done.get(i.date)?.has(i.taskId) ?? false,
      })),
    };
  }

  async recordActivity(ctx: RequestContext, taskId: string, at: Date, tx: Tx): Promise<void> {
    await this.activity.recordForTask(ctx, taskId, at, tx);
    // Time on a task means it is being worked on. Finished ones stay as they are.
    const task = await this.taskRepo.findById(ctx.userId, taskId, tx);
    if (task?.status === 'not_started' || task?.status === 'paused') {
      await this.taskRepo.update(ctx.userId, taskId, { status: 'started' }, tx);
    }
  }

  async completeTask(
    ctx: RequestContext,
    taskId: string,
    { at, note }: { at: Date; note: string | null },
    tx: Tx,
  ): Promise<void> {
    const task = await this.taskRepo.findById(ctx.userId, taskId, tx);
    if (!task) throw new NotFoundError('Task', taskId);
    if (task.status === 'cancelled') {
      throw new ConflictError('TASK_CANCELLED', 'This task is cancelled');
    }
    if (task.kind === 'one_off') {
      if (task.status === 'completed') return;
      await this.taskRepo.update(ctx.userId, taskId, { status: 'completed', completedAt: at }, tx);
    } else {
      const date = toDateStringInZone(at, ctx.timezone);
      if (task.startsOn && date < task.startsOn) {
        throw new ConflictError('DATE_BEFORE_START', 'That day is before the task starts');
      }
      // Checked first: a duplicate-key error would abort the whole transaction.
      if ((await this.completions.existsOn(ctx.userId, [taskId], date, tx)).has(taskId)) return;
      await this.completions.create(
        { id: this.ids.next(), userId: ctx.userId, taskId, date, note },
        tx,
      );
      const { count, lastDate } = await this.completions.stats(ctx.userId, taskId, tx);
      await this.taskRepo.setCompletionCache(
        ctx.userId,
        taskId,
        { completionCount: count, lastCompletedOn: lastDate },
        tx,
      );
    }
    await this.activity.recordForTask(ctx, taskId, at, tx);
  }

  async createTask(
    ctx: RequestContext,
    {
      name,
      goalId,
      categoryId = null,
    }: { name: string; goalId: string | null; categoryId?: string | null },
    tx: Tx,
  ): Promise<string> {
    if (goalId && !(await this.goals.findById(ctx.userId, goalId, tx)))
      throw new NotFoundError('Goal', goalId);
    const task = await this.taskRepo.create(
      {
        id: this.ids.next(),
        userId: ctx.userId,
        goalId,
        categoryId: goalId ? null : categoryId,
        name,
        description: null,
        kind: 'one_off',
        status: initialTaskStatus('one_off'),
        completedAt: null,
        recurrence: null,
        startsOn: null,
        completionCount: 0,
        lastCompletedOn: null,
        priority: ((await this.taskRepo.maxPriority(ctx.userId, goalId, tx)) ?? -1) + 1,
        deadline: null,
      },
      tx,
    );
    return task.id;
  }

  async describeTasks(
    ctx: RequestContext,
    taskIds: readonly string[],
    tx?: Tx,
  ): Promise<Map<string, TaskInfo>> {
    const out = new Map<string, TaskInfo>();
    if (taskIds.length === 0) return out;
    const tasks = await this.taskRepo.findByIds(ctx.userId, [...new Set(taskIds)], tx);
    const goals = await this.goals.findByIds(
      ctx.userId,
      [...new Set(tasks.flatMap((t) => t.goalId ?? []))],
      tx,
    );
    const byId = new Map(goals.map((g) => [g.id, g]));
    for (const task of tasks) {
      const goal = task.goalId ? byId.get(task.goalId) : undefined;
      out.set(task.id, {
        id: task.id,
        name: task.name,
        kind: task.kind,
        status: task.status,
        goalId: task.goalId,
        goalName: goal?.name ?? '',
        categoryId: goal ? goal.categoryId : (task.categoryId ?? null),
      });
    }
    return out;
  }

  async assertGoalsExist(userId: string, goalIds: readonly string[]): Promise<void> {
    const found = await this.goals.findByIds(userId, [...goalIds]);
    if (found.length !== goalIds.length) throw new NotFoundError('Goal');
  }

  async outline(userId: string) {
    const [goals, tasks] = await Promise.all([
      this.goals.listAll(userId),
      this.taskRepo.listAll(userId),
    ]);
    const ofGoal = new Map<string, string[]>();
    for (const t of tasks) {
      if (t.goalId) ofGoal.set(t.goalId, [...(ofGoal.get(t.goalId) ?? []), t.id]);
    }
    return goals
      .sort((a, b) => a.priority - b.priority)
      .map(({ id, name, parentGoalId, categoryId, status, priority, deadline }) => ({
        id,
        name,
        parentGoalId,
        categoryId,
        status,
        priority,
        deadline,
        taskIds: ofGoal.get(id) ?? [],
      }));
  }

  async goalScope(ctx: RequestContext, goalId: string): Promise<GoalScope> {
    const subtree = await this.goals.getSubtree(ctx.userId, goalId);
    if (!subtree.some((g) => g.id === goalId)) throw new NotFoundError('Goal', goalId);
    const tasks = await this.taskRepo.listByGoals(
      ctx.userId,
      subtree.map((g) => g.id),
    );
    const parentOf = new Map(subtree.map((g) => [g.id, g.parentGoalId]));
    /** The direct sub-goal of `goalId` that contains `id`. */
    const branchOf = (id: string): string => {
      let current = id;
      for (let parent = parentOf.get(current); parent && parent !== goalId;) {
        current = parent;
        parent = parentOf.get(current);
      }
      return current;
    };
    const children = subtree
      .filter((g) => g.parentGoalId === goalId)
      .map((g) => ({ id: g.id, name: g.name, taskIds: [] as string[] }));
    const byId = new Map(children.map((c) => [c.id, c]));
    const direct: GoalScope['tasks'] = [];
    for (const task of tasks) {
      if (task.goalId === goalId) direct.push({ id: task.id, name: task.name });
      else if (task.goalId) byId.get(branchOf(task.goalId))?.taskIds.push(task.id);
    }
    return { children, tasks: direct };
  }

  async clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void> {
    await this.goals.clearCategory(userId, categoryId, tx);
    await this.taskRepo.clearCategory(userId, categoryId, tx);
  }
}
