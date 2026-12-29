import type { WeekChoice, WeekPerson, WeekReview } from '@lesfric/contracts';
import { Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErrorNote } from '../../../../../shared/ui/ErrorNote';
import { hoursText } from '../../domain/format';
import { asOf, dayNames, dayStory, percent } from '../../domain/review';
import { useChange } from '../../hooks/review';
import { picksOf, reducedMotion } from './model';
import { useTween } from './useTween';
import { WeekGraph } from './WeekGraph';
import s from './plan.module.css';

const INSET = { top: 14, right: 24, bottom: 64, left: 24 };
const DAY_MS = 1100;

function Score({ review }: { review: WeekReview }) {
  const { total } = review;
  const share = useTween(percent(total.countedMinutes, total.targetMinutes));
  const counted = useTween(total.countedMinutes);
  const unplanned = useTween(total.unplannedMinutes);
  return (
    <div className={s.score}>
      {total.targetMinutes > 0 && (
        <>
          <b>
            {share}
            <i>%</i>
          </b>
          <span>
            {hoursText(counted)} of {hoursText(total.targetMinutes)}
          </span>
        </>
      )}
      {total.unplannedMinutes > 0 && <span data-off>{hoursText(unplanned)} unplanned</span>}
    </div>
  );
}

/** The week played back on the same graph it was planned on, a day at a time. */
export function ReviewStage({
  review,
  thisWeek,
  days,
  children,
}: {
  review: WeekReview;
  thisWeek: string;
  /** How many of its days have happened. */
  days: number;
  children: ReactNode;
}) {
  const [day, setDay] = useState(() => (reducedMotion() ? days : 0));
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [tapped, setTapped] = useState<WeekChoice | WeekPerson | null>(null);
  const plan = useChange((api, what: WeekChoice | WeekPerson) =>
    api.setTarget(
      what.id,
      thisWeek,
      'byDay' in what
        ? {
            kind: 'goal',
            minutes: Math.max(30, Math.round(what.focusedMinutes / 30) * 30),
          }
        : { kind: 'person' },
    ),
  );

  useEffect(() => {
    if (!playing) return;
    if (day >= days) {
      setPlaying(false);
      return;
    }
    const next = window.setTimeout(
      () => {
        setDay(day + 1);
      },
      day === 0 ? 700 : DAY_MS,
    );
    return () => {
      window.clearTimeout(next);
    };
  }, [playing, day, days]);

  const { goals: all, people: everyone } = review;
  const picked = useMemo(() => new Set(picksOf(review).map((t) => t.id)), [review]);
  const live = useMemo(() => {
    const byId = new Map(all.map((g) => [g.id, g]));
    const rootOf = (g: WeekChoice): string => {
      const parent = g.parentId ? byId.get(g.parentId) : undefined;
      return parent ? rootOf(parent) : g.id;
    };
    const used = (g: WeekChoice) =>
      g.focusedMinutes > 0 ||
      picked.has(g.id) ||
      (g.categoryId !== null && picked.has(g.categoryId));
    const roots = new Set(all.filter(used).map(rootOf));
    return new Set(all.filter((g) => roots.has(rootOf(g))).map((g) => g.id));
  }, [all, picked]);
  const around = useMemo(
    () =>
      new Set(
        everyone
          .filter((p) => p.seen || picked.has(p.id))
          .sort(
            (a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id)) || b.minutes - a.minutes,
          )
          .slice(0, window.innerWidth < 720 ? 14 : 22)
          .map((p) => p.id),
      ),
    [everyone, picked],
  );
  const now = useMemo(() => asOf(review, day), [review, day]);
  const goals = useMemo(() => now.goals.filter((g) => live.has(g.id)), [now, live]);
  const people = useMemo(() => now.people.filter((p) => around.has(p.id)), [now, around]);

  const story = day > 0 ? dayStory(review, day) : null;
  const most = Math.max(60, ...review.days.map((d) => d.planned + d.unplanned));
  const show = (to: number) => {
    setPlaying(false);
    setDay(to);
  };
  const again =
    tapped !== null &&
    !picked.has(tapped.id) &&
    ('byDay' in tapped ? tapped.focusedMinutes > 0 : tapped.seen);

  return (
    <section className={s.planner} aria-label="The week, day by day">
      <div className={s.top}>
        <div className={s.title}>{children}</div>
        <Score review={now} />
      </div>
      <div className={s.canvas}>
        {goals.length > 0 || people.length > 0 ? (
          <WeekGraph
            review={now}
            goals={goals}
            people={people}
            past
            selected={tapped?.id ?? null}
            inset={INSET}
            onGoal={(goal) => {
              plan.reset();
              setTapped(all.find((g) => g.id === goal.id) ?? null);
            }}
            onPerson={(person) => {
              plan.reset();
              setTapped(everyone.find((p) => p.id === person.id) ?? null);
            }}
          />
        ) : (
          <p className={s.nothing}>Nothing was planned or tracked this week.</p>
        )}
        {tapped && again && (
          <p className={s.toast} role="status">
            {tapped.name}
            <small>
              {'byDay' in tapped ? `${hoursText(tapped.focusedMinutes)} unplanned` : 'not picked'}
            </small>
            {plan.isSuccess ? (
              <span>Added to this week</span>
            ) : (
              <button
                type="button"
                disabled={plan.isPending}
                onClick={() => {
                  plan.mutate(tapped);
                }}
              >
                Plan it this week
              </button>
            )}
          </p>
        )}
      </div>
      <div className={s.dock} data-replay>
        <p key={day} className={s.story} aria-live="polite">
          {story === null ? (
            'Monday morning'
          ) : (
            <>
              <b>{dayNames[day - 1]}</b>
              {story.goals.length === 0 && story.people.length === 0 && ' nothing on your goals'}
              {story.goals
                .slice(0, 3)
                .map((g) => `${g.name} ${hoursText(g.minutes)}`)
                .join(', ')}
              {story.people.length > 0 && (
                <small>
                  with {story.people.slice(0, 3).join(', ')}
                  {story.people.length > 3 ? ` and ${String(story.people.length - 3)} more` : ''}
                </small>
              )}
            </>
          )}
        </p>
        <div className={s.scrub}>
          <button
            type="button"
            className={s.play}
            aria-label={playing ? 'Pause' : 'Play the week'}
            onClick={() => {
              if (!playing && day >= days) setDay(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          {review.days.map((d, i) => (
            <button
              key={dayNames[i]}
              type="button"
              className={s.day}
              disabled={i >= days}
              data-past={i < day || undefined}
              aria-pressed={i + 1 === day}
              aria-label={`${dayNames[i] ?? ''}: ${hoursText(d.planned)} planned, ${hoursText(d.unplanned)} unplanned`}
              onClick={() => {
                show(i + 1);
              }}
            >
              <span>
                <i data-off style={{ height: `${String((d.unplanned / most) * 100)}%` }} />
                <i style={{ height: `${String((d.planned / most) * 100)}%` }} />
              </span>
              {dayNames[i]}
            </button>
          ))}
        </div>
      </div>
      <ErrorNote error={plan.error} />
    </section>
  );
}
