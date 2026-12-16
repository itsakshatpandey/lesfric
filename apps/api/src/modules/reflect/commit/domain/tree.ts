import type { DateString } from '../../../../shared/time/dates.js';
import { inheritAutoPause, type EffectiveAutoPause } from './auto-pause.js';
import { effectiveDeadline, isOverdue, type EffectiveDeadline } from './deadlines.js';
import { isGoalFinished } from './status.js';
import type { Goal } from './types.js';
import type { GoalTreeNode, GoalView } from './views.js';

/**
 * Assembles the tree below `root` from a flat list of its subtree (already sorted).
 * Effective deadline and auto-pause are passed down while walking, so no node needs
 * to look up its ancestors.
 */
export function buildTree(
  root: GoalView,
  subtree: readonly Goal[],
  today: DateString,
  depth: number | undefined,
): GoalTreeNode {
  const childrenOf = new Map<string, Goal[]>();
  for (const goal of subtree) {
    if (goal.id === root.id || goal.parentGoalId === null) continue;
    const siblings = childrenOf.get(goal.parentGoalId);
    if (siblings) siblings.push(goal);
    else childrenOf.set(goal.parentGoalId, [goal]);
  }

  const build = (view: GoalView, level: number): GoalTreeNode => {
    const children = childrenOf.get(view.id) ?? [];
    if (depth !== undefined && level >= depth) {
      return { ...view, children: [], hasMoreChildren: children.length > 0 };
    }
    return {
      ...view,
      hasMoreChildren: false,
      children: children.map((child) => build(viewOf(child, view), level + 1)),
    };
  };

  const viewOf = (goal: Goal, parent: GoalView): GoalView => {
    const inherited: EffectiveDeadline = parent.deadline
      ? { deadline: parent.deadline, inheritedFrom: { id: parent.id, name: parent.name } }
      : { deadline: parent.effectiveDeadline, inheritedFrom: parent.deadlineInheritedFrom };
    const eff = goal.deadline ? effectiveDeadline(goal.deadline, []) : inherited;
    const autoPause: EffectiveAutoPause = inheritAutoPause(goal, {
      ...parent,
      effective: parent.effectiveAutoPause,
    });
    return {
      ...goal,
      effectiveDeadline: eff.deadline,
      deadlineInheritedFrom: eff.inheritedFrom,
      isOverdue: isOverdue(eff.deadline, today, isGoalFinished(goal.status)),
      effectiveAutoPause: autoPause,
    };
  };

  return build(root, 0);
}
