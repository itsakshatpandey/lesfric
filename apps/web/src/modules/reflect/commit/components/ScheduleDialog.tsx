import { CalendarX, Check } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../../shared/ui/Field';
import type { ScheduledTask } from '../api/commit-api';
import { clockOf, minutesOf } from '../domain/calendar';
import {
  useCategories,
  useCreateTask,
  useSchedulableTasks,
  useReschedule,
  useSchedule,
  useToday,
  useToggleCompletion,
  useUnschedule,
  useUpdateTask,
} from '../hooks/queries';
import f from './forms.module.css';
import { GoalSelect } from './GoalSelect';
import s from './schedule-dialog.module.css';

export type ScheduleTarget =
  | { kind: 'new'; date: string; start: number | null; end: number | null; taskId?: string }
  | { kind: 'edit'; item: ScheduledTask };

const NEW = 'new';

/** Puts a task on a day (an existing one or a new one), or edits where it already is. */
export function ScheduleDialog({
  target,
  onClose,
}: {
  target: ScheduleTarget;
  onClose: () => void;
}) {
  const item = target.kind === 'edit' ? target.item : null;
  const from = target.kind === 'edit' ? target.item : target;
  const today = useToday();
  const tasks = useSchedulableTasks();
  const categories = useCategories();
  const schedule = useSchedule();
  const move = useReschedule();
  const remove = useUnschedule();
  const createTask = useCreateTask();
  const update = useUpdateTask();
  const toggle = useToggleCompletion();

  const [taskId, setTaskId] = useState(target.kind === 'new' ? (target.taskId ?? NEW) : '');
  const [name, setName] = useState('');
  const [goalId, setGoalId] = useState('');
  // Only a task without a goal has a category of its own. Under a goal it comes from the goal.
  const [categoryId, setCategoryId] = useState(item?.task.categoryId ?? '');
  const [date, setDate] = useState(from.date);
  const [allDay, setAllDay] = useState(from.start === null);
  const [start, setStart] = useState(clockOf(from.start ?? 540));
  const [end, setEnd] = useState(clockOf(from.end ?? 600));
  const [problem, setProblem] = useState<string | null>(null);
  // A task created for this block is kept if scheduling it fails, so a retry doesn't make two.
  const [created, setCreated] = useState<string | null>(null);

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    setProblem(null);
    const times = allDay
      ? { start: null, end: null }
      : { start: minutesOf(start), end: minutesOf(end) };
    if (!allDay && (times.start === null || times.end === null)) {
      setProblem('Write times like 9:30 or 18:05');
      return;
    }
    if (times.start !== null && times.end !== null && times.end <= times.start) {
      setProblem('The end has to be after the start');
      return;
    }
    try {
      if (item) {
        if (!item.task.goalId && (categoryId || null) !== item.task.categoryId) {
          await update.mutateAsync({ id: item.task.id, patch: { categoryId: categoryId || null } });
        }
        await move.mutateAsync({ id: item.id, patch: { date, ...times } });
      } else {
        let id = created ?? taskId;
        if (id === NEW) {
          const task = await createTask.mutateAsync({
            goalId: goalId || null,
            input: {
              kind: 'one_off',
              name: name.trim(),
              ...(!goalId && categoryId && { categoryId }),
            },
          });
          setCreated(task.id);
          id = task.id;
        }
        await schedule.mutateAsync({ taskId: id, date, ...times });
      }
      onClose();
    } catch {
      // Shown by the ErrorNote below.
    }
  }

  function toggleDone() {
    if (!item) return;
    const done = { onSuccess: onClose };
    if (item.task.kind === 'recurring') {
      toggle.mutate({ taskId: item.task.id, date: item.date, done: item.done }, done);
    } else {
      update.mutate(
        { id: item.task.id, patch: { status: item.done ? 'started' : 'completed' } },
        done,
      );
    }
  }

  const categoryOptions = [
    { value: '', label: 'No category' },
    ...(categories.data ?? [])
      .filter((c) => !c.archived || c.id === categoryId)
      .map((c) => ({ value: c.id, label: c.name })),
  ];
  const error =
    schedule.error ??
    move.error ??
    remove.error ??
    createTask.error ??
    update.error ??
    toggle.error;
  const pending = schedule.isPending || move.isPending || createTask.isPending || remove.isPending;
  const canTick =
    item &&
    item.task.status !== 'cancelled' &&
    (item.task.kind === 'one_off' || item.date <= today);

  return (
    <Dialog title={item ? item.task.name : 'Put a task on the calendar'} onClose={onClose}>
      <form className={f.form} onSubmit={(e) => void submit(e)}>
        {item && <p className={s.goal}>{item.task.goalId ? item.task.goalName : 'No goal'}</p>}
        {item && !item.task.goalId && categories.data && (
          <Select
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            options={categoryOptions}
          />
        )}
        {!item && !created && (
          <Select
            label="Task"
            searchable
            value={taskId}
            onChange={setTaskId}
            options={[
              { value: NEW, label: 'A new task…' },
              ...(tasks.data ?? []).map((t) => ({
                value: t.id,
                label: t.goalId ? `${t.name} · ${t.goalName}` : t.name,
              })),
            ]}
          />
        )}
        {!item && !created && taskId === NEW && (
          <>
            <TextField
              label="Name"
              required
              autoFocus
              maxLength={200}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
            <GoalSelect value={goalId} onChange={setGoalId} />
            {!goalId && categories.data && (
              <Select
                label="Category"
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
              />
            )}
          </>
        )}
        <DateField label="Day" required value={date} onChange={setDate} />
        <label className={s.check}>
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => {
              setAllDay(e.target.checked);
            }}
          />
          No particular time
        </label>
        {!allDay && (
          <div className={s.times}>
            <TextField
              label="From"
              required
              inputMode="numeric"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
              }}
            />
            <TextField
              label="To"
              required
              inputMode="numeric"
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
              }}
            />
          </div>
        )}
        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        <ErrorNote error={error} />
        {item && (
          <div className={s.extra}>
            {canTick && (
              <Button onClick={toggleDone}>
                <Check size={16} />
                {item.done ? 'Not done after all' : 'Mark done'}
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                remove.mutate(item.id, { onSuccess: onClose });
              }}
            >
              <CalendarX size={16} />
              Take off the calendar
            </Button>
          </div>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
