import {
  keepPreviousData,
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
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

/** How many a long list brings at a time. */
const PAGE = 50;

/** The pages fetched so far as one list, with what `LoadMore` needs to get the next. */
function usePaged<T, TCursor>(
  queryKey: readonly unknown[],
  load: (cursor: TCursor | undefined) => Promise<T[]>,
  cursorOf: (last: T) => TCursor,
  enabled = true,
) {
  const query = useInfiniteQuery<
    T[],
    Error,
    InfiniteData<T[]>,
    readonly unknown[],
    TCursor | undefined
  >({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam as TCursor | undefined),
    initialPageParam: undefined,
    getNextPageParam: (page) => {
      const last = page.at(-1);
      return last !== undefined && page.length >= PAGE ? cursorOf(last) : undefined;
    },
    enabled,
  });
  const { fetchNextPage } = query;
  const more = useCallback(() => void fetchNextPage({ cancelRefetch: false }), [fetchNextPage]);
  return {
    data: query.data?.pages.flat(),
    error: query.error,
    hasMore: query.hasNextPage,
    busy: query.isFetching || query.isError,
    more,
  };
}

export function useEventPages() {
  const { api } = useCaptureDeps();
  return usePaged(
    ['capture', 'events', 'pages'],
    (after: { before: string; beforeId: string } | undefined) =>
      api.listEvents({ limit: PAGE, ...after }),
    (event) => ({ before: event.at, beforeId: event.id }),
  );
}

export function useEventsOn(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'events', 'on', date],
    queryFn: () => api.listEvents({ from: date, to: date }),
  });
}

/** The newest `count` events. */
export function useRecentEvents(count: number) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'events', 'recent', count],
    queryFn: () => api.listEvents({ limit: count }),
  });
}

/** Particular events, each fetched by id. One that can't be read is left out. */
export function useEventsById(ids: readonly string[]) {
  const { api } = useCaptureDeps();
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['capture', 'event', id],
      queryFn: () => api.getEvent(id),
    })),
    combine: (results) => results.flatMap((r) => r.data ?? []),
  });
}

export function useEvent(id: string) {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'event', id], queryFn: () => api.getEvent(id) });
}

export function useJournalPages(categoryId: string) {
  const { api } = useCaptureDeps();
  return usePaged(
    ['capture', 'journals', categoryId],
    (before: string | undefined) => api.listJournals(categoryId, PAGE, before),
    (page) => page.date,
    categoryId !== '',
  );
}

export function useJournalsOn(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'journals-on', date],
    queryFn: () => api.listJournalsOn(date),
  });
}

export function usePlanPages() {
  const { api } = useCaptureDeps();
  return usePaged(
    ['capture', 'plans', 'pages'],
    (before: string | undefined) => api.listPlans({ limit: PAGE, ...(before && { before }) }),
    (plan) => plan.date,
  );
}

export function usePlanOn(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'plans', 'on', date],
    queryFn: () => api.listPlans({ from: date, to: date }),
    select: (plans) => plans[0],
  });
}

/** What a day's plan says, for the dialog that writes it. */
export function useSavedPlan(date: string) {
  const plan = usePlanOn(date);
  return { saved: plan.data, loading: plan.isPending };
}

export function useDayMark(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'day-marks', date],
    queryFn: () => api.listDayMarks(date, date),
  });
}

export function useSaveDayMark() {
  const { api } = useCaptureDeps();
  // Nothing left to say about the day removes the mark.
  return useWrite(
    async (v: { date: string; title: string | null; rating: number | null }): Promise<void> => {
      if (v.title === null && v.rating === null) await api.deleteDayMark(v.date);
      else await api.writeDayMark(v.date, { title: v.title, rating: v.rating });
    },
  );
}

/** What a category's journal page for a day says, for the dialog that writes it. */
export function useSavedJournal(categoryId: string, date: string) {
  const pages = useJournalsOn(date);
  return { saved: pages.data?.find((p) => p.categoryId === categoryId), loading: !pages.data };
}

export function useProgressNotes() {
  const { api } = useCaptureDeps();
  return useQuery({ queryKey: ['capture', 'progress'], queryFn: () => api.listProgress() });
}

export function useProgressOn(date: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'progress', date],
    queryFn: () => api.listProgress({ from: date, to: date }),
  });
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
/** Turns a thought into a task, so that time can be tracked on it. */
export function useThoughtToTask() {
  const { api, createTask } = useCaptureDeps();
  return useWrite(async (thought: { id: string; text: string }) => {
    const firstLine = thought.text.trim().split('\n')[0] ?? '';
    const taskId = await createTask(firstLine.slice(0, 200));
    await api.updateThought(thought.id, { actionable: true, taskId });
  });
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
