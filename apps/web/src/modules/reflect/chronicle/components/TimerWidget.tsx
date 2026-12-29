import { Play, Square } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { useUnsaved } from '../../../../shared/lib/saving';
import { elapsed, entryLabel } from '../domain/entries';
import { useNow, useStartTimer, useStopTimer, useTimer } from '../hooks/queries';
import { EntryDialog, type EntryDialogMode } from './EntryDialog';
import s from './timer.module.css';

/** The running timer, or a button to start one. Lives in the app header, on every page. */
export function TimerWidget() {
  const timer = useTimer();
  const stop = useStopTimer();
  const unsaved = useUnsaved();
  const now = useNow(1000);
  const [form, setForm] = useState<EntryDialogMode | null>(null);
  const running = timer.data;

  function onStop() {
    if (!running) return;
    const stale = now - Date.parse(running.start) > 24 * 3600_000;
    // With a name and no task there is nothing to ask, so it stops in one click.
    if (running.title && !running.task && !stale) {
      stop.mutate(
        {},
        {
          onError: () => {
            setForm({ kind: 'stop', entry: running });
          },
        },
      );
    } else {
      setForm({ kind: 'stop', entry: running });
    }
  }

  // The Chronicle page has the full timer bar. The widget keeps its place there, unseen, so
  // that the header's tabs don't move sideways.
  const hidden = useLocation().pathname === '/chronicle';
  if (timer.data === undefined) return null;
  return (
    <>
      <div className={s.slot} data-hidden={hidden || undefined} inert={hidden}>
        {running ? (
          <div {...unsaved(running.id)} className={s.running} data-testid="timer-running">
            <button
              type="button"
              className={s.what}
              title="Edit the running timer"
              onClick={() => {
                setForm({ kind: 'edit', entry: running });
              }}
            >
              <b className="mono">{elapsed(now - Date.parse(running.start))}</b>
              <span>{running.title || running.task ? entryLabel(running) : 'Running'}</span>
            </button>
            <button
              type="button"
              className={s.stop}
              aria-label="Stop timer"
              title="Stop timer"
              disabled={stop.isPending}
              onClick={onStop}
            >
              <Square size={14} fill="currentColor" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={s.idle}
            onClick={() => {
              setForm({ kind: 'start' });
            }}
          >
            <Play size={15} fill="currentColor" />
            <span>Start timer</span>
          </button>
        )}
      </div>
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

/** Starts a timer on a task in one click. Commit shows it on each open task row. */
export function StartTaskTimer({ task }: { task: { id: string; name: string } }) {
  const timer = useTimer();
  const [form, setForm] = useState<EntryDialogMode | null>(null);
  const start = useStartTaskTimer(task.id, () => {
    // The running timer may need attention first (it is over a day old).
    if (timer.data) setForm({ kind: 'stop', entry: timer.data });
  });
  const active = timer.data?.tasks.some((t) => t.id === task.id) ?? false;
  const label = active ? `Timer is running on ${task.name}` : `Start timer: ${task.name}`;
  return (
    <>
      <button
        type="button"
        className={s.play}
        data-active={active || undefined}
        aria-label={label}
        title={label}
        disabled={start.pending || active}
        onClick={start.run}
      >
        <Play size={15} fill="currentColor" />
      </button>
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

function useStartTaskTimer(taskId: string, onTooLong: () => void) {
  const start = useStartTimer();
  return {
    pending: start.isPending,
    run: () => {
      start.mutate(
        { taskId },
        {
          onError: (error) => {
            const { details } = error as { details?: { reason?: string } };
            if (details?.reason === 'TIMER_TOO_LONG') onTooLong();
          },
        },
      );
    },
  };
}
