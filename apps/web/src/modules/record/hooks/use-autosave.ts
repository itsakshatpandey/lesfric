import { useCallback, useEffect, useRef, useState } from 'react';
import type { Note, NoteBlock } from '../api/record-api';
import { useRecordApi } from './record-context';
import { useRefreshRecord } from './queries';

export type SaveState = 'saved' | 'saving' | 'error';

/** Saves the title and blocks a moment after typing stops, one request at a time. */
export function useAutosave(note: Note) {
  const api = useRecordApi();
  const refresh = useRefreshRecord();
  const [state, setState] = useState<SaveState>('saved');
  const [error, setError] = useState<unknown>(null);
  const box = useRef<{
    revision: number;
    pending: { title?: string; blocks?: NoteBlock[] };
    timer: number;
    busy: Promise<void> | null;
  }>({
    revision: note.revision,
    pending: {},
    timer: 0,
    busy: null,
  });

  const flush = useCallback(async (): Promise<void> => {
    const it = box.current;
    window.clearTimeout(it.timer);
    await it.busy;
    const patch = it.pending;
    if (patch.title === undefined && patch.blocks === undefined) return;
    it.pending = {};
    it.busy = (async () => {
      try {
        const saved = await api.updateNote(note.id, { ...patch, revision: it.revision });
        it.revision = saved.revision;
        setError(null);
        setState('saved');
        if (patch.title !== undefined) void refresh();
      } catch (e) {
        // Keep what wasn't saved, under anything typed since.
        it.pending = { ...patch, ...it.pending };
        setError(e);
        setState('error');
      }
    })();
    await it.busy;
  }, [api, note.id, refresh]);

  const change = useCallback(
    (patch: { title?: string; blocks?: NoteBlock[] }) => {
      const it = box.current;
      Object.assign(it.pending, patch);
      setState('saving');
      window.clearTimeout(it.timer);
      it.timer = window.setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const { title, blocks } = box.current.pending;
      if (title !== undefined || blocks !== undefined) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void flush();
    };
  }, [flush]);

  return { state, error, change, flush };
}
