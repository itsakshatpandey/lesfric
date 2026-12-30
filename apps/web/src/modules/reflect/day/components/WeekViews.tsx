import { addDays } from '../../../../shared/lib/dates';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useInsightsDeps } from '../hooks/insights-context';
import { useLocalDate } from '../hooks/queries';
import { useWeekReview } from '../hooks/review';
import { useWeekRecords } from '../hooks/week';
import { FeelingGraph } from './plan/FeelingGraph';
import { picksOf } from './plan/model';
import { WeekGraph } from './plan/WeekGraph';
import s from './plan/plan.module.css';

const INSET = { top: 14, right: 24, bottom: 64, left: 24 };

export function WeekFeelingGraph({ week }: { week: string }) {
  useInsightsDeps();
  const localDate = useLocalDate();
  const sunday = addDays(week, 6);
  const { data, error } = useWeekRecords(week, sunday);
  if (!data) return <ErrorNote error={error} />;
  return (
    <FeelingGraph
      feelings={data.records.feelings.filter((f) => {
        const d = localDate(f.at);
        return d >= week && d <= sunday;
      })}
      types={data.records.feelingTypes}
      people={data.names.people}
      dayOf={(iso) => Math.round((Date.parse(localDate(iso)) - Date.parse(week)) / 86_400_000)}
    />
  );
}

/** You in the middle, and whoever you saw or picked that week around you. */
export function WeekPeopleGraph({ week }: { week: string }) {
  const { data, error } = useWeekReview(week);
  if (!data) return <ErrorNote error={error} />;
  const picked = new Set(picksOf(data).map((t) => t.id));
  const people = data.people
    .filter((p) => p.seen || picked.has(p.id))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, window.innerWidth < 720 ? 14 : 22);
  if (people.length === 0) return null;
  return (
    <section className={s.planner} data-people aria-label="People this week">
      <div className={s.canvas}>
        <WeekGraph
          key={week}
          review={data}
          goals={[]}
          people={people}
          past
          selected={null}
          inset={INSET}
          onGoal={() => undefined}
          onPerson={() => undefined}
        />
      </div>
    </section>
  );
}
