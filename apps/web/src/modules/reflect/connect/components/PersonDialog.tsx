import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { Person } from '../api/connect-api';
import { useCreatePerson, useUpdatePerson } from '../hooks/queries';
import s from './connect.module.css';

interface Props {
  /** The person to edit. Without one, the dialog adds someone. */
  person?: Person;
  onClose: () => void;
  onSaved?: (person: Person) => void;
}

export function PersonDialog({ person, onClose, onSaved }: Props) {
  const create = useCreatePerson();
  const update = useUpdatePerson();
  const [name, setName] = useState(person?.name ?? '');
  const [group, setGroup] = useState(person?.group ?? '');
  const [from, setFrom] = useState(person?.from ?? '');
  const [metAt, setMetAt] = useState(person?.metAt ?? '');
  const [dob, setDob] = useState(person?.dob ?? '');

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const fields = {
      name: name.trim(),
      group: group.trim() || null,
      from: from.trim() || null,
      metAt: metAt.trim() || null,
      dob: dob || null,
    };
    const done = {
      onSuccess: (saved: Person) => {
        onSaved?.(saved);
        onClose();
      },
    };
    if (person) update.mutate({ id: person.id, patch: fields }, done);
    else create.mutate(fields, done);
  }

  return (
    <Dialog title={person ? `Edit ${person.name}` : 'New person'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="Name"
          required
          autoFocus
          maxLength={120}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <TextField
          label="Group (optional)"
          maxLength={200}
          placeholder="Friend, family, work, college…"
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
          }}
        />
        <TextField
          label="From (optional)"
          maxLength={200}
          placeholder="Pune"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
          }}
        />
        <TextField
          label="Where you met (optional)"
          maxLength={200}
          placeholder="First year hostel"
          value={metAt}
          onChange={(e) => {
            setMetAt(e.target.value);
          }}
        />
        <DateField label="Birthday (optional)" value={dob} onChange={setDob} />
        <ErrorNote error={create.error ?? update.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending || update.isPending}>
            {person ? 'Save' : 'Add person'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
