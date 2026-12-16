import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { Select, TextArea, TextField } from '../../../../shared/ui/Field';
import type { PatchTaskRequest, Task } from '../api/commit-api';
import { useAllGoals, useCreateTask, useToday, useUpdateTask } from '../hooks/queries';
import { WriteError } from './DeadlineConflict';
import s from './forms.module.css';

type Props = { onClose: () => void } & (
  { task: Task; goalId?: never } | { task?: never; goalId: string }
);

type RecurrenceType = 'daily' | 'weekly' | 'interval';
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TaskFormDialog({ task, goalId, onClose }: Props) {
  const create = useCreateTask();
  const update = useUpdateTask();
  const goals = useAllGoals();
  const today = useToday();
  const rec = task?.recurrence;
  const [name, setName] = useState(task?.name ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [recurring, setRecurring] = useState(task?.kind === 'recurring');
  const [deadline, setDeadline] = useState(task?.deadline ?? '');
  const [type, setType] = useState<RecurrenceType>(rec?.type ?? 'daily');
  const [days, setDays] = useState<number[]>(rec?.type === 'weekly' ? rec.daysOfWeek : [1, 3, 5]);
  const [every, setEvery] = useState(String(rec?.type === 'interval' ? rec.everyNDays : 2));
  const [startsOn, setStartsOn] = useState(task?.startsOn ?? today);
  const [target, setTarget] = useState(task?.goalId ?? goalId);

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
        ...(recurring ? { recurrence: recurrence(), startsOn } : { deadline: deadline || null }),
        ...(target !== task.goalId && { goalId: target }),
      };
      update.mutate({ id: task.id, patch, clamp }, { onSuccess: onClose });
    } else {
      create.mutate(
        {
          goalId,
          input: recurring
            ? { ...common, kind: 'recurring', recurrence: recurrence(), startsOn }
            : { ...common, kind: 'one_off', deadline: deadline || null },
        },
        { onSuccess: onClose },
      );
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
        {!task && (
          <Select
            label="Type"
            value={recurring ? 'recurring' : 'one_off'}
            onChange={(e) => {
              setRecurring(e.target.value === 'recurring');
            }}
          >
            <option value="one_off">Once</option>
            <option value="recurring">Repeats</option>
          </Select>
        )}
        {recurring ? (
          <>
            <div className={s.row}>
              <Select
                label="Repeats"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as RecurrenceType);
                }}
              >
                <option value="daily">Every day</option>
                <option value="weekly">On certain weekdays</option>
                <option value="interval">Every few days</option>
              </Select>
              <TextField
                label="Starting"
                type="date"
                required
                value={startsOn}
                onChange={(e) => {
                  setStartsOn(e.target.value);
                }}
              />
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
          <TextField
            label="Deadline (optional)"
            type="date"
            value={deadline}
            onChange={(e) => {
              setDeadline(e.target.value);
            }}
          />
        )}
        {task && goals.data && (
          <Select
            label="Goal"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
            }}
          >
            {goals.data.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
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
