import { Check } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { Category, CategoryColor } from '../api/chronicle-api';
import { categoryColors } from '../domain/colors';
import { useCreateCategory, useCategorySaver } from '../hooks/queries';
import s from './categories.module.css';

const colors = Object.keys(categoryColors) as CategoryColor[];

interface Props {
  /** The category to rename or recolour. Without one, the dialog creates a category. */
  category?: Category;
  onClose: () => void;
  onSaved?: (category: Category) => void;
  /** For a new category: a name to start with. */
  initialName?: string;
}

/** Name and colour of a category, for creating one or editing it. */
export function CategoryDialog({ category, onClose, onSaved, initialName }: Props) {
  const create = useCreateCategory();
  const saver = useCategorySaver();
  const [name, setName] = useState(category?.name ?? initialName ?? '');
  const [color, setColor] = useState<CategoryColor>(category?.color ?? 'blue');
  const [autoJournal, setAutoJournal] = useState(category?.autoJournal ?? false);

  const [leisure, setLeisure] = useState(category?.leisure ?? false);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    // This can be opened from inside another form, which must not submit too.
    e.stopPropagation();
    const fields = { name: name.trim(), color, autoJournal, leisure };
    if (!fields.name) return;
    const done = {
      onSuccess: (saved: Category) => {
        onSaved?.(saved);
        onClose();
      },
    };
    if (category) {
      saver.edit(category.id, fields);
      onClose();
    } else create.mutate(fields, done);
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
        <label className={s.check}>
          <input
            type="checkbox"
            checked={autoJournal}
            onChange={(e) => {
              setAutoJournal(e.target.checked);
            }}
          />
          <span>
            Journal its time entries automatically
            <small>
              Each finished entry adds its title and description to this category’s journal page for
              that day.
            </small>
          </span>
        </label>
        <label className={s.check}>
          <input
            type="checkbox"
            checked={leisure}
            onChange={(e) => {
              setLeisure(e.target.checked);
            }}
          />
          <span>
            Leave out of focus %
            <small>
              Its time doesn’t count in your daily focus or any other focus figure, and you aren’t
              nudged while tracking it.
            </small>
          </span>
        </label>
        <ErrorNote error={create.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending}>
            {category ? 'Save' : 'Add category'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
