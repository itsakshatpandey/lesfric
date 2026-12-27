import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { addDays, dueIn } from '../../../../shared/lib/dates';
import { matches } from '../../../../shared/lib/search';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { SearchBox } from '../../../../shared/ui/SearchBox';
import type { ScheduledTask, Task } from '../api/commit-api';
import { clockOf } from '../domain/calendar';
import {
  useCalendar,
  useAllTasks,
  useCompletedOn,
  useSchedulableTasks,
  useSchedule,
  useToday,
  useToggleCompletion,
  useUnschedule,
  useUpdateTask,
} from '../hooks/queries';
import { ScheduleDialog, type ScheduleTarget } from './ScheduleDialog';
import { TaskInfo } from './TaskInfo';
import s from './day.module.css';

/**
 * The tasks picked for one day, which are the ones on that day's calendar, plus what is
 * due or repeats that day and hasn't been picked yet.
 */
export function DayTasks({ date }: { date: string }) {
  const today = useToday();
  const calendar = useCalendar(date, date);
  const before = useCalendar(addDays(date, -1), addDays(date, -1));
  const open = useSchedulableTasks();
  const every = useAllTasks();
  const schedule = useSchedule();
  const unschedule = useUnschedule();
  const update = useUpdateTask();
  const toggle = useToggleCompletion();
  const [target, setTarget] = useState<ScheduleTarget | null>(null);

  // While another day's data is still on screen, show nothing of it.
  const picked = (calendar.data?.scheduled ?? []).filter((i) => i.date === date);
  const taken = new Set(picked.map((i) => i.task.id));
  const byId = new Map((every.data ?? []).map((t) => [t.id, t]));
  const [query, setQuery] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const found = (open.data ?? []).filter(
    (t) => !taken.has(t.id) && matches(query, t.name, t.description, t.goalName),
  );
  const suggestions = new Map<string, { id: string; name: string; why: string }>();
  if (date >= today) {
    for (const t of open.data ?? []) {
      if (t.kind !== 'one_off' || !t.effectiveDeadline || taken.has(t.id)) continue;
      if (t.effectiveDeadline <= date) {
        suggestions.set(t.id, { id: t.id, name: t.name, why: dueIn(t.effectiveDeadline, date) });
      }
    }
    for (const i of before.data?.scheduled ?? []) {
      // What was picked for the day before and left undone.
      if (i.done || i.task.kind !== 'one_off' || i.task.status === 'cancelled') continue;
      if (i.date !== addDays(date, -1) || taken.has(i.task.id)) continue;
      suggestions.set(i.task.id, { id: i.task.id, name: i.task.name, why: 'from yesterday' });
    }
    for (const r of calendar.data?.recurring ?? []) {
      if (r.date !== date || r.done || taken.has(r.task.id)) continue;
      suggestions.set(r.task.id, { id: r.task.id, name: r.task.name, why: 'repeats' });
    }
  }

  /** One task that can be put on this day, with all there is to know about it. */
  function choice(id: string, name: string, why: string | null, task: Task | undefined) {
    return (
      <li key={id} className={`${d.row ?? ''} ${s.choice ?? ''}`} data-testid="task-choice">
        <div className={s.choiceHead}>
          <button
            type="button"
            className={s.add}
            aria-label={`Pick ${name}`}
            disabled={schedule.isPending}
            onClick={() => {
              schedule.mutate({ taskId: id, date });
            }}
          >
            <Plus size={15} />
          </button>
          <span className={d.body}>{name}</span>
          {why && <span className={d.when}>{why}</span>}
        </div>
        {task && <TaskInfo task={task} />}
      </li>
    );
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
          every.error ??
          schedule.error ??
          unschedule.error ??
          update.error ??
          toggle.error
        }
      />
      {calendar.data && picked.length === 0 && <p className={d.empty}>Nothing picked yet.</p>}
      {picked.length > 0 && (
        <ul className={d.list}>
          {picked.map((item) => {
            const task = byId.get(item.task.id);
            return (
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
                <div className={s.main}>
                  <button
                    type="button"
                    className={s.name}
                    data-done={item.done || undefined}
                    title="Change when"
                    onClick={() => {
                      setTarget({ kind: 'edit', item });
                    }}
                  >
                    {item.task.name}
                    <small>
                      {item.start !== null && item.end !== null
                        ? `${clockOf(item.start)} – ${clockOf(item.end)}`
                        : ''}
                    </small>
                  </button>
                  {task && <TaskInfo task={task} />}
                </div>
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
            );
          })}
        </ul>
      )}
      {suggestions.size > 0 && !query && !browsing && (
        <>
          <h4 className={s.label}>Left over, due or repeating</h4>
          <ul className={d.list}>
            {[...suggestions.values()].map((t) => choice(t.id, t.name, t.why, byId.get(t.id)))}
          </ul>
        </>
      )}
      {date >= today && (
        <>
          <div className={s.find}>
            <SearchBox label="Search all open tasks" value={query} onChange={setQuery} />
            <button
              type="button"
              className={d.add}
              aria-expanded={browsing || Boolean(query)}
              onClick={() => {
                setBrowsing(!browsing && !query);
                setQuery('');
              }}
            >
              {browsing || query ? 'Hide' : 'Show all'}
            </button>
          </div>
          {(browsing || query) &&
            (found.length === 0 ? (
              <p className={d.empty}>{query ? 'No open task matches.' : 'No open tasks left.'}</p>
            ) : (
              <ul className={`${d.list ?? ''} ${s.results ?? ''}`}>
                {found.map((t) => choice(t.id, t.name, null, t))}
              </ul>
            ))}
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
              <div className={s.main}>
                <span className={d.body}>{t.name}</span>
                <TaskInfo task={t} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </DayCard>
  );
}
