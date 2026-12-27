import { useState } from 'react';
import { todayIn } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { paceLine, paceShare } from '../domain/review';
import { useInsightsDeps } from '../hooks/insights-context';
import { useWeekReview } from '../hooks/review';
import { AimDialog } from './Aim';
import s from './review.module.css';

/** This week on one goal, with its aim. */
export function GoalPaceCard({ goalId }: { goalId: string }) {
  const today = todayIn(useInsightsDeps().timezone);
  const review = useWeekReview(today);
  const [editing, setEditing] = useState(false);
  const goal = review.data?.goals.find((g) => g.goalId === goalId);
  if (!review.data || !goal) return <ErrorNote error={review.error} />;
  const share = paceShare(goal);
  const below = review.data.goals.filter((g) => g.parentGoalId === goalId && g.aim);
  return (
    <DayCard
      title="This week"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setEditing(true);
          }}
        >
          {goal.aim ? 'Edit aim' : 'Set an aim'}
        </button>
      }
    >
      {goal.aim?.text && <p>{goal.aim.text}</p>}
      <p className={s.quiet}>{paceLine(goal)}</p>
      {share !== null && (
        <span className={s.track}>
          <i style={{ width: `${String(share * 100)}%` }} />
        </span>
      )}
      {below.length > 0 && (
        <ul className={d.list}>
          {below.map((g) => (
            <li key={g.goalId} className={d.row}>
              <span className={s.grow}>
                {g.name}
                <br />
                <small className={s.quiet}>
                  {g.aim?.text ? `${g.aim.text} · ` : ''}
                  {paceLine(g)}
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <AimDialog
          goal={goal}
          week={review.data.week}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </DayCard>
  );
}
