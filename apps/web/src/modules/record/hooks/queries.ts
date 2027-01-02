import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Note } from '../api/record-api';
import { useRecordApi } from './record-context';

export function useNotes(enabled = true) {
  const api = useRecordApi();
  return useQuery({ queryKey: ['record', 'notes'], queryFn: () => api.listNotes(), enabled });
}

/** Not refetched while open, so nothing arrives underneath what is being typed. */
export function useNote(id: string) {
  const api = useRecordApi();
  return useQuery({
    queryKey: ['record', 'note', id],
    queryFn: () => api.getNote(id),
    staleTime: Infinity,
    gcTime: 0,
  });
}

/**
 * A note as it is now, read once. Used for the notes shown inside another note, which come and
 * go as the page changes, so nothing stale from an earlier visit may reach their editors.
 */
export function useFreshNote(id: string) {
  const api = useRecordApi();
  const [fresh, setFresh] = useState<Note | null>(null);
  const query = useQuery({
    queryKey: ['record', 'inline-note', id],
    queryFn: () => api.getNote(id),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    enabled: fresh === null,
  });
  useEffect(() => {
    if (fresh === null && query.data && !query.isFetching) setFresh(query.data);
  }, [fresh, query.data, query.isFetching]);
  return { note: fresh, error: query.error };
}

export function useJobs() {
  const api = useRecordApi();
  return useQuery({ queryKey: ['record', 'jobs'], queryFn: () => api.listJobs() });
}

export function useJob(id: string) {
  const api = useRecordApi();
  return useQuery({ queryKey: ['record', 'job', id], queryFn: () => api.getJob(id) });
}

export function useRefreshRecord() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['record'] });
}

export function useCardSession() {
  const api = useRecordApi();
  return useQuery({
    queryKey: ['record', 'cards'],
    queryFn: () => api.cardSession(),
    staleTime: 0,
    gcTime: 0,
  });
}
