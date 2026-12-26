import type {
  CompletionResponse,
  GoalResponse,
  GoalTreeNodeResponse,
  TaskResponse,
} from '@lesfric/contracts';
import type { TaskCompletion } from '../domain/types.js';
import type { GoalTreeNode, GoalView, TaskView } from '../domain/views.js';

export function toGoalResponse(view: GoalView): GoalResponse {
  return {
    id: view.id,
    name: view.name,
    description: view.description,
    priority: view.priority,
    isRoot: view.isRoot,
    isFocused: view.isFocused,
    parentGoalId: view.parentGoalId,
    categoryId: view.categoryId,
    deadline: view.deadline,
    status: view.status,
    statusChangedAt: view.statusChangedAt.toISOString(),
    statusChangedBy: view.statusChangedBy,
    lastActivityAt: view.lastActivityAt.toISOString(),
    autoPauseMode: view.autoPauseMode,
    autoPauseAfterDays: view.autoPauseAfterDays,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
    effectiveDeadline: view.effectiveDeadline,
    deadlineInheritedFrom: view.deadlineInheritedFrom,
    isOverdue: view.isOverdue,
    effectiveAutoPause: view.effectiveAutoPause,
    ...(view.path && { path: view.path }),
  };
}

export function toTaskResponse(view: TaskView): TaskResponse {
  return {
    id: view.id,
    goalId: view.goalId,
    goalName: view.goalName,
    categoryId: view.categoryId ?? null,
    name: view.name,
    description: view.description,
    kind: view.kind,
    status: view.status,
    completedAt: view.completedAt?.toISOString() ?? null,
    recurrence: view.recurrence,
    startsOn: view.startsOn,
    completionCount: view.completionCount,
    lastCompletedOn: view.lastCompletedOn,
    priority: view.priority,
    deadline: view.deadline,
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
    effectiveDeadline: view.effectiveDeadline,
    deadlineInheritedFrom: view.deadlineInheritedFrom,
    isOverdue: view.isOverdue,
    isScheduledToday: view.isScheduledToday,
    isDoneToday: view.isDoneToday,
  };
}

export function toTreeResponse(node: GoalTreeNode): GoalTreeNodeResponse {
  return {
    ...toGoalResponse(node),
    children: node.children.map(toTreeResponse),
    hasMoreChildren: node.hasMoreChildren,
    ...(node.tasks && { tasks: node.tasks.map(toTaskResponse) }),
  };
}

export function toCompletionResponse(completion: TaskCompletion): CompletionResponse {
  return {
    taskId: completion.taskId,
    date: completion.date,
    note: completion.note,
    createdAt: completion.createdAt.toISOString(),
  };
}
