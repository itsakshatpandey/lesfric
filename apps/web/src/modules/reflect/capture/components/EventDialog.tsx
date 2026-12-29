import { ExternalLink, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { PendingPhotos, Photos, useAttachPhotos } from '../../album';
import { shortDate } from '../../../../shared/lib/dates';
import { Heading, Prose, ViewDialog } from '../../../../shared/ui/Detail';
import { todayIn, zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import { DateField } from '../../../../shared/ui/DateField';
import type { CaptureEvent } from '../api/capture-api';
import { useCaptureDeps } from '../hooks/capture-context';
import { useDeleteEvent, useEventSaver, useSaveEvent } from '../hooks/queries';
import s from './feelings.module.css';

interface Props {
  /** The event to edit. Without one, the dialog adds one. */
  event?: CaptureEvent;
  onClose: () => void;
  onDeleted?: () => void;
  /** Open the form straight away, for a button that says Edit. */
  edit?: boolean;
  /** Where the time fields of a new event start out, when that isn't now. */
  preset?: { date: string; minutes: number } | undefined;
}

/**
 * Adds an event, or shows one. An existing event opens as a read-only view, with a link to its
 * own page, where its thoughts, feelings and pictures are. Edit turns the view into the form.
 */
export function EventDialog(props: Props) {
  const { event } = props;
  const { timezone } = useCaptureDeps();
  const [editing, setEditing] = useState(!event || props.edit === true);
  if (event && !editing) {
    const today = todayIn(timezone);
    const day = zonedParts(new Date(event.at), timezone).date;
    return (
      <ViewDialog
        title="Event"
        onClose={props.onClose}
        onEdit={() => {
          setEditing(true);
        }}
        actions={
          <Link to={`/capture/events/${event.id}`} onClick={props.onClose}>
            <Button>
              <ExternalLink size={15} />
              Open page
            </Button>
          </Link>
        }
      >
        <Heading title="Event" sub={day === today ? 'Today' : shortDate(day, today)} />
        <Prose text={event.description} />
        <Photos kind="event" targetId={event.id} plain />
      </ViewDialog>
    );
  }
  return <EventForm {...props} />;
}

function EventForm({ event, onClose, onDeleted, preset }: Props) {
  const { timezone } = useCaptureDeps();
  const saver = useEventSaver();
  const save = useSaveEvent();
  const remove = useDeleteEvent();
  const today = todayIn(timezone);
  const [firstDate] = useState(() =>
    event ? zonedParts(new Date(event.at), timezone).date : (preset?.date ?? today),
  );
  const [date, setDate] = useState(firstDate);
  const [description, setDescription] = useState(event?.description ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const attach = useAttachPhotos('event');
  const [pictures, setPictures] = useState<File[]>([]);
  // Set once a new event is saved, so that trying a failed picture again doesn't make a second one.
  const [createdId, setCreatedId] = useState<string | null>(null);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!description.trim()) {
      setProblem('Say what happened');
      return;
    }
    if (date > today) {
      setProblem('That hasn’t happened yet');
      return;
    }
    setProblem(null);
    // An event belongs to a day. Noon keeps it on that day; today's is stamped by the server.
    const untouched = event ? date === firstDate : date === today;
    const at = untouched
      ? {}
      : {
          at: new Date(
            Math.min(zonedInstant(date, 720, timezone).getTime(), Date.now()),
          ).toISOString(),
        };
    const fields = { description: description.trim(), ...at };
    if (event) {
      saver.edit(event.id, fields);
      onClose();
    } else if (pictures.length === 0 && !createdId) {
      saver.add(fields);
      onClose();
    } else void createWithPictures(fields);
  }

  async function createWithPictures(fields: { description: string; at?: string }) {
    try {
      const saved = await save.mutateAsync(
        createdId ? { id: createdId, patch: fields } : { input: fields },
      );
      setCreatedId(saved.id);
      if (pictures.length > 0) {
        await attach.mutateAsync({
          targetId: saved.id,
          files: pictures,
          onAdded: (file) => {
            setPictures((now) => now.filter((f) => f !== file));
          },
        });
      }
      onClose();
    } catch {
      // The dialog stays open and shows the error from the mutation that failed.
    }
  }

  return (
    <Dialog title={event ? 'Edit event' : 'New event'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextArea
          label="What happened?"
          required
          autoFocus
          rows={3}
          maxLength={5000}
          placeholder="Got the interview, power cut, first run in months…"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
        <DateField label="On" required value={date} onChange={setDate} />
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        {event ? (
          <Photos kind="event" targetId={event.id} plain />
        ) : (
          <PendingPhotos files={pictures} onChange={setPictures} />
        )}
        <ErrorNote error={save.error ?? remove.error ?? attach.error} />
        {event && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            disabled={remove.isPending}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else
                remove.mutate(event.id, {
                  onSuccess: () => {
                    onClose();
                    onDeleted?.();
                  },
                });
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete event'}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending || attach.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
