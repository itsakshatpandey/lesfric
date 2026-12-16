import type { GoalResponse } from '@lesfric/contracts';
import type { GoalView } from '../domain/views.js';

export function toGoalResponse(view: GoalView): GoalResponse {
  return {
    id: view.id,
    name: view.name,
    description: view.description,
    priority: view.priority,
    isRoot: view.isRoot,
    parentGoalId: view.parentGoalId,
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
