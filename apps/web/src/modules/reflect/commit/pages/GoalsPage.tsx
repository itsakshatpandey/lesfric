import { GitFork, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { dueIn, shortDate } from '../../../../shared/lib/dates';
import { useHotkey } from '../../../../shared/lib/use-hotkey';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu } from '../../../../shared/ui/Menu';
import { Status } from '../../../../shared/ui/Status';
import type { Goal, GoalStatus } from '../api/commit-api';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { summarise } from '../domain/summary';
import { useRootGoals, useToday, useTree } from '../hooks/queries';
import s from './goals.module.css';

type Open =
  | { kind: 'create'; parent: Goal | null }
  | { kind: 'edit'; goal: Goal }
  | { kind: 'delete'; goal: Goal }
  | null;

const filters = ['all', 'active', 'paused', 'achieved', 'abandoned'] as const;

function Row({ goal, index, open }: { goal: Goal; index: number; open: (o: Open) => void }) {
  const today = useToday();
  const tree = useTree(goal.id);
  const sum = tree.data ? summarise(tree.data) : null;
  const due = goal.effectiveDeadline;
  return (
    <li className={s.row} data-testid="goal-row">
      <span className={s.index}>{String(index + 1).padStart(2, '0')}</span>
      <div className={s.name}>
        <Link className={s.link} to={`/goals/${goal.id}`}>
          {goal.name}
        </Link>
        <div className={s.bar}>
          <i
            style={{ width: sum?.countable ? `${String((sum.done / sum.countable) * 100)}%` : 0 }}
          />
        </div>
      </div>
      <span className={s.meta}>
        {sum ? sum.subgoals : '–'}
        <small>sub-goals</small>
      </span>
      <span className={s.meta}>
        {sum ? `${String(sum.done)} / ${String(sum.countable)}` : '–'}
        <small>tasks done</small>
      </span>
      <span className={s.meta} data-late={goal.isOverdue || undefined}>
        {due ? shortDate(due, today) : '—'}
        <small>{due ? dueIn(due, today) : 'no deadline'}</small>
      </span>
      <span className={s.status}>
        <Status value={goal.status} />
      </span>
      <div className={s.actions}>
        <Link className={s.treeLink} to={`/goals/${goal.id}/tree`}>
          <GitFork size={14} />
          Tree
        </Link>
        <Menu
          label={`Actions for ${goal.name}`}
          items={[
            {
              label: 'Edit',
              icon: <Pencil size={14} />,
              onSelect: () => {
                open({ kind: 'edit', goal });
              },
            },
            {
              label: 'Add sub-goal',
              icon: <Plus size={14} />,
              onSelect: () => {
                open({ kind: 'create', parent: goal });
              },
            },
            {
              label: 'Delete',
              icon: <Trash2 size={14} />,
              danger: true,
              onSelect: () => {
                open({ kind: 'delete', goal });
              },
            },
          ]}
        />
      </div>
    </li>
  );
}

export function GoalsPage() {
  const goals = useRootGoals();
  const [filter, setFilter] = useState<'all' | GoalStatus>('all');
  const [open, setOpen] = useState<Open>(null);
  const newGoal = useCallback(() => {
    setOpen({ kind: 'create', parent: null });
  }, []);
  useHotkey('n', newGoal);
  const close = () => {
    setOpen(null);
  };

  const all = goals.data ?? [];
  const shown = filter === 'all' ? all : all.filter((g) => g.status === filter);
  return (
    <div className={s.page}>
      <div className={s.head}>
        <h1 className={s.title}>Goals</h1>
        <Button variant="primary" onClick={newGoal}>
          <Plus size={15} />
          New goal
          <kbd className={s.key}>N</kbd>
        </Button>
      </div>
      <div className={s.tabs}>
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
            <i>{f === 'all' ? all.length : all.filter((g) => g.status === f).length}</i>
          </button>
        ))}
      </div>
      <ErrorNote error={goals.error} />
      {goals.data && shown.length === 0 ? (
        <div className={s.empty}>
          {all.length === 0 ? (
            <>
              Start with something big you want to get to. You can break it down after.
              <Button onClick={newGoal}>
                <Plus size={15} />
                Create your first goal
              </Button>
            </>
          ) : (
            `No ${filter} goals.`
          )}
        </div>
      ) : (
        <ul className={s.list}>
          {shown.map((goal, i) => (
            <Row key={goal.id} goal={goal} index={i} open={setOpen} />
          ))}
        </ul>
      )}
      {open?.kind === 'create' && <GoalFormDialog parent={open.parent} onClose={close} />}
      {open?.kind === 'edit' && <GoalFormDialog goal={open.goal} onClose={close} />}
      {open?.kind === 'delete' && (
        <DeleteGoalDialog goal={open.goal} keep={{ strategy: 'promote' }} onClose={close} />
      )}
    </div>
  );
}
