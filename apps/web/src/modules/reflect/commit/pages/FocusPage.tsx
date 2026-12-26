import {
  CircleAlert,
  CircleCheck,
  ChevronDown,
  ChevronRight,
  ListTodo,
  PinOff,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import { Status } from '../../../../shared/ui/Status';
import type { Goal } from '../api/commit-api';
import { CommitTabs } from '../components/CommitTabs';
import { Stat } from '../components/Stat';
import { FocusTasks } from '../components/TaskList';
import { FocusWeek } from '../components/FocusWeek';
import { focusTasks, hours, nestGoals, summariseAll, taskCounts } from '../domain/summary';
import { useAllGoals, useTaskTotals, useTrees, useUpdateGoal } from '../hooks/queries';
import s from './goals.module.css';

/** Only the goals pinned as the current focus, and what there is to do on them. */
export function FocusPage() {
  const goals = useAllGoals();
  const update = useUpdateGoal();
  const all = goals.data ?? [];
  // Goals start closed; these are the ones opened to show their tasks.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const focused = all.filter((g) => g.isFocused);
  const ids = new Set(focused.map((g) => g.id));
  const trees = useTrees(focused.map((g) => g.id)).flatMap((t) => (t.data ? [t.data] : []));
  const nested = nestGoals(focused, trees);
  const totals = useTaskTotals();
  const sum = summariseAll(trees);
  const counts = taskCounts(trees);
  const minutes = totals.data
    ? sum.taskIds.reduce((total, id) => total + (totals.data.get(id) ?? 0), 0)
    : null;
  const names = new Map(all.map((g) => [g.id, g.name]));

  const pin = (id: string, isFocused: boolean) => {
    update.mutate({ id, patch: { isFocused } });
  };

  const toggle = (id: string) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const branch = (goal: Goal) => {
    const expanded = open.has(goal.id);
    const tree = trees.find((t) => t.id === goal.id);
    const inside = nested.get(goal.id);
    return (
      <li key={goal.id}>
        <section
          className={`${s.focus ?? ''} rise`}
          aria-label={goal.name}
          data-testid="focus-goal"
        >
          <div className={s.focusHead}>
            <Button
              variant="ghost"
              icon
              aria-label={`${expanded ? 'Hide' : 'Show'} tasks of ${goal.name}`}
              aria-expanded={expanded}
              onClick={() => {
                toggle(goal.id);
              }}
            >
              {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </Button>
            <Status value={goal.status} />
            <Link className={s.focusName} to={`/goals/${goal.id}`}>
              {goal.name}
            </Link>
            <Button
              variant="ghost"
              icon
              aria-label={`Unpin ${goal.name}`}
              title="Unpin from focus"
              onClick={() => {
                pin(goal.id, false);
              }}
            >
              <PinOff size={17} />
            </Button>
          </div>
          {expanded && tree && <FocusTasks goalId={goal.id} tasks={focusTasks(tree, ids)} />}
        </section>
        {inside && <ul className={s.branch}>{inside.map(branch)}</ul>}
      </li>
    );
  };

  const others = all.filter((g) => !g.isFocused);
  return (
    <div className={s.page}>
      <CommitTabs />
      <div className={s.head}>
        <h1 className={`${s.title} rise`}>Focus now</h1>
      </div>
      {others.length > 0 && (
        <div className={s.pick}>
          <Select
            label="Pin a goal"
            value=""
            options={[
              { value: '', label: 'Choose a goal…' },
              ...others.map((g) => {
                const parent = g.parentGoalId ? names.get(g.parentGoalId) : undefined;
                return { value: g.id, label: parent ? `${parent} / ${g.name}` : g.name };
              }),
            ]}
            onChange={(id) => {
              if (id) pin(id, true);
            }}
          />
        </div>
      )}
      <ErrorNote error={goals.error ?? update.error} />
      {goals.data && focused.length === 0 && (
        <div className={`${s.empty} rise`}>
          <b>Nothing in focus.</b>
          Pin the goals you’re working on now, and only they and their tasks show here.
        </div>
      )}
      {focused.length > 0 && (
        <section className={`${s.progress ?? ''} ${s.focusStats ?? ''} rise`} aria-label="In focus">
          <h2>In focus</h2>
          <div className={s.progressBody}>
            <div className={s.time}>
              <b className="mono" data-testid="focus-time">
                {minutes === null ? '–' : hours(minutes)}
              </b>
              <span>given to these goals</span>
            </div>
            <div className={s.stats}>
              <Stat value={focused.length} label="goals pinned" icon={<Target size={18} />} />
              <Stat value={counts.open} label="tasks open" icon={<ListTodo size={18} />} />
              <Stat
                value={sum.completed}
                label="tasks completed"
                icon={<CircleCheck size={18} />}
              />
              <Stat value={counts.overdue} label="tasks overdue" icon={<CircleAlert size={18} />} />
            </div>
          </div>
        </section>
      )}
      {focused.length > 0 && (
        <FocusWeek
          goals={focused}
          top={new Set((nested.get(null) ?? []).map((g) => g.id))}
          trees={trees}
        />
      )}
      <ul className={s.list}>{(nested.get(null) ?? []).map(branch)}</ul>
    </div>
  );
}
