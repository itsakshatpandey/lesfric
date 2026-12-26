import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCollectDeps } from './collect-context';

export function useDay(date: string, live: boolean) {
  const { api } = useCollectDeps();
  return useQuery({
    queryKey: ['collect', 'day', date],
    queryFn: () => api.day(date),
    // The live timer moves as devices upload.
    refetchInterval: live ? 30_000 : false,
  });
}

export function useRules() {
  const { api } = useCollectDeps();
  return useQuery({ queryKey: ['collect', 'rules'], queryFn: () => api.rules() });
}

export function useApps() {
  const { api } = useCollectDeps();
  return useQuery({ queryKey: ['collect', 'apps'], queryFn: () => api.apps() });
}

export function useSettings() {
  const { api } = useCollectDeps();
  return useQuery({ queryKey: ['collect', 'settings'], queryFn: () => api.settings() });
}

export function useChoices() {
  const { categories, tasks } = useCollectDeps();
  const c = useQuery({ queryKey: ['collect', 'categories'], queryFn: categories });
  const t = useQuery({ queryKey: ['collect', 'tasks'], queryFn: tasks });
  return {
    categories: [
      { value: '', label: 'No category' },
      ...(c.data ?? []).map((x) => ({ value: x.id, label: x.name })),
    ],
    tasks: [
      { value: '', label: 'No task' },
      ...(t.data ?? []).map((x) => ({ value: x.id, label: x.name })),
    ],
    error: c.error ?? t.error,
  };
}

/** An approval makes time entries, so everything that shows time is stale after a write. */
export function useWrite<T>(run: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => client.invalidateQueries() });
}
