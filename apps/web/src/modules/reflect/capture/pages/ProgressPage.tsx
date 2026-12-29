import { Plus } from 'lucide-react';
import { useState } from 'react';
import { shortDate, todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Progress } from '../api/capture-api';
import { ProgressDialog } from '../components/ProgressDialog';
import { useCaptureDeps } from '../hooks/capture-context';
import { useGoalOptions, useProgressNotes } from '../hooks/queries';
import s from './capture-page.module.css';

export function ProgressPage() {
  const { timezone } = useCaptureDeps();
  const notes = useProgressNotes();
  const unsaved = useUnsaved();
  const goals = useGoalOptions();
  const [goalId, setGoalId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Progress | 'new' | null>(null);
  const today = todayIn(timezone);

  const all = notes.data ?? [];
  const names = new Map((goals.data ?? []).map((g) => [g.id, g.name]));
  // Only goals that have a note are worth filtering by.
  const used = (goals.data ?? []).filter((g) => all.some((n) => n.goalIds.includes(g.id)));
  const filter = used.some((g) => g.id === goalId) ? goalId : null;
  const days = new Map<string, Progress[]>();
  for (const note of all) {
    if (filter && !note.goalIds.includes(filter)) continue;
    days.set(note.date, [...(days.get(note.date) ?? []), note]);
  }

  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>Progress</h1>
        <Button
          variant="primary"
          onClick={() => {
            setEditing('new');
          }}
        >
          <Plus size={17} />
          Progress
        </Button>
      </div>
      <ErrorNote error={notes.error ?? goals.error} />
      {used.length > 0 && (
        <div className={s.filters} role="group" aria-label="Goal">
          <button
            type="button"
            className={s.filter}
            aria-pressed={filter === null}
            onClick={() => {
              setGoalId(null);
            }}
          >
            All goals
          </button>
          {used.map((g) => (
            <button
              key={g.id}
              type="button"
              className={s.filter}
              aria-pressed={filter === g.id}
              onClick={() => {
                setGoalId(g.id);
              }}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      {[...days].map(([date, rows]) => (
        <section key={date} className={`${s.panel ?? ''} rise`}>
          <h3>{date === today ? 'Today' : shortDate(date, today)}</h3>
          <ul className={s.notes}>
            {rows.map((note) => (
              <li key={note.id} {...unsaved(note.id)}>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(note);
                  }}
                >
                  <span>{note.text}</span>
                  {note.goalIds.some((id) => names.has(id)) && (
                    <small>{note.goalIds.flatMap((id) => names.get(id) ?? []).join(' · ')}</small>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {notes.data?.length === 0 && (
        <p className={`${s.panel ?? ''} ${s.muted ?? ''} rise`}>
          What moved forward? “DP finally clicked”, “sent five applications”.
        </p>
      )}
      {editing && (
        <ProgressDialog
          {...(editing !== 'new' && { note: editing })}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
