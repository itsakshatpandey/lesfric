import { Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import type { Feeling, Moment } from '../api/capture-api';
import { starterFeelings, toneNumber } from '../domain/feelings';
import { useCaptureDeps } from '../hooks/capture-context';
import {
  useFeelingSaver,
  useFeelingTypes,
  useSaveFeeling,
  useSaveFeelingType,
} from '../hooks/queries';
import { FeelingTypeDialog } from './FeelingTypeDialog';
import { FeelingView } from './Views';
import { EventsField, MomentField } from './LinkFields';
import { useWhen, WhenFields } from './When';
import s from './feelings.module.css';

interface Props {
  /** The feeling to edit. Without one, the dialog logs a new one. */
  feeling?: Feeling;
  /** Who and what a new feeling starts out being about. */
  personIds?: string[];
  eventIds?: string[];
  interactionIds?: string[];
  /** The part of the day a new feeling starts out in. */
  moment?: Moment;
  /** Where the time fields of a new feeling start out, when that isn't now. */
  preset?: { date: string; minutes: number } | undefined;
  onClose: () => void;
}

/**
 * Logs a feeling, or shows one that was logged. An existing feeling opens as a read-only view
 * with everything about it, and Edit turns it into the form.
 */
export function FeelingDialog(props: Props) {
  const [editing, setEditing] = useState(!props.feeling);
  if (props.feeling && !editing) {
    return (
      <FeelingView
        feeling={props.feeling}
        onClose={props.onClose}
        onEdit={() => {
          setEditing(true);
        }}
      />
    );
  }
  return <FeelingForm {...props} />;
}

/** Logs a feeling the way a time entry is logged: a category, a description and a time. */
function FeelingForm({
  feeling,
  personIds: initialPeople = [],
  eventIds: initialEvents = [],
  interactionIds: initialInteractions = [],
  moment: initialMoment = 'day',
  preset,
  onClose,
}: Props) {
  const { timezone, PeoplePicker, InteractionPicker, Nudge } = useCaptureDeps();
  const types = useFeelingTypes();
  const addType = useSaveFeelingType();
  const save = useSaveFeeling();
  const saver = useFeelingSaver();
  const when = useWhen(feeling?.at, timezone, preset);
  const [typeId, setTypeId] = useState(feeling?.feelingTypeId ?? '');
  const [note, setNote] = useState(feeling?.note ?? '');
  const [outcome, setOutcome] = useState(feeling?.outcome ?? '');
  // The id of a difficult feeling that was just logged, while its nudge is up.
  const [logged, setLogged] = useState<string | null>(null);
  const [moment, setMoment] = useState(feeling?.moment ?? initialMoment);
  const [personIds, setPersonIds] = useState(feeling?.personIds ?? initialPeople);
  const [eventIds, setEventIds] = useState(feeling?.eventIds ?? initialEvents);
  const [interactionIds, setInteractionIds] = useState(
    feeling?.interactionIds ?? initialInteractions,
  );
  const [creating, setCreating] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!typeId) {
      setProblem('Choose what you’re feeling');
      return;
    }
    const at = when.resolve();
    if ('problem' in at) {
      setProblem(at.problem);
      return;
    }
    setProblem(null);
    const fields = {
      feelingTypeId: typeId,
      note: note.trim() || null,
      ...(feeling && { outcome: outcome.trim() || null }),
      moment,
      personIds,
      eventIds,
      interactionIds,
      ...at,
    };
    const tone = types.data?.find((t) => t.id === typeId)?.tone ?? 0;
    if (!feeling && Nudge && tone < 0) {
      // The nudge looks at what was logged before this one, so it needs to know which this is.
      save.mutate(
        { input: fields },
        {
          onSuccess: (saved) => {
            setLogged(saved.id);
          },
        },
      );
      return;
    }
    if (feeling) saver.edit(feeling.id, fields);
    else saver.add(fields);
    onClose();
  }

  if (logged && Nudge) return <Nudge feelingTypeId={typeId} exceptId={logged} onClose={onClose} />;

  return (
    <Dialog title={feeling ? 'Edit feeling' : 'How do you feel?'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <div className={s.chips} role="group" aria-label="Feeling categories">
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
              {type.name} {toneNumber(type.tone)}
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
            New category
          </button>
        </div>
        {types.data?.length === 0 && (
          <div className={s.starters}>
            <p>You have no feeling categories yet. Tap any of these to add it, or make your own.</p>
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
                  {f.name} {toneNumber(f.tone)}
                </button>
              ))}
            </div>
          </div>
        )}
        <TextArea
          label="Description (optional)"
          placeholder="What is it about?"
          maxLength={5000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        {feeling && (
          <TextArea
            label="How did it turn out? (optional)"
            rows={2}
            placeholder="You can come back and write this later"
            maxLength={5000}
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
            }}
          />
        )}
        <WhenFields when={when} />
        <MomentField value={moment} onChange={setMoment} />
        <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
        <EventsField value={eventIds} onChange={setEventIds} />
        <InteractionPicker
          personIds={personIds}
          value={interactionIds}
          onChange={(ids, people) => {
            setInteractionIds(ids);
            // Everyone in it is who this is about; any of them can be taken off again.
            setPersonIds((current) => [...new Set([...current, ...people])]);
          }}
        />
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={save.error ?? addType.error} />
        {feeling && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else {
                saver.remove(feeling.id);
                onClose();
              }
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
