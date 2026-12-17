import { Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { todayIn, zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import type { Feeling } from '../api/connect-api';
import { starterFeelings } from '../domain/feelings';
import { useConnectDeps } from '../hooks/connect-context';
import {
  useDeleteFeeling,
  useFeelingTypes,
  useSaveFeeling,
  useSaveFeelingType,
} from '../hooks/queries';
import { FeelingTypeDialog } from './FeelingTypeDialog';
import { PeoplePicker } from './PeoplePicker';
import s from './feelings.module.css';

interface Props {
  /** The feeling to edit. Without one, the dialog logs a new one. */
  feeling?: Feeling;
  personIds: string[];
  onClose: () => void;
}

/** Logs how you feel about someone, using the user's own list of feelings. */
export function FeelingDialog({ feeling, personIds: initialPeople, onClose }: Props) {
  const { timezone } = useConnectDeps();
  const types = useFeelingTypes();
  const addType = useSaveFeelingType();
  const save = useSaveFeeling();
  const remove = useDeleteFeeling();
  const today = todayIn(timezone);
  const originalDate = feeling ? zonedParts(new Date(feeling.at), timezone).date : today;
  const [typeId, setTypeId] = useState(feeling?.feelingTypeId ?? '');
  const [note, setNote] = useState(feeling?.note ?? '');
  const [date, setDate] = useState(originalDate);
  const [personIds, setPersonIds] = useState(feeling?.personIds ?? initialPeople);
  const [creating, setCreating] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!typeId) {
      setProblem('Choose a feeling');
      return;
    }
    if (date > today) {
      setProblem('That day hasn’t happened yet');
      return;
    }
    // A new day without a time is taken as noon; today is taken as now.
    const at =
      date === originalDate
        ? undefined
        : date === today
          ? new Date().toISOString()
          : zonedInstant(date, 720, timezone).toISOString();
    const fields = {
      feelingTypeId: typeId,
      note: note.trim() || null,
      personIds,
      ...(at && { at }),
    };
    save.mutate(feeling ? { id: feeling.id, patch: fields } : { input: fields }, {
      onSuccess: onClose,
    });
  }

  return (
    <Dialog title={feeling ? 'Edit feeling' : 'How do you feel?'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <div className={s.chips} role="group" aria-label="Feelings">
          {types.data?.map((type) => (
            <button
              key={type.id}
              type="button"
              className={s.chip}
              aria-pressed={type.id === typeId}
              style={{ '--color': type.color } as CSSProperties}
              onClick={() => {
                setTypeId(type.id);
                setProblem(null);
              }}
            >
              <i />
              {type.name}
            </button>
          ))}
          <button
            type="button"
            className={s.chip}
            data-add
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus size={14} />
            New feeling
          </button>
        </div>
        {types.data?.length === 0 && (
          <div className={s.starters}>
            <p>Your list is empty. Tap any of these to add it, or make your own.</p>
            <div className={s.chips}>
              {starterFeelings.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  className={s.chip}
                  disabled={addType.isPending}
                  style={{ '--color': f.color } as CSSProperties}
                  onClick={() => {
                    addType.mutate({ input: f });
                  }}
                >
                  <i />
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <TextArea
          label="Why? (optional)"
          maxLength={5000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        <DateField label="On" required value={date} onChange={setDate} />
        <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={save.error ?? remove.error ?? addType.error} />
        {feeling && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else remove.mutate(feeling.id, { onSuccess: onClose });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete feeling'}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
      {creating && (
        <FeelingTypeDialog
          onClose={() => {
            setCreating(false);
          }}
          onSaved={(type) => {
            setTypeId(type.id);
          }}
        />
      )}
    </Dialog>
  );
}
