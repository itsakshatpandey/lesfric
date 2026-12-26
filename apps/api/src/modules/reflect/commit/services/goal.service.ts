import type {
  CreateGoalRequest,
  DeleteStrategy,
  GoalListQuery,
  OnDeadlineConflict,
  PatchGoalRequest,
  ReplaceGoalRequest,
  ReorderRequest,
} from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError, ValidationError } from '../../../../shared/errors/app-error.js';
import { ConflictError } from '../../../../shared/errors/app-error.js';
import type { EventBus } from '../../../../shared/events/event-bus.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { todayIn } from '../../../../shared/time/dates.js';
import type { CategoryPort } from '../ports/category.port.js';
import type { GoalLinksPort } from '../ports/goal-links.port.js';
import type { TimeTrackingPort } from '../ports/time-tracking.port.js';
import { buildTree } from '../domain/tree.js';
import { deadlineToKeepOnReparent, exceeds, findConflicts } from '../domain/deadlines.js';
import { goalStatusToTaskStatus } from '../domain/status.js';
import type { Goal } from '../domain/types.js';
import type { GoalTreeNode, GoalView, TaskView } from '../domain/views.js';
import type { GoalPatch, GoalRepository } from '../repositories/goal.repository.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';
import type { ScheduleRepository } from '../repositories/schedule.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';
import type { DeadlineService } from './deadline.service.js';
import type { ViewResolver } from './view-resolver.js';

export class GoalService {
  constructor(
    private readonly goals: GoalRepository,
    private readonly tasks: TaskRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly deadlines: DeadlineService,
    private readonly views: ViewResolver,
    private readonly uow: UnitOfWork,
    private readonly events: EventBus,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly categories: CategoryPort,
    private readonly timeTracking: TimeTrackingPort,
    private readonly goalLinks: GoalLinksPort,
    private readonly schedule: ScheduleRepository,
  ) {}

  async list(ctx: RequestContext, filter: GoalListQuery): Promise<GoalView[]> {
    return this.views.goals(ctx, await this.goals.list(ctx.userId, filter));
  }

  async get(ctx: RequestContext, id: string): Promise<GoalView> {
    return this.views.goal(ctx, await this.load(ctx, id));
  }

  async tree(
    ctx: RequestContext,
    id: string,
    options: { depth?: number | undefined; includeTasks: boolean },
  ): Promise<GoalTreeNode> {
    const [root] = await this.views.goals(ctx, [await this.load(ctx, id)]);
    if (!root) throw new NotFoundError('Goal', id);
    const subtree = await this.goals.getSubtree(ctx.userId, id);
    const tree = buildTree(root, subtree, todayIn(ctx.timezone, this.clock), options.depth);
    if (options.includeTasks) {
      const tasks = await this.tasks.listByGoals(
        ctx.userId,
        subtree.map((g) => g.id),
      );
      const views = await this.views.tasks(ctx, tasks);
      const attach = (node: GoalTreeNode) => {
        node.tasks = views.filter((t) => t.goalId === node.id);
        node.children.forEach(attach);
      };
      attach(tree);
    }
    return tree;
  }

  async create(ctx: RequestContext, input: CreateGoalRequest): Promise<GoalView> {
    const parentId = input.parentGoalId ?? null;
    if (parentId === null && input.isRoot === false) throw rootRequired();

    const goal = await this.uow.run(async (tx) => {
      const parent = parentId ? await this.load(ctx, parentId, tx) : null;
      const id = this.ids.next();
      const deadline = input.deadline ?? null;
      await this.deadlines.assertOwnWithin(
        ctx.userId,
        { type: 'goal', id, name: input.name, deadline },
        parent,
        tx,
      );
      let categoryId = parent?.categoryId ?? null;
      if (input.categoryId !== undefined && input.categoryId !== categoryId) {
        if (categoryId !== null) throw categoryInherited();
        categoryId = input.categoryId;
        if (categoryId !== null) await this.categories.assertUsable(ctx.userId, categoryId, tx);
      }
      const now = this.clock.now();
      return this.goals.create(
        {
          id,
          userId: ctx.userId,
          name: input.name,
          description: input.description ?? null,
          priority:
            input.priority ?? ((await this.goals.maxPriority(ctx.userId, parentId, tx)) ?? -1) + 1,
          isRoot: parentId === null ? true : (input.isRoot ?? false),
          isFocused: input.isFocused ?? false,
          categoryId,
          deadline,
          status: input.status ?? 'active',
          statusChangedAt: now,
          statusChangedBy: 'user',
          lastActivityAt: now,
          autoPauseMode: input.autoPauseMode ?? 'inherit',
          autoPauseAfterDays: input.autoPauseAfterDays ?? null,
        },
        parentId,
        tx,
      );
    });
    return this.views.goal(ctx, goal);
  }

  replace(ctx: RequestContext, id: string, input: ReplaceGoalRequest, mode: OnDeadlineConflict) {
    return this.patch(ctx, id, input, mode);
  }

  async patch(
    ctx: RequestContext,
    id: string,
    input: PatchGoalRequest,
    mode: OnDeadlineConflict,
  ): Promise<GoalView> {
    const updated = await this.uow.run(async (tx) => {
      const goal = await this.load(ctx, id, tx);
      const parentId = input.parentGoalId !== undefined ? input.parentGoalId : goal.parentGoalId;
      const moved = parentId !== goal.parentGoalId;
      if (parentId === null && input.isRoot === false) throw rootRequired();

      const parent = parentId ? await this.load(ctx, parentId, tx) : null;
      if (moved && parent) {
        if (parent.id === id || (await this.goals.isDescendant(ctx.userId, parent.id, id, tx))) {
          throw new ConflictError('CYCLE', 'A goal cannot be moved inside itself');
        }
      }

      const deadline = input.deadline !== undefined ? input.deadline : goal.deadline;
      const deadlineChanged = deadline !== goal.deadline;
      let finalDeadline = deadline;
      if (moved || deadlineChanged) {
        const parentLimit = await this.deadlines.limitForGoal(ctx.userId, parent, tx);
        const self = { type: 'goal' as const, id, name: input.name ?? goal.name, deadline };
        if (deadlineChanged) {
          // A date the client is setting right now is never clamped behind their back.
          await this.deadlines.assertOwnWithin(ctx.userId, self, parent, tx);
        } else if (exceeds(deadline, parentLimit)) {
          finalDeadline = parentLimit;
        }
        const limit = finalDeadline ?? parentLimit;
        const conflicts = [
          ...findConflicts([self], parentLimit),
          ...(await this.deadlines.subtreeConflicts(ctx.userId, id, limit, tx)),
        ];
        // The goal itself is written below, so only its descendants are clamped here.
        if (mode === 'reject') await this.deadlines.resolve(ctx.userId, conflicts, limit, mode, tx);
        else {
          await this.deadlines.resolve(
            ctx.userId,
            conflicts.filter((c) => c.id !== id),
            limit,
            mode,
            tx,
          );
        }
      }

      if (moved) await this.goals.moveSubtree(ctx.userId, id, parentId, tx);

      const inherited = parent?.categoryId ?? null;
      let categoryId = goal.categoryId;
      if (moved && inherited !== null && inherited !== categoryId) {
        categoryId = inherited;
        await this.goals.setSubtreeCategory(ctx.userId, id, categoryId, tx);
      }
      if (input.categoryId !== undefined && input.categoryId !== categoryId) {
        if (inherited !== null) throw categoryInherited();
        if (input.categoryId !== null) {
          await this.categories.assertUsable(ctx.userId, input.categoryId, tx);
        }
        await this.goals.setSubtreeCategory(ctx.userId, id, input.categoryId, tx);
      }

      const patch: GoalPatch = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.description !== undefined) patch.description = input.description;
      if (input.priority !== undefined) patch.priority = input.priority;
      else if (moved)
        patch.priority = ((await this.goals.maxPriority(ctx.userId, parentId, tx)) ?? -1) + 1;
      if (input.isRoot !== undefined) patch.isRoot = input.isRoot;
      if (parentId === null) patch.isRoot = true;
      if (input.isFocused !== undefined) patch.isFocused = input.isFocused;
      if (finalDeadline !== goal.deadline) patch.deadline = finalDeadline;

      if (input.status !== undefined && input.status !== goal.status) {
        const now = this.clock.now();
        patch.status = input.status;
        patch.statusChangedAt = now;
        patch.statusChangedBy = 'user';
        // Otherwise the auto-pause job would pause the goal again on its next run.
        if (input.status === 'active') patch.lastActivityAt = now;
      }

      const pauseMode = input.autoPauseMode ?? goal.autoPauseMode;
      if (input.autoPauseMode !== undefined) patch.autoPauseMode = input.autoPauseMode;
      if (pauseMode !== 'on') {
        if (input.autoPauseAfterDays != null) {
          throw new ValidationError(
            'autoPauseAfterDays is only allowed when autoPauseMode is "on"',
          );
        }
        if (input.autoPauseMode !== undefined) patch.autoPauseAfterDays = null;
      } else if (input.autoPauseAfterDays !== undefined) {
        if (input.autoPauseAfterDays === null) {
          throw new ValidationError('autoPauseAfterDays is required when autoPauseMode is "on"');
        }
        patch.autoPauseAfterDays = input.autoPauseAfterDays;
      }

      const result = await this.goals.update(ctx.userId, id, patch, tx);
      if (!result) throw new NotFoundError('Goal', id);
      return result;
    });
    return this.views.goal(ctx, updated);
  }

  /** Turns an empty leaf goal into a one-off task of its parent. */
  async convertToTask(ctx: RequestContext, id: string): Promise<TaskView> {
    const task = await this.uow.run(async (tx) => {
      const goal = await this.load(ctx, id, tx);
      if (goal.parentGoalId === null) {
        throw new ConflictError(
          'GOAL_IS_TOP_LEVEL',
          'A task needs a goal, so a top-level goal cannot become one',
        );
      }
      if ((await this.goals.countChildren(ctx.userId, id, tx)) > 0) {
        throw new ConflictError('GOAL_HAS_CHILDREN', 'A goal with sub-goals cannot become a task');
      }
      if ((await this.tasks.countByGoal(ctx.userId, id, tx)) > 0) {
        throw new ConflictError('GOAL_HAS_TASKS', 'A goal with tasks cannot become a task');
      }
      const status = goalStatusToTaskStatus(goal.status);
      const created = await this.tasks.create(
        {
          id: this.ids.next(),
          userId: ctx.userId,
          goalId: goal.parentGoalId,
          categoryId: null,
          name: goal.name,
          description: goal.description,
          kind: 'one_off',
          status,
          completedAt: status === 'completed' ? this.clock.now() : null,
          recurrence: null,
          startsOn: null,
          completionCount: 0,
          lastCompletedOn: null,
          priority: ((await this.tasks.maxPriority(ctx.userId, goal.parentGoalId, tx)) ?? -1) + 1,
          deadline: goal.deadline,
        },
        tx,
      );
      await this.goalLinks.detachGoals(ctx.userId, [id], tx);
      await this.goals.deleteMany(ctx.userId, [id], tx);
      return created;
    });
    this.events.publish('commit.goals.deleted', { userId: ctx.userId, goalIds: [id] });
    return this.views.task(ctx, task);
  }

  async reorder(ctx: RequestContext, items: ReorderRequest): Promise<void> {
    await this.uow.run(async (tx) => {
      const found = await this.goals.bulkSetPriority(ctx.userId, items, tx);
      if (found !== items.length) throw new NotFoundError('Goal');
    });
  }

  async delete(ctx: RequestContext, id: string, strategy: DeleteStrategy): Promise<void> {
    const { goalIds, taskIds } = await this.uow.run(async (tx) => {
      const goal = await this.load(ctx, id, tx);
      let goalIds = [id];
      if (strategy === 'cascade') {
        goalIds = await this.goals.getSubtreeIds(ctx.userId, id, tx);
      } else {
        const children = await this.goals.findChildren(ctx.userId, id, tx);
        const keep = children.flatMap((child) => {
          const deadline = deadlineToKeepOnReparent(child, goal);
          return deadline ? [{ id: child.id, deadline }] : [];
        });
        await this.goals.setDeadlines(ctx.userId, keep, tx);
        // `reparent` hands the children to the grandparent; `promote` makes them top-level.
        const newParentId = strategy === 'promote' ? null : goal.parentGoalId;
        for (const child of children) {
          await this.goals.moveSubtree(ctx.userId, child.id, newParentId, tx);
        }
      }
      const doomed = await this.tasks.listByGoals(ctx.userId, goalIds, {}, tx);
      const taskIds = doomed.map((t) => t.id);
      if (doomed.length > 0) {
        const owners = await this.goals.findByIds(ctx.userId, goalIds, tx);
        const categoryOf = new Map(owners.map((g) => [g.id, g.categoryId]));
        await this.timeTracking.detachTasks(
          ctx.userId,
          doomed.map((t) => ({
            id: t.id,
            name: t.name,
            categoryId: (t.goalId && categoryOf.get(t.goalId)) || null,
          })),
          tx,
        );
      }
      await this.completions.deleteByTaskIds(ctx.userId, taskIds, tx);
      await this.schedule.deleteByTaskIds(ctx.userId, taskIds, tx);
      await this.tasks.deleteMany(ctx.userId, taskIds, tx);
      await this.goalLinks.detachGoals(ctx.userId, goalIds, tx);
      await this.goals.deleteMany(ctx.userId, goalIds, tx);
      return { goalIds, taskIds };
    });

    if (taskIds.length > 0) {
      this.events.publish('commit.tasks.deleted', { userId: ctx.userId, taskIds });
    }
    this.events.publish('commit.goals.deleted', { userId: ctx.userId, goalIds });
  }

  private async load(ctx: RequestContext, id: string, tx?: Tx): Promise<Goal> {
    const goal = await this.goals.findById(ctx.userId, id, tx);
    if (!goal) throw new NotFoundError('Goal', id);
    return goal;
  }
}

const categoryInherited = () =>
  new ConflictError('CATEGORY_INHERITED', 'This goal has the category of its parent goal');

const rootRequired = () =>
  new ValidationError('A goal without a parent is always shown on the dashboard', {
    reason: 'ROOT_REQUIRED_WITHOUT_PARENT',
  });
