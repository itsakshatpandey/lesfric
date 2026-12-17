import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateInteractionRequest,
  CreatePersonRequest,
  CreateThoughtRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchInteractionRequest,
  PatchPersonRequest,
  PatchThoughtRequest,
  StatsRange,
} from '../api/connect-api';
import { useConnectDeps } from './connect-context';

const SYNC_MS = 30_000;

export function usePeople() {
  const { api } = useConnectDeps();
  return useQuery({ queryKey: ['connect', 'people'], queryFn: () => api.listPeople() });
}

export function usePerson(id: string) {
  const { api } = useConnectDeps();
  return useQuery({ queryKey: ['connect', 'person', id], queryFn: () => api.getPerson(id) });
}

export function useTemplate() {
  const { api } = useConnectDeps();
  return useQuery({ queryKey: ['connect', 'template'], queryFn: () => api.getTemplate() });
}

export function useInteractions(from: string, to: string) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'interactions', from, to],
    queryFn: () => api.listInteractions(from, to),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_MS,
  });
}

export function useInteractionsWith(personId: string) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'interactions-with', personId],
    queryFn: () => api.listInteractionsWith(personId),
    refetchInterval: SYNC_MS,
  });
}

export function useTrackedEntries(from: string, to: string, enabled: boolean) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'tracked', from, to],
    queryFn: () => api.listTrackedEntries(from, to),
    enabled,
  });
}

export function useStats(range: StatsRange) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'stats', range],
    queryFn: () => api.getStats(range),
    placeholderData: keepPreviousData,
  });
}

export function useFeelingTypes() {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'feeling-types'],
    queryFn: () => api.listFeelingTypes(),
  });
}

export function useFeelings(personId: string) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'feelings', personId],
    queryFn: () => api.listFeelings(personId),
  });
}

export function useThoughts(personId: string) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'thoughts', personId],
    queryFn: () => api.listThoughts(personId),
  });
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
 * People show up in Chronicle too, and an interaction can create a time entry, so a
 * write here makes both modules' data stale: everything is invalidated.
 */
function useWrite<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries() });
}

export function useCreatePerson() {
  const { api } = useConnectDeps();
  return useWrite((input: CreatePersonRequest) => api.createPerson(input));
}
export function useUpdatePerson() {
  const { api } = useConnectDeps();
  return useWrite((v: { id: string; patch: PatchPersonRequest }) =>
    api.updatePerson(v.id, v.patch),
  );
}
export function useDeletePerson() {
  const { api } = useConnectDeps();
  const client = useQueryClient();
  // Not invalidating the person's own queries: they would refetch into a 404.
  return useMutation({
    mutationFn: (id: string) => api.deletePerson(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['connect', 'people'] }),
  });
}
export function useSaveTemplate() {
  const { api } = useConnectDeps();
  return useWrite((template: string) => api.saveTemplate(template));
}

export function useCreateInteraction() {
  const { api } = useConnectDeps();
  return useWrite((input: CreateInteractionRequest) => api.createInteraction(input));
}
export function useUpdateInteraction() {
  const { api } = useConnectDeps();
  return useWrite((v: { id: string; patch: PatchInteractionRequest }) =>
    api.updateInteraction(v.id, v.patch),
  );
}
export function useDeleteInteraction() {
  const { api } = useConnectDeps();
  return useWrite((id: string) => api.deleteInteraction(id));
}

export function useSaveFeelingType() {
  const { api } = useConnectDeps();
  return useWrite(
    (v: { id: string; patch: PatchFeelingTypeRequest } | { input: CreateFeelingTypeRequest }) =>
      'id' in v ? api.updateFeelingType(v.id, v.patch) : api.createFeelingType(v.input),
  );
}
export function useDeleteFeelingType() {
  const { api } = useConnectDeps();
  return useWrite((id: string) => api.deleteFeelingType(id));
}

export function useSaveFeeling() {
  const { api } = useConnectDeps();
  return useWrite(
    (v: { id: string; patch: PatchFeelingRequest } | { input: CreateFeelingRequest }) =>
      'id' in v ? api.updateFeeling(v.id, v.patch) : api.createFeeling(v.input),
  );
}
export function useDeleteFeeling() {
  const { api } = useConnectDeps();
  return useWrite((id: string) => api.deleteFeeling(id));
}

export function useSaveThought() {
  const { api } = useConnectDeps();
  return useWrite(
    (v: { id: string; patch: PatchThoughtRequest } | { input: CreateThoughtRequest }) =>
      'id' in v ? api.updateThought(v.id, v.patch) : api.createThought(v.input),
  );
}
export function useDeleteThought() {
  const { api } = useConnectDeps();
  return useWrite((id: string) => api.deleteThought(id));
}
