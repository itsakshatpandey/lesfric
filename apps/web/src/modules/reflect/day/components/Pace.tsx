import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { paceLine, paceShare, paceTree, weekShare, type PaceNode } from '../domain/review';
import { useWeekReview } from '../hooks/review';
import s from './review.module.css';

function Branch({ node, total }: { node: PaceNode; total: number }) {
  const { goal, children } = node;
  const share = paceShare(goal);
  return (
    <li>
      <div className={d.row}>
        <span className={s.grow}>
          <span className={s.named}>
            {goal.name}
            <small className={s.quiet}>{weekShare(goal.minutes, total)}%</small>
          </span>
          <small className={s.quiet}>
            {goal.aim?.text ? `${goal.aim.text} · ` : ''}
            {paceLine(goal)}
          </small>
          {share !== null && (
            <span className={s.track}>
              <i style={{ width: `${String(share * 100)}%` }} />
            </span>
          )}
        </span>
      </div>
      {children.length > 0 && (
        <ul className={s.branch}>
          {children.map((c) => (
            <Branch key={c.goal.goalId} node={c} total={total} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * This week so far as the tree of goals: each one's time, its part of the week, and how that
 * stands against what was aimed for or what is usual.
 */
export function PaceCard({ date }: { date: string }) {
  const review = useWeekReview(date);
  const roots = paceTree(review.data?.goals ?? []);
  if (!review.error && roots.length === 0) return null;
  return (
    <DayCard title="This week">
      <ErrorNote error={review.error} />
      <ul className={d.list}>
        {roots.map((r) => (
          <Branch key={r.goal.goalId} node={r} total={review.data?.totalMinutes ?? 0} />
        ))}
      </ul>
    </DayCard>
  );
}
