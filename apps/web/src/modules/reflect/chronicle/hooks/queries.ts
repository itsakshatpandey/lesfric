import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  CreateCategoryRequest,
  CreateEntryRequest,
  PatchCategoryRequest,
  PatchEntryRequest,
  StartTimerRequest,
  StopTimerRequest,
} from '../api/chronicle-api';
import { useChronicleDeps } from './chronicle-context';

const keys = {
  categories: ['chronicle', 'categories'] as const,
  entries: (from: string, to: string) => ['chronicle', 'entries', from, to] as const,
  timer: ['chronicle', 'timer'] as const,
  openTasks: ['chronicle', 'open-tasks'] as const,
  goals: ['chronicle', 'goals'] as const,
};

/** Other devices can change things, so what is on screen is refetched this often. */
const SYNC_MS = 30_000;

export function useCategories() {
  const { api } = useChronicleDeps();
  return useQuery({ queryKey: keys.categories, queryFn: () => api.listCategories() });
}

export function useEntries(from: string, to: string) {
  const { api } = useChronicleDeps();
  return useQuery({
    queryKey: keys.entries(from, to),
    queryFn: () => api.listEntries(from, to),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_MS,
  });
}

export function useTimer() {
  const { api } = useChronicleDeps();
  return useQuery({
    queryKey: keys.timer,
    queryFn: () => api.getTimer(),
    refetchInterval: SYNC_MS,
  });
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
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries() });
}

export function useCreateCategory() {
  const { api } = useChronicleDeps();
  return useWrite((input: CreateCategoryRequest) => api.createCategory(input));
}

export function useUpdateCategory() {
  const { api } = useChronicleDeps();
  return useWrite((v: { id: string; patch: PatchCategoryRequest }) =>
    api.updateCategory(v.id, v.patch),
  );
}

export function useDeleteCategory() {
  const { api } = useChronicleDeps();
  return useWrite((id: string) => api.deleteCategory(id));
}

export function useCreateEntry() {
  const { api } = useChronicleDeps();
  return useWrite((input: CreateEntryRequest) => api.createEntry(input));
}

export function useUpdateEntry() {
  const { api } = useChronicleDeps();
  return useWrite((v: { id: string; patch: PatchEntryRequest }) => api.updateEntry(v.id, v.patch));
}

export function useDeleteEntry() {
  const { api } = useChronicleDeps();
  return useWrite((id: string) => api.deleteEntry(id));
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
  const { api } = useChronicleDeps();
  return useWrite((input: StartTimerRequest) => api.startTimer(input));
}

export function useStopTimer() {
  const { api } = useChronicleDeps();
  return useWrite((input: StopTimerRequest) => api.stopTimer(input));
}

export function useDiscardTimer() {
  const { api } = useChronicleDeps();
  return useWrite(() => api.discardTimer());
}

export function useSetGoalCategory() {
  const { api } = useChronicleDeps();
  return useWrite((v: { goalId: string; categoryId: string | null }) =>
    api.setGoalCategory(v.goalId, v.categoryId),
  );
}
