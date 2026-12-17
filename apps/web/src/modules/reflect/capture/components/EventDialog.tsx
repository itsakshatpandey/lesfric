import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import type { CaptureEvent } from '../api/capture-api';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeleteEvent, useSaveEvent } from '../hooks/queries';
import { useWhen, WhenFields } from './When';
import s from './feelings.module.css';

interface Props {
  /** The event to edit. Without one, the dialog adds one. */
  event?: CaptureEvent;
  onClose: () => void;
  onDeleted?: () => void;
  /** Where the time fields of a new event start out, when that isn't now. */
  preset?: { date: string; minutes: number } | undefined;
}

export function EventDialog({ event, onClose, onDeleted, preset }: Props) {
  const { timezone } = useCaptureDeps();
  const save = useSaveEvent();
  const remove = useDeleteEvent();
  const when = useWhen(event?.at, timezone, preset);
  const [description, setDescription] = useState(event?.description ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!description.trim()) {
      setProblem('Say what happened');
      return;
    }
    const at = when.resolve();
    if ('problem' in at) {
      setProblem(at.problem);
      return;
    }
    setProblem(null);
    const fields = { description: description.trim(), ...at };
    save.mutate(event ? { id: event.id, patch: fields } : { input: fields }, {
      onSuccess: onClose,
    });
  }

  return (
    <Dialog title={event ? 'Edit event' : 'New event'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextArea
          label="What happened?"
          required
          autoFocus
          rows={3}
          maxLength={5000}
          placeholder="Got the interview, power cut, first run in months…"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
        <WhenFields when={when} />
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={save.error ?? remove.error} />
        {event && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            disabled={remove.isPending}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else
                remove.mutate(event.id, {
                  onSuccess: () => {
                    onClose();
                    onDeleted?.();
                  },
                });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete event'}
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
