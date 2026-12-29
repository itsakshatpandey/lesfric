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
import { refresh } from '../../../../shared/lib/cache';
import { zonedParts } from '../../../../shared/lib/dates';
import { useInstant, useSaver, useWithNew } from '../../../../shared/lib/saving';
import type {
  CreateEventRequest,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateProgressRequest,
  CreateThoughtRequest,
  CaptureEvent,
  EntryFilter,
  Feeling,
  PatchEventRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchProgressRequest,
  PatchThoughtRequest,
  Progress,
  Thought,
} from '../api/capture-api';
import { useCaptureDeps } from './capture-context';

export function useFeelingTypes() {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'feeling-types'],
    queryFn: () => api.listFeelingTypes(),
  });
}

/** Whether a new feeling or thought belongs in a list. */
function fits(record: Feeling | Thought, filter: EntryFilter, timezone: string): boolean {
  const { date } = zonedParts(new Date(record.at), timezone);
  const { personId, eventId, linked, actionable, from, to } = filter;
  return (
    (!from || date >= from) &&
    (!to || date <= to) &&
    (!personId || record.personIds.includes(personId)) &&
    (!eventId || record.eventIds.includes(eventId)) &&
    (!linked || record.eventIds.length + record.interactionIds.length > 0) &&
    (!actionable || ('actionable' in record && record.actionable))
  );
}

/** What a feeling and a thought have in common until the server has made them. */
const draft = (input: CreateFeelingRequest | CreateThoughtRequest, id: string, at: string) => ({
  id,
  at: input.at ?? at,
  personIds: input.personIds ?? [],
  eventIds: input.eventIds ?? [],
  interactionIds: input.interactionIds ?? [],
  moment: input.moment ?? ('day' as const),
  createdAt: at,
  updatedAt: at,
});

export function useFeelings(filter: EntryFilter) {
  const { api, timezone } = useCaptureDeps();
  const query = useQuery({
    queryKey: ['capture', 'feelings', filter],
    queryFn: () => api.listFeelings(filter),
    placeholderData: keepPreviousData,
  });
  return useWithNew<CreateFeelingRequest, Feeling>(
    query,
    'feeling',
    (input, id, at) => {
      const { feelingTypeId, note = null } = input;
      const made = {
        ...draft(input, id, at),
        ...{ feelingTypeId, note, outcome: null, untimed: false },
      };
      return fits(made, filter, timezone) ? made : null;
    },
    (f) => f.at,
  );
}

export function useThoughts(filter: EntryFilter) {
  const { api, timezone } = useCaptureDeps();
  const query = useQuery({
    queryKey: ['capture', 'thoughts', filter],
    queryFn: () => api.listThoughts(filter),
    placeholderData: keepPreviousData,
  });
  return useWithNew<CreateThoughtRequest, Thought>(
    query,
    'thought',
    (input, id, at) => {
      const { text, actionable = false } = input;
      const made = { ...draft(input, id, at), text, actionable, doneAt: null, taskId: null };
      return fits(made, filter, timezone) ? made : null;
    },
    (t) => t.at,
  );
}

const draftEvent = (input: CreateEventRequest, id: string, at: string): CaptureEvent => ({
  id,
  description: input.description,
  at: input.at ?? at,
  createdAt: at,
  updatedAt: at,
});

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
  const pages = usePaged(
    ['capture', 'events', 'pages'],
    (after: { before: string; beforeId: string } | undefined) =>
      api.listEvents({ limit: PAGE, ...after }),
    (event) => ({ before: event.at, beforeId: event.id }),
  );
  const { data } = useWithNew<CreateEventRequest, CaptureEvent>(
    { ...pages, isPending: false, isFetching: false },
    'event',
    draftEvent,
    (e) => e.at,
  );
  return { ...pages, data };
}

export function useEventsOn(date: string) {
  const { api, timezone } = useCaptureDeps();
  const query = useQuery({
    queryKey: ['capture', 'events', 'on', date],
    queryFn: () => api.listEvents({ from: date, to: date }),
  });
  return useWithNew<CreateEventRequest, CaptureEvent>(query, 'event', (input, id, at) => {
    const event = draftEvent(input, id, at);
    return zonedParts(new Date(event.at), timezone).date === date ? event : null;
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
  return useInstant(
    'Naming the day',
    // Nothing left to say about the day removes the mark.
    async (v: { date: string; title: string | null; rating: number | null }): Promise<void> => {
      if (v.title === null && v.rating === null) await api.deleteDayMark(v.date);
      else await api.writeDayMark(v.date, { title: v.title, rating: v.rating });
    },
    ({ date, title, rating }) =>
      (item) => {
        if (item['date'] !== date || !('rating' in item) || !('title' in item)) return item;
        return title === null && rating === null ? null : { ...item, title, rating };
      },
  );
}

/** What a category's journal page for a day says, for the dialog that writes it. */
export function useSavedJournal(categoryId: string, date: string) {
  const pages = useJournalsOn(date);
  return { saved: pages.data?.find((p) => p.categoryId === categoryId), loading: !pages.data };
}

const draftProgress = (input: CreateProgressRequest, id: string, at: string): Progress => ({
  id,
  date: input.date ?? at.slice(0, 10),
  text: input.text,
  goalIds: input.goalIds ?? [],
  createdAt: at,
  updatedAt: at,
});

export function useProgressNotes() {
  const { api } = useCaptureDeps();
  const query = useQuery({
    queryKey: ['capture', 'progress'],
    queryFn: () => api.listProgress(),
  });
  return useWithNew<CreateProgressRequest, Progress>(
    query,
    'progress',
    draftProgress,
    (n) => n.date,
  );
}

export function useProgressOn(date: string) {
  const { api } = useCaptureDeps();
  const query = useQuery({
    queryKey: ['capture', 'progress', date],
    queryFn: () => api.listProgress({ from: date, to: date }),
  });
  return useWithNew<CreateProgressRequest, Progress>(query, 'progress', (input, id, at) =>
    input.date === date ? draftProgress(input, id, at) : null,
  );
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
  return useMutation({
    mutationFn,
    onSuccess: () => {
      refresh(client);
    },
  });
}

/** For what the screen needs read again before going on: written pages, and new choices. */
function useWriteAndRead<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries() });
}

type Save<TCreate, TPatch> = { id: string; patch: TPatch } | { input: TCreate };

export function useSaveFeelingType() {
  const { api } = useCaptureDeps();
  return useWriteAndRead((v: Save<CreateFeelingTypeRequest, PatchFeelingTypeRequest>) =>
    'id' in v ? api.updateFeelingType(v.id, v.patch) : api.createFeelingType(v.input),
  );
}

export function useSaveFeeling() {
  const { api } = useCaptureDeps();
  return useWrite((v: Save<CreateFeelingRequest, PatchFeelingRequest>) =>
    'id' in v ? api.updateFeeling(v.id, v.patch) : api.createFeeling(v.input),
  );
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
  return useWriteAndRead((v: { categoryId: string; date: string; text: string }) =>
    api.writeJournal(v.categoryId, v.date, v.text),
  );
}
export function useDeleteJournal() {
  const { api } = useCaptureDeps();
  return useWriteAndRead((v: { categoryId: string; date: string }) =>
    api.deleteJournal(v.categoryId, v.date),
  );
}

export function useWritePlan() {
  const { api } = useCaptureDeps();
  return useWriteAndRead((v: { date: string; text: string }) => api.writePlan(v.date, v.text));
}
export function useDeletePlan() {
  const { api } = useCaptureDeps();
  return useWriteAndRead((date: string) => api.deletePlan(date));
}

/*
 * Savers don't keep the form waiting. The hooks above that start with `useSave` do, for when
 * something comes after: a nudge, or pictures that need an id to go with.
 */

export function useFeelingSaver() {
  const { api } = useCaptureDeps();
  return useSaver<CreateFeelingRequest, PatchFeelingRequest, Feeling>({
    kind: 'feeling',
    label: 'Feeling',
    nameOf: (v) => v.note,
    create: (input) => api.createFeeling(input),
    update: (id, patch) => api.updateFeeling(id, patch),
    remove: (id) => api.deleteFeeling(id),
  });
}

export function useThoughtSaver() {
  const { api } = useCaptureDeps();
  return useSaver<CreateThoughtRequest, PatchThoughtRequest, Thought>({
    kind: 'thought',
    label: 'Thought',
    nameOf: (v) => v.text,
    create: (input) => api.createThought(input),
    update: (id, patch) => api.updateThought(id, patch),
    remove: (id) => api.deleteThought(id),
    shows: ({ done, ...patch }) => ({
      ...patch,
      ...(done !== undefined && { doneAt: done ? new Date().toISOString() : null }),
    }),
  });
}

export function useEventSaver() {
  const { api } = useCaptureDeps();
  return useSaver<CreateEventRequest, PatchEventRequest, CaptureEvent>({
    kind: 'event',
    label: 'Event',
    nameOf: (v) => v.description,
    create: (input) => api.createEvent(input),
    update: (id, patch) => api.updateEvent(id, patch),
  });
}

export function useProgressSaver() {
  const { api } = useCaptureDeps();
  return useSaver<CreateProgressRequest, PatchProgressRequest, Progress>({
    kind: 'progress',
    label: 'Progress',
    nameOf: (v) => v.text,
    create: (input) => api.createProgress(input),
    update: (id, patch) => api.updateProgress(id, patch),
    remove: (id) => api.deleteProgress(id),
  });
}

export function useDeleteFeelingType() {
  const { api } = useCaptureDeps();
  return useSaver<never, never, never>({
    kind: 'feeling-type',
    label: 'Feeling category',
    remove: (id) => api.deleteFeelingType(id),
  });
}
