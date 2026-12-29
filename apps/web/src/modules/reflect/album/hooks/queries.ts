import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { PhotoKind } from '../api/album-api';
import { useAlbumApi } from './album-context';

const key = (kind: PhotoKind, targetId: string) => ['album', kind, targetId];

/** Every list of pictures, but not the files, which never change. */
const lists = {
  predicate: (q: { queryKey: readonly unknown[] }) =>
    q.queryKey[0] === 'album' && q.queryKey[1] !== 'file',
};

/** The pictures of one thing. A day's are all those of that date, from wherever. */
export function usePhotos(kind: PhotoKind, targetId: string) {
  const api = useAlbumApi();
  return useQuery({
    queryKey: key(kind, targetId),
    queryFn: () => (kind === 'day' ? api.day(targetId) : api.list(kind, targetId)),
    // What counts for a day changes when its interactions and events do.
    ...(kind === 'day' && { staleTime: 0, refetchOnMount: 'always' as const }),
  });
}

export function useAddPhotos(kind: PhotoKind, targetId: string) {
  const api = useAlbumApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ files, date }: { files: File[]; date?: string | undefined }) => {
      // One at a time, so they keep the order they were picked in.
      for (const file of files) await api.add(kind, targetId, file, date);
    },
    onSettled: () => client.invalidateQueries(lists),
  });
}

/** Sends pictures picked before the thing they belong to had been saved. */
export function useAttachPhotos(kind: PhotoKind) {
  const api = useAlbumApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      targetId: string;
      files: File[];
      onAdded: (file: File) => void;
    }) => {
      // One at a time, so they keep the order they were picked in.
      for (const file of input.files) {
        await api.add(kind, input.targetId, file, undefined);
        input.onAdded(file);
      }
    },
    onSettled: () => client.invalidateQueries(lists),
  });
}

export function useDeletePhoto() {
  const api = useAlbumApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(id),
    onSuccess: () => client.invalidateQueries(lists),
  });
}

/** A URL an <img> can use. The picture needs the sign-in token, so it can't be linked to. */
export function usePhotoUrl(id: string): string | undefined {
  const api = useAlbumApi();
  const blob = useQuery({
    queryKey: ['album', 'file', id],
    queryFn: () => api.file(id),
    staleTime: Infinity,
  });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob.data) return;
    const next = URL.createObjectURL(blob.data);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [blob.data]);
  return url;
}
