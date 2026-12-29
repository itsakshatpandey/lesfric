import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { refresh } from '../../../../shared/lib/cache';
import { zonedParts } from '../../../../shared/lib/dates';
import { useSaver, useWithNew } from '../../../../shared/lib/saving';
import { useEffect, useState } from 'react';
import type {
  CreateInteractionRequest,
  Interaction,
  Person,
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

/** What an interaction looks like until the server has made it. */
const draftInteraction = (input: CreateInteractionRequest, id: string): Interaction => ({
  kind: 'interaction',
  id,
  personIds: input.personIds,
  date: input.date ?? null,
  start: input.start ?? null,
  end: input.end ?? null,
  summary: input.summary ?? null,
  medium: input.medium ?? null,
  initiatedBy: input.initiatedBy ?? [],
  topic: input.topic ?? null,
  reason: input.reason ?? null,
  timeEntry: input.newTimeEntry ? { id, label: input.newTimeEntry.title } : null,
});

const whenOf = (i: Interaction) => i.start ?? i.date ?? '';

export function useInteractions(from: string, to: string) {
  const { api, timezone } = useConnectDeps();
  const query = useQuery({
    queryKey: ['connect', 'interactions', from, to],
    queryFn: () => api.listInteractions(from, to),
    placeholderData: keepPreviousData,
  });
  return useWithNew<CreateInteractionRequest, Interaction>(
    query,
    'interaction',
    (input, id) => {
      const day = input.start ? zonedParts(new Date(input.start), timezone).date : input.date;
      return day && day >= from && day <= to ? draftInteraction(input, id) : null;
    },
    whenOf,
  );
}

export function useInteractionsWith(personId: string) {
  const { api } = useConnectDeps();
  const query = useQuery({
    queryKey: ['connect', 'interactions-with', personId],
    queryFn: () => api.listInteractionsWith(personId),
  });
  return useWithNew<CreateInteractionRequest, Interaction>(
    query,
    'interaction',
    (input, id) => (input.personIds.includes(personId) ? draftInteraction(input, id) : null),
    whenOf,
  );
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
  return useMutation({
    mutationFn,
    onSuccess: () => {
      refresh(client);
    },
  });
}

export function useCreatePerson() {
  const { api } = useConnectDeps();
  const client = useQueryClient();
  // Waits for the reads: a picker shows the new person by name straight away.
  return useMutation({
    mutationFn: (input: CreatePersonRequest) => api.createPerson(input),
    onSuccess: () => client.invalidateQueries(),
  });
}
export function usePersonSaver() {
  const { api } = useConnectDeps();
  return useSaver<never, PatchPersonRequest, Person>({
    kind: 'person',
    label: 'Person',
    nameOf: (v) => v.name,
    update: (id, patch) => api.updatePerson(id, patch),
  });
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
/** Records, edits and deletes interactions without waiting. Pictures need an id to go with, so
 * with those the form uses `useCreateInteraction`. */
export function useInteractionSaver() {
  const { api } = useConnectDeps();
  return useSaver<CreateInteractionRequest, PatchInteractionRequest, Interaction>({
    kind: 'interaction',
    label: 'Interaction',
    nameOf: (v) => v.topic ?? v.summary,
    create: (input) => api.createInteraction(input),
    update: (id, patch) => api.updateInteraction(id, patch),
    remove: (id) => api.deleteInteraction(id),
  });
}
