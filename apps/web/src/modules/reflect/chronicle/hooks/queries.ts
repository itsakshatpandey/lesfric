import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { refresh, withFields } from '../../../../shared/lib/cache';
import { newId, useInstant, useSaver, useWithNew } from '../../../../shared/lib/saving';
import type {
  CreateCategoryRequest,
  CreateEntryRequest,
  Entry,
  PatchCategoryRequest,
  PatchEntryRequest,
  StartTimerRequest,
  StopTimerRequest,
  TaskOption,
} from '../api/chronicle-api';
import { zonedParts } from '../../../../shared/lib/dates';
import { useChronicleDeps } from './chronicle-context';

const keys = {
  categories: ['chronicle', 'categories'] as const,
  entries: (from: string, to: string) => ['chronicle', 'entries', from, to] as const,
  timer: ['chronicle', 'timer'] as const,
  openTasks: ['chronicle', 'open-tasks'] as const,
  goals: ['chronicle', 'goals'] as const,
};

export function useCategories() {
  const { api } = useChronicleDeps();
  return useQuery({ queryKey: keys.categories, queryFn: () => api.listCategories() });
}

/** The tasks with these ids, as an entry shows them, as far as they are known here. */
function linkedTasks(client: QueryClient, ids: readonly string[]): Entry['tasks'] {
  const known = client.getQueryData<TaskOption[]>(keys.openTasks) ?? [];
  return ids.flatMap((id) => {
    const task = known.find((t) => t.id === id);
    if (!task) return [];
    const { name, goalId, goalName, categoryId } = task;
    const share = 1 / ids.length;
    return {
      ...{ id, name, goalId, goalName, categoryId },
      ...{ status: 'started' as const, shareCategoryId: categoryId, share },
    };
  });
}

/** What an entry looks like until the server has made it. */
function draftEntry(
  client: QueryClient,
  input: StartTimerRequest & { start: string; end: string | null },
  id: string,
  at: string,
): Entry {
  const tasks = linkedTasks(client, input.taskIds ?? (input.taskId ? [input.taskId] : []));
  return {
    id,
    title: input.title ?? (tasks.length > 0 ? null : (input.newTask?.name ?? null)),
    description: input.description ?? null,
    focus: input.focus ?? null,
    personIds: input.personIds ?? [],
    medium: input.medium ?? null,
    initiatedBy: input.initiatedBy ?? [],
    topic: input.topic ?? null,
    reason: input.reason ?? null,
    start: input.start,
    end: input.end,
    task: tasks[0] ?? null,
    tasks,
    customShares: false,
    categoryId: tasks[0]?.categoryId ?? input.categoryId ?? null,
    source: input.end ? 'manual' : 'timer',
    overlaps: false,
    createdAt: at,
    updatedAt: at,
  };
}

export function useEntries(from: string, to: string) {
  const { api, timezone } = useChronicleDeps();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: keys.entries(from, to),
    queryFn: () => api.listEntries(from, to),
    placeholderData: keepPreviousData,
  });
  const day = (iso: string) => zonedParts(new Date(iso), timezone).date;
  return useWithNew<CreateEntryRequest, Entry>(
    query,
    'entry',
    (input, id, at) =>
      day(input.start) <= to && day(input.end) >= from ? draftEntry(client, input, id, at) : null,
    (entry) => entry.start,
  );
}

const timerKey = (what: 'start' | 'stop' | 'discard') => ['timer', what] as const;

/** The running timer, going by what was last pressed while the server is still answering. */
export function useTimer(): { data: Entry | null | undefined } {
  const { api } = useChronicleDeps();
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: keys.timer,
    queryFn: () => api.getTimer(),
  });
  const pressed = useMutationState({
    filters: { mutationKey: ['timer'], status: 'pending' },
    select: (m) => ({
      id: newId(m.mutationId),
      what: m.options.mutationKey?.[1],
      input: m.state.variables as StartTimerRequest,
      at: new Date(m.state.submittedAt).toISOString(),
    }),
  }).at(-1);
  if (data === undefined || !pressed) return { data };
  if (pressed.what !== 'start') return { data: null };
  const { id, input, at } = pressed;
  return { data: draftEntry(client, { ...input, start: at, end: null }, id, at) };
}

export function useOpenTasks() {
  const { api } = useChronicleDeps();
  return useQuery({ queryKey: keys.openTasks, queryFn: () => api.listOpenTasks() });
}

export function useGoalOptions() {
  const { api } = useChronicleDeps();
  return useQuery({ queryKey: keys.goals, queryFn: () => api.listGoals() });
}

/** The current time, updated every `everyMs`. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, everyMs);
    return () => {
      clearInterval(id);
    };
  }, [everyMs]);
  return now;
}

/**
 * An entry can complete a task, create one or reactivate a goal, so a write here
 * makes Commit's data stale as well as Chronicle's: everything is invalidated.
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

/** Puts a saved entry in the running timer's place, or takes it out, without another read. */
function showTimer(client: QueryClient, entry: Entry) {
  client.setQueryData<Entry | null>(keys.timer, (running) => {
    if (!entry.end) return entry;
    return running?.id === entry.id ? null : running;
  });
}

export function useStopTimer() {
  const { api, onSaved } = useChronicleDeps();
  const client = useQueryClient();
  return useMutation({
    mutationKey: timerKey('stop'),
    mutationFn: (input: StopTimerRequest) => api.stopTimer(input),
    onSuccess: (entry) => {
      showTimer(client, entry);
      refresh(client);
      const { id, start, end } = entry;
      if (end) onSaved?.({ id, start, end });
    },
  });
}

export function useCreateCategory() {
  const { api } = useChronicleDeps();
  return useWrite((input: CreateCategoryRequest) => api.createCategory(input));
}

export function useCategorySaver() {
  const { api } = useChronicleDeps();
  return useSaver<never, PatchCategoryRequest, unknown>({
    kind: 'category',
    label: 'Category',
    nameOf: (v) => v.name,
    update: (id, patch) => api.updateCategory(id, patch),
    remove: (id) => api.deleteCategory(id),
  });
}

/** Adds, edits and deletes entries without waiting. */
export function useEntrySaver() {
  const { api, onSaved } = useChronicleDeps();
  const client = useQueryClient();
  return useSaver<CreateEntryRequest, PatchEntryRequest, Entry>({
    kind: 'entry',
    label: 'Time entry',
    nameOf: (v) => v.title ?? v.newTask?.name,
    create: (input) => api.createEntry(input),
    update: (id, patch) => api.updateEntry(id, patch),
    remove: (id) => api.deleteEntry(id),
    shows: ({ taskIds, categoryId, ...patch }) => {
      const tasks = taskIds && linkedTasks(client, taskIds);
      return {
        ...patch,
        ...(tasks && { tasks, task: tasks[0] ?? null }),
        ...(!taskIds?.length && { categoryId }),
      };
    },
    done: ({ id, start, end }) => {
      if (end) onSaved?.({ id, start, end });
    },
  });
}

export function useSplitEntry() {
  const { api } = useChronicleDeps();
  return useWrite((v: { id: string; at: string }) => api.splitEntry(v.id, v.at));
}

export function useResolveOverlaps() {
  const { api } = useChronicleDeps();
  return useWrite((keepId: string) => api.resolveOverlaps(keepId));
}

export function useUndoResolve() {
  const { api } = useChronicleDeps();
  return useWrite((undoId: string) => api.undoResolve(undoId));
}

export function useStartTimer() {
  const { api, onSaved } = useChronicleDeps();
  const client = useQueryClient();
  return useMutation({
    mutationKey: timerKey('start'),
    mutationFn: (input: StartTimerRequest) => api.startTimer(input),
    onMutate: () => client.getQueryData<Entry | null>(keys.timer),
    onSuccess: (started, _input, before) => {
      showTimer(client, started);
      refresh(client);
      // Starting one timer stops the one that was running.
      if (before) onSaved?.({ id: before.id, start: before.start, end: started.start });
    },
  });
}

export function useDiscardTimer() {
  const { api } = useChronicleDeps();
  const client = useQueryClient();
  return useMutation({
    mutationKey: timerKey('discard'),
    mutationFn: () => api.discardTimer(),
    onSuccess: () => {
      client.setQueryData(keys.timer, null);
      refresh(client);
    },
  });
}

export function useSetGoalCategory() {
  const { api } = useChronicleDeps();
  return useInstant(
    'Linking a goal',
    (v: { goalId: string; categoryId: string | null }) =>
      api.setGoalCategory(v.goalId, v.categoryId),
    ({ goalId, categoryId }) => withFields(goalId, { categoryId }),
  );
}
