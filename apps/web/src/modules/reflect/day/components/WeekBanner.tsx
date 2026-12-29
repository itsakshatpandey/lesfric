import type { WeekTarget } from '@lesfric/contracts';
import { ChevronRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { hoursText } from '../domain/format';
import { percent } from '../domain/review';
import { useWeekReview } from '../hooks/review';
import { Offers } from './Offers';
import { initials, picksOf } from './plan/model';
import s from './banner.module.css';

const share = (t: WeekTarget) => Math.min(100, percent(t.focusedMinutes, t.minutes));
/** How many picks are listed before the rest are only counted. */
const LISTED = 5;

/** A bar for each day of the week: those gone are filled, today's is outlined. */
function Days({ day }: { day: number }) {
  return (
    <div className={s.days} role="img" aria-label={`Day ${String(day)} of 7`}>
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} data-gone={i + 1 < day || undefined} data-today={i + 1 === day || undefined} />
      ))}
    </div>
  );
}

/** The week's picks against the week's days, beside today's page. */
export function WeekBanner({ today }: { today: string }) {
  const review = useWeekReview(today);
  const data = review.data;
  if (!data) return <ErrorNote error={review.error} />;
  const { day, last, total } = data;
  const picks = picksOf(data);
  const timed = picks.filter((t) => t.kind === 'goal' || t.kind === 'category');
  const people = picks.filter((t) => t.kind === 'person');
  const together = picks.find((t) => t.kind === 'people');
  const listed = together ? [...timed, together] : timed;
  const more = listed.length - LISTED;
  return (
    <section className={s.card} aria-label="This week">
      <Link to="/reflect/plan" className={s.main}>
        <header>
          <b>This week</b>
          <span>{day === 7 ? 'Last day' : `Day ${String(day)} of 7`}</span>
        </header>
        <Days day={day} />
        {picks.length === 0 && (
          <p className={s.setup}>
            Set up this week’s targets
            <ChevronRight size={18} />
          </p>
        )}
        {total.targetMinutes > 0 && (
          <p className={s.total}>
            <b>
              {percent(total.countedMinutes, total.targetMinutes)}
              <small>%</small>
            </b>
            <span>
              {hoursText(total.countedMinutes)} of {hoursText(total.targetMinutes)}
              {total.unplannedMinutes > 0 && <em>{hoursText(total.unplannedMinutes)} unplanned</em>}
            </span>
          </p>
        )}
        {listed.length > 0 && (
          <ul className={s.picks}>
            {listed.slice(0, LISTED).map((t) => (
              <li key={t.id} data-main={t.main || undefined}>
                <span>{t.name}</span>
                <small>
                  {hoursText(t.focusedMinutes)} / {hoursText(t.minutes)}
                </small>
                <i style={{ '--done': `${String(share(t))}%` } as CSSProperties} />
              </li>
            ))}
          </ul>
        )}
        {more > 0 && <p className={s.more}>and {more} more</p>}
        {people.length > 0 && (
          <p className={s.people}>
            {people.map((t) => {
              const seen = data.people.find((p) => p.id === t.id)?.seen ?? false;
              return (
                <span
                  key={t.id}
                  className={s.face}
                  data-seen={seen || undefined}
                  title={`${t.name}: ${seen ? 'seen' : 'not seen yet'}`}
                >
                  {initials(t.name)}
                </span>
              );
            })}
          </p>
        )}
      </Link>
      <Offers offers={data.offers} week={data.week} />
      <footer>
        <Link to="/reflect/plan">Plan</Link>
        <Link to={`/reflect/week/${last.week}`} data-pending={last.pending || undefined}>
          Review last week
        </Link>
      </footer>
    </section>
  );
}
