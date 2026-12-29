import {
  ArrowUpRight,
  CalendarClock,
  CircleCheck,
  Clock3,
  GitFork,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { dueIn, shortDate } from '../../../../shared/lib/dates';
import { useUnsaved } from '../../../../shared/lib/saving';
import { useHotkey } from '../../../../shared/lib/use-hotkey';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu } from '../../../../shared/ui/Menu';
import { Pills } from '../../../../shared/ui/Pills';
import { Status } from '../../../../shared/ui/Status';
import type { Goal, GoalStatus } from '../api/commit-api';
import { CommitTabs } from '../components/CommitTabs';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { Stat } from '../components/Stat';
import { AllTasks } from '../components/TaskList';
import {
  hours,
  nestGoals,
  plural,
  summarise,
  summariseAll,
  type TreeSummary,
} from '../domain/summary';
import { useRootGoals, useTaskTotals, useToday, useTrees, usePinGoal } from '../hooks/queries';
import s from './goals.module.css';

type Open =
  | { kind: 'create'; parent: Goal | null }
  | { kind: 'edit'; goal: Goal }
  | { kind: 'delete'; goal: Goal }
  | null;

const filters = ['all', 'active', 'paused', 'achieved', 'abandoned'] as const;

function Overview({
  goals,
  completed,
  minutes,
}: {
  goals: Goal[];
  completed: number;
  minutes: number | null;
}) {
  const open = goals.filter((g) => g.status === 'active' || g.status === 'paused');
  return (
    <section className={`${s.progress ?? ''} rise`} aria-label="Progress">
      <h2>Overall progress</h2>
      <div className={s.progressBody}>
        <div className={s.time}>
          <b className="mono" data-testid="overall-time">
            {minutes === null ? '–' : hours(minutes)}
          </b>
          <span>given to your goals</span>
        </div>
        <div className={s.stats}>
          <Stat value={open.length} label="goals in play" icon={<Target size={18} />} />
          <Stat value={completed} label="tasks completed" icon={<CircleCheck size={18} />} />
        </div>
      </div>
    </section>
  );
}

function Card({
  goal,
  sum,
  minutes,
  share,
  index,
  open,
}: {
  goal: Goal;
  sum: TreeSummary | undefined;
  minutes: number | null;
  /** This goal's part of the time given to all goals, 0 to 1. */
  share: number;
  index: number;
  open: (o: Open) => void;
}) {
  const today = useToday();
  const update = usePinGoal();
  const unsaved = useUnsaved();
  const due = goal.effectiveDeadline;
  return (
    <div
      {...unsaved(goal.id)}
      className={`${s.card} rise`}
      data-testid="goal-row"
      style={{ '--i': index + 2 } as CSSProperties}
    >
      <div className={s.cardTop}>
        <Status value={goal.status} />
        <span className={s.arrow} aria-hidden="true">
          <ArrowUpRight size={19} />
        </span>
      </div>
      <Link className={s.link} to={`/goals/${goal.id}/tree`}>
        {goal.name}
      </Link>
      <div
        className={s.bar}
        aria-label={`${String(Math.round(share * 100))}% of the time given to your goals`}
      >
        <i style={{ width: `${String(share * 100)}%` }} />
      </div>
      <div className={s.cardFoot}>
        <span className={s.meta}>
          <GitFork size={15} />
          {sum ? plural(sum.subgoals, 'sub-goal') : '–'}
        </span>
        <span className={s.meta} data-testid="goal-time">
          <Clock3 size={15} />
          {minutes === null ? '–' : hours(minutes)}
        </span>
        <span className={s.meta}>
          <CircleCheck size={15} />
          {sum ? `${String(sum.completed)} completed` : '–'}
        </span>
        <span className={s.meta} data-late={goal.isOverdue || undefined}>
          <CalendarClock size={15} />
          {due ? `${shortDate(due, today)} · ${dueIn(due, today)}` : 'No deadline'}
        </span>
        <span className={s.actions}>
          <Menu
            label={`Actions for ${goal.name}`}
            items={[
              {
                label: 'Edit',
                icon: <Pencil size={15} />,
                onSelect: () => {
                  open({ kind: 'edit', goal });
                },
              },
              {
                label: goal.isFocused ? 'Unpin from focus' : 'Pin to focus',
                icon: goal.isFocused ? <PinOff size={15} /> : <Pin size={15} />,
                onSelect: () => {
                  update.mutate({ id: goal.id, isFocused: !goal.isFocused });
                },
              },
              {
                label: 'Add sub-goal',
                icon: <Plus size={15} />,
                onSelect: () => {
                  open({ kind: 'create', parent: goal });
                },
              },
              {
                label: 'Delete',
                icon: <Trash2 size={15} />,
                danger: true,
                onSelect: () => {
                  open({ kind: 'delete', goal });
                },
              },
            ]}
          />
        </span>
      </div>
    </div>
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

  const all = useMemo(() => goals.data ?? [], [goals.data]);
  const trees = useTrees(all.map((g) => g.id));
  const sums = new Map(
    trees.flatMap((t) => (t.data ? [[t.data.id, summarise(t.data)] as const] : [])),
  );
  const totals = useTaskTotals();
  const minutesOf = (sum: TreeSummary | undefined) =>
    sum && totals.data
      ? sum.taskIds.reduce((total, id) => total + (totals.data.get(id) ?? 0), 0)
      : null;
  const loaded = trees.flatMap((t) => (t.data ? [t.data] : []));
  const overall = summariseAll(loaded);
  const allMinutes = minutesOf(overall);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        filters.map((f) => [
          f,
          f === 'all' ? all.length : all.filter((g) => g.status === f).length,
        ]),
      ),
    [all],
  );
  const shown = filter === 'all' ? all : all.filter((g) => g.status === filter);
  const nested = nestGoals(shown, loaded);
  const branch = (goal: Goal) => {
    const inside = nested.get(goal.id);
    return (
      <li key={goal.id}>
        <Card
          goal={goal}
          sum={sums.get(goal.id)}
          minutes={minutesOf(sums.get(goal.id))}
          share={allMinutes ? (minutesOf(sums.get(goal.id)) ?? 0) / allMinutes : 0}
          index={shown.indexOf(goal)}
          open={setOpen}
        />
        {inside && <ul className={s.branch}>{inside.map(branch)}</ul>}
      </li>
    );
  };
  return (
    <div className={s.page}>
      <CommitTabs />
      <div className={s.head}>
        <h1 className={`${s.title} rise`}>
          Let’s make
          <br />
          today count
        </h1>
        <Button variant="primary" className={s.new} onClick={newGoal}>
          <span className={s.plus}>
            <Plus size={18} />
          </span>
          New goal
          <kbd className={s.key}>N</kbd>
        </Button>
      </div>
      {goals.data && all.length > 0 && (
        <Overview goals={all} completed={overall.completed} minutes={allMinutes} />
      )}
      <div className={s.listHead}>
        <h2 className={s.subtitle}>Your goals</h2>
        <Pills
          label="Filter goals"
          options={filters}
          value={filter}
          onChange={setFilter}
          counts={counts}
        />
      </div>
      <ErrorNote error={goals.error} />
      {goals.data && shown.length === 0 ? (
        <div className={`${s.empty} rise`}>
          {all.length === 0 ? (
            <>
              <b>Start with something big you want to get to.</b>
              You can break it down into smaller goals and tasks after.
              <Button variant="primary" onClick={newGoal}>
                <Plus size={16} />
                Create your first goal
              </Button>
            </>
          ) : (
            `No ${filter} goals.`
          )}
        </div>
      ) : (
        <ul className={s.list} key={filter}>
          {(nested.get(null) ?? []).map(branch)}
        </ul>
      )}
      <AllTasks />
      {open?.kind === 'create' && <GoalFormDialog parent={open.parent} onClose={close} />}
      {open?.kind === 'edit' && <GoalFormDialog goal={open.goal} onClose={close} />}
      {open?.kind === 'delete' && (
        <DeleteGoalDialog goal={open.goal} keep={{ strategy: 'promote' }} onClose={close} />
      )}
    </div>
  );
}
