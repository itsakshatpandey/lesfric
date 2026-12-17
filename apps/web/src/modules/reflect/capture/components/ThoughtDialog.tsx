import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import type { Thought } from '../api/capture-api';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeleteThought, useSaveThought } from '../hooks/queries';
import s from './feelings.module.css';

interface Props {
  /** The thought to edit. Without one, the dialog writes a new one. */
  thought?: Thought;
  personIds: string[];
  onClose: () => void;
}

export function ThoughtDialog({ thought, personIds: initialPeople, onClose }: Props) {
  const { PeoplePicker } = useCaptureDeps();
  const save = useSaveThought();
  const remove = useDeleteThought();
  const [text, setText] = useState(thought?.text ?? '');
  const [personIds, setPersonIds] = useState(thought?.personIds ?? initialPeople);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const fields = { text: text.trim(), personIds };
    save.mutate(thought ? { id: thought.id, patch: fields } : { input: fields }, {
      onSuccess: onClose,
    });
  }

  return (
    <Dialog title={thought ? 'Edit thought' : 'New thought'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextArea
          label="What’s on your mind?"
          required
          autoFocus
          rows={6}
          maxLength={10000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
        <ErrorNote error={save.error ?? remove.error} />
        {thought && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else remove.mutate(thought.id, { onSuccess: onClose });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete thought'}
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
