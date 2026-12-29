import { History, Scissors, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Photos } from '../../album';
import { ApiError } from '../../../../shared/http/client';
import { zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea, TextField } from '../../../../shared/ui/Field';
import type { Entry } from '../api/chronicle-api';
import { clock, duration, ownCategory, parseClock } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import {
  useCreateEntry,
  useDeleteEntry,
  useDiscardTimer,
  useEntries,
  useStartTimer,
  useStopTimer,
  useUpdateEntry,
} from '../hooks/queries';
import { CategorySelect } from './CategorySelect';
import { EntryView } from './EntryView';
import { SplitDialog } from './SplitDialog';
import { TaskPicker } from './TaskPicker';
import {
  choiceOfEntry,
  hasTask,
  linksOf,
  NEW_TASK,
  sharesOf,
  takesCategory,
  type TaskChoice,
} from './task-choice';
import s from './entry-form.module.css';

export type EntryDialogMode =
  | { kind: 'create'; start: Date; end: Date; from?: Entry }
  | { kind: 'edit'; entry: Entry }
  | { kind: 'start' }
  | { kind: 'stop'; entry: Entry };

const titles = {
  create: 'New time entry',
  edit: 'Edit time entry',
  start: 'Start a timer',
  stop: 'Stop the timer',
};

const LONG_MS = 12 * 3600_000;

/**
 * Everything that writes a time entry: logging, editing, starting and stopping. An existing
 * entry opens read-only, with everything about it, and Edit turns the view into the form.
 */
export function EntryDialog({ mode, onClose }: { mode: EntryDialogMode; onClose: () => void }) {
  const [editing, setEditing] = useState(mode.kind !== 'edit');
  if (mode.kind === 'edit' && !editing) {
    return (
      <EntryView
        entry={mode.entry}
        onClose={onClose}
        onEdit={() => {
          setEditing(true);
        }}
      />
    );
  }
  return <EntryForm mode={mode} onClose={onClose} />;
}

function EntryForm({ mode, onClose }: { mode: EntryDialogMode; onClose: () => void }) {
  const { timezone, people } = useChronicleDeps();
  const create = useCreateEntry();
  const update = useUpdateEntry();
  const start = useStartTimer();
  const stop = useStopTimer();
  const discard = useDiscardTimer();
  const remove = useDeleteEntry();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [splitting, setSplitting] = useState(false);

  const entry = mode.kind === 'edit' || mode.kind === 'stop' ? mode.entry : undefined;
  const source = entry ?? (mode.kind === 'create' ? mode.from : undefined);
  const running = entry?.end === null;

  const [openedAt] = useState(() => new Date());
  const initialStart = zonedParts(
    mode.kind === 'create' ? mode.start : entry ? new Date(entry.start) : openedAt,
    timezone,
  );
  const initialEnd = zonedParts(
    mode.kind === 'create' ? mode.end : entry?.end ? new Date(entry.end) : openedAt,
    timezone,
  );

  const [title, setTitle] = useState(source?.title ?? '');
  const [description, setDescription] = useState(source?.description ?? '');
  // A continued or copied entry is new work: its focus hasn't been measured.
  const [focus, setFocus] = useState(entry?.focus == null ? '' : String(entry.focus));
  const [task, setTask] = useState<TaskChoice>(() => choiceOfEntry(source));
  const [categoryId, setCategoryId] = useState((source && ownCategory(source)) ?? '');
  // The tasks to mark as done, by id; `NEW_TASK` stands for the one being created.
  const [complete, setComplete] = useState<ReadonlySet<string>>(new Set());
  const [personIds, setPersonIds] = useState(source?.personIds ?? []);
  const [details, setDetails] = useState({
    medium: source?.medium ?? null,
    initiatedBy: source?.initiatedBy ?? [],
    topic: source?.topic ?? null,
    reason: source?.reason ?? null,
  });
  const [startDate, setStartDate] = useState(initialStart.date);
  const [startTime, setStartTime] = useState(clock(initialStart.minutes));
  const [endDate, setEndDate] = useState(initialEnd.date);
  const [endTime, setEndTime] = useState(clock(initialEnd.minutes));
  const [timeError, setTimeError] = useState<string | null>(null);
  // Set by "Prev time". Kept whole, because a timer's end has seconds the field doesn't show.
  const [prevEnd, setPrevEnd] = useState<string | null>(null);
  const sameDay = useEntries(startDate, startDate);
  const lastEnd =
    mode.kind === 'create' || (mode.kind === 'edit' && running)
      ? (sameDay.data ?? [])
          .flatMap((e) =>
            e.end && zonedParts(new Date(e.end), timezone).date === startDate ? [e.end] : [],
          )
          .sort((a, b) => Date.parse(b) - Date.parse(a))[0]
      : undefined;

  function applyPrevTime(end: string) {
    const from = zonedParts(new Date(end), timezone);
    setPrevEnd(end);
    setStartTime(clock(from.minutes));
    setTimeError(null);
    if (running) return;
    // An end that is now before the start moves along with it.
    const currentEnd = instant(endDate, endTime, null);
    if (!currentEnd || currentEnd.getTime() <= Date.parse(end)) {
      const to = zonedParts(
        new Date(Math.min(Date.parse(end) + 30 * 60_000, Date.now())),
        timezone,
      );
      setEndDate(to.date);
      setEndTime(clock(to.minutes));
    }
  }
  // Stopping normally means "now". A timer left on for over a day has to be told when it ended.
  const stale =
    mode.kind === 'stop' && openedAt.getTime() - Date.parse(mode.entry.start) > 24 * 3600_000;
  const [endedEarlier, setEndedEarlier] = useState(stale);

  const hasStart = mode.kind === 'create' || mode.kind === 'edit';
  const hasEnd =
    mode.kind === 'create' ||
    (mode.kind === 'edit' && !running) ||
    (mode.kind === 'stop' && endedEarlier);

  /**
   * The instant a date and time field stand for. A field that wasn't touched gives back the
   * original instant, so saving an edit doesn't round away its seconds.
   */
  function instant(date: string, time: string, original: string | null | undefined): Date | null {
    const minutes = parseClock(time);
    if (minutes === null) return null;
    if (original) {
      const parts = zonedParts(new Date(original), timezone);
      if (parts.date === date && parts.minutes === minutes) return new Date(original);
    }
    return zonedInstant(date, minutes, timezone);
  }

  const given = mode.kind === 'create' ? mode : null;
  const startAt = instant(
    startDate,
    startTime,
    prevEnd ?? entry?.start ?? given?.start.toISOString(),
  );
  const endAt = instant(endDate, endTime, entry?.end ?? given?.end.toISOString());
  const length =
    startAt && endAt && hasEnd
      ? endAt.getTime() - (hasStart ? startAt : new Date(entry?.start ?? 0)).getTime()
      : null;

  function links() {
    return {
      title: title.trim() || null,
      description: description.trim() || null,
      focus: focus.trim() === '' ? null : Number(focus),
      personIds,
      ...details,
      initiatedBy: details.initiatedBy.filter((id) => id === 'me' || personIds.includes(id)),
      ...linksOf(task, categoryId),
    };
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    setTimeError(null);
    if ((hasStart && !startAt) || (hasEnd && !endAt)) {
      setTimeError('Write times like 9:30 or 18:05');
      return;
    }
    if (sharesOf(task).error) return;
    const done = { onSuccess: onClose };
    const completeTaskIds = task.tasks.map((t) => t.id).filter((id) => complete.has(id));
    const completing = {
      ...(completeTaskIds.length > 0 && { completeTaskIds }),
      ...(task.newTask && complete.has(NEW_TASK) && { completeNewTask: true }),
    };
    switch (mode.kind) {
      case 'start':
        start.mutate(links(), done);
        break;
      case 'stop':
        stop.mutate(
          { ...links(), ...completing, ...(endedEarlier && endAt && { at: endAt.toISOString() }) },
          done,
        );
        break;
      case 'create':
        if (!startAt || !endAt) return;
        create.mutate(
          { ...links(), ...completing, start: startAt.toISOString(), end: endAt.toISOString() },
          done,
        );
        break;
      case 'edit':
        if (!startAt) return;
        update.mutate(
          {
            id: mode.entry.id,
            patch: {
              ...links(),
              ...completing,
              start: startAt.toISOString(),
              ...(!running && endAt && { end: endAt.toISOString() }),
            },
          },
          done,
        );
        break;
    }
  }

  function onDelete() {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
    } else if (running) {
      discard.mutate(undefined, { onSuccess: onClose });
    } else if (entry) {
      remove.mutate(entry.id, { onSuccess: onClose });
    }
  }

  const error =
    create.error ?? update.error ?? start.error ?? stop.error ?? discard.error ?? remove.error;
  const pending =
    create.isPending ||
    update.isPending ||
    start.isPending ||
    stop.isPending ||
    discard.isPending ||
    remove.isPending;
  const reason = error instanceof ApiError ? (error.details as { reason?: string }).reason : null;

  if (splitting && entry) {
    return (
      <SplitDialog
        entry={entry}
        onBack={() => {
          setSplitting(false);
        }}
        onDone={onClose}
      />
    );
  }

  return (
    <Dialog title={titles[mode.kind]} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        {stale && (
          <p className={s.notice}>
            This timer has been running for more than a day. When did the work actually end?
          </p>
        )}
        <TextField
          label={hasTask(task) ? 'Title (optional)' : 'What did you work on?'}
          required={!hasTask(task) && mode.kind !== 'start' && !running}
          autoFocus
          maxLength={300}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        <TaskPicker value={task} onChange={setTask} />
        {takesCategory(task) && <CategorySelect value={categoryId} onChange={setCategoryId} />}
        {hasStart && (
          <div className={s.when}>
            <DateField label="Starts" required value={startDate} onChange={setStartDate} />
            <TextField
              label="At"
              required
              inputMode="numeric"
              placeholder="09:00"
              value={startTime}
              onChange={(e) => {
                setStartTime(e.target.value);
              }}
            />
          </div>
        )}
        {lastEnd && (
          <button
            type="button"
            className={s.prev}
            onClick={() => {
              applyPrevTime(lastEnd);
            }}
          >
            <History size={15} />
            Prev time · {clock(zonedParts(new Date(lastEnd), timezone).minutes)}
          </button>
        )}
        {hasEnd && (
          <div className={s.when}>
            <DateField label="Ends" required value={endDate} onChange={setEndDate} />
            <TextField
              label="At"
              required
              inputMode="numeric"
              placeholder="10:30"
              value={endTime}
              onChange={(e) => {
                setEndTime(e.target.value);
              }}
            />
          </div>
        )}
        {timeError && (
          <p className={s.problem} role="alert">
            {timeError}
          </p>
        )}
        {length !== null && length > 0 && (
          <p className={s.length} data-long={length > LONG_MS || undefined}>
            {duration(length)}
            {length > LONG_MS && ' · that’s a long one, check the times'}
          </p>
        )}
        {mode.kind === 'stop' && !endedEarlier && (
          <button
            type="button"
            className={s.link}
            onClick={() => {
              setEndedEarlier(true);
            }}
          >
            It actually ended earlier
          </button>
        )}
        <people.Picker value={personIds} onChange={setPersonIds} />
        <TextField
          label="Focus % (optional)"
          type="number"
          min={0}
          max={100}
          step={1}
          value={focus}
          onChange={(e) => {
            setFocus(e.target.value);
          }}
        />
        <TextArea
          label={personIds.length > 0 ? 'Interaction summary (optional)' : 'Notes (optional)'}
          maxLength={5000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
        {entry && entry.personIds.length > 0 && (
          <Photos kind="interaction" targetId={entry.id} plain />
        )}
        {personIds.length > 0 && (
          <people.Details personIds={personIds} value={details} onChange={setDetails} />
        )}
        {mode.kind !== 'start' &&
          (mode.kind === 'stop' || !running) &&
          [
            ...task.tasks.map((t) => ({ id: t.id, name: t.name })),
            ...(task.newTask ? [{ id: NEW_TASK, name: task.newTask.name || 'the new task' }] : []),
          ].map(({ id, name }, _, all) =>
            entry?.tasks.some((t) => t.id === id && t.status === 'completed') ? (
              <p key={id} className={s.length}>
                {all.length > 1 ? `“${name}” is` : 'This task is'} already completed.
              </p>
            ) : (
              <label key={id} className={s.check}>
                <input
                  type="checkbox"
                  checked={complete.has(id)}
                  onChange={(e) => {
                    const next = new Set(complete);
                    if (e.target.checked) next.add(id);
                    else next.delete(id);
                    setComplete(next);
                  }}
                />
                {all.length > 1 ? `Complete “${name}”` : 'Complete the task with this entry'}
              </label>
            ),
          )}
        {reason !== 'TIMER_TOO_LONG' ? (
          <ErrorNote error={error} />
        ) : (
          <p className={s.problem} role="alert">
            The running timer is over 24 hours old. Stop it first and say when it ended.
          </p>
        )}
        {mode.kind === 'edit' && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setSplitting(true);
            }}
          >
            <Scissors size={16} />
            Split entry
          </Button>
        )}
        {mode.kind === 'edit' && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            disabled={pending}
            onClick={onDelete}
          >
            <Trash2 size={16} />
            {confirmingDelete
              ? 'Click again to delete for good'
              : running
                ? 'Discard timer'
                : 'Delete entry'}
          </Button>
        )}
        <DialogActions>
          {mode.kind === 'stop' ? (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                discard.mutate(undefined, { onSuccess: onClose });
              }}
            >
              Discard
            </Button>
          ) : (
            <Button onClick={onClose}>Cancel</Button>
          )}
          <Button type="submit" variant="primary" disabled={pending}>
            {mode.kind === 'start' ? 'Start' : mode.kind === 'stop' ? 'Stop and save' : 'Save'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
