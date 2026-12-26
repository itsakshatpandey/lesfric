import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { todayIn } from '../../../../shared/lib/dates';
import { matches } from '../../../../shared/lib/search';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { SearchBox } from '../../../../shared/ui/SearchBox';
import { TextArea } from '../../../../shared/ui/Field';
import type { Progress } from '../api/capture-api';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeleteProgress, useGoalOptions, useSaveProgress } from '../hooks/queries';
import { ProgressView } from './Views';
import f from './forms.module.css';
import s from './feelings.module.css';

interface Props {
  /** The note to edit. Without one, the dialog adds one. */
  note?: Progress;
  /** The day a new note starts out on. Today if not given. */
  date?: string;
  onClose: () => void;
}

/** Adds a progress note, or shows one. Edit turns the view into the form. */
export function ProgressDialog(props: Props) {
  const [editing, setEditing] = useState(!props.note);
  if (props.note && !editing) {
    return (
      <ProgressView
        note={props.note}
        onClose={props.onClose}
        onEdit={() => {
          setEditing(true);
        }}
      />
    );
  }
  return <ProgressForm {...props} />;
}

function ProgressForm({ note, date: initialDate, onClose }: Props) {
  const { timezone } = useCaptureDeps();
  const goals = useGoalOptions();
  const save = useSaveProgress();
  const remove = useDeleteProgress();
  const today = todayIn(timezone);
  const [date, setDate] = useState(note?.date ?? initialDate ?? today);
  const [text, setText] = useState(note?.text ?? '');
  const [goalIds, setGoalIds] = useState(note?.goalIds ?? []);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Picked goals stay in view whatever is typed, so it's clear what will be saved.
  const shownGoals = (goals.data ?? []).filter(
    (g) => goalIds.includes(g.id) || matches(query, g.name),
  );

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setProblem('Say what moved forward');
      return;
    }
    if (date > today) {
      setProblem('That day hasn’t happened yet');
      return;
    }
    setProblem(null);
    const fields = { date, text: text.trim(), goalIds };
    save.mutate(note ? { id: note.id, patch: fields } : { input: fields }, { onSuccess: onClose });
  }

  return (
    <Dialog title={note ? 'Edit progress' : 'New progress'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextArea
          label="What moved forward?"
          required
          autoFocus
          rows={4}
          maxLength={10000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <DateField label="Day" required value={date} onChange={setDate} />
        {goals.data && goals.data.length > 0 && (
          <div className={f.group}>
            <span>Goals (optional)</span>
            <SearchBox label="Search goals" value={query} onChange={setQuery} />
            <div className={f.options} role="group" aria-label="Goals">
              {shownGoals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={f.option}
                  aria-pressed={goalIds.includes(g.id)}
                  onClick={() => {
                    setGoalIds(
                      goalIds.includes(g.id)
                        ? goalIds.filter((id) => id !== g.id)
                        : [...goalIds, g.id],
                    );
                  }}
                >
                  {g.name}
                </button>
              ))}
              {shownGoals.length === 0 && <span>No goal matches.</span>}
            </div>
          </div>
        )}
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={save.error ?? remove.error ?? goals.error} />
        {note && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else remove.mutate(note.id, { onSuccess: onClose });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete'}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
