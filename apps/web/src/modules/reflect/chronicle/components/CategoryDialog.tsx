import { Check } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { Category, CategoryColor } from '../api/chronicle-api';
import { categoryColors } from '../domain/colors';
import { useCreateCategory, useUpdateCategory } from '../hooks/queries';
import s from './categories.module.css';

const colors = Object.keys(categoryColors) as CategoryColor[];

interface Props {
  /** The category to rename or recolour. Without one, the dialog creates a category. */
  category?: Category;
  onClose: () => void;
  onSaved?: (category: Category) => void;
}

/** Name and colour of a category, for creating one or editing it. */
export function CategoryDialog({ category, onClose, onSaved }: Props) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<CategoryColor>(category?.color ?? 'blue');

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    // This can be opened from inside another form, which must not submit too.
    e.stopPropagation();
    const fields = { name: name.trim(), color };
    if (!fields.name) return;
    const done = {
      onSuccess: (saved: Category) => {
        onSaved?.(saved);
        onClose();
      },
    };
    if (category) update.mutate({ id: category.id, patch: fields }, done);
    else create.mutate(fields, done);
  }

  return (
    <Dialog title={category ? `Edit “${category.name}”` : 'New category'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="Name"
          required
          autoFocus
          maxLength={60}
          placeholder="Work, Learning, Health…"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <div className={s.swatches} role="group" aria-label="Colour">
          {colors.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={key}
              aria-pressed={key === color}
              style={{ '--swatch': categoryColors[key] } as CSSProperties}
              onClick={() => {
                setColor(key);
              }}
            >
              {key === color && <Check size={15} strokeWidth={3} />}
            </button>
          ))}
        </div>
        <ErrorNote error={create.error ?? update.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending || update.isPending}>
            {category ? 'Save' : 'Add category'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
