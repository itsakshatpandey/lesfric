import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, todayIn } from '../../../../shared/lib/dates';
import type {
  CreateGoalRequest,
  CreateTaskRequest,
  DeleteStrategy,
  PatchGoalRequest,
  PatchTaskRequest,
  WriteOptions,
} from '../api/commit-api';
import type { TimeRange } from '../api/time-stats';
import { useCommitDeps } from './commit-context';

const keys = {
  all: ['commit'] as const,
  roots: ['commit', 'roots'] as const,
  goal: (id: string) => ['commit', 'goal', id] as const,
  tree: (id: string) => ['commit', 'tree', id] as const,
  tasks: (goalId: string) => ['commit', 'tasks', goalId] as const,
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

export function useGoal(id: string) {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: keys.goal(id), queryFn: () => api.getGoal(id) });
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

export function useTasks(goalId: string) {
  const { api } = useCommitDeps();
  return useQuery({ queryKey: keys.tasks(goalId), queryFn: () => api.listTasks(goalId) });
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

export function useTimeStats(goalId: string, range: TimeRange) {
  const { timeStats } = useCommitDeps();
  const series = useQuery({
    queryKey: ['commit', 'time-series', goalId, range],
    queryFn: () => timeStats.series(goalId, range),
    enabled: timeStats.available,
  });
  const breakdown = useQuery({
    queryKey: ['commit', 'time-breakdown', goalId, range],
    queryFn: () => timeStats.breakdown(goalId, range),
    enabled: timeStats.available,
  });
  return {
    available: timeStats.available,
    series: series.data ?? [],
    breakdown: breakdown.data ?? [],
  };
}

/**
 * Goals, tasks and completions all feed each other's computed fields (effective deadlines,
 * counts, reactivation), so every write invalidates the whole module.
 */
function useWrite<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.all }),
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
  return useWrite((v: { goalId: string; input: CreateTaskRequest }) =>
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
