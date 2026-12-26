import { History, Play, Square, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Entry } from '../api/chronicle-api';
import { zonedParts } from '../../../../shared/lib/dates';
import { clock, elapsed } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import {
  useDiscardTimer,
  useEntries,
  useNow,
  useStartTimer,
  useStopTimer,
  useTimer,
  useUpdateEntry,
} from '../hooks/queries';
import { EntryDialog, type EntryDialogMode } from './EntryDialog';
import { CategorySelect } from './CategorySelect';
import { TaskPicker, takesCategory, type TaskChoice } from './TaskPicker';
import s from './timer-bar.module.css';

/** The timer across the top of Chronicle: say what you're doing and press play. */
export function TimerBar() {
  const timer = useTimer();
  if (timer.data === undefined) return null;
  // Re-keyed per timer, so the fields start from that timer's values.
  return <Bar key={timer.data?.id ?? 'idle'} running={timer.data} />;
}

function choiceFor(entry: Entry | null): TaskChoice {
  return entry?.task
    ? {
        kind: 'task',
        id: entry.task.id,
        name: entry.task.name,
        goalId: entry.task.goalId,
        goalName: entry.task.goalName,
        categoryId: entry.task.categoryId,
      }
    : { kind: 'none' };
}

function Bar({ running }: { running: Entry | null }) {
  const start = useStartTimer();
  const stop = useStopTimer();
  const update = useUpdateEntry();
  const discard = useDiscardTimer();
  const now = useNow(1000);
  const { timezone, people, TimerAction } = useChronicleDeps();
  const day = zonedParts(running ? new Date(running.start) : new Date(now), timezone).date;
  const sameDay = useEntries(day, day);
  // Where the last finished entry of the timer's day ended, if the timer doesn't start there.
  const lastEnd = running
    ? (sameDay.data ?? [])
        .flatMap((e) =>
          e.end && zonedParts(new Date(e.end), timezone).date === day ? [e.end] : [],
        )
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0]
    : undefined;
  // The box follows the title when it is changed elsewhere, such as from the calendar.
  const savedTitle = running?.title ?? '';
  const [title, setTitle] = useState(savedTitle);
  const [seenTitle, setSeenTitle] = useState(savedTitle);
  if (savedTitle !== seenTitle) {
    setSeenTitle(savedTitle);
    setTitle(savedTitle);
  }
  // While a timer runs the server holds these; before that they are just the draft.
  const [draftTask, setDraftTask] = useState<TaskChoice>({ kind: 'none' });
  const [draftCategory, setDraftCategory] = useState('');
  const [draftPeople, setDraftPeople] = useState<string[]>([]);
  const [form, setForm] = useState<EntryDialogMode | null>(null);

  const task = running ? choiceFor(running) : draftTask;
  const categoryId = running ? (running.categoryId ?? '') : draftCategory;
  const personIds = running ? running.personIds : draftPeople;
  const name = title.trim() || null;
  const pending = start.isPending || stop.isPending || discard.isPending;

  function saveTitle() {
    if (running && name !== running.title) {
      update.mutate({ id: running.id, patch: { title: name } });
    }
  }

  function pickTask(next: TaskChoice) {
    if (!running) {
      setDraftTask(next);
    } else if (next.kind === 'task') {
      update.mutate({ id: running.id, patch: { taskId: next.id } });
    } else {
      update.mutate({ id: running.id, patch: { taskId: null, categoryId: null } });
    }
  }

  function pickCategory(next: string) {
    if (!running) setDraftCategory(next);
    else update.mutate({ id: running.id, patch: { categoryId: next || null } });
  }

  function pickPeople(next: string[]) {
    if (!running) setDraftPeople(next);
    else update.mutate({ id: running.id, patch: { personIds: next } });
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (pending) return;
    if (!running) {
      start.mutate({
        title: name,
        personIds,
        ...(task.kind === 'task' && { taskId: task.id }),
        ...(takesCategory(task) && { categoryId: categoryId || null }),
      });
      return;
    }
    const stopping = { kind: 'stop', entry: { ...running, title: name } } as const;
    const stale = now - Date.parse(running.start) > 24 * 3600_000;
    // With a name and no task there is nothing to ask, so it stops in one click.
    if (name && !running.task && !stale) {
      stop.mutate(
        { title: name },
        {
          onError: () => {
            setForm(stopping);
          },
        },
      );
    } else {
      setForm(stopping);
    }
  }

  return (
    <>
      <div className={s.bar} data-running={running !== null || undefined} data-testid="timer-bar">
        <input
          className={s.title}
          value={title}
          maxLength={300}
          placeholder="What are you working on?"
          aria-label="What are you working on?"
          onChange={(e) => {
            setTitle(e.target.value);
          }}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Enter starts the timer, and while one runs it only saves the name.
            if (running) e.currentTarget.blur();
            else submit(e);
          }}
        />
        <div className={s.chips}>
          <TaskPicker compact value={task} onChange={pickTask} />
          {takesCategory(task) && (
            <div className={s.category}>
              <CategorySelect value={categoryId} onChange={pickCategory} />
            </div>
          )}
          <people.Picker compact value={personIds} onChange={pickPeople} />
        </div>
        <div className={s.right}>
          <TimerAction />
          <output className={`${s.time ?? ''} mono`} data-testid="timer-bar-time">
            {elapsed(running ? now - Date.parse(running.start) : 0)}
          </output>
          {running && (
            <button
              type="button"
              className={s.discard}
              aria-label="Discard timer"
              title="Discard"
              disabled={pending}
              onClick={() => {
                discard.mutate();
              }}
            >
              <Trash2 size={17} />
            </button>
          )}
          <button
            type="button"
            className={s.go}
            onClick={submit}
            aria-label={running ? 'Stop timer' : 'Start timer'}
            title={running ? 'Stop timer' : 'Start timer'}
            disabled={pending}
          >
            {running ? (
              <Square size={17} fill="currentColor" />
            ) : (
              <Play size={21} fill="currentColor" />
            )}
          </button>
        </div>
      </div>
      {running && lastEnd && Date.parse(lastEnd) !== Date.parse(running.start) && (
        <button
          type="button"
          className={s.prev}
          disabled={update.isPending}
          onClick={() => {
            update.mutate({ id: running.id, patch: { start: lastEnd } });
          }}
        >
          <History size={15} />
          Prev time · {clock(zonedParts(new Date(lastEnd), timezone).minutes)}
        </button>
      )}
      <ErrorNote error={start.error ?? update.error ?? discard.error} />
      {form && (
        <EntryDialog
          mode={form}
          onClose={() => {
            setForm(null);
          }}
        />
      )}
    </>
  );
}
