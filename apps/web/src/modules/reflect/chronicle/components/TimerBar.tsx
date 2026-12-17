import { Play, Square, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import type { Entry } from '../api/chronicle-api';
import { elapsed } from '../domain/entries';
import {
  useCategories,
  useDiscardTimer,
  useNow,
  useStartTimer,
  useStopTimer,
  useTimer,
  useUpdateEntry,
} from '../hooks/queries';
import { EntryDialog, type EntryDialogMode } from './EntryDialog';
import { TaskPicker, type TaskChoice } from './TaskPicker';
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
    ? { kind: 'task', id: entry.task.id, name: entry.task.name, goalName: entry.task.goalName }
    : { kind: 'none' };
}

function Bar({ running }: { running: Entry | null }) {
  const categories = useCategories();
  const start = useStartTimer();
  const stop = useStopTimer();
  const update = useUpdateEntry();
  const discard = useDiscardTimer();
  const now = useNow(1000);
  const [title, setTitle] = useState(running?.title ?? '');
  // While a timer runs the server holds these; before that they are just the draft.
  const [draftTask, setDraftTask] = useState<TaskChoice>({ kind: 'none' });
  const [draftCategory, setDraftCategory] = useState('');
  const [form, setForm] = useState<EntryDialogMode | null>(null);

  const task = running ? choiceFor(running) : draftTask;
  const categoryId = running ? (running.categoryId ?? '') : draftCategory;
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

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (pending) return;
    if (!running) {
      start.mutate({
        title: name,
        ...(task.kind === 'task' ? { taskId: task.id } : { categoryId: categoryId || null }),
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

  const usable = (categories.data ?? []).filter((c) => !c.archived || c.id === categoryId);
  return (
    <>
      <form
        className={s.bar}
        data-running={running !== null || undefined}
        data-testid="timer-bar"
        onSubmit={submit}
      >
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
            // While running, Enter saves the name. It must not stop the timer.
            if (e.key === 'Enter' && running) {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
        <div className={s.chips}>
          <TaskPicker compact value={task} onChange={pickTask} />
          {task.kind === 'none' && (
            <div className={s.category}>
              <Select
                label="Category"
                value={categoryId}
                onChange={pickCategory}
                options={[
                  { value: '', label: 'No category' },
                  ...usable.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          )}
        </div>
        <div className={s.right}>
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
            type="submit"
            className={s.go}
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
      </form>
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
