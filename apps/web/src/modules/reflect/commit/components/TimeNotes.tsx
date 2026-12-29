import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { TimeNote } from '../api/time-stats';
import { hours } from '../domain/summary';
import { useCommitDeps } from '../hooks/commit-context';
import { useTimeNotes } from '../hooks/queries';
import s from './tasks.module.css';

/** How many are shown before asking for more. */
const PAGE = 10;

/** Descriptions of time entries: when, how long, what on, and what was written. */
export function NoteList({ notes, named }: { notes: TimeNote[]; named?: boolean }) {
  const { timezone } = useCommitDeps();
  const today = todayIn(timezone);
  return (
    <ul className={s.notes}>
      {notes.map((note) => {
        const date = zonedParts(new Date(note.start), timezone).date;
        const minutes = note.end
          ? Math.round((Date.parse(note.end) - Date.parse(note.start)) / 60_000)
          : null;
        return (
          <li key={note.id}>
            <small>
              {shortDate(date, today)} · {minutes === null ? 'running' : hours(minutes)}
              {named && note.tasks.map((t) => ` · ${t.name} (${t.goalName})`).join('')}
              {note.title && ` · ${note.title}`}
            </small>
            <p>{note.description}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** Everything written on time spent on this goal's tasks, sub-goals included. */
export function TimeNotes({ goalId }: { goalId: string }) {
  const notes = useTimeNotes(goalId);
  const [open, setOpen] = useState(true);
  const [shown, setShown] = useState(PAGE);
  const all = notes.data ?? [];
  if (!notes.error && all.length === 0) return null;
  return (
    <section aria-label="Time notes">
      <div className={s.head}>
        <h2 className={s.title}>
          <button
            type="button"
            className={s.heading}
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            Time notes <small>{all.length}</small>
          </button>
        </h2>
      </div>
      <ErrorNote error={notes.error} />
      {open && <NoteList notes={all.slice(0, shown)} named />}
      {open && all.length > shown && (
        <Button
          variant="ghost"
          onClick={() => {
            setShown(shown + PAGE * 3);
          }}
        >
          Show older
        </Button>
      )}
    </section>
  );
}
