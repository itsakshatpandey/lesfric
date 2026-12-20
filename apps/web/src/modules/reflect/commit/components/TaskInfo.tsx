import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { dueIn, shortDate } from '../../../../shared/lib/dates';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu } from '../../../../shared/ui/Menu';
import type { Task } from '../api/commit-api';
import { plural } from '../domain/summary';
import { describeRecurrence, statusMoves } from '../domain/task-status';
import { useCommitDeps } from '../hooks/commit-context';
import { useToday, useUpdateTask } from '../hooks/queries';
import { TaskFormDialog } from './TaskFormDialog';
import s from './task-info.module.css';

/** About this many characters fit in the two lines a description gets before "More". */
const LONG = 110;

/** Everything about a task apart from its name, with what can be done to it. */
export function TaskInfo({ task }: { task: Task }) {
  const today = useToday();
  const { taskAction } = useCommitDeps();
  const update = useUpdateTask();
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState(false);
  const due = task.effectiveDeadline;
  const finished = task.status === 'completed' || task.status === 'cancelled';
  const text = task.description;
  const long = text !== null && (text.length > LONG || text.split('\n').length > 2);

  return (
    <div className={s.info}>
      {text && (
        <p className={s.description} data-testid="task-description" data-more={more || undefined}>
          {text}
        </p>
      )}
      {long && (
        <button
          type="button"
          className={s.more}
          aria-expanded={more}
          onClick={() => {
            setMore(!more);
          }}
        >
          {more ? 'Less' : 'More'}
        </button>
      )}
      <div className={s.foot}>
        <span className={s.status}>{task.status.replace('_', ' ')}</span>
        {task.goalId && <span>{task.goalName}</span>}
        {task.recurrence && (
          <>
            <span>{describeRecurrence(task.recurrence)}</span>
            <span>done {plural(task.completionCount, 'time')}</span>
          </>
        )}
        {due && (
          <span data-late={task.isOverdue || undefined}>
            {shortDate(due, today)}
            {!finished && ` · ${dueIn(due, today)}`}
            {task.deadlineInheritedFrom && ` · from ${task.deadlineInheritedFrom.name}`}
          </span>
        )}
        <span className={s.actions}>
          {!finished && taskAction?.(task)}
          <Menu
            label={`Actions for ${task.name}`}
            items={[
              ...statusMoves(task.kind, task.status).map((move) => ({
                label: move.label,
                onSelect: () => {
                  update.mutate({ id: task.id, patch: { status: move.to } });
                },
              })),
              {
                label: 'Edit task',
                icon: <Pencil size={14} />,
                onSelect: () => {
                  setEditing(true);
                },
              },
            ]}
          />
        </span>
      </div>
      <ErrorNote error={update.error} />
      {editing && (
        <TaskFormDialog
          task={task}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
