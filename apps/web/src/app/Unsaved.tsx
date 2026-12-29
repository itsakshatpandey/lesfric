import { useQueryClient } from '@tanstack/react-query';
import { CloudAlert, CloudUpload } from 'lucide-react';
import { useEffect } from 'react';
import { useUnsavedList } from '../shared/lib/saving';
import { Button } from '../shared/ui/Button';
import s from './unsaved.module.css';

/** Lists what isn't saved yet, on every page: the form that sent it has already closed. */
export function Unsaved() {
  const client = useQueryClient();
  const items = useUnsavedList();
  const waiting = items.some((i) => !i.error);

  useEffect(() => {
    if (!waiting) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [waiting]);

  if (items.length === 0) return null;
  return (
    <ul className={s.tray} aria-label="Not saved yet" aria-live="polite">
      {items.map(({ mutation, name, error }) => (
        <li key={mutation.mutationId} data-failed={error !== null || undefined}>
          {error ? <CloudAlert size={16} /> : <CloudUpload size={16} />}
          <span>
            <b>{name}</b>
            <small>{error ? `Not saved: ${error.message}` : 'Saving…'}</small>
          </span>
          {error && (
            <>
              <Button
                onClick={() => {
                  // A second failure shows here again, so there is nothing more to catch.
                  mutation.execute(mutation.state.variables).catch(() => undefined);
                }}
              >
                Retry
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  client.getMutationCache().remove(mutation);
                }}
              >
                Discard
              </Button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
