import { Check } from 'lucide-react';
import type { Thought } from '../api/capture-api';
import { useSaveThought } from '../hooks/queries';
import s from './impressions.module.css';

/** Ticks off a thought that was something to do. */
export function ThoughtCheck({ thought }: { thought: Thought }) {
  const save = useSaveThought();
  const done = thought.doneAt !== null;
  const action = done ? 'Not done after all' : 'Done';
  return (
    <button
      type="button"
      className={s.check}
      data-on={done || undefined}
      aria-pressed={done}
      aria-label={`${action}: ${thought.text.slice(0, 80)}`}
      title={action}
      disabled={save.isPending}
      onClick={() => {
        save.mutate({ id: thought.id, patch: { done: !done } });
      }}
    >
      <Check size={14} strokeWidth={3} />
    </button>
  );
}
