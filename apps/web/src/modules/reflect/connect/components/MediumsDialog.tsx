import { Plus } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import { useCreateMedium, useCustomMediums, useRenameMedium } from '../hooks/queries';
import s from './connect.module.css';

/** Add your own ways of interacting, and rename them. */
export function MediumsDialog({
  onCreated,
  onClose,
}: {
  onCreated?: (id: string) => void;
  onClose: () => void;
}) {
  const mediums = useCustomMediums();
  const create = useCreateMedium();
  const rename = useRenameMedium();
  /** The one being renamed, or null while adding. */
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');

  function reset() {
    setEditing(null);
    setName('');
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    // This dialog can open over another form, which mustn't be sent along with it.
    e.stopPropagation();
    if (!name.trim()) return;
    if (editing) rename.mutate({ id: editing, name: name.trim() }, { onSuccess: reset });
    else {
      create.mutate(name.trim(), {
        onSuccess: (medium) => {
          reset();
          onCreated?.(medium.id);
        },
      });
    }
  }

  return (
    <Dialog title="Your mediums" onClose={onClose}>
      <form className={s.mediums} onSubmit={submit}>
        {mediums.data && mediums.data.length > 0 && (
          <div className={s.group}>
            <span>Pick one to rename it</span>
            <div className={s.options} role="group" aria-label="Your mediums">
              {mediums.data.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={s.option}
                  aria-pressed={editing === m.id}
                  onClick={() => {
                    if (editing === m.id) reset();
                    else {
                      setEditing(m.id);
                      setName(m.name);
                    }
                  }}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <TextField
          label={editing ? 'New name' : 'New medium'}
          placeholder="Discord, letter, over a game…"
          required
          autoFocus
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <ErrorNote error={create.error ?? rename.error ?? mediums.error} />
        <DialogActions>
          <Button onClick={onClose}>Done</Button>
          <Button type="submit" variant="primary" disabled={create.isPending || rename.isPending}>
            {!editing && <Plus size={16} />}
            {editing ? 'Rename' : 'Add'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
