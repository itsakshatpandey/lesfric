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

/** How far through the week it is, from 0 to 1: the days gone and the hours of today. */
function elapsed(day: number, over: boolean) {
  if (over) return 1;
  const now = new Date();
  return (day - 1 + (now.getHours() + now.getMinutes() / 60) / 24) / 7;
}

/** One line for the week: filled as far as the targets are met, with a mark at where today is. */
function Meter({ done, at }: { done: number | null; at: number }) {
  const gone = Math.round(at * 100);
  return (
    <div
      className={s.meter}
      role="img"
      aria-label={`${done === null ? '' : `${String(done)}% done, `}${String(gone)}% of the week gone`}
      style={{ '--done': `${String(done ?? 0)}%`, '--at': `${String(at * 100)}%` } as CSSProperties}
    >
      <i />
      <em />
    </div>
  );
}

/** Whether the work is keeping up with the week. */
function pace(done: number, at: number) {
  const behind = Math.round(at * 100) - done;
  if (done >= 100) return 'All of it done';
  if (Math.abs(behind) <= 3) return 'On pace';
  return behind > 0
    ? `${String(behind)}% behind the week`
    : `${String(-behind)}% ahead of the week`;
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
        <Meter
          done={total.targetMinutes > 0 ? percent(total.countedMinutes, total.targetMinutes) : null}
          at={elapsed(day, false)}
        />
        {total.targetMinutes > 0 && (
          <p className={s.pace}>
            {pace(percent(total.countedMinutes, total.targetMinutes), elapsed(day, false))}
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
