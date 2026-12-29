import { StatPanels } from '../../../stats';
import { ChevronLeft } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { addDays, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import * as chronicle from '../../chronicle';
import { hoursText } from '../domain/format';
import {
  avoidedTasks,
  beforeBadDays,
  chapters,
  howGoalsFeel,
  intendedVsActual,
  liftsAndDrains,
  MIN_DAYS,
  MIN_SIDE,
  minutesPerTask,
  moodRhythm,
  sayVsDo,
  signed,
  type Bucket,
  type Factor,
} from '../domain/insights';
import { estimateRatio } from '../domain/review';
import { useChange } from '../hooks/review';
import { PlanDialog } from '../components/Plans';
import { useInsightsDeps } from '../hooks/insights-context';
import { useRecentSchedule, useToday, useYear } from '../hooks/queries';
import s from './insights.module.css';

function Panel({
  title,
  about,
  index,
  children,
}: {
  title: string;
  about: string;
  index: number;
  children: ReactNode;
}) {
  return (
    <section
      className={`${s.panel ?? ''} rise`}
      style={{ '--i': index } as CSSProperties}
      aria-label={title}
    >
      <h2>{title}</h2>
      <p className={s.about}>{about}</p>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className={s.empty}>{children}</p>;

const onDays = (f: Factor) =>
  f.kind === 'person' ? `On days you saw ${f.name}` : `On days with time on ${f.name}`;

const theDayBefore = (f: Factor) =>
  f.kind === 'person' ? `You had seen ${f.name}` : `You had spent time on ${f.name}`;

function Bars({ buckets }: { buckets: Bucket[] }) {
  return (
    <ul className={s.bars}>
      {buckets.map((b) => (
        <li key={b.label}>
          <span>{b.label}</span>
          <span className={s.track}>
            {b.average !== null && (
              <i
                data-down={b.average < 0 || undefined}
                style={{ '--w': Math.abs(b.average) / 4 } as CSSProperties}
              />
            )}
          </span>
          <span className="mono">{b.average === null ? '–' : signed(b.average)}</span>
          <small>{b.count}</small>
        </li>
      ))}
    </ul>
  );
}

/** What can be done about a task that keeps being put off. */
function AvoidedActions({ id, name, today }: { id: string; name: string; today: string }) {
  const [planning, setPlanning] = useState(false);
  const act = useChange(async (api, what: 'split' | 'drop') => {
    if (what === 'drop') await api.dropTask(id);
    else await api.putOnDay(id, today);
    await api.decide({
      goalId: null,
      action: what === 'drop' ? 'drop' : 'split',
      text: what === 'drop' ? `Dropped ${name}` : `Put ${name} on today to make a first step`,
      until: null,
    });
  });
  return (
    <span className={s.actions}>
      <Button
        disabled={act.isPending}
        onClick={() => {
          act.mutate('split');
        }}
      >
        Start small today
      </Button>
      <Button
        onClick={() => {
          setPlanning(true);
        }}
      >
        Give it a time
      </Button>
      <Button
        variant="ghost"
        disabled={act.isPending}
        onClick={() => {
          act.mutate('drop');
        }}
      >
        Drop
      </Button>
      <ErrorNote error={act.error} />
      {planning && (
        <PlanDialog
          about={{ label: name, goalId: null }}
          onClose={() => {
            setPlanning(false);
          }}
        />
      )}
    </span>
  );
}

const monthName = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

export function InsightsPage() {
  const { timezone } = useInsightsDeps();
  const today = useToday();
  const year = useYear({ sinceDecember: true });
  const schedule = useRecentSchedule();
  if (!year.data || !schedule.data) {
    return (
      <div className={s.page}>
        <ErrorNote error={year.error ?? schedule.error} />
      </div>
    );
  }
  const { records, days, names } = year.data;
  const moodDays = [...days.values()].filter((d) => d.mood !== null).length;
  const lifts = liftsAndDrains(days, names);
  const rhythm = moodRhythm(records.feelings, records.feelingTypes, timezone);
  const before = beforeBadDays(days, names);
  const sayDo = sayVsDo(days, records.goals, addDays(today, -29));
  const follow = intendedVsActual(schedule.data.scheduled, records.tasks, today, timezone);
  const avoided = avoidedTasks(
    schedule.data.scheduled,
    records.tasks,
    minutesPerTask(records.entries, Date.now()),
    today,
  );
  const feel = howGoalsFeel(days, names);
  const recent = [...days.values()].filter((d) => d.date >= addDays(today, -29));
  const allMinutes = recent.reduce((sum, d) => sum + d.ms, 0) / 60_000;
  const estimate = estimateRatio(
    schedule.data.scheduled,
    records.entries,
    (iso) => zonedParts(new Date(iso), timezone).date,
    today,
  );
  const months = chapters(days, names);
  const needMood = `Shows up once you have logged feelings on ${String(MIN_DAYS)} different days. You have ${String(moodDays)}.`;

  return (
    <div className={s.page}>
      <Link to="/reflect" className={s.back}>
        <ChevronLeft size={16} />
        Today
      </Link>
      <h1 className={`${s.title ?? ''} rise`}>Insights</h1>
      <p className={s.lead}>
        Computed from what you’ve recorded since December 2026, with feelings from the 10th. These
        are things that happened together, which isn’t the same as one causing the other.
      </p>
      <div className={s.grid}>
        <Panel
          index={0}
          title="What lifts you, what drains you"
          about="Average feeling on days with something, against days without it."
        >
          {moodDays < MIN_DAYS ? (
            <Empty>{needMood}</Empty>
          ) : lifts.length === 0 ? (
            <Empty>
              Nothing has {MIN_SIDE} days with it and {MIN_SIDE} without yet.
            </Empty>
          ) : (
            <ul className={s.rows}>
              {lifts.slice(0, 8).map((l) => (
                <li key={l.key}>
                  <span>
                    {onDays(l)}
                    <small>
                      {signed(l.with)} over {l.withDays} days · otherwise {signed(l.without)} over{' '}
                      {l.withoutDays}
                    </small>
                  </span>
                  <b className="mono" data-down={l.with < l.without || undefined}>
                    {signed(l.with - l.without)}
                  </b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          index={1}
          title="Mood by time and weekday"
          about="Feelings from −4 (bad) to +4 (good). The small number is how many."
        >
          {rhythm.days < MIN_DAYS ? (
            <Empty>{needMood}</Empty>
          ) : (
            <>
              <Bars buckets={rhythm.hours} />
              <hr className={s.rule} />
              <Bars buckets={rhythm.weekdays} />
            </>
          )}
        </Panel>
        <Panel
          index={2}
          title="Before a bad day"
          about="What was noticeably more or less common the day before your low days."
        >
          {moodDays < MIN_DAYS ? (
            <Empty>{needMood}</Empty>
          ) : before.length === 0 ? (
            <Empty>
              No clear difference yet. This needs at least {MIN_SIDE} low days and {MIN_SIDE}{' '}
              others.
            </Empty>
          ) : (
            <ul className={s.rows}>
              {before.slice(0, 6).map((p) => (
                <li key={p.key}>
                  <span>
                    {theDayBefore(p)}
                    <small>
                      before {Math.round(p.beforeBad * 100)}% of {p.badDays} low days · before{' '}
                      {Math.round(p.beforeOther * 100)}% of {p.otherDays} other days
                    </small>
                  </span>
                  <b className="mono" data-neutral>
                    {p.beforeBad > p.beforeOther ? 'more' : 'less'}
                  </b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          index={3}
          title="What you say, what you do"
          about="Your goals in priority order, with their share of your goal time in the last 30 days."
        >
          {sayDo.length === 0 ? (
            <Empty>No goals in play.</Empty>
          ) : (
            <ul className={s.shares}>
              {sayDo.map((g) => (
                <li key={g.id}>
                  <div>
                    <span>
                      {g.rank}. {g.name}
                    </span>
                    <span className="mono">
                      {Math.round(g.share * 100)}% · {hoursText(g.minutes)}
                      {allMinutes > 0
                        ? ` · ${String(Math.round((g.minutes / allMinutes) * 100))}% of all time`
                        : ''}
                    </span>
                  </div>
                  <span className={s.share}>
                    <i style={{ width: `${String(g.share * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          index={4}
          title="Intended and actual"
          about="Of the tasks you picked for a day, how many were done that day. Last 90 days, from December 2026."
        >
          {follow.planned === 0 ? (
            <Empty>Pick tasks for your days and this fills in once those days have passed.</Empty>
          ) : (
            <>
              <p className={s.big}>
                <b className="mono">{Math.round((follow.done / follow.planned) * 100)}%</b>
                <span>
                  {follow.done} of {follow.planned} done on the day
                </span>
              </p>
              <ul className={s.rows}>
                {follow.byLoad
                  .filter((b) => b.days > 0)
                  .map((b) => (
                    <li key={b.label}>
                      <span>
                        Days with {b.label}
                        <small>
                          {b.done} of {b.planned} done, over {b.days}{' '}
                          {b.days === 1 ? 'day' : 'days'}
                        </small>
                      </span>
                      <b className="mono">{Math.round((b.done / b.planned) * 100)}%</b>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </Panel>
        <Panel
          index={5}
          title="Tasks you might be avoiding"
          about="Picked for three or more days, still open, with under 30 minutes on them."
        >
          {avoided.length === 0 ? (
            <Empty>Nothing fits that right now.</Empty>
          ) : (
            <ul className={s.rows}>
              {avoided.map((t) => (
                <li key={t.id}>
                  <span>
                    {t.name}
                    <small>picked on {t.days} days</small>
                    <AvoidedActions id={t.id} name={t.name} today={today} />
                  </span>
                  <b className="mono">{hoursText(t.minutes)}</b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          index={8}
          title="Your time estimates"
          about="Time tracked next to the time you gave a task on the calendar."
        >
          {estimate ? (
            <p className={s.big}>
              <b className="mono">{estimate.ratio.toFixed(1)}×</b>
              <span>what you plan, over {estimate.samples} tasks</span>
            </p>
          ) : (
            <Empty>Needs five days where a task had a time and was tracked.</Empty>
          )}
        </Panel>
        <Panel
          index={6}
          title="How your goals feel"
          about="Average feeling on days you gave time to each goal."
        >
          {feel.length === 0 ? (
            <Empty>
              Needs {MIN_SIDE} days where you both worked on a goal and logged a feeling.
            </Empty>
          ) : (
            <ul className={s.rows}>
              {feel.map((g) => (
                <li key={g.id}>
                  <span>
                    {g.name}
                    <small>
                      {g.days} days · your days overall average {signed(g.overall)}
                    </small>
                  </span>
                  <b className="mono" data-down={g.average < 0 || undefined}>
                    {signed(g.average)}
                  </b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel index={7} title="Chapters" about="Month by month, with what changed sharply.">
          {months.length === 0 ? (
            <Empty>Nothing recorded yet.</Empty>
          ) : (
            <ul className={s.rows}>
              {months.map((m) => (
                <li key={m.month}>
                  <span>
                    {monthName.format(new Date(`${m.month}-01T00:00:00Z`))}
                    <small>
                      {[
                        `${String(m.hours)}h tracked`,
                        m.socialHours > 0 && `${String(m.socialHours)}h with people`,
                        m.top && `mostly ${m.top}`,
                        ...m.shifts,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <b className="mono">{m.mood === null ? '–' : signed(m.mood)}</b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <chronicle.FocusPanel from={addDays(today, -29)} to={today} />
      <StatPanels section="reflect" />
    </div>
  );
}
