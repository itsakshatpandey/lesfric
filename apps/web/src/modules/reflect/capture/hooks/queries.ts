import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateEventRequest,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateProgressRequest,
  CreateThoughtRequest,
  EntryFilter,
  PatchEventRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchProgressRequest,
  PatchThoughtRequest,
} from '../api/capture-api';
import { useCaptureDeps } from './capture-context';

export function useFeelingTypes() {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'feeling-types'],
    queryFn: () => api.listFeelingTypes(),
  });
}

export function useFeelings(filter: EntryFilter) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'feelings', filter],
    queryFn: () => api.listFeelings(filter),
    placeholderData: keepPreviousData,
  });
}

export function useThoughts(filter: EntryFilter) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'thoughts', filter],
    queryFn: () => api.listThoughts(filter),
    placeholderData: keepPreviousData,
  });
}

export function useEvents() {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'events'], queryFn: () => api.listEvents() });
}

export function useEvent(id: string) {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'event', id], queryFn: () => api.getEvent(id) });
}

export function useJournals(categoryId: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'journals', categoryId],
    queryFn: () => api.listJournals(categoryId),
    enabled: categoryId !== '',
  });
}

export function useJournalsOn(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'journals-on', date],
    queryFn: () => api.listJournalsOn(date),
  });
}

export function usePlans() {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'plans'], queryFn: () => api.listPlans() });
}

export function useProgressNotes() {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'progress'], queryFn: () => api.listProgress() });
}

export function useCategoryOptions() {
  const { categories } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'category-options'], queryFn: categories });
}

export function useGoalOptions() {
  const { goals } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'goal-options'], queryFn: goals });
}

/** Feelings feed Connect's statistics, so a write here makes everything stale. */
function useWrite<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries() });
}

type Save<TCreate, TPatch> = { id: string; patch: TPatch } | { input: TCreate };

export function useSaveFeelingType() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateFeelingTypeRequest, PatchFeelingTypeRequest>) =>
    'id' in v ? api.updateFeelingType(v.id, v.patch) : api.createFeelingType(v.input),
  );
}
export function useDeleteFeelingType() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteFeelingType(id));
}

export function useSaveFeeling() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateFeelingRequest, PatchFeelingRequest>) =>
    'id' in v ? api.updateFeeling(v.id, v.patch) : api.createFeeling(v.input),
  );
}
export function useDeleteFeeling() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteFeeling(id));
}

export function useSaveThought() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateThoughtRequest, PatchThoughtRequest>) =>
    'id' in v ? api.updateThought(v.id, v.patch) : api.createThought(v.input),
  );
}
export function useDeleteThought() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteThought(id));
}

export function useSaveEvent() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateEventRequest, PatchEventRequest>) =>
    'id' in v ? api.updateEvent(v.id, v.patch) : api.createEvent(v.input),
  );
}
export function useDeleteEvent() {
  const { api } = useCaptureDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteEvent(id),
    // Not the event's own query: it would refetch into a 404.
    onSuccess: (_, id) =>
      client.invalidateQueries({
        predicate: (q) => !(q.queryKey[1] === 'event' && q.queryKey[2] === id),
      }),
  });
}

export function useWriteJournal() {
  const { api } = useCaptureDeps();
  return useWrite((v: { categoryId: string; date: string; text: string }) =>
    api.writeJournal(v.categoryId, v.date, v.text),
  );
}
export function useDeleteJournal() {
  const { api } = useCaptureDeps();
  return useWrite((v: { categoryId: string; date: string }) =>
    api.deleteJournal(v.categoryId, v.date),
  );
}

export function useWritePlan() {
  const { api } = useCaptureDeps();
  return useWrite((v: { date: string; text: string }) => api.writePlan(v.date, v.text));
}
export function useDeletePlan() {
  const { api } = useCaptureDeps();
  return useWrite((date: string) => api.deletePlan(date));
}

export function useSaveProgress() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateProgressRequest, PatchProgressRequest>) =>
    'id' in v ? api.updateProgress(v.id, v.patch) : api.createProgress(v.input),
  );
}
export function useDeleteProgress() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteProgress(id));
}
