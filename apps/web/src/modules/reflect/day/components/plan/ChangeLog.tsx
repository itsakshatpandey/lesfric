import type { WeekReview } from '@lesfric/contracts';
import { shortDate } from '../../../../../shared/lib/dates';
import { changeLog } from '../../domain/review';
import { useLocalDate } from '../../hooks/queries';
import s from './written.module.css';

/** The plan as first made, then what each later day moved. */
export function ChangeLog({ review, today }: { review: WeekReview; today: string }) {
  const localDate = useLocalDate();
  const days = changeLog(review.targets, (iso) => shortDate(localDate(iso), today));
  if (days.length === 0) return null;
  return (
    <section className={s.card} aria-label="Change log">
      <h3>Change log</h3>
      <div className={s.log}>
        {days.map(({ day, entries }, i) => (
          <div key={day}>
            <h4>{i === 0 ? `${day}, the plan` : day}</h4>
            <ul>
              {entries.map((e) => (
                <li key={e.key}>
                  <b>{e.name}</b>
                  <span>{e.line}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
