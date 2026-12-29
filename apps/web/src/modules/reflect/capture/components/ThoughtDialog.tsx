import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import type { Moment, Thought } from '../api/capture-api';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeleteThought, useSaveThought } from '../hooks/queries';
import { EventsField, MomentField } from './LinkFields';
import { ThoughtView } from './Views';
import { useWhen, WhenFields } from './When';
import s from './feelings.module.css';
import forms from './forms.module.css';

interface Props {
  /** The thought to edit. Without one, the dialog writes a new one. */
  thought?: Thought;
  /** Who and what a new thought starts out being about. */
  personIds?: string[];
  eventIds?: string[];
  interactionIds?: string[];
  /** The part of the day a new thought starts out in. */
  moment?: Moment;
  /** Whether a new thought starts out as something to do. */
  actionable?: boolean;
  /** Where the time fields of a new thought start out, when that isn't now. */
  preset?: { date: string; minutes: number } | undefined;
  onClose: () => void;
}

/** Writes a thought, or shows one that was written. Edit turns the view into the form. */
export function ThoughtDialog(props: Props) {
  const [editing, setEditing] = useState(!props.thought);
  if (props.thought && !editing) {
    return (
      <ThoughtView
        thought={props.thought}
        onClose={props.onClose}
        onEdit={() => {
          setEditing(true);
        }}
      />
    );
  }
  return <ThoughtForm {...props} />;
}

function ThoughtForm({
  thought,
  personIds: initialPeople = [],
  eventIds: initialEvents = [],
  interactionIds: initialInteractions = [],
  moment: initialMoment = 'day',
  actionable: initialActionable = false,
  preset,
  onClose,
}: Props) {
  const { timezone, PeoplePicker, InteractionPicker } = useCaptureDeps();
  const save = useSaveThought();
  const remove = useDeleteThought();
  const when = useWhen(thought?.at, timezone, preset);
  const [text, setText] = useState(thought?.text ?? '');
  const [moment, setMoment] = useState(thought?.moment ?? initialMoment);
  const [personIds, setPersonIds] = useState(thought?.personIds ?? initialPeople);
  const [eventIds, setEventIds] = useState(thought?.eventIds ?? initialEvents);
  const [interactionIds, setInteractionIds] = useState(
    thought?.interactionIds ?? initialInteractions,
  );
  const [actionable, setActionable] = useState(thought?.actionable ?? initialActionable);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setProblem('Write the thought first');
      return;
    }
    const at = when.resolve();
    if ('problem' in at) {
      setProblem(at.problem);
      return;
    }
    setProblem(null);
    const fields = {
      text: text.trim(),
      moment,
      personIds,
      eventIds,
      interactionIds,
      actionable,
      ...at,
    };
    save.mutate(thought ? { id: thought.id, patch: fields } : { input: fields }, {
      onSuccess: onClose,
    });
  }

  return (
    <Dialog title={thought ? 'Edit thought' : 'New thought'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextArea
          label="What’s on your mind?"
          required
          autoFocus
          rows={6}
          maxLength={10000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <label className={forms.check}>
          <input
            type="checkbox"
            checked={actionable}
            onChange={(e) => {
              setActionable(e.target.checked);
            }}
          />
          Something to act on
        </label>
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
        <ErrorNote error={save.error ?? remove.error} />
        {thought && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else remove.mutate(thought.id, { onSuccess: onClose });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete thought'}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
