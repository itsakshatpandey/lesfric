import { Archive, ArchiveRestore, BookOpen, Coffee, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import { Menu } from '../../../../shared/ui/Menu';
import type { Category, GoalOption } from '../api/chronicle-api';
import { categoryColors } from '../domain/colors';
import {
  useCategories,
  useDeleteCategory,
  useGoalOptions,
  useSetGoalCategory,
  useUpdateCategory,
} from '../hooks/queries';
import { CategoryDialog } from './CategoryDialog';
import s from './categories.module.css';

/** Every category with the goals linked to it. */
export function CategoriesView() {
  const list = useCategories();
  const goals = useGoalOptions();
  const link = useSetGoalCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const [form, setForm] = useState<{ category?: Category } | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const all = goals.data ?? [];
  const byId = new Map(all.map((g) => [g.id, g]));
  const parentOf = (g: GoalOption) => (g.parentGoalId ? byId.get(g.parentGoalId) : undefined);
  const below = (g: GoalOption): number =>
    all.filter((c) => c.parentGoalId === g.id).reduce((n, c) => n + 1 + below(c), 0);
  // A category covers a whole subtree, so only a goal with no categorised parent can change it.
  const free = all.filter((g) => !parentOf(g)?.categoryId);

  function card(category: Category, i: number) {
    const linked = free.filter((g) => g.categoryId === category.id);
    const linkable = free.filter((g) => g.categoryId !== category.id);
    return (
      <li
        key={category.id}
        className={`${s.card ?? ''} rise`}
        data-archived={category.archived || undefined}
        data-testid="category-card"
        style={
          { '--color': categoryColors[category.color], '--i': Math.min(i, 8) } as CSSProperties
        }
      >
        <header>
          <i />
          <h3>
            {category.name}
            {category.archived && <small>archived</small>}
            {category.autoJournal && <small>journals entries</small>}
            {category.leisure && <small>leisure</small>}
          </h3>
          <Menu
            label={`Actions for ${category.name}`}
            items={[
              {
                label: 'Rename or recolour',
                icon: <Pencil size={14} />,
                onSelect: () => {
                  setForm({ category });
                },
              },
              {
                label: category.autoJournal ? 'Stop journaling entries' : 'Journal its entries',
                icon: <BookOpen size={14} />,
                onSelect: () => {
                  update.mutate({ id: category.id, patch: { autoJournal: !category.autoJournal } });
                },
              },
              {
                label: category.leisure ? 'Not leisure' : 'Mark as leisure',
                icon: <Coffee size={14} />,
                onSelect: () => {
                  update.mutate({ id: category.id, patch: { leisure: !category.leisure } });
                },
              },
              {
                label: category.archived ? 'Restore' : 'Archive',
                icon: category.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />,
                onSelect: () => {
                  update.mutate({ id: category.id, patch: { archived: !category.archived } });
                },
              },
              {
                label: 'Delete',
                icon: <Trash2 size={14} />,
                danger: true,
                onSelect: () => {
                  setDeleting(category);
                },
              },
            ]}
          />
        </header>
        {linked.length === 0 ? (
          <p className={s.empty}>No goals linked yet.</p>
        ) : (
          <ul className={s.goals}>
            {linked.map((g) => {
              const n = below(g);
              return (
                <li key={g.id} data-testid="linked-goal">
                  <span>
                    {g.name}
                    {n > 0 && <small>+ {n === 1 ? '1 sub-goal' : `${String(n)} sub-goals`}</small>}
                  </span>
                  <button
                    type="button"
                    aria-label={`Unlink ${g.name} from ${category.name}`}
                    title="Unlink"
                    disabled={link.isPending}
                    onClick={() => {
                      link.mutate({ goalId: g.id, categoryId: null });
                    }}
                  >
                    <X size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!category.archived && linkable.length > 0 && (
          <div className={s.link}>
            <Select
              label={`Link a goal to ${category.name}`}
              value=""
              options={[
                { value: '', label: 'Link a goal…' },
                ...linkable.map((g) => {
                  const current = list.data?.find((c) => c.id === g.categoryId);
                  return {
                    value: g.id,
                    label: current ? `${g.name} (now in ${current.name})` : g.name,
                  };
                }),
              ]}
              onChange={(goalId) => {
                if (goalId) link.mutate({ goalId, categoryId: category.id });
              }}
            />
          </div>
        )}
      </li>
    );
  }

  return (
    <>
      <div className={s.intro}>
        <p>Link a goal to a category and its sub-goals, tasks and tracked time come with it.</p>
        <Button
          onClick={() => {
            setForm({});
          }}
        >
          <Plus size={17} />
          New category
        </Button>
      </div>
      <ErrorNote error={list.error ?? goals.error ?? link.error ?? update.error} />
      {list.data?.length === 0 && (
        <p className={s.none}>No categories yet. Work, Learning, Health… whatever fits.</p>
      )}
      <ul className={s.cards}>{list.data?.map(card)}</ul>

      {form && (
        <CategoryDialog
          {...form}
          onClose={() => {
            setForm(null);
          }}
        />
      )}
      {deleting && (
        <Dialog
          title={`Delete “${deleting.name}”`}
          onClose={() => {
            setDeleting(null);
          }}
        >
          <p>
            Goals and time entries in this category will be left without one. To keep them as they
            are and just stop using it, archive it instead.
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
                  },
                });
              }}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
