import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { todayIn } from '../../../../shared/time/dates.js';
import { effectiveAutoPause } from '../domain/auto-pause.js';
import { effectiveDeadline, isOverdue } from '../domain/deadlines.js';
import { isScheduledOn } from '../domain/recurrence.js';
import { isGoalFinished, isTaskFinished } from '../domain/status.js';
import type { Goal, Task } from '../domain/types.js';
import type { GoalView, TaskView } from '../domain/views.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { TaskCompletionRepository } from '../repositories/task-completion.repository.js';

/** Adds the computed fields (effective deadline, overdue, ...) to stored goals and tasks. */
export class ViewResolver {
  constructor(
    private readonly goalRepo: GoalRepository,
    private readonly completions: TaskCompletionRepository,
    private readonly clock: Clock,
  ) {}

  async goals(ctx: RequestContext, goals: Goal[]): Promise<GoalView[]> {
    const ancestors = await this.goalRepo.getAncestorsForMany(
      ctx.userId,
      goals.map((g) => g.id),
    );
    const today = todayIn(ctx.timezone, this.clock);
    return goals.map((goal) => {
      const chain = ancestors.get(goal.id) ?? [];
      const eff = effectiveDeadline(goal.deadline, chain);
      return {
        ...goal,
        effectiveDeadline: eff.deadline,
        deadlineInheritedFrom: eff.inheritedFrom,
        isOverdue: isOverdue(eff.deadline, today, isGoalFinished(goal.status)),
        effectiveAutoPause: effectiveAutoPause(goal, chain),
      };
    });
  }

  async goal(ctx: RequestContext, goal: Goal): Promise<GoalView> {
    const [view] = await this.goals(ctx, [goal]);
    if (!view) throw new Error('Goal view was not resolved');
    const chain = await this.goalRepo.getAncestors(ctx.userId, goal.id);
    return { ...view, path: chain.toReversed().map((g) => ({ id: g.id, name: g.name })) };
  }

  async tasks(ctx: RequestContext, tasks: Task[]): Promise<TaskView[]> {
    if (tasks.length === 0) return [];
    const goalIds = [...new Set(tasks.flatMap((t) => t.goalId ?? []))];
    const ancestors = await this.goalRepo.getAncestorsForMany(ctx.userId, goalIds);
    const goals = new Map<string, Goal>();
    for (const id of goalIds) {
      const goal = await this.goalRepo.findById(ctx.userId, id);
      if (goal) goals.set(id, goal);
    }
    const today = todayIn(ctx.timezone, this.clock);
    const doneToday = await this.completions.existsOn(
      ctx.userId,
      tasks.filter((t) => t.kind === 'recurring').map((t) => t.id),
      today,
    );
    return tasks.map((task) => {
      const goal = task.goalId ? goals.get(task.goalId) : undefined;
      const recurring = task.kind === 'recurring';
      let eff = effectiveDeadline(null, []);
      if (!recurring) {
        eff = effectiveDeadline(
          task.deadline,
          goal ? [goal, ...(ancestors.get(goal.id) ?? [])] : [],
        );
      }
      return {
        ...task,
        goalName: goal?.name ?? '',
        effectiveDeadline: eff.deadline,
        deadlineInheritedFrom: eff.inheritedFrom,
        isOverdue: isOverdue(eff.deadline, today, isTaskFinished(task.status)),
        isScheduledToday:
          task.recurrence && task.startsOn && task.status !== 'completed'
            ? isScheduledOn(task.recurrence, task.startsOn, today)
            : null,
        isDoneToday: recurring ? doneToday.has(task.id) : null,
      };
    });
  }

  async task(ctx: RequestContext, task: Task): Promise<TaskView> {
    const [view] = await this.tasks(ctx, [task]);
    if (!view) throw new Error('Task view was not resolved');
    return view;
  }
}
