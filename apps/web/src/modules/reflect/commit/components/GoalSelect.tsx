import { useState } from 'react';
import { Select } from '../../../../shared/ui/Field';
import { useAllGoals } from '../hooks/queries';
import { GoalFormDialog } from './GoalFormDialog';

interface Props {
  label?: string;
  /** The chosen goal id, or '' for none. */
  value: string;
  onChange: (id: string) => void;
  noneLabel?: string;
}

/** Chooses a goal. Search narrows the list, and a last row makes a new goal and picks it. */
export function GoalSelect({ label = 'Goal', value, onChange, noneLabel = 'No goal' }: Props) {
  const goals = useAllGoals();
  const [creating, setCreating] = useState<string | null>(null);
  return (
    <>
      <Select
        label={label}
        searchable
        value={value}
        onChange={onChange}
        options={[
          { value: '', label: noneLabel },
          ...(goals.data ?? []).map((g) => ({ value: g.id, label: g.name })),
        ]}
        create={{ label: 'New goal', onCreate: setCreating }}
      />
      {creating !== null && (
        <GoalFormDialog
          parent={null}
          initialName={creating}
          onClose={() => {
            setCreating(null);
          }}
          onSaved={(made) => {
            onChange(made.id);
          }}
        />
      )}
    </>
  );
}
