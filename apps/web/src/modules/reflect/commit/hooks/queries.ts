import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { refresh, withFields } from '../../../../shared/lib/cache';
import {
  isNew,
  useInstant,
  useNew,
  useSaver,
  useWithNew,
  type New,
} from '../../../../shared/lib/saving';
import { useMemo } from 'react';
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
  Goal,
  GoalTree,
  ScheduledTask,
  Task,
  TaskStatus,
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
  const query = useQuery({ queryKey: keys.roots, queryFn: () => api.listGoals({ isRoot: true }) });
  return useWithNew<CreateGoalRequest, Goal>(query, 'goal', (input, id, at) =>
    input.isRoot || !input.parentGoalId ? draftGoal(input, id, at) : null,
  );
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
  const query = useQuery({
    queryKey: keys.tree(id ?? ''),
    queryFn: () => api.getTree(id ?? ''),
    enabled: id !== null,
  });
  const added = useNew<CreateGoalRequest>('goal');
  return {
    error: query.error,
    data: useMemo(() => query.data && withNewGoals(query.data, added), [query.data, added]),
  };
}

/** The tree with the goals that aren't saved yet in their places. */
function withNewGoals(node: GoalTree, added: New<CreateGoalRequest>[]): GoalTree {
  if (added.length === 0) return node;
  const children = node.children.map((c) => withNewGoals(c, added));
  const mine = added.filter(
    (a) => a.input.parentGoalId === node.id && !children.some((c) => c.id === a.sent?.id),
  );
  return { ...node, children: [...children, ...mine.map((a) => draftGoal(a.input, a.id, a.at))] };
}

/** Several trees at once, sharing the cache with `useTree`. */
export function useTrees(ids: string[]) {
  const { api } = useCommitDeps();
  return useQueries({
    queries: ids
      .filter((id) => !isNew(id))
      .map((id) => ({ queryKey: keys.tree(id), queryFn: () => api.getTree(id) })),
  });
}

export function useTasks(goalId: string | null) {
  const { api } = useCommitDeps();
  const query = useQuery({
    queryKey: keys.tasks(goalId),
    queryFn: () => api.listTasks(goalId),
  });
  return useWithNew<NewTask, Task>(query, 'task', (v, id, at) =>
    v.goalId === goalId ? draftTask(v, id, at, '') : null,
  );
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
    enabled: !isNew(taskId),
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
    onSuccess: () => {
      refresh(client);
    },
  });
}

export function useCreateGoal() {
  const { api } = useCommitDeps();
  const client = useQueryClient();
  // Waits for the reads: whoever asked for the goal picks it straight away.
  return useMutation({
    mutationFn: (input: CreateGoalRequest) => api.createGoal(input),
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useUpdateGoal() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; patch: PatchGoalRequest } & WriteOptions) =>
    api.updateGoal(v.id, v.patch, v),
  );
}

/** Pins a goal to the focus page, or unpins it. */
export function usePinGoal() {
  const { api } = useCommitDeps();
  return useInstant(
    'Pinning a goal',
    ({ id, isFocused }: { id: string; isFocused: boolean }) => api.updateGoal(id, { isFocused }),
    ({ id, isFocused }) => withFields(id, { isFocused }),
  );
}

/** Adds and edits goals without waiting, where the server has no reason to refuse. */
export function useGoalSaver() {
  const { api } = useCommitDeps();
  return useSaver<CreateGoalRequest, PatchGoalRequest, Goal>({
    kind: 'goal',
    label: 'Goal',
    nameOf: (v) => v.name,
    create: (input) => api.createGoal(input),
    update: (id, patch) => api.updateGoal(id, patch),
  });
}

/** What a goal looks like until the server has made it. */
function draftGoal(input: CreateGoalRequest, id: string, at: string): GoalTree {
  const deadline = input.deadline ?? null;
  return {
    id,
    name: input.name,
    description: input.description ?? null,
    priority: 0,
    isRoot: input.isRoot ?? !input.parentGoalId,
    isFocused: input.isFocused ?? false,
    parentGoalId: input.parentGoalId ?? null,
    categoryId: input.categoryId ?? null,
    deadline,
    status: 'active',
    autoPauseMode: input.autoPauseMode ?? 'inherit',
    autoPauseAfterDays: input.autoPauseAfterDays ?? null,
    statusChangedAt: at,
    statusChangedBy: 'user',
    lastActivityAt: at,
    createdAt: at,
    updatedAt: at,
    effectiveDeadline: deadline,
    deadlineInheritedFrom: null,
    isOverdue: false,
    effectiveAutoPause: { enabled: false, afterDays: null, inheritedFrom: null },
    children: [],
    hasMoreChildren: false,
    tasks: [],
  };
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

export interface NewTask {
  goalId: string | null;
  input: CreateTaskRequest;
}

export function useCreateTask() {
  const { api } = useCommitDeps();
  return useWrite((v: NewTask) => api.createTask(v.goalId, v.input));
}

export function useUpdateTask() {
  const { api } = useCommitDeps();
  return useWrite((v: { id: string; patch: PatchTaskRequest } & WriteOptions) =>
    api.updateTask(v.id, v.patch, v),
  );
}

/** Ticks a task off, or moves it to another status. */
export function useSetTaskStatus() {
  const { api } = useCommitDeps();
  return useInstant(
    'Changing a task',
    ({ id, status }: { id: string; status: TaskStatus }) => api.updateTask(id, { status }),
    ({ id, status }) =>
      (item) => {
        if (item['id'] === id && 'status' in item && 'kind' in item) return { ...item, status };
        const task = item['task'] as { id?: string; kind?: string } | undefined;
        if (task?.id === id && task.kind === 'one_off' && 'done' in item) {
          return { ...item, done: status === 'completed' };
        }
        return item;
      },
  );
}

/** Adds, edits and deletes tasks without waiting. A change of deadline or goal can be refused
 * with a choice to make, so the form uses `useCreateTask` and `useUpdateTask` for those. */
export function useTaskSaver() {
  const { api } = useCommitDeps();
  return useSaver<NewTask, PatchTaskRequest, Task>({
    kind: 'task',
    label: 'Task',
    nameOf: (v) => ('input' in v ? v.input.name : v.name),
    create: (v) => api.createTask(v.goalId, v.input),
    update: (id, patch) => api.updateTask(id, patch),
    remove: (id) => api.deleteTask(id),
  });
}

/** What a task looks like until the server has made it. */
function draftTask({ goalId, input }: NewTask, id: string, at: string, goalName: string): Task {
  const recurring = input.kind === 'recurring';
  const deadline = ('deadline' in input ? input.deadline : null) ?? null;
  return {
    id,
    goalId,
    goalName,
    categoryId: (input as { categoryId?: string | null }).categoryId ?? null,
    name: input.name,
    description: input.description ?? null,
    kind: recurring ? 'recurring' : 'one_off',
    status: 'not_started',
    completedAt: null,
    recurrence: recurring ? input.recurrence : null,
    startsOn: (recurring ? input.startsOn : null) ?? null,
    completionCount: 0,
    lastCompletedOn: null,
    priority: 0,
    deadline,
    createdAt: at,
    updatedAt: at,
    effectiveDeadline: deadline,
    deadlineInheritedFrom: null,
    isOverdue: false,
    isScheduledToday: null,
    isDoneToday: recurring ? false : null,
  };
}

export function useConvertTaskToGoal() {
  const { api } = useCommitDeps();
  return useWrite((id: string) => api.convertTaskToGoal(id));
}

export function useToggleCompletion() {
  const { api } = useCommitDeps();
  const today = useToday();
  return useInstant(
    'Ticking off a task',
    async (v: { taskId: string; date: string; done: boolean }) => {
      if (v.done) await api.uncomplete(v.taskId, v.date);
      else await api.complete(v.taskId, v.date);
    },
    ({ taskId, date, done }) =>
      (item) => {
        if (date === today && item['id'] === taskId && 'isDoneToday' in item) {
          return { ...item, isDoneToday: !done };
        }
        const task = item['task'] as { id?: string } | undefined;
        if (task?.id === taskId && item['date'] === date && 'done' in item) {
          return { ...item, done: !done };
        }
        return item;
      },
  );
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
  const client = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ['commit', 'calendar', from, to],
    queryFn: () => api.calendar(from, to),
    placeholderData: keepPreviousData,
  });
  const added = useNew<NewItem>('schedule').flatMap(({ id, input, at, sent }) => {
    if (input.date < from || input.date > to || data?.scheduled.some((i) => i.id === sent?.id)) {
      return [];
    }
    const known =
      'taskId' in input &&
      client
        .getQueriesData<Task[]>({ queryKey: ['commit'] })
        .flatMap(([, list]) => (Array.isArray(list) ? list : []))
        .find((t) => t.id === input.taskId && 'kind' in t);
    const task = 'newTask' in input ? draftTask(input.newTask, id, at, '') : known;
    if (!task) return [];
    const { start = null, end = null, date } = input;
    const item: ScheduledTask = {
      id,
      date,
      start,
      end,
      source: 'app',
      task,
      done: false,
      createdAt: at,
      updatedAt: at,
    };
    return [item];
  });
  return {
    error,
    data: data && added.length > 0 ? { ...data, scheduled: [...data.scheduled, ...added] } : data,
  };
}

/** A task to put on a day, which may have to be made first. */
export type NewItem = Omit<CreateScheduledTaskRequest, 'taskId'> &
  ({ taskId: string } | { newTask: NewTask });

/** Tasks already made for an item, so that trying it again doesn't make a second one. */
const made = new WeakMap<object, string>();

/** Puts tasks on days, moves them and takes them off, without waiting. */
export function useScheduleSaver() {
  const { api } = useCommitDeps();
  return useSaver<NewItem, PatchScheduledTaskRequest, ScheduledTask>({
    kind: 'schedule',
    label: 'Task on a day',
    nameOf: (v) => ('newTask' in v ? v.newTask.input.name : null),
    create: async (input) => {
      const { date, start, end } = input;
      let taskId = 'taskId' in input ? input.taskId : made.get(input);
      if (!taskId && 'newTask' in input) {
        taskId = (await api.createTask(input.newTask.goalId, input.newTask.input)).id;
        made.set(input, taskId);
      }
      return api.schedule({ taskId: taskId ?? '', date, start, end });
    },
    update: (id, patch) => api.reschedule(id, patch),
    remove: (id) => api.unschedule(id),
  });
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
  const query = useQuery({
    queryKey: ['commit', 'every-task'],
    queryFn: () => api.listAllTasks(),
  });
  return useWithNew<NewTask, Task>(query, 'task', (v, id, at) => {
    // Named as its neighbours are; a goal without any other task gets its name when it is read.
    const goalName = query.data?.find((t) => t.goalId === v.goalId)?.goalName ?? '';
    return draftTask(v, id, at, goalName);
  });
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
