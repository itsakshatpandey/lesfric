import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import * as chronicle from '../../chronicle';
import { hoursText } from '../domain/format';
import { signed } from '../domain/insights';
import { WeeklyReview } from '../components/WeeklyReview';
import { useInsightsDeps } from '../hooks/insights-context';
import { useLocalDate, useToday } from '../hooks/queries';
import { useWeekRecords } from '../hooks/week';
import s from './week.module.css';

const list = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

/** A week, written up from what was recorded in it. */
export function WeekPage() {
  const { date = '' } = useParams();
  const today = useToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return <Navigate to={`/reflect/week/${today}`} replace />;
  }
  return <Letter date={date} today={today} />;
}

function Letter({ date, today }: { date: string; today: string }) {
  useInsightsDeps();
  const localDate = useLocalDate();
  const monday = addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  const sunday = addDays(monday, 6);
  const week = useWeekRecords(monday, sunday);
  const inWeek = (d: string) => d >= monday && d <= sunday;

  const data = week.data;
  let body = <ErrorNote error={week.error} />;
  if (data) {
    const { records: r, names, days, calendar } = data;
    const weekDays = [...days.values()].filter((d) => inWeek(d.date));
    const minutes = Math.round(weekDays.reduce((sum, d) => sum + d.ms, 0) / 60_000);
    const goals = new Map<string, number>();
    const people = new Set<string>();
    for (const d of weekDays) {
      for (const [id, ms] of d.goals) goals.set(id, (goals.get(id) ?? 0) + ms);
      for (const id of d.people) people.add(id);
    }
    const topGoals = [...goals]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .flatMap(([id, ms]) => {
        const name = names.goals.get(id);
        return name ? [`${name} (${hoursText(Math.round(ms / 60_000))})`] : [];
      });
    const oneOffs = r.tasks.filter((t) => t.completedAt && inWeek(localDate(t.completedAt)));
    const repeats = calendar.recurring.filter((x) => x.done);
    const completed = oneOffs.length + repeats.length;
    const moods = weekDays.flatMap((d) => (d.mood === null ? [] : [d.mood]));
    const mood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null;
    const events = r.events.filter((e) => inWeek(localDate(e.at))).reverse();
    const progress = r.progress.filter((p) => inWeek(p.date)).reverse();
    const seen = [...people].flatMap((id) => names.people.get(id) ?? []);

    body = (
      <article className={`${s.letter ?? ''} rise`} data-testid="week-letter">
        <p>
          {minutes === 0
            ? 'You didn’t track any time this week.'
            : `You tracked ${hoursText(minutes)} this week.`}
          {topGoals.length > 0 && ` Most of your goal time went to ${list(topGoals)}.`}
        </p>
        <p>
          {completed === 0
            ? 'No tasks were completed.'
            : `You completed ${String(completed)} ${completed === 1 ? 'task' : 'tasks'}, counting every time a repeating one was done.`}
          {oneOffs.length > 0 && ` Finished: ${list(oneOffs.map((t) => t.name))}.`}
        </p>
        {progress.length > 0 && (
          <>
            <h2>What moved forward</h2>
            <ul>
              {progress.map((p) => (
                <li key={p.id}>{p.text}</li>
              ))}
            </ul>
          </>
        )}
        {events.length > 0 && (
          <>
            <h2>What happened</h2>
            <ul>
              {events.map((e) => (
                <li key={e.id}>
                  <span>{shortDate(localDate(e.at), today)}</span> {e.description}
                </li>
              ))}
            </ul>
          </>
        )}
        {seen.length > 0 && <p>You spent some of it with {list(seen)}.</p>}
        <p>
          {mood === null
            ? 'You didn’t log how you felt.'
            : `You logged feelings on ${String(moods.length)} ${moods.length === 1 ? 'day' : 'days'}, averaging ${signed(mood)} on a scale of −4 to +4.`}
        </p>
      </article>
    );
  }

  return (
    <div className={s.page}>
      <Link to="/reflect" className={s.back}>
        <ChevronLeft size={16} />
        Today
      </Link>
      <header className={s.head}>
        <div>
          <p>
            {shortDate(monday, today)} – {shortDate(sunday, today)}
          </p>
          <h1>Your week</h1>
        </div>
        <div className={s.nav}>
          <Link to={`/reflect/week/${addDays(monday, -7)}`} aria-label="Previous week">
            <ChevronLeft size={19} />
          </Link>
          {sunday < today && (
            <Link to={`/reflect/week/${addDays(monday, 7)}`} aria-label="Next week">
              <ChevronRight size={19} />
            </Link>
          )}
        </div>
      </header>
      {body}
      <WeeklyReview week={monday} />
      <chronicle.FocusPanel from={monday} to={sunday} />
    </div>
  );
}
