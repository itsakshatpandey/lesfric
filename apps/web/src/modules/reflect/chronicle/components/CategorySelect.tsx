import { useState } from 'react';
import { Select } from '../../../../shared/ui/Field';
import { useCategories } from '../hooks/queries';
import { CategoryDialog } from './CategoryDialog';

interface Props {
  /** The chosen category id, or '' for none. */
  value: string;
  onChange: (value: string) => void;
}

/** The category dropdown, with a last option that makes a new category and picks it. */
export function CategorySelect({ value, onChange }: Props) {
  const categories = useCategories();
  const [creating, setCreating] = useState<string | null>(null);
  const usable = (categories.data ?? []).filter((c) => !c.archived || c.id === value);

  return (
    <>
      <Select
        label="Category"
        value={value}
        onChange={onChange}
        searchable
        options={[
          { value: '', label: 'No category' },
          ...usable.map((c) => ({ value: c.id, label: c.name })),
        ]}
        create={{ label: 'New category', onCreate: setCreating }}
      />
      {creating !== null && (
        <CategoryDialog
          initialName={creating}
          onClose={() => {
            setCreating(null);
          }}
          onSaved={(category) => {
            onChange(category.id);
          }}
        />
      )}
    </>
  );
}
