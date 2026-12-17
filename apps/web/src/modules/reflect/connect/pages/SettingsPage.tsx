import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { FeelingType } from '../api/connect-api';
import { DocumentEditor } from '../components/DocumentEditor';
import { FeelingTypeDialog } from '../components/FeelingTypeDialog';
import { starterFeelings, toneLabel } from '../domain/feelings';
import {
  useDeleteFeelingType,
  useFeelingTypes,
  useSaveFeelingType,
  useSaveTemplate,
  useTemplate,
} from '../hooks/queries';
import s from './connect-pages.module.css';
import f from '../components/feelings.module.css';

/** The user's list of feelings and the template new people's notes start from. */
export function SettingsPage() {
  const types = useFeelingTypes();
  const add = useSaveFeelingType();
  const remove = useDeleteFeelingType();
  const template = useTemplate();
  const save = useSaveTemplate();
  const [editing, setEditing] = useState<FeelingType | 'new' | null>(null);

  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Feelings and template</h1>
      <ErrorNote error={types.error ?? template.error ?? add.error ?? remove.error} />
      <div className={s.split}>
        <section className={s.stack}>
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
                You have no feelings yet. Tap any of these to add it, or make your own.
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
              Feeling
            </Button>
          </div>
        </section>
        {template.data !== undefined && (
          <DocumentEditor
            title="Template for new people"
            value={template.data}
            empty="New people start with empty notes."
            saving={save.isPending}
            error={save.error}
            onSave={(text, done) => {
              save.mutate(text, { onSuccess: done });
            }}
          />
        )}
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
