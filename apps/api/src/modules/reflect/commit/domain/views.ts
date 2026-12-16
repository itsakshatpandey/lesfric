import type { DateString } from '../../../../shared/time/dates.js';
import type { EffectiveAutoPause } from './auto-pause.js';
import type { Goal, Task } from './types.js';

interface DeadlineFields {
  effectiveDeadline: DateString | null;
  deadlineInheritedFrom: { id: string; name: string } | null;
  isOverdue: boolean;
}

export type GoalView = Goal &
  DeadlineFields & {
    effectiveAutoPause: EffectiveAutoPause;
    path?: { id: string; name: string }[];
  };

export type TaskView = Task &
  DeadlineFields & {
    goalName: string;
    isScheduledToday: boolean | null;
    isDoneToday: boolean | null;
  };

export type GoalTreeNode = GoalView & {
  children: GoalTreeNode[];
  hasMoreChildren: boolean;
  tasks?: TaskView[];
};
