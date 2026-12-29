import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { Select, TextArea, TextField } from '../../../../shared/ui/Field';
import type { PatchTaskRequest, Task } from '../api/commit-api';
import {
  useAllGoals,
  useCategories,
  useCreateTask,
  useTaskSaver,
  useToday,
  useUpdateTask,
  type NewTask,
} from '../hooks/queries';
import { GoalSelect } from './GoalSelect';
import { WriteError } from './DeadlineConflict';
import s from './forms.module.css';

type Props = { onClose: () => void } & (
  | { task: Task; goalId?: never; startRepeating?: boolean }
  | { task?: never; goalId: string | null; startRepeating?: never }
);

type RecurrenceType = 'daily' | 'weekly' | 'interval';
/** A finished task has to be reopened first, and a repeating one can't lose its history. */
export const canChangeKind = (task: Task) =>
  task.kind === 'recurring' ? task.completionCount === 0 : task.status !== 'completed';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TaskFormDialog({ task, goalId, startRepeating, onClose }: Props) {
  const create = useCreateTask();
  const update = useUpdateTask();
  const saver = useTaskSaver();
  const goals = useAllGoals();
  const today = useToday();
  const rec = task?.recurrence;
  const [name, setName] = useState(task?.name ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [recurring, setRecurring] = useState(startRepeating ?? task?.kind === 'recurring');
  const [deadline, setDeadline] = useState(task?.deadline ?? '');
  const [type, setType] = useState<RecurrenceType>(rec?.type ?? 'daily');
  const [days, setDays] = useState<number[]>(rec?.type === 'weekly' ? rec.daysOfWeek : [1, 3, 5]);
  const [every, setEvery] = useState(String(rec?.type === 'interval' ? rec.everyNDays : 2));
  const [startsOn, setStartsOn] = useState(task?.startsOn ?? today);
  const [target, setTarget] = useState(task ? task.goalId : goalId);
  const categories = useCategories();
  const [categoryId, setCategoryId] = useState(task?.categoryId ?? '');

  function recurrence() {
    if (type === 'weekly') return { type, daysOfWeek: days };
    if (type === 'interval') return { type, everyNDays: Number(every) };
    return { type };
  }

  function save(clamp = false) {
    const common = { name: name.trim(), description: description.trim() || null };
    if (task) {
      const patch: PatchTaskRequest = {
        ...common,
        ...(recurring !== (task.kind === 'recurring') && {
          kind: recurring ? 'recurring' : 'one_off',
        }),
        ...(recurring ? { recurrence: recurrence(), startsOn } : { deadline: deadline || null }),
        ...(target !== task.goalId && { goalId: target }),
        ...(target === null &&
          (categoryId || null) !== task.categoryId && { categoryId: categoryId || null }),
      };
      // Another deadline or goal can be refused, with a choice to make, so the form waits then.
      const risky =
        clamp || 'kind' in patch || 'goalId' in patch || (deadline || null) !== task.deadline;
      if (risky) update.mutate({ id: task.id, patch, clamp }, { onSuccess: onClose });
      else {
        saver.edit(task.id, patch);
        onClose();
      }
    } else {
      // Only a task without a goal has a category of its own.
      const own = target === null && categoryId ? { categoryId } : {};
      const made: NewTask = {
        goalId: target,
        input: recurring
          ? { ...common, ...own, kind: 'recurring', recurrence: recurrence(), startsOn }
          : { ...common, ...own, kind: 'one_off', deadline: deadline || null },
      };
      if (!recurring && deadline && target) create.mutate(made, { onSuccess: onClose });
      else {
        saver.add(made);
        onClose();
      }
    }
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    save();
  }

  return (
    <Dialog title={task ? 'Edit task' : 'New task'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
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
        <TextArea
          label="Description (optional)"
          maxLength={5000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
        {(!task || canChangeKind(task)) && (
          <Select
            label="Type"
            value={recurring ? 'recurring' : 'one_off'}
            onChange={(v) => {
              setRecurring(v === 'recurring');
            }}
            options={[
              { value: 'one_off', label: 'Once' },
              { value: 'recurring', label: 'Repeats' },
            ]}
          />
        )}
        {recurring ? (
          <>
            <div className={s.row}>
              <Select<RecurrenceType>
                label="Repeats"
                value={type}
                onChange={setType}
                options={[
                  { value: 'daily', label: 'Every day' },
                  { value: 'weekly', label: 'On certain weekdays' },
                  { value: 'interval', label: 'Every few days' },
                ]}
              />
              <DateField label="Starting" required value={startsOn} onChange={setStartsOn} />
            </div>
            {type === 'weekly' && (
              <div className={s.weekdays} role="group" aria-label="Weekdays">
                {weekdays.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={days.includes(i + 1)}
                    onClick={() => {
                      setDays((prev) =>
                        prev.includes(i + 1) ? prev.filter((d) => d !== i + 1) : [...prev, i + 1],
                      );
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {type === 'interval' && (
              <TextField
                label="Every how many days"
                type="number"
                required
                min={2}
                max={365}
                value={every}
                onChange={(e) => {
                  setEvery(e.target.value);
                }}
              />
            )}
          </>
        ) : (
          <DateField label="Deadline (optional)" value={deadline} onChange={setDeadline} />
        )}
        {(task || goalId === null) && goals.data && (
          <GoalSelect
            value={target ?? ''}
            onChange={(id) => {
              setTarget(id || null);
            }}
          />
        )}
        {target === null && categories.data && (
          <Select
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            options={[
              { value: '', label: 'No category' },
              ...categories.data
                .filter((c) => !c.archived || c.id === categoryId)
                .map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        )}
        <WriteError
          error={task ? update.error : create.error}
          selfId={task?.id}
          settingDate={!task || (deadline || null) !== task.deadline}
          onClamp={
            task
              ? () => {
                  save(true);
                }
              : undefined
          }
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending || update.isPending}>
            {task ? 'Save' : 'Add task'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
