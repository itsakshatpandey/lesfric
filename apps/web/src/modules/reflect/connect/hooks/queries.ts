import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  CreateInteractionRequest,
  CreatePersonRequest,
  PatchInteractionRequest,
  PatchPersonRequest,
  StatsRange,
} from '../api/connect-api';
import { mediums } from '../domain/format';
import { useConnectDeps } from './connect-context';

export function useCustomMediums() {
  const { api } = useConnectDeps();
  return useQuery({ queryKey: ['connect', 'mediums'], queryFn: () => api.listMediums() });
}

/** Every way of interacting there is to pick, and the name of one. */
export function useMediums() {
  const custom = useCustomMediums();
  const options = [...mediums, ...(custom.data ?? []).map((m) => ({ value: m.id, label: m.name }))];
  const label = (medium: string | null) => options.find((o) => o.value === medium)?.label ?? null;
  return { options, label };
}

export function useCreateMedium() {
  const { api } = useConnectDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.createMedium(name),
    onSuccess: () => client.invalidateQueries({ queryKey: ['connect', 'mediums'] }),
  });
}

export function useRenameMedium() {
  const { api } = useConnectDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; name: string }) => api.renameMedium(v.id, v.name),
    onSuccess: () => client.invalidateQueries({ queryKey: ['connect', 'mediums'] }),
  });
}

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
  });
}

export function useInteractionsWith(personId: string) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'interactions-with', personId],
    queryFn: () => api.listInteractionsWith(personId),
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

export function useStats(range: StatsRange, offset: number) {
  const { api } = useConnectDeps();
  return useQuery({
    queryKey: ['connect', 'stats', range, offset],
    queryFn: () => api.getStats(range, offset),
    placeholderData: keepPreviousData,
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
