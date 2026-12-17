import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { FeelingType } from '../api/capture-api';
import { FeelingTypeDialog } from '../components/FeelingTypeDialog';
import { starterFeelings, toneLabel } from '../domain/feelings';
import { useDeleteFeelingType, useFeelingTypes, useSaveFeelingType } from '../hooks/queries';
import s from './capture-page.module.css';
import f from '../components/feelings.module.css';

/** The user's own list of what they can feel: Anxious, Joy and so on. */
export function FeelingCategoriesPage() {
  const types = useFeelingTypes();
  const add = useSaveFeelingType();
  const remove = useDeleteFeelingType();
  const [editing, setEditing] = useState<FeelingType | 'new' | null>(null);

  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Feeling categories</h1>
      <ErrorNote error={types.error ?? add.error ?? remove.error} />
      {types.data && types.data.length > 0 && (
        <ul className={`${s.feelingList ?? ''} rise`}>
          {types.data.map((type) => (
            <li key={type.id} style={{ '--color': type.color } as CSSProperties}>
              <i />
              <b>{type.name}</b>
              <small>{toneLabel(type.tone)}</small>
              <Button
                icon
                variant="ghost"
                aria-label={`Edit ${type.name}`}
                onClick={() => {
                  remove.reset();
                  setEditing(type);
                }}
              >
                <Pencil size={16} />
              </Button>
              <Button
                icon
                variant="ghost"
                aria-label={`Delete ${type.name}`}
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(type.id);
                }}
              >
                <Trash2 size={16} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {types.data?.length === 0 && (
        <div className={`${s.panel ?? ''} rise`}>
          <p className={s.muted}>
            You have no feeling categories yet. Tap any of these to add it, or make your own.
          </p>
          <div className={f.chips}>
            {starterFeelings.map((starter) => (
              <button
                key={starter.name}
                type="button"
                className={f.chip}
                disabled={add.isPending}
                style={{ '--color': starter.color } as CSSProperties}
                onClick={() => {
                  add.mutate({ input: starter });
                }}
              >
                <i />
                {starter.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <Button
          variant="primary"
          onClick={() => {
            setEditing('new');
          }}
        >
          <Plus size={17} />
          Category
        </Button>
      </div>
      {editing && (
        <FeelingTypeDialog
          {...(editing !== 'new' && { type: editing })}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
