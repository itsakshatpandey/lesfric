import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { addDays, todayIn } from '../../../../shared/lib/dates';
import type {
  CreateGoalRequest,
  CreateScheduledTaskRequest,
  CreateTaskRequest,
  DeleteStrategy,
  PatchGoalRequest,
  PatchScheduledTaskRequest,
  PatchTaskRequest,
  WriteOptions,
} from '../api/commit-api';
import type { TimeRange } from '../api/time-stats';
import { useCommitDeps } from './commit-context';

const keys = {
  roots: ['commit', 'roots'] as const,
  goal: (id: string) => ['commit', 'goal', id] as const,
  tree: (id: string) => ['commit', 'tree', id] as const,
  tasks: (goalId: string | null) => ['commit', 'tasks', goalId] as const,
  completions: (taskId: string, from: string) => ['commit', 'completions', taskId, from] as const,
  allGoals: ['commit', 'all-goals'] as const,
};

export function useToday(): string {
  return todayIn(useCommitDeps().timezone);
}

export function useRootGoals() {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: keys.roots, queryFn: () => api.listGoals({ isRoot: true }) });
}

export function useAllGoals() {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: keys.allGoals, queryFn: () => api.listGoals() });
}

export function useGoal(id: string | null) {
  const { api } = useCommitDeps();
  return useQuery({
    queryKey: keys.goal(id ?? ''),
    queryFn: () => api.getGoal(id ?? ''),
    enabled: id !== null,
  });
}

export function useTree(id: string | null) {
  const { api } = useCommitDeps();
  return useQuery({
    queryKey: keys.tree(id ?? ''),
    queryFn: () => api.getTree(id ?? ''),
    enabled: id !== null,
  });
}

/** Several trees at once, sharing the cache with `useTree`. */
export function useTrees(ids: string[]) {
  const { api } = useCommitDeps();
  return useQueries({
    queries: ids.map((id) => ({ queryKey: keys.tree(id), queryFn: () => api.getTree(id) })),
  });
}

export function useTasks(goalId: string | null) {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: keys.tasks(goalId), queryFn: () => api.listTasks(goalId) });
}

/** The tasks of a goal together with those of every goal under it. */
export function useSubtreeTasks(goalId: string, enabled = true) {
  const { api } = useCommitDeps();
  return useQuery({
    enabled,
    queryKey: ['commit', 'subtree-tasks', goalId],
    queryFn: () => api.listSubtreeTasks(goalId),
  });
}

export function useTimeNotes(goalId: string, enabled = true) {
  const { timeStats } = useCommitDeps();
  return useQuery({
    queryKey: ['commit', 'time-notes', goalId],
    queryFn: () => timeStats.notes(goalId),
    enabled: enabled && timeStats.available,
  });
}

/** The last `days` days of a recurring task, ending today. */
export function useCompletions(taskId: string, days: number) {
  const { api } = useCommitDeps();
  const to = useToday();
  const from = addDays(to, 1 - days);
  return useQuery({
    queryKey: keys.completions(taskId, from),
    queryFn: () => api.listCompletions(taskId, from, to),
  });
}

export function useTimeStats(goalId: string, range: TimeRange, offset: number) {
  const { timeStats } = useCommitDeps();
  const query = useQuery({
    queryKey: ['commit', 'time-stats', goalId, range, offset],
    queryFn: () => timeStats.load(goalId, range, offset),
    enabled: timeStats.available,
    placeholderData: keepPreviousData,
  });
  return { available: timeStats.available, data: query.data };
}

/** This week's time for each goal, sub-goals included: Monday first, today last. */
export function useWeekTimes(goalIds: string[]) {
  const { timeStats } = useCommitDeps();
  return useQueries({
    queries: goalIds.map((id) => ({
      queryKey: ['commit', 'time-stats', id, 'week', 0],
      queryFn: () => timeStats.load(id, 'week', 0),
      enabled: timeStats.available,
    })),
  });
}

export function useCategories() {
  const { categories } = useCommitDeps();
  return useQuery({ queryKey: ['chronicle', 'categories'], queryFn: () => categories() });
}

/**
 * Goals, tasks and completions all feed each other's computed fields (effective deadlines,
 * counts, reactivation), and time entries show task names and goal categories, so every
 * write invalidates everything.
 */
function useWrite<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useCreateGoal() {
  const { api } = useCommitDeps();
  return useWrite((input: CreateGoalRequest) => api.createGoal(input));
}

export function useUpdateGoal() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; patch: PatchGoalRequest } & WriteOptions) =>
    api.updateGoal(v.id, v.patch, v),
  );
}

export function useDeleteGoal() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; strategy: DeleteStrategy }) =>
    api.deleteGoal(v.id, v.strategy),
  );
}

export function useConvertGoalToTask() {
  const { api } = useCommitDeps();
  return useWrite((id: string) => api.convertGoalToTask(id));
}

export function useCreateTask() {
  const { api } = useCommitDeps();
  return useWrite((v: { goalId: string | null; input: CreateTaskRequest }) =>
    api.createTask(v.goalId, v.input),
  );
}

export function useUpdateTask() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; patch: PatchTaskRequest } & WriteOptions) =>
    api.updateTask(v.id, v.patch, v),
  );
}

export function useDeleteTask() {
  const { api } = useCommitDeps();
  return useWrite((id: string) => api.deleteTask(id));
}

export function useConvertTaskToGoal() {
  const { api } = useCommitDeps();
  return useWrite((id: string) => api.convertTaskToGoal(id));
}

export function useToggleCompletion() {
  const { api } = useCommitDeps();
  return useWrite(async (v: { taskId: string; date: string; done: boolean }) => {
    if (v.done) await api.uncomplete(v.taskId, v.date);
    else await api.complete(v.taskId, v.date);
  });
}

export function useOpenTasks() {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: ['commit', 'open-tasks'], queryFn: () => api.listOpenTasks() });
}

export function useCompletedOn(date: string) {
  const { api } = useCommitDeps();
  return useQuery({
    queryKey: ['commit', 'completed-on', date],
    queryFn: () => api.listCompletedOn(date),
  });
}

export function useCalendar(from: string, to: string) {
  const { api } = useCommitDeps();
  return useQuery({
    queryKey: ['commit', 'calendar', from, to],
    queryFn: () => api.calendar(from, to),
    placeholderData: keepPreviousData,
  });
}

export function useSchedule() {
  const { api } = useCommitDeps();
  return useWrite((input: CreateScheduledTaskRequest) => api.schedule(input));
}

export function useReschedule() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; patch: PatchScheduledTaskRequest }) =>
    api.reschedule(v.id, v.patch),
  );
}

export function useUnschedule() {
  const { api } = useCommitDeps();
  return useWrite((id: string) => api.unschedule(id));
}

/** All the time tracked on each task, in minutes, by task id. */
export function useTaskTotals() {
  const { timeStats } = useCommitDeps();
  return useQuery({
    queryKey: ['commit', 'task-totals'],
    queryFn: () => timeStats.taskTotals(),
  });
}

export function useAllTasks() {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: ['commit', 'every-task'], queryFn: () => api.listAllTasks() });
}

/** Open tasks that can still be planned: none under an achieved or abandoned goal. */
export function useSchedulableTasks() {
  const open = useOpenTasks();
  const goals = useAllGoals();
  const byId = new Map((goals.data ?? []).map((g) => [g.id, g]));
  const over = (goalId: string | null): boolean => {
    const goal = goalId ? byId.get(goalId) : undefined;
    if (!goal) return false;
    return goal.status === 'achieved' || goal.status === 'abandoned' || over(goal.parentGoalId);
  };
  return {
    data: goals.data && open.data?.filter((t) => !over(t.goalId)),
    error: open.error ?? goals.error,
  };
}
