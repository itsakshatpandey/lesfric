import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { dueIn } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { ScheduledTask } from '../api/commit-api';
import { clockOf } from '../domain/calendar';
import {
  useCalendar,
  useCompletedOn,
  useOpenTasks,
  useSchedule,
  useToday,
  useToggleCompletion,
  useUnschedule,
  useUpdateTask,
} from '../hooks/queries';
import { ScheduleDialog, type ScheduleTarget } from './ScheduleDialog';
import s from './day.module.css';

/**
 * The tasks picked for one day, which are the ones on that day's calendar, plus what is
 * due or repeats that day and hasn't been picked yet.
 */
export function DayTasks({ date }: { date: string }) {
  const today = useToday();
  const calendar = useCalendar(date, date);
  const open = useOpenTasks();
  const schedule = useSchedule();
  const unschedule = useUnschedule();
  const update = useUpdateTask();
  const toggle = useToggleCompletion();
  const [target, setTarget] = useState<ScheduleTarget | null>(null);

  // While another day's data is still on screen, show nothing of it.
  const picked = (calendar.data?.scheduled ?? []).filter((i) => i.date === date);
  const taken = new Set(picked.map((i) => i.task.id));
  const suggestions = new Map<string, { id: string; name: string; why: string }>();
  if (date >= today) {
    for (const t of open.data ?? []) {
      if (t.kind !== 'one_off' || !t.effectiveDeadline || taken.has(t.id)) continue;
      if (t.effectiveDeadline <= date) {
        suggestions.set(t.id, { id: t.id, name: t.name, why: dueIn(t.effectiveDeadline, date) });
      }
    }
    for (const r of calendar.data?.recurring ?? []) {
      if (r.date !== date || r.done || taken.has(r.task.id)) continue;
      suggestions.set(r.task.id, { id: r.task.id, name: r.task.name, why: 'repeats' });
    }
  }

  function tick(item: ScheduledTask) {
    if (item.task.kind === 'recurring') {
      toggle.mutate({ taskId: item.task.id, date, done: item.done });
    } else {
      update.mutate({ id: item.task.id, patch: { status: item.done ? 'started' : 'completed' } });
    }
  }

  return (
    <DayCard
      title="Tasks I want to do"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setTarget({ kind: 'new', date, start: null, end: null });
          }}
        >
          <Plus size={14} />
          Task
        </button>
      }
    >
      <ErrorNote
        error={
          calendar.error ??
          open.error ??
          schedule.error ??
          unschedule.error ??
          update.error ??
          toggle.error
        }
      />
      {calendar.data && picked.length === 0 && <p className={d.empty}>Nothing picked yet.</p>}
      {picked.length > 0 && (
        <ul className={d.list}>
          {picked.map((item) => (
            <li key={item.id} className={d.row} data-testid="day-task">
              <button
                type="button"
                className={s.check}
                data-on={item.done || undefined}
                disabled={
                  item.task.status === 'cancelled' ||
                  (item.task.kind === 'recurring' && date > today)
                }
                aria-label={`${item.done ? 'Not done' : 'Mark done'}: ${item.task.name}`}
                onClick={() => {
                  tick(item);
                }}
              >
                <Check size={14} strokeWidth={3} />
              </button>
              <button
                type="button"
                className={s.name}
                data-done={item.done || undefined}
                onClick={() => {
                  setTarget({ kind: 'edit', item });
                }}
              >
                {item.task.name}
                <small>
                  {[
                    item.start !== null && item.end !== null
                      ? `${clockOf(item.start)} – ${clockOf(item.end)}`
                      : null,
                    item.task.goalId ? item.task.goalName : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </button>
              <button
                type="button"
                className={s.remove}
                aria-label={`Take ${item.task.name} off this day`}
                title="Take off this day"
                onClick={() => {
                  unschedule.mutate(item.id);
                }}
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {suggestions.size > 0 && (
        <>
          <h4 className={s.label}>Due or repeating</h4>
          <ul className={d.list}>
            {[...suggestions.values()].map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={`${d.row ?? ''} ${s.pick ?? ''}`}
                  aria-label={`Pick ${t.name}`}
                  disabled={schedule.isPending}
                  onClick={() => {
                    schedule.mutate({ taskId: t.id, date });
                  }}
                >
                  <Plus size={16} />
                  <span className={d.body}>{t.name}</span>
                  <span className={d.when}>{t.why}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {target && (
        <ScheduleDialog
          target={target}
          onClose={() => {
            setTarget(null);
          }}
        />
      )}
    </DayCard>
  );
}

/** The tasks that were completed on one day. */
export function DayDone({ date }: { date: string }) {
  const done = useCompletedOn(date);
  return (
    <DayCard title="Completed">
      <ErrorNote error={done.error} />
      {done.data?.length === 0 ? (
        <p className={d.empty}>No tasks completed.</p>
      ) : (
        <ul className={d.list}>
          {done.data?.map((t) => (
            <li key={t.id} className={d.row}>
              <Check size={16} />
              <span className={d.body}>
                {t.name}
                {t.goalId && <small>{t.goalName}</small>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DayCard>
  );
}
