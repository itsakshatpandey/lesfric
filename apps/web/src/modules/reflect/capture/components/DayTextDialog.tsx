import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { shortDate, todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import { Heading, ViewDialog } from '../../../../shared/ui/Detail';
import { Markdown } from '../../../../shared/ui/Markdown';
import { useCaptureDeps } from '../hooks/capture-context';
import s from './feelings.module.css';

export interface DayText {
  text: string;
  body?: string;
}

interface Props {
  title: string;
  label: string;
  placeholder: string;
  /** Looks up what a day already says. There is at most one text per day. A hook. */
  useSaved: (date: string) => { saved: DayText | undefined; loading: boolean };
  /** The day the dialog opens on. */
  date: string;
  allowFuture?: boolean;
  /** Open a day that has a text as a read-only view first, with Edit to change it. */
  view?: boolean;
  onSave: (date: string, text: string) => Promise<unknown>;
  onDelete: (date: string) => Promise<unknown>;
  onClose: () => void;
}

/**
 * Writes the one text a day can have: a plan, or a category's journal page. Choosing a day
 * that already has one opens it for editing, so nothing is overwritten unseen.
 */
export function DayTextDialog(props: Props) {
  const { timezone } = useCaptureDeps();
  const [editing, setEditing] = useState(!props.view);
  const { saved: page, loading } = props.useSaved(props.date);
  // Until the day is read it isn't known whether there is something to show first.
  if (!editing && loading) return null;
  if (!editing && page) {
    const today = todayIn(timezone);
    return (
      <ViewDialog
        title={props.title}
        onClose={props.onClose}
        onEdit={() => {
          setEditing(true);
        }}
      >
        <Heading title={props.date === today ? 'Today' : shortDate(props.date, today)} />
        <Markdown source={page.body ?? page.text} />
      </ViewDialog>
    );
  }
  return <DayTextForm {...props} />;
}

function DayTextForm(props: Props) {
  const { useSaved, onClose } = props;
  const { timezone } = useCaptureDeps();
  const today = todayIn(timezone);
  const [date, setDate] = useState(props.date);
  // Keyed by day, so switching days doesn't carry one day's unsaved text into another.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Writing waits for the day to be read, so an existing text is never saved over unseen.
  const { saved, loading } = useSaved(date);
  const text = drafts[date] ?? saved?.text ?? '';

  async function run(work: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await work();
      onClose();
    } catch (e) {
      setError(e);
      setPending(false);
    }
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setProblem('Write something first');
      return;
    }
    if (!props.allowFuture && date > today) {
      setProblem('That day hasn’t happened yet');
      return;
    }
    setProblem(null);
    void run(() => props.onSave(date, text.trim()));
  }

  return (
    <Dialog title={props.title} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <DateField
          label="Day"
          required
          value={date}
          onChange={(next) => {
            setDate(next);
            setConfirmingDelete(false);
            setProblem(null);
          }}
        />
        <TextArea
          label={props.label}
          autoFocus
          rows={10}
          maxLength={50000}
          placeholder={props.placeholder}
          value={text}
          readOnly={loading}
          onChange={(e) => {
            setDrafts({ ...drafts, [date]: e.target.value });
          }}
        />
        {text.includes('{{entry:') && (
          <p className={s.hint}>
            Lines like {'{{entry:…}}'} are time entries. They fill in with the entry’s details when
            the page is read, so keep each one where you want it to appear.
          </p>
        )}
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={error} />
        {saved && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            disabled={pending}
            onClick={() => {
              if (!confirmingDelete) setConfirmingDelete(true);
              else void run(() => props.onDelete(date));
            }}
          >
            <Trash2 size={16} />
            {confirmingDelete
              ? 'Click again to delete for good'
              : `Delete ${date === today ? 'today’s' : shortDate(date, today)}`}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={pending || loading}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
