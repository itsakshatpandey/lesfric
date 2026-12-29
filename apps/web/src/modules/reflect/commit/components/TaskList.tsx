import { Check, ChevronDown, GitFork, Pencil, Plus, Trash2, Repeat } from 'lucide-react';
import { useCallback, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { addDays, dueIn, shortDate } from '../../../../shared/lib/dates';
import { matches } from '../../../../shared/lib/search';
import { useHotkey } from '../../../../shared/lib/use-hotkey';
import { Burst } from '../../../../shared/ui/Burst';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu, type MenuItem } from '../../../../shared/ui/Menu';
import { Pills } from '../../../../shared/ui/Pills';
import { SearchBox } from '../../../../shared/ui/SearchBox';
import type { GoalTree, Task } from '../api/commit-api';
import type { TimeNote } from '../api/time-stats';
import { hours, plural } from '../domain/summary';
import { describeRecurrence, statusMoves } from '../domain/task-status';
import {
  useAllTasks,
  useCompletions,
  useConvertTaskToGoal,
  useDeleteTask,
  useSubtreeTasks,
  useTasks,
  useTaskTotals,
  useTimeNotes,
  useToday,
  useToggleCompletion,
  useTree,
  useUpdateTask,
} from '../hooks/queries';
import { useCommitDeps } from '../hooks/commit-context';
import { canChangeKind, TaskFormDialog } from './TaskFormDialog';
import { NoteList } from './TimeNotes';
import s from './tasks.module.css';

type Open =
  | { kind: 'create' }
  | { kind: 'edit'; task: Task; repeat?: boolean }
  | { kind: 'delete'; task: Task };
type OpenTask = Exclude<Open, { kind: 'create' }>;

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

function Row({
  task,
  index,
  open,
  onFinish,
  notes = [],
}: {
  task: Task;
  index: number;
  open: (o: OpenTask) => void;
  onFinish: (id: string) => void;
  /** What was written on time spent on this task. */
  notes?: TimeNote[];
}) {
  const today = useToday();
  const { taskAction } = useCommitDeps();
  const update = useUpdateTask();
  const toggle = useToggleCompletion();
  const convert = useConvertTaskToGoal();
  const recurring = task.kind === 'recurring';
  const spent = useTaskTotals().data?.get(task.id);
  // Ticking a repeating task marks today, until the whole task is completed.
  const daily = recurring && task.status !== 'completed';
  const on = daily ? task.isDoneToday === true : task.status === 'completed';
  const error = update.error ?? toggle.error ?? convert.error;
  // Bumped on every tick, so the sparks play again each time.
  const [bursts, setBursts] = useState(0);
  const [showNotes, setShowNotes] = useState(false);

  function check() {
    if (!on) {
      setBursts((n) => n + 1);
      if (!daily) onFinish(task.id);
    }
    if (daily) toggle.mutate({ taskId: task.id, date: today, done: on });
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
    ...(!recurring && canChangeKind(task)
      ? [
          {
            label: 'Make recurring',
            icon: <Repeat size={14} />,
            onSelect: () => {
              open({ kind: 'edit', task, repeat: true });
            },
          },
        ]
      : []),
    {
      label: task.goalId ? 'Turn into a sub-goal' : 'Turn into a goal',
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
  const action = daily ? (on ? 'Undo today' : 'Mark done today') : on ? 'Reopen' : 'Mark done';
  return (
    <li
      className={`${s.row} rise`}
      style={{ '--i': index } as CSSProperties}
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
        <Check size={16} strokeWidth={3} />
        {bursts > 0 && <Burst key={bursts} />}
      </button>
      <div className={s.body}>
        <div className={s.name}>{task.name}</div>
        <div className={s.sub}>
          <span>{task.status.replace('_', ' ')}</span>
          {!!spent && <span data-testid="task-time">{hours(spent)} spent</span>}
          {notes.length > 0 && (
            <button
              type="button"
              className={s.noteToggle}
              aria-expanded={showNotes}
              onClick={() => {
                setShowNotes(!showNotes);
              }}
            >
              {plural(notes.length, 'note')}
            </button>
          )}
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
        {showNotes && (
          <div className={s.rowNotes}>
            <NoteList notes={notes} />
          </div>
        )}
        {error && <ErrorNote error={error} />}
      </div>
      {recurring ? <History task={task} /> : <span />}
      <span className={s.rowActions}>
        {task.status !== 'completed' && task.status !== 'cancelled' && taskAction?.(task)}
        <Menu label={`Actions for ${task.name}`} items={items} />
      </span>
    </li>
  );
}

const filters = ['open', 'done', 'all'] as const;
type Filter = (typeof filters)[number];

function isShown(task: Task, filter: Filter, kept: ReadonlySet<string>) {
  if (filter === 'all' || kept.has(task.id)) return true;
  const finished = task.status === 'completed' || task.status === 'cancelled';
  return filter === 'done' ? finished : !finished;
}

function DeleteTaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const remove = useDeleteTask();
  return (
    <Dialog title={`Delete “${task.name}”`} onClose={onClose}>
      <p>
        {task.completionCount > 0
          ? `This also deletes its ${plural(task.completionCount, 'completion')}. `
          : ''}
        This can't be undone.
      </p>
      <ErrorNote error={remove.error} />
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate(task.id, { onSuccess: onClose });
          }}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Every task of every goal in one list, grouped by goal, with the same controls. */
export function AllTasks() {
  const tasks = useAllTasks();
  const [filter, setFilter] = useState<Filter>('open');
  const [open, setOpen] = useState<Open | null>(null);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const finish = useCallback((id: string) => {
    setKept((prev) => new Set(prev).add(id));
  }, []);
  const close = () => {
    setOpen(null);
  };

  const [query, setQuery] = useState('');
  // The goals whose tasks are folded away, by group key.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const all = tasks.data ?? [];
  const groups = new Map<string, { goalId: string | null; name: string; tasks: Task[] }>();
  for (const task of all) {
    if (!isShown(task, filter, kept)) continue;
    if (!matches(query, task.name, task.description, task.goalName)) continue;
    const key = task.goalId ?? '';
    const group = groups.get(key) ?? {
      goalId: task.goalId,
      name: task.goalId ? task.goalName : 'No goal',
      tasks: [],
    };
    group.tasks.push(task);
    groups.set(key, group);
  }
  const sorted = [...groups.values()].sort((a, b) =>
    !a.goalId ? 1 : !b.goalId ? -1 : a.name.localeCompare(b.name),
  );

  const keys = sorted.map((g) => g.goalId ?? '');
  const allFolded = keys.length > 0 && keys.every((k) => folded.has(k));
  const fold = (key: string) => {
    setFolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  return (
    <section className={s.all} aria-label="All tasks">
      <div className={s.head}>
        <h2 className={s.allTitle}>All tasks</h2>
        <Pills
          label="Show tasks"
          small
          options={filters}
          value={filter}
          onChange={(f) => {
            setKept(new Set());
            setFilter(f);
          }}
        />
        <Button
          variant="primary"
          className={s.add}
          onClick={() => {
            setOpen({ kind: 'create' });
          }}
        >
          <Plus size={17} />
          Task
        </Button>
      </div>
      <div className={s.tools}>
        <SearchBox label="Search tasks" value={query} onChange={setQuery} />
        {!query && keys.length > 1 && (
          <Button
            variant="ghost"
            onClick={() => {
              setFolded(allFolded ? new Set() : new Set(keys));
            }}
          >
            {allFolded ? 'Expand all' : 'Collapse all'}
          </Button>
        )}
      </div>
      <ErrorNote error={tasks.error} />
      {tasks.data && sorted.length === 0 && (
        <p className={s.empty}>
          {all.length === 0
            ? 'No tasks yet.'
            : query
              ? 'No task matches.'
              : filter === 'open'
                ? 'Nothing left open.'
                : 'Nothing finished yet.'}
        </p>
      )}
      <div className={s.groups}>
        {sorted.map((group) => {
          const key = group.goalId ?? '';
          // A search shows what it finds, folded or not.
          const expanded = Boolean(query) || !folded.has(key);
          return (
            <div key={group.goalId ?? 'none'} data-testid="task-group">
              <h3 className={s.group}>
                <button
                  type="button"
                  className={s.fold}
                  aria-label={`${expanded ? 'Hide' : 'Show'} tasks of ${group.name}`}
                  aria-expanded={expanded}
                  disabled={Boolean(query)}
                  onClick={() => {
                    fold(key);
                  }}
                >
                  <ChevronDown size={16} />
                </button>
                <Link to={group.goalId ? `/goals/${group.goalId}` : '/commit/tasks'}>
                  {group.name}
                </Link>
                <span>{group.tasks.length}</span>
              </h3>
              {expanded && (
                <ul className={s.list}>
                  {group.tasks.map((task, i) => (
                    <Row key={task.id} task={task} index={i} open={setOpen} onFinish={finish} />
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {open?.kind === 'create' && <TaskFormDialog goalId={null} onClose={close} />}
      {open?.kind === 'edit' && (
        <TaskFormDialog task={open.task} startRepeating={open.repeat} onClose={close} />
      )}
      {open?.kind === 'delete' && <DeleteTaskDialog task={open.task} onClose={close} />}
    </section>
  );
}

/** Every goal under this one, in tree order, named by the way down to it. */
function goalsBelow(
  tree: GoalTree | undefined,
  path: string[] = [],
): { id: string; name: string }[] {
  return (tree?.children ?? []).flatMap((child) => {
    const names = [...path, child.name];
    return [{ id: child.id, name: names.join(' › ') }, ...goalsBelow(child, names)];
  });
}

/** The tasks of the goals under this one, grouped by goal. */
function SubGoalTasks({
  goalId,
  filter,
  query,
  kept,
  open,
  onFinish,
  notesOf,
}: {
  goalId: string;
  filter: Filter;
  query: string;
  kept: ReadonlySet<string>;
  open: (o: OpenTask) => void;
  onFinish: (id: string) => void;
  notesOf: (taskId: string) => TimeNote[];
}) {
  const tree = useTree(goalId);
  const tasks = useSubtreeTasks(goalId);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const groups = goalsBelow(tree.data).flatMap((goal) => {
    const mine = (tasks.data ?? []).filter(
      (t) =>
        t.goalId === goal.id && isShown(t, filter, kept) && matches(query, t.name, t.description),
    );
    return mine.length > 0 ? [{ ...goal, tasks: mine }] : [];
  });
  if (!tasks.error && groups.length === 0) return null;
  return (
    <div className={s.sub2}>
      <ErrorNote error={tasks.error} />
      {groups.map((group) => {
        const expanded = Boolean(query) || !folded.has(group.id);
        return (
          <div key={group.id} data-testid="task-group">
            <h3 className={s.group}>
              <button
                type="button"
                className={s.fold}
                aria-label={`${expanded ? 'Hide' : 'Show'} tasks of ${group.name}`}
                aria-expanded={expanded}
                disabled={Boolean(query)}
                onClick={() => {
                  setFolded((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(group.id)) next.add(group.id);
                    return next;
                  });
                }}
              >
                <ChevronDown size={16} />
              </button>
              <Link to={`/goals/${group.id}`}>{group.name}</Link>
              <span>{group.tasks.length}</span>
            </h3>
            {expanded && (
              <ul className={s.list}>
                {group.tasks.map((task, i) => (
                  <Row
                    key={task.id}
                    task={task}
                    index={i}
                    open={open}
                    onFinish={onFinish}
                    notes={notesOf(task.id)}
                  />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function TaskList({ goalId }: { goalId: string | null }) {
  const tasks = useTasks(goalId);
  const timeNotes = useTimeNotes(goalId ?? '', goalId !== null);
  const below = useSubtreeTasks(goalId ?? '', goalId !== null);
  const notesOf = (taskId: string) =>
    (timeNotes.data ?? []).filter((n) => n.tasks.some((t) => t.id === taskId));
  const [filter, setFilter] = useState<Filter>('open');
  const [open, setOpen] = useState<Open | null>(null);
  // Tasks ticked off while showing open ones stay in view until the filter changes.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const finish = useCallback((id: string) => {
    setKept((prev) => new Set(prev).add(id));
  }, []);
  const add = useCallback(() => {
    setOpen({ kind: 'create' });
  }, []);
  useHotkey('n', add);
  const close = () => {
    setOpen(null);
  };

  const [query, setQuery] = useState('');
  const all = tasks.data ?? [];
  const shown = all.filter(
    (t) => isShown(t, filter, kept) && matches(query, t.name, t.description),
  );

  return (
    <section>
      <div className={s.head}>
        <h2 className={s.title}>Tasks</h2>
        <Pills
          label="Show tasks"
          small
          options={filters}
          value={filter}
          onChange={(f) => {
            setKept(new Set());
            setFilter(f);
          }}
        />
        <Button variant="primary" className={s.add} onClick={add}>
          <Plus size={17} />
          Task
        </Button>
      </div>
      {(all.length > 0 || (below.data?.length ?? 0) > 0) && (
        <div className={s.tools}>
          <SearchBox label="Search tasks" value={query} onChange={setQuery} />
        </div>
      )}
      <ErrorNote error={tasks.error} />
      {tasks.data && shown.length === 0 ? (
        <p className={s.empty}>
          {all.length === 0
            ? goalId
              ? 'No tasks on this goal yet. Add the next concrete thing to do.'
              : 'No loose tasks. Things that don’t belong to any goal go here.'
            : query
              ? 'No task matches.'
              : filter === 'open'
                ? 'Nothing left open here.'
                : 'Nothing finished here yet.'}
        </p>
      ) : (
        <ul className={s.list}>
          {shown.map((task, i) => (
            <Row
              key={task.id}
              task={task}
              index={i}
              open={setOpen}
              onFinish={finish}
              notes={notesOf(task.id)}
            />
          ))}
        </ul>
      )}
      {goalId && (
        <SubGoalTasks
          goalId={goalId}
          filter={filter}
          query={query}
          kept={kept}
          open={setOpen}
          onFinish={finish}
          notesOf={notesOf}
        />
      )}
      {open?.kind === 'create' && <TaskFormDialog goalId={goalId} onClose={close} />}
      {open?.kind === 'edit' && (
        <TaskFormDialog task={open.task} startRepeating={open.repeat} onClose={close} />
      )}
      {open?.kind === 'delete' && <DeleteTaskDialog task={open.task} onClose={close} />}
    </section>
  );
}

/** The open tasks of a focused goal, with a way to add one. */
export function FocusTasks({ goalId, tasks }: { goalId: string; tasks: Task[] }) {
  const [open, setOpen] = useState<Open | null>(null);
  // Tasks ticked off here stay in view, so that a slip can be undone.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const finish = useCallback((id: string) => {
    setKept((prev) => new Set(prev).add(id));
  }, []);
  const close = () => {
    setOpen(null);
  };
  const shown = tasks.filter((t) => isShown(t, 'open', kept));

  return (
    <>
      {shown.length === 0 ? (
        <p className={s.empty}>Nothing left open here.</p>
      ) : (
        <ul className={s.list}>
          {shown.map((task, i) => (
            <Row key={task.id} task={task} index={i} open={setOpen} onFinish={finish} />
          ))}
        </ul>
      )}
      <Button
        onClick={() => {
          setOpen({ kind: 'create' });
        }}
      >
        <Plus size={16} />
        Task
      </Button>
      {open?.kind === 'create' && <TaskFormDialog goalId={goalId} onClose={close} />}
      {open?.kind === 'edit' && (
        <TaskFormDialog task={open.task} startRepeating={open.repeat} onClose={close} />
      )}
      {open?.kind === 'delete' && <DeleteTaskDialog task={open.task} onClose={close} />}
    </>
  );
}
