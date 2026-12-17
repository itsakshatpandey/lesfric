import { useState } from 'react';
import { Select } from '../../../../shared/ui/Field';
import { useCategories } from '../hooks/queries';
import { CategoryDialog } from './CategoryDialog';

const NEW = 'new';

interface Props {
  /** The chosen category id, or '' for none. */
  value: string;
  onChange: (value: string) => void;
}

/** The category dropdown, with a last option that makes a new category and picks it. */
export function CategorySelect({ value, onChange }: Props) {
  const categories = useCategories();
  const [creating, setCreating] = useState(false);
  const usable = (categories.data ?? []).filter((c) => !c.archived || c.id === value);

  return (
    <>
      <Select
        label="Category"
        value={value}
        onChange={(next) => {
          if (next === NEW) setCreating(true);
          else onChange(next);
        }}
        options={[
          { value: '', label: 'No category' },
          ...usable.map((c) => ({ value: c.id, label: c.name })),
          { value: NEW, label: '+ New category' },
        ]}
      />
      {creating && (
        <CategoryDialog
          onClose={() => {
            setCreating(false);
          }}
          onSaved={(category) => {
            onChange(category.id);
          }}
        />
      )}
    </>
  );
}
