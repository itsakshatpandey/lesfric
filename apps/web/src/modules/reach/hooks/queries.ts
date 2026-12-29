import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReachApi } from '../api/reach-api';
import { useReachDeps } from './reach-context';

export function useReachApi(): ReachApi {
  return useReachDeps().api;
}

export function useReachState() {
  const api = useReachApi();
  return useQuery({
    queryKey: ['reach', 'state'],
    queryFn: () => api.state(),
    // While a check runs, its progress is asked for now and then.
    refetchInterval: (query) => (query.state.data?.checking ? 5000 : false),
  });
}

export function useJobs() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'jobs'], queryFn: () => api.jobs() });
}

export function useJob(id: string) {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'job', id], queryFn: () => api.job(id) });
}

export function useCompanies() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'companies'], queryFn: () => api.companies() });
}

export function useProfile() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'profile'], queryFn: () => api.profile() });
}

export function useSkills() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'skills'], queryFn: () => api.skills() });
}

export function useSettings() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'settings'], queryFn: () => api.settings() });
}

export function useSuggestions() {
  const api = useReachApi();
  return useQuery({ queryKey: ['reach', 'suggestions'], queryFn: () => api.suggestions() });
}

/** A write to Reach, after which everything of Reach is read again. */
export function useWrite<V, R>(send: (api: ReachApi, input: V) => Promise<R>) {
  const api = useReachApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => send(api, input),
    onSettled: () => client.invalidateQueries({ queryKey: ['reach'] }),
  });
}
