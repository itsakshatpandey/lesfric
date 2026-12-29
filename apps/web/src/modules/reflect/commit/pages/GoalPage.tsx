import { todayIn } from '../../../../shared/lib/dates';
import { apiRange, THIS_WEEK, type Period } from '../../../../shared/lib/period';
import { PeriodPicker } from '../../../../shared/ui/PeriodPicker';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CornerLeftUp,
  GitFork,
  PauseCircle,
  Pencil,
  Plus,
  Trash2,
  Pin,
  PinOff,
} from 'lucide-react';
import { Fragment, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Photos } from '../../album';
import { ago, dueIn, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu, type MenuItem } from '../../../../shared/ui/Menu';
import { Status } from '../../../../shared/ui/Status';
import type { Goal, GoalTree } from '../api/commit-api';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { TaskList } from '../components/TaskList';
import { TimeNotes } from '../components/TimeNotes';
import { ChartEmpty, DonutChart, LineChart } from '../components/TimeCharts';
import { TreeCanvas } from '../components/TreeCanvas';
import { hours, summarise } from '../domain/summary';
import { useCommitDeps } from '../hooks/commit-context';
import {
  useConvertGoalToTask,
  useGoal,
  useTaskTotals,
  useTimeStats,
  useToday,
  useTree,
  useUpdateGoal,
} from '../hooks/queries';
import s from './goal-page.module.css';

function Progress({ tree }: { tree: GoalTree | undefined }) {
  const totals = useTaskTotals();
  const sum = tree ? summarise(tree) : null;
  const minutes =
    sum && totals.data
      ? sum.taskIds.reduce((total, id) => total + (totals.data.get(id) ?? 0), 0)
      : null;
  return (
    <section className={`${s.progress} rise`} aria-label="Progress">
      <div className={s.time}>
        <b className="mono" data-testid="goal-time">
          {minutes === null ? '–' : hours(minutes)}
        </b>
        <span>given to this goal, sub-goals included</span>
      </div>
      <div className={s.progressStats}>
        <div>
          <b className="mono">{sum ? sum.completed : '–'}</b>
          <span>tasks completed, repeats counted each time</span>
        </div>
        <div>
          <b className="mono">{sum ? sum.subgoals : '–'}</b>
          <span>{sum?.subgoals === 1 ? 'sub-goal' : 'sub-goals'}</span>
        </div>
      </div>
    </section>
  );
}

function Readout({ goal }: { goal: Goal }) {
  const today = useToday();
  const due = goal.effectiveDeadline;
  const pause = goal.effectiveAutoPause;
  return (
    <dl className={`${s.readout} rise`} style={{ '--i': 1 } as CSSProperties}>
      <div>
        <dt>
          <CalendarClock size={16} />
          Deadline
        </dt>
        <dd data-late={goal.isOverdue || undefined}>
          {due ? shortDate(due, today) : 'None'}
          {due && (
            <small>
              {dueIn(due, today)}
              {goal.deadlineInheritedFrom && ` · from ${goal.deadlineInheritedFrom.name}`}
            </small>
          )}
        </dd>
      </div>
      <div>
        <dt>
          <Activity size={16} />
          Last activity
        </dt>
        <dd>{ago(goal.lastActivityAt)}</dd>
      </div>
      <div>
        <dt>
          <PauseCircle size={16} />
          Auto-pause
        </dt>
        <dd>
          {pause.enabled ? `After ${String(pause.afterDays)} idle days` : 'Off'}
          {pause.inheritedFrom && <small>from {pause.inheritedFrom.name}</small>}
        </dd>
      </div>
    </dl>
  );
}

function TimePanels({ goalId }: { goalId: string }) {
  const [period, setPeriod] = useState<Period>(THIS_WEEK);
  const today = todayIn(useCommitDeps().timezone);
  const stats = useTimeStats(goalId, apiRange(period), period.offset);
  return (
    <>
      <section className={`${s.panel} rise`} style={{ '--i': 3 } as CSSProperties}>
        <div className={s.panelHead}>
          <h3>Time spent</h3>
          {stats.available && <PeriodPicker value={period} onChange={setPeriod} today={today} />}
        </div>
        {!stats.available ? (
          <ChartEmpty>Time tracking isn’t available.</ChartEmpty>
        ) : !stats.data ? (
          <ChartEmpty>Loading…</ChartEmpty>
        ) : stats.data.totalMinutes === 0 ? (
          <ChartEmpty>No time logged on this goal in this period.</ChartEmpty>
        ) : (
          <>
            <p className={s.tracked} data-testid="goal-time-total">
              <b className="mono">{hours(stats.data.totalMinutes)}</b>
              <span>tracked</span>
            </p>
            {stats.data.focus != null && (
              <p className={s.tracked}>
                <b className="mono">{stats.data.focus}%</b>
                <span>focus · {hours(stats.data.distractedMinutes ?? 0)} distracted</span>
              </p>
            )}
            <LineChart points={stats.data.series} />
          </>
        )}
      </section>
      <section className={`${s.panel} rise`} style={{ '--i': 4 } as CSSProperties}>
        <div className={s.panelHead}>
          <h3>Where it went</h3>
        </div>
        {stats.data && stats.data.breakdown.length > 0 ? (
          <DonutChart slices={stats.data.breakdown} />
        ) : (
          <ChartEmpty>The split between sub-goals and tasks will show up here.</ChartEmpty>
        )}
      </section>
    </>
  );
}

export function GoalPage() {
  const { id = '' } = useParams();
  // Keyed by id, so dialogs and filters don't carry over when navigating between goals.
  return <GoalView key={id} id={id} />;
}

function GoalView({ id }: { id: string }) {
  const navigate = useNavigate();
  const query = useGoal(id);
  const tree = useTree(id);
  const convert = useConvertGoalToTask();
  const pin = useUpdateGoal();
  const { goalInsights, goalNotes } = useCommitDeps();
  const [open, setOpen] = useState<'subgoal' | 'edit' | 'delete' | null>(null);
  const [expanded, setExpanded] = useState(false);
  const close = () => {
    setOpen(null);
  };

  const goal = query.data;
  if (!goal) {
    return (
      <div className={s.state}>
        {query.error && (
          <>
            <ErrorNote error={query.error} />
            <p>
              <Link to="/goals">Back to goals</Link>
            </p>
          </>
        )}
      </div>
    );
  }

  const parent = goal.path?.at(-1);
  const emptyLeaf =
    tree.data !== undefined && tree.data.children.length === 0 && tree.data.tasks?.length === 0;
  const items: MenuItem[] = [
    ...(parent && emptyLeaf
      ? [
          {
            label: 'Turn into a task',
            icon: <CornerLeftUp size={14} />,
            onSelect: () => {
              convert.mutate(id, {
                onSuccess: () => void navigate(`/goals/${parent.id}`, { replace: true }),
              });
            },
          },
        ]
      : []),
    {
      label: 'Delete goal',
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => {
        setOpen('delete');
      },
    },
  ];

  return (
    <div className={s.page}>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link className={s.back} to={parent ? `/goals/${parent.id}` : '/goals'} aria-label="Up">
          <ArrowLeft size={18} />
        </Link>
        <Link to="/goals">Commit</Link>
        {goal.path?.map((step) => (
          <Fragment key={step.id}>
            <span>/</span>
            <Link to={`/goals/${step.id}`}>{step.name}</Link>
          </Fragment>
        ))}
      </nav>
      <header className={s.head}>
        <div className={`${s.heading} rise`}>
          <Status value={goal.status} />
          <h1 className={s.title}>{goal.name}</h1>
          {goal.description && <p className={s.description}>{goal.description}</p>}
        </div>
        <div className={s.actions}>
          <Button
            variant="primary"
            onClick={() => {
              setOpen('subgoal');
            }}
          >
            <Plus size={17} />
            Sub-goal
          </Button>
          <Button
            icon
            aria-label="Edit goal"
            title="Edit"
            onClick={() => {
              setOpen('edit');
            }}
          >
            <Pencil size={16} />
          </Button>
          <Button
            icon
            aria-label={goal.isFocused ? 'Unpin from focus' : 'Pin to focus'}
            title={goal.isFocused ? 'Unpin from focus' : 'Pin to focus'}
            onClick={() => {
              pin.mutate({ id: goal.id, patch: { isFocused: !goal.isFocused } });
            }}
          >
            {goal.isFocused ? <PinOff size={16} /> : <Pin size={16} />}
          </Button>
          <Menu label="More actions" items={items} />
        </div>
      </header>
      <ErrorNote error={convert.error ?? pin.error} />
      <div className={s.columns}>
        <div className={s.main}>
          <Progress tree={tree.data} />
          <TaskList goalId={id} />
          <TimeNotes goalId={id} />
          <Photos kind="goal" targetId={id} />
          {goalNotes?.(id)}
        </div>
        <aside className={s.side}>
          <Readout goal={goal} />
          <section className={`${s.panel} rise`} style={{ '--i': 2 } as CSSProperties}>
            <div className={s.panelHead}>
              <h3>Tree</h3>
              <Link className={s.open} to={`/goals/${id}/tree`}>
                <GitFork size={15} />
                Full tree
                <ArrowUpRight size={15} />
              </Link>
            </div>
            {tree.data && (
              <>
                <div className={s.mini} data-expanded={expanded || undefined}>
                  {/* Remounted on resize, so it fits itself to the new height. */}
                  <TreeCanvas
                    key={String(expanded)}
                    root={tree.data}
                    onOpen={(node) => void navigate(`/goals/${node.id}`)}
                  />
                </div>
                {tree.data.children.length > 0 && (
                  <Button
                    className={s.expand}
                    onClick={() => {
                      setExpanded((v) => !v);
                    }}
                  >
                    {expanded ? 'Show less' : 'Expand'}
                  </Button>
                )}
              </>
            )}
          </section>
          <TimePanels goalId={id} />
          {goalInsights?.(id)}
        </aside>
      </div>
      {open === 'subgoal' && <GoalFormDialog parent={goal} onClose={close} />}
      {open === 'edit' && <GoalFormDialog goal={goal} onClose={close} />}
      {open === 'delete' && (
        <DeleteGoalDialog
          goal={goal}
          keep={
            parent ? { strategy: 'reparent', parentName: parent.name } : { strategy: 'promote' }
          }
          onClose={close}
          onDeleted={() =>
            void navigate(parent ? `/goals/${parent.id}` : '/goals', { replace: true })
          }
        />
      )}
    </div>
  );
}
