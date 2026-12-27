import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InsightsApi } from '../api/insights-api';
import { useInsightsDeps } from './insights-context';

export function useWeekReview(date: string) {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'review', date], queryFn: () => api.week(date) });
}

export function usePlans() {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'plans'], queryFn: () => api.plans() });
}

export function useChoices() {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'choices'], queryFn: () => api.choices() });
}

/** Any change, after which everything on screen is read again. */
export function useChange<V>(work: (api: InsightsApi, value: V) => Promise<unknown>) {
  const { api } = useInsightsDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: V) => work(api, value),
    onSuccess: () => client.invalidateQueries(),
  });
}
