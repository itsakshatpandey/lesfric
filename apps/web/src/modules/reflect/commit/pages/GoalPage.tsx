import { ArrowUpRight, CornerLeftUp, GitFork, Pencil, Plus, Trash2 } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ago, dueIn, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Menu, type MenuItem } from '../../../../shared/ui/Menu';
import { Status } from '../../../../shared/ui/Status';
import type { Goal, GoalTree } from '../api/commit-api';
import type { TimeRange } from '../api/time-stats';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { TaskList } from '../components/TaskList';
import { ChartEmpty, DonutChart, LineChart } from '../components/TimeCharts';
import { TreeCanvas } from '../components/TreeCanvas';
import { summarise } from '../domain/summary';
import { useConvertGoalToTask, useGoal, useTimeStats, useToday, useTree } from '../hooks/queries';
import s from './goal-page.module.css';

function Readout({ goal, tree }: { goal: Goal; tree: GoalTree | undefined }) {
  const today = useToday();
  const sum = tree ? summarise(tree) : null;
  const due = goal.effectiveDeadline;
  const pause = goal.effectiveAutoPause;
  return (
    <dl className={s.readout}>
      <div>
        <dt className="label">Deadline</dt>
        <dd data-late={goal.isOverdue || undefined}>
          {due ? shortDate(due, today) : 'none'}
          {due && (
            <small>
              {dueIn(due, today)}
              {goal.deadlineInheritedFrom && ` · from ${goal.deadlineInheritedFrom.name}`}
            </small>
          )}
        </dd>
      </div>
      <div>
        <dt className="label">Tasks done</dt>
        <dd>
          {sum ? `${String(sum.done)} / ${String(sum.countable)}` : '–'}
          <small>including sub-goals</small>
        </dd>
      </div>
      <div>
        <dt className="label">Sub-goals</dt>
        <dd>{sum ? sum.subgoals : '–'}</dd>
      </div>
      <div>
        <dt className="label">Last activity</dt>
        <dd>{ago(goal.lastActivityAt)}</dd>
      </div>
      <div>
        <dt className="label">Auto-pause</dt>
        <dd>
          {pause.enabled ? `after ${String(pause.afterDays)} idle days` : 'off'}
          {pause.inheritedFrom && <small>from {pause.inheritedFrom.name}</small>}
        </dd>
      </div>
    </dl>
  );
}

const ranges: TimeRange[] = ['week', 'month', 'year'];

function TimePanels({ goalId }: { goalId: string }) {
  const [range, setRange] = useState<TimeRange>('month');
  const stats = useTimeStats(goalId, range);
  return (
    <>
      <section>
        <div className={s.panelHead}>
          <h3 className="label">Time spent</h3>
          {stats.available && (
            <div className={s.ranges}>
              {ranges.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={r === range}
                  onClick={() => {
                    setRange(r);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>
        {stats.available ? (
          <LineChart points={stats.series} />
        ) : (
          <ChartEmpty>Time tracking comes with Chronicle. Your hours will chart here.</ChartEmpty>
        )}
      </section>
      <section>
        <div className={s.panelHead}>
          <h3 className="label">Where it went</h3>
        </div>
        {stats.available ? (
          <DonutChart slices={stats.breakdown} />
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
        <Link to="/goals">goals</Link>
        {goal.path?.map((step) => (
          <Fragment key={step.id}>
            <span>/</span>
            <Link to={`/goals/${step.id}`}>{step.name}</Link>
          </Fragment>
        ))}
      </nav>
      <header className={s.head}>
        <div className={s.heading}>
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
            <Plus size={15} />
            Sub-goal
          </Button>
          <Button
            onClick={() => {
              setOpen('edit');
            }}
          >
            <Pencil size={14} />
            Edit
          </Button>
          <Menu label="More actions" items={items} />
        </div>
      </header>
      <ErrorNote error={convert.error} />
      <div className={s.columns}>
        <TaskList goalId={id} />
        <aside className={s.side}>
          <Readout goal={goal} tree={tree.data} />
          <section>
            <div className={s.panelHead}>
              <h3 className="label">Tree</h3>
              <Link className={s.open} to={`/goals/${id}/tree`}>
                <GitFork size={13} />
                Open full tree
                <ArrowUpRight size={13} />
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
