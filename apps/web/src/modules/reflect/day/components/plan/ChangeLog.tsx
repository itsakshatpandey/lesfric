import type { WeekReview } from '@lesfric/contracts';
import { shortDate } from '../../../../../shared/lib/dates';
import { changeLog } from '../../domain/review';
import { useLocalDate } from '../../hooks/queries';
import s from './written.module.css';

/** Everything that was done to this week's targets, newest first. */
export function ChangeLog({ review, today }: { review: WeekReview; today: string }) {
  const localDate = useLocalDate();
  const entries = changeLog(review.targets, (iso) => shortDate(localDate(iso), today));
  if (entries.length === 0) return null;
  return (
    <section className={s.card} aria-label="Change log">
      <h3>Change log</h3>
      <ul className={s.log}>
        {entries.map((e) => (
          <li key={e.key}>
            <b>{e.name}</b>
            <span>{e.line}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
