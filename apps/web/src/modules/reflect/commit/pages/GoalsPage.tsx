import {
  ArrowUpRight,
  CalendarClock,
  CircleCheck,
  CircleDashed,
  GitFork,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { daysBetween, dueIn, shortDate } from '../../../../shared/lib/dates';
import { useCountUp } from '../../../../shared/lib/use-count-up';
import { useHotkey } from '../../../../shared/lib/use-hotkey';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu } from '../../../../shared/ui/Menu';
import { Pills } from '../../../../shared/ui/Pills';
import { Ring } from '../../../../shared/ui/Ring';
import { Status } from '../../../../shared/ui/Status';
import type { Goal, GoalStatus } from '../api/commit-api';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { plural, summarise, type TreeSummary } from '../domain/summary';
import { useRootGoals, useToday, useTrees } from '../hooks/queries';
import s from './goals.module.css';

type Open =
  | { kind: 'create'; parent: Goal | null }
  | { kind: 'edit'; goal: Goal }
  | { kind: 'delete'; goal: Goal }
  | null;

const filters = ['all', 'active', 'paused', 'achieved', 'abandoned'] as const;

function Stat({ value, label, icon }: { value: number; label: string; icon: ReactNode }) {
  const shown = useCountUp(value);
  return (
    <div className={s.stat}>
      <span className={s.statIcon} aria-hidden="true">
        {icon}
      </span>
      <b className="mono">{shown}</b>
      <span>{label}</span>
    </div>
  );
}

function Overview({ goals, sums }: { goals: Goal[]; sums: Map<string, TreeSummary> }) {
  const today = useToday();
  const total = [...sums.values()].reduce(
    (acc, x) => ({ done: acc.done + x.done, countable: acc.countable + x.countable }),
    { done: 0, countable: 0 },
  );
  const open = goals.filter((g) => g.status === 'active' || g.status === 'paused');
  const next = open
    .filter((g) => g.effectiveDeadline && g.effectiveDeadline >= today)
    .sort((a, b) => (a.effectiveDeadline ?? '').localeCompare(b.effectiveDeadline ?? ''))[0];
  const days = next?.effectiveDeadline ? daysBetween(today, next.effectiveDeadline) : null;
  const shownDays = useCountUp(days ?? 0);
  return (
    <div className={s.overview}>
      <section className={`${s.progress} rise`} aria-label="Progress">
        <h2>Overall progress</h2>
        <div className={s.progressBody}>
          <Ring value={total.countable ? total.done / total.countable : 0} />
          <div className={s.stats}>
            <Stat value={open.length} label="goals in play" icon={<Target size={18} />} />
            <Stat value={total.done} label="tasks done" icon={<CircleCheck size={18} />} />
            <Stat
              value={total.countable - total.done}
              label="tasks to go"
              icon={<CircleDashed size={18} />}
            />
          </div>
        </div>
      </section>
      {next && days !== null ? (
        <Link
          to={`/goals/${next.id}/tree`}
          className={`${s.next} rise`}
          style={{ '--i': 1 } as CSSProperties}
        >
          <span className={s.nextHead}>
            <CalendarClock size={18} />
            Next deadline
            <span className={s.round}>
              <ArrowUpRight size={18} />
            </span>
          </span>
          <span className={s.days}>
            <b className="mono">{shownDays}</b>
            {days === 1 ? 'day left' : days === 0 ? 'due today' : 'days left'}
          </span>
          <span className={s.nextName}>{next.name}</span>
          <span className={s.nextDate}>{shortDate(next.effectiveDeadline ?? '', today)}</span>
        </Link>
      ) : (
        <div className={`${s.next} rise`} style={{ '--i': 1 } as CSSProperties}>
          <span className={s.nextHead}>
            <CalendarClock size={18} />
            Next deadline
          </span>
          <span className={s.nextName}>
            Nothing due. Give a goal a deadline and the countdown shows up here.
          </span>
        </div>
      )}
    </div>
  );
}

function Card({
  goal,
  sum,
  index,
  open,
}: {
  goal: Goal;
  sum: TreeSummary | undefined;
  index: number;
  open: (o: Open) => void;
}) {
  const today = useToday();
  const due = goal.effectiveDeadline;
  const ratio = sum?.countable ? sum.done / sum.countable : 0;
  return (
    <li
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
      <div className={s.bar} aria-label={`${String(Math.round(ratio * 100))}% of tasks done`}>
        <i style={{ width: `${String(ratio * 100)}%` }} />
      </div>
      <div className={s.cardFoot}>
        <span className={s.meta}>
          <GitFork size={15} />
          {sum ? plural(sum.subgoals, 'sub-goal') : '–'}
        </span>
        <span className={s.meta}>
          {sum ? `${String(sum.done)}/${String(sum.countable)} tasks` : '–'}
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

  const all = useMemo(() => goals.data ?? [], [goals.data]);
  const trees = useTrees(all.map((g) => g.id));
  const sums = new Map(
    trees.flatMap((t) => (t.data ? [[t.data.id, summarise(t.data)] as const] : [])),
  );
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
  return (
    <div className={s.page}>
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
      {goals.data && all.length > 0 && <Overview goals={all} sums={sums} />}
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
          {shown.map((goal, i) => (
            <Card key={goal.id} goal={goal} sum={sums.get(goal.id)} index={i} open={setOpen} />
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
