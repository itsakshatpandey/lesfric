import { Check, GitFork, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { addDays, dueIn, shortDate } from '../../../../shared/lib/dates';
import { useHotkey } from '../../../../shared/lib/use-hotkey';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu, type MenuItem } from '../../../../shared/ui/Menu';
import type { Task } from '../api/commit-api';
import { plural } from '../domain/summary';
import { describeRecurrence, statusMoves } from '../domain/task-status';
import {
  useCompletions,
  useConvertTaskToGoal,
  useDeleteTask,
  useTasks,
  useToday,
  useToggleCompletion,
  useUpdateTask,
} from '../hooks/queries';
import { TaskFormDialog } from './TaskFormDialog';
import s from './tasks.module.css';

type Open = { kind: 'create' } | { kind: 'edit'; task: Task } | { kind: 'delete'; task: Task };

const HISTORY_DAYS = 28;

function History({ task }: { task: Task }) {
  const today = useToday();
  const history = useCompletions(task.id, HISTORY_DAYS);
  if (!history.data) return <span />;
  const done = new Set(history.data.completions.map((c) => c.date));
  const missed = new Set(history.data.missedDates);
  const scheduled = new Set(history.data.scheduledDates);
  return (
    <span className={s.strip} aria-label={`Last ${String(HISTORY_DAYS)} days`}>
      {Array.from({ length: HISTORY_DAYS }, (_, i) => {
        const date = addDays(today, i + 1 - HISTORY_DAYS);
        const day = done.has(date)
          ? 'done'
          : missed.has(date)
            ? 'missed'
            : scheduled.has(date)
              ? 'scheduled'
              : 'off';
        return <i key={date} data-day={day} title={`${date}${day === 'off' ? '' : ` · ${day}`}`} />;
      })}
    </span>
  );
}

function Row({ task, open }: { task: Task; open: (o: Open) => void }) {
  const today = useToday();
  const update = useUpdateTask();
  const toggle = useToggleCompletion();
  const convert = useConvertTaskToGoal();
  const recurring = task.kind === 'recurring';
  const on = recurring ? task.isDoneToday === true : task.status === 'completed';
  const error = update.error ?? toggle.error ?? convert.error;

  function check() {
    if (recurring) toggle.mutate({ taskId: task.id, date: today, done: on });
    else update.mutate({ id: task.id, patch: { status: on ? 'started' : 'completed' } });
  }

  const items: MenuItem[] = [
    ...statusMoves(task.kind, task.status).map((move) => ({
      label: move.label,
      onSelect: () => {
        update.mutate({ id: task.id, patch: { status: move.to } });
      },
    })),
    {
      label: 'Edit or move',
      icon: <Pencil size={14} />,
      onSelect: () => {
        open({ kind: 'edit', task });
      },
    },
    {
      label: 'Turn into a sub-goal',
      icon: <GitFork size={14} />,
      onSelect: () => {
        convert.mutate(task.id);
      },
    },
    {
      label: 'Delete',
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => {
        open({ kind: 'delete', task });
      },
    },
  ];

  const due = task.effectiveDeadline;
  const action = recurring ? (on ? 'Undo today' : 'Mark done today') : on ? 'Reopen' : 'Mark done';
  return (
    <li
      className={s.row}
      data-testid="task-row"
      data-finished={task.status === 'completed' || task.status === 'cancelled' || undefined}
    >
      <button
        type="button"
        className={s.check}
        data-on={on || undefined}
        data-recurring={recurring || undefined}
        disabled={task.status === 'cancelled' || update.isPending || toggle.isPending}
        aria-label={`${action}: ${task.name}`}
        title={action}
        onClick={check}
      >
        <Check size={14} strokeWidth={2.5} />
      </button>
      <div className={s.body}>
        <div className={s.name}>{task.name}</div>
        <div className={s.sub}>
          <span>{task.status.replace('_', ' ')}</span>
          {task.recurrence && (
            <>
              <span>{describeRecurrence(task.recurrence)}</span>
              <span>done {plural(task.completionCount, 'time')}</span>
            </>
          )}
          {due && (
            <span data-late={task.isOverdue || undefined}>
              {shortDate(due, today)}
              {task.status !== 'completed' && ` · ${dueIn(due, today)}`}
              {task.deadlineInheritedFrom && ` · from ${task.deadlineInheritedFrom.name}`}
            </span>
          )}
        </div>
        {error && <ErrorNote error={error} />}
      </div>
      {recurring ? <History task={task} /> : <span />}
      <Menu label={`Actions for ${task.name}`} items={items} />
    </li>
  );
}

const filters = ['open', 'done', 'all'] as const;
type Filter = (typeof filters)[number];

export function TaskList({ goalId }: { goalId: string }) {
  const tasks = useTasks(goalId);
  const remove = useDeleteTask();
  const [filter, setFilter] = useState<Filter>('open');
  const [open, setOpen] = useState<Open | null>(null);
  const add = useCallback(() => {
    setOpen({ kind: 'create' });
  }, []);
  useHotkey('n', add);
  const close = () => {
    remove.reset();
    setOpen(null);
  };

  const all = tasks.data ?? [];
  const shown = all.filter((t) => {
    if (filter === 'all') return true;
    const finished = t.status === 'completed' || t.status === 'cancelled';
    return filter === 'done' ? finished : !finished;
  });

  return (
    <section>
      <div className={s.head}>
        <h2 className={s.title}>Tasks</h2>
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            className={s.tab}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
            }}
          >
            {f}
          </button>
        ))}
        <Button className={s.add} onClick={add}>
          <Plus size={15} />
          Task
        </Button>
      </div>
      <ErrorNote error={tasks.error} />
      {tasks.data && shown.length === 0 ? (
        <p className={s.empty}>
          {all.length === 0
            ? 'No tasks on this goal yet. Add the next concrete thing to do.'
            : filter === 'open'
              ? 'Nothing left open here.'
              : 'Nothing finished here yet.'}
        </p>
      ) : (
        <ul className={s.list}>
          {shown.map((task) => (
            <Row key={task.id} task={task} open={setOpen} />
          ))}
        </ul>
      )}
      {open?.kind === 'create' && <TaskFormDialog goalId={goalId} onClose={close} />}
      {open?.kind === 'edit' && <TaskFormDialog task={open.task} onClose={close} />}
      {open?.kind === 'delete' && (
        <Dialog title={`Delete “${open.task.name}”`} onClose={close}>
          <p>
            {open.task.completionCount > 0
              ? `This also deletes its ${plural(open.task.completionCount, 'completion')}. `
              : ''}
            This can't be undone.
          </p>
          <ErrorNote error={remove.error} />
          <DialogActions>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(open.task.id, { onSuccess: close });
              }}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </section>
  );
}
