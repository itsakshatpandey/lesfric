import { Link } from 'react-router';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Offers } from '../components/Offers';
import { Planner } from '../components/plan/Planner';
import { WrittenPlans } from '../components/plan/WrittenPlans';
import { RemindersCard } from '../components/Plans';
import { useInsightsDeps } from '../hooks/insights-context';
import { useToday } from '../hooks/queries';
import { useWeekReview } from '../hooks/review';
import s from './week.module.css';

/** This week: what it is for, picked on the goal trees and among the people around. */
export function PlanPage() {
  useInsightsDeps();
  const today = useToday();
  const review = useWeekReview(today);
  const data = review.data;
  return (
    <div className={`${s.page ?? ''} ${s.wide ?? ''}`}>
      <ErrorNote error={review.error} />
      {data && (
        <>
          <Planner review={data} today={today}>
            <div>
              <p>
                {shortDate(data.week, today)} – {shortDate(addDays(data.week, 6), today)}
              </p>
              <h1>This week</h1>
            </div>
            <Link to={`/reflect/week/${data.last.week}`}>Review last week</Link>
          </Planner>
          <WrittenPlans key={data.week} review={data} />
          <div className={s.pair}>
            <Offers offers={data.offers} week={data.week} />
            <RemindersCard today={today} />
          </div>
        </>
      )}
    </div>
  );
}
