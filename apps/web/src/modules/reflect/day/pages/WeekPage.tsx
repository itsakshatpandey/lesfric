import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Pills } from '../../../../shared/ui/Pills';
import * as chronicle from '../../chronicle';
import { hoursText } from '../domain/format';
import { signed } from '../domain/insights';
import { FeelingGraph } from '../components/plan/FeelingGraph';
import { ReviewStage } from '../components/plan/ReviewStage';
import { WrittenResults } from '../components/plan/WrittenPlans';
import { dayLabel, Distractions, Thoughts } from '../components/WeekMore';
import { PeopleResults, WeekResults } from '../components/WeekResults';
import { useInsightsDeps } from '../hooks/insights-context';
import { useLocalDate, useToday } from '../hooks/queries';
import { useChange, useWeekReview } from '../hooks/review';
import { useWeekRecords } from '../hooks/week';
import s from './week.module.css';

const list = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

/** The names of what was felt about each person. */
function feelingsAbout(
  feelings: readonly { feelingTypeId: string; personIds: string[] }[],
  names: ReadonlyMap<string, string>,
) {
  const out = new Map<string, string[]>();
  for (const f of feelings) {
    const name = names.get(f.feelingTypeId);
    if (!name) continue;
    for (const id of f.personIds) out.set(id, [...(out.get(id) ?? []), name]);
  }
  return out;
}

/** Each part of the app's statistics for one week, given its Monday. */
export type WeekSections = Record<string, (week: string) => ReactNode>;

/** A week, written up from what was recorded in it. */
export function WeekPage({ sections }: { sections: WeekSections }) {
  const { date = '' } = useParams();
  const today = useToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return <Navigate to={`/reflect/week/${today}`} replace />;
  }
  return <Letter date={date} today={today} sections={sections} />;
}

function Letter({
  date,
  today,
  sections,
}: {
  date: string;
  today: string;
  sections: WeekSections;
}) {
  const [query, setQuery] = useSearchParams();
  useInsightsDeps();
  const localDate = useLocalDate();
  const monday = addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  const sunday = addDays(monday, 6);
  const week = useWeekRecords(monday, sunday);
  const review = useWeekReview(monday);
  const navigate = useNavigate();
  const finish = useChange<undefined>((api) => api.finishReview(monday));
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

  const inThisWeek = data
    ? {
        feelings: data.records.feelings.filter((f) => inWeek(localDate(f.at))),
        thoughts: data.records.thoughts.filter((t) => inWeek(localDate(t.at))),
      }
    : null;
  const heading = (
    <>
      <div>
        <p>
          {shortDate(monday, today)} – {shortDate(sunday, today)}
        </p>
        <h1>Your week</h1>
      </div>
      <nav aria-label="Weeks">
        <Link
          to={{ pathname: `/reflect/week/${addDays(monday, -7)}`, search: query.toString() }}
          aria-label="Previous week"
        >
          <ChevronLeft size={18} />
        </Link>
        {sunday < today && (
          <Link
            to={{ pathname: `/reflect/week/${addDays(monday, 7)}`, search: query.toString() }}
            aria-label="Next week"
          >
            <ChevronRight size={18} />
          </Link>
        )}
      </nav>
    </>
  );

  const tabs = ['review', ...Object.keys(sections)];
  const tab = tabs.find((t) => t === query.get('tab')) ?? 'review';
  const picker = (
    <div className={s.tabs}>
      <Pills
        label="Part of the week"
        options={tabs}
        value={tab}
        onChange={(t) => {
          setQuery(t === 'review' ? {} : { tab: t }, { replace: true });
        }}
      />
    </div>
  );
  const section = sections[tab];
  if (section) {
    return (
      <div className={`${s.page ?? ''} ${s.wide ?? ''}`}>
        <div className={s.head}>{heading}</div>
        {picker}
        <div key={`${tab}-${monday}`}>{section(monday)}</div>
      </div>
    );
  }

  return (
    <div className={`${s.page ?? ''} ${s.wide ?? ''}`}>
      {picker}
      <ErrorNote error={review.error} />
      {review.data && (
        // A new week starts its own replay.
        <ReviewStage
          key={monday}
          review={review.data}
          thisWeek={addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))}
          days={review.data.day}
        >
          {heading}
        </ReviewStage>
      )}
      <div className={s.grid}>
        <div>
          {review.data && <WeekResults review={review.data} today={today} localDate={localDate} />}
          {review.data && <WrittenResults review={review.data} />}
          <chronicle.FocusPanel from={monday} to={sunday} />
        </div>
        <div>
          {body}
          {review.data && (
            <PeopleResults
              review={review.data}
              feelings={feelingsAbout(
                inThisWeek?.feelings ?? [],
                new Map(data?.records.feelingTypes.map((t) => [t.id, t.name])),
              )}
            />
          )}
          <Distractions from={monday} to={sunday} />
        </div>
        {data && inThisWeek && (
          <section>
            <FeelingGraph
              feelings={inThisWeek.feelings}
              types={data.records.feelingTypes}
              people={data.names.people}
              dayOf={(iso) =>
                Math.round((Date.parse(localDate(iso)) - Date.parse(monday)) / 86_400_000)
              }
            />
            <Thoughts thoughts={inThisWeek.thoughts} day={dayLabel(localDate, today)} />
            {/* A week can be closed once it is over. */}
            {sunday < today && (
              <Button
                variant="primary"
                disabled={finish.isPending}
                onClick={() => {
                  finish.mutate(undefined, {
                    onSuccess: () => {
                      void navigate('/reflect/plan');
                    },
                  });
                }}
              >
                <Check size={16} />
                Finish review and plan this week
              </Button>
            )}
            <ErrorNote error={finish.error} />
          </section>
        )}
      </div>
    </div>
  );
}
