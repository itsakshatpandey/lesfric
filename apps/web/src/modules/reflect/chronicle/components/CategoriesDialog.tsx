import { Archive, ArchiveRestore, Check, Pencil, Trash2 } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import { Menu } from '../../../../shared/ui/Menu';
import type { Category, CategoryColor } from '../api/chronicle-api';
import { categoryColors } from '../domain/colors';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '../hooks/queries';
import s from './categories.module.css';

const colors = Object.keys(categoryColors) as CategoryColor[];

export function CategoriesDialog({ onClose }: { onClose: () => void }) {
  const list = useCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<CategoryColor>('blue');

  function reset() {
    setEditing(null);
    setName('');
    create.reset();
    update.reset();
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    const fields = { name: name.trim(), color };
    if (!fields.name) return;
    if (editing) update.mutate({ id: editing.id, patch: fields }, { onSuccess: reset });
    else create.mutate(fields, { onSuccess: reset });
  }

  if (deleting) {
    return (
      <Dialog
        title={`Delete “${deleting.name}”`}
        onClose={() => {
          setDeleting(null);
        }}
      >
        <p>
          Goals and time entries in this category will be left without one. To keep them as they are
          and just stop using it, archive it instead.
        </p>
        <ErrorNote error={remove.error} />
        <DialogActions>
          <Button
            onClick={() => {
              setDeleting(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate(deleting.id, {
                onSuccess: () => {
                  setDeleting(null);
                  if (editing?.id === deleting.id) reset();
                },
              });
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog title="Categories" onClose={onClose}>
      <ErrorNote error={list.error} />
      {list.data?.length === 0 && (
        <p className={s.empty}>No categories yet. Work, Learning, Health… whatever fits.</p>
      )}
      <ul className={s.list}>
        {list.data?.map((c) => (
          <li key={c.id} data-archived={c.archived || undefined} data-testid="category-row">
            <i style={{ background: categoryColors[c.color] }} />
            <span>
              {c.name}
              {c.archived && <small>archived</small>}
            </span>
            <Menu
              label={`Actions for ${c.name}`}
              items={[
                {
                  label: 'Rename or recolour',
                  icon: <Pencil size={14} />,
                  onSelect: () => {
                    setEditing(c);
                    setName(c.name);
                    setColor(c.color);
                  },
                },
                {
                  label: c.archived ? 'Restore' : 'Archive',
                  icon: c.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />,
                  onSelect: () => {
                    update.mutate({ id: c.id, patch: { archived: !c.archived } });
                  },
                },
                {
                  label: 'Delete',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onSelect: () => {
                    setDeleting(c);
                  },
                },
              ]}
            />
          </li>
        ))}
      </ul>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label={editing ? `Editing ${editing.name}` : 'New category'}
          required
          maxLength={60}
          placeholder="Name"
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
          {editing && <Button onClick={reset}>Cancel</Button>}
          <Button type="submit" variant="primary" disabled={create.isPending || update.isPending}>
            {editing ? 'Save' : 'Add category'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
