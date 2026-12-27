import type { GoalPace } from '@lesfric/contracts';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { inPlay, paceLine, paceShare } from '../domain/review';
import { useWeekReview } from '../hooks/review';
import s from './review.module.css';

function Row({ goal }: { goal: GoalPace }) {
  const share = paceShare(goal);
  return (
    <li className={d.row}>
      <span className={s.grow}>
        {goal.name}
        <br />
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
    </li>
  );
}

/** This week so far, goal by goal, against what was aimed for or what is usual. */
export function PaceCard({ date }: { date: string }) {
  const review = useWeekReview(date);
  const goals = inPlay(review.data?.goals ?? []);
  if (!review.error && goals.length === 0) return null;
  return (
    <DayCard title="This week">
      <ErrorNote error={review.error} />
      <ul className={d.list}>
        {goals.map((g) => (
          <Row key={g.goalId} goal={g} />
        ))}
      </ul>
    </DayCard>
  );
}
