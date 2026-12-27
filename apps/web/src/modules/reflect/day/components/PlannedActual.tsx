import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { hoursText } from '../domain/format';
import { plannedVsActual } from '../domain/review';
import { useDayPlan } from '../hooks/day-plan';
import s from './review.module.css';

/** The day's calendar blocks next to what was really tracked on those tasks. */
export function PlannedActual({ date }: { date: string }) {
  const data = useDayPlan(date);
  const rows = data ? plannedVsActual(data.blocks, data.entries, Date.now()) : [];
  if (rows.length === 0) return null;
  return (
    <DayCard title="Planned and actual">
      <ul className={d.list}>
        {rows.map((r) => (
          <li key={r.taskId} className={d.row}>
            <span className={s.grow}>{r.name}</span>
            <small className={s.quiet}>
              {hoursText(r.actual)} of {hoursText(r.planned)}
            </small>
          </li>
        ))}
      </ul>
    </DayCard>
  );
}
