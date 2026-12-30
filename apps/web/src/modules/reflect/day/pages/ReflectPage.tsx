import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { addDays, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { Landscape } from '../../../../shared/ui/Landscape';
import { Photos } from '../../album';
import * as capture from '../../capture';
import * as chronicle from '../../chronicle';
import * as commit from '../../commit';
import * as connect from '../../connect';
import { DidItComeTrue, OnThisDay } from '../components/LookBack';
import { PlannedActual } from '../components/PlannedActual';
import { WeekBanner } from '../components/WeekBanner';
import { skyAt, type Sky } from '../domain/sky';
import s from './reflect.module.css';

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options });
const weekdayName = format({ weekday: 'long' });
const dayName = format({ month: 'long', day: 'numeric', year: 'numeric' });
const monthName = format({ month: 'long', year: 'numeric' });
const at = (d: string) => new Date(`${d}T00:00:00Z`);
const isDate = (d: string | undefined): d is string =>
  d !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(at(d).getTime());

function shiftMonth(month: string, n: number): string {
  const d = at(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/** A month of days, each with a dot for how it felt and a bar for how much was tracked. */
function MonthPicker({ date, today }: { date: string; today: string }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const mood = capture.useDailyMood(first, last);
  const tracked = chronicle.useDailyTracked(first, last);
  const offset = (at(first).getUTCDay() + 6) % 7;
  const days = Array.from({ length: Number(last.slice(8)) }, (_, i) => addDays(first, i));
  return (
    <section className={s.month} aria-label="Pick a day">
      <header>
        <Button
          icon
          aria-label="Previous month"
          onClick={() => {
            setMonth(shiftMonth(month, -1));
          }}
        >
          <ChevronLeft size={16} />
        </Button>
        <b>{monthName.format(at(first))}</b>
        <Button
          icon
          aria-label="Next month"
          onClick={() => {
            setMonth(shiftMonth(month, 1));
          }}
        >
          <ChevronRight size={16} />
        </Button>
      </header>
      <div className={s.grid}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className={s.weekday}>
            {d}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad-${String(i)}`} />
        ))}
        {days.map((day) => {
          const tone = mood.get(day);
          const hours = (tracked.get(day) ?? 0) / 3_600_000;
          return (
            <Link
              key={day}
              to={`/reflect/${day}`}
              className={s.day}
              aria-label={day}
              aria-current={day === date ? 'date' : undefined}
              data-today={day === today || undefined}
              data-future={day > today || undefined}
            >
              {Number(day.slice(8))}
              <i
                className={s.mood}
                data-mood={
                  tone === undefined
                    ? undefined
                    : tone > 0.66
                      ? 'up'
                      : tone < -0.66
                        ? 'down'
                        : 'flat'
                }
              />
              {hours > 0 && (
                <i
                  className={s.tracked}
                  style={{ '--w': Math.min(1, hours / 10) } as CSSProperties}
                />
              )}
            </Link>
          );
        })}
      </div>
      <p className={s.legend}>Dot: how the day felt. Line: time tracked.</p>
    </section>
  );
}

/** One part of the day: a strip of landscape with its name on it, then its cards. */
function Chapter({
  sky,
  title,
  about,
  index,
  children,
}: {
  sky: Sky;
  title: string;
  about: string;
  index: number;
  children: ReactNode;
}) {
  return (
    <section className={`${s.chapter ?? ''} rise`} style={{ '--i': index } as CSSProperties}>
      <header className={s.banner} data-sky={sky}>
        <Landscape place={sky} />
        <div>
          <h2>{title}</h2>
          <p>{about}</p>
        </div>
      </header>
      <div className={s.cards}>{children}</div>
    </section>
  );
}

export function ReflectToday({ timezone }: { timezone: string }) {
  return <Navigate to={`/reflect/${todayIn(timezone)}`} replace />;
}

export function ReflectPage({
  timezone,
  notice,
}: {
  timezone: string;
  /** Something waiting elsewhere in the app, shown on today. */
  notice?: ReactNode;
}) {
  const { date } = useParams();
  const today = todayIn(timezone);
  if (!isDate(date)) return <Navigate to="/reflect" replace />;
  const future = date > today;
  // Today's sky follows the clock. Days gone by are remembered at dusk, days ahead start at dawn.
  const sky: Sky =
    date === today ? skyAt(zonedParts(new Date(), timezone).minutes) : future ? 'dawn' : 'dusk';
  return (
    <div className={s.page}>
      <header className={s.hero} data-sky={sky}>
        <Landscape place={sky} />
        <div className={s.head}>
          <div>
            <p>
              {date === today ? `Today, ${dayName.format(at(date))}` : dayName.format(at(date))}
            </p>
            <h1>{weekdayName.format(at(date))}</h1>
            {!future && <capture.DayMarkLine key={date} date={date} />}
          </div>
          <div className={s.nav}>
            <Link
              className={s.round}
              to={`/reflect/${addDays(date, -1)}`}
              aria-label="Previous day"
            >
              <ChevronLeft size={19} />
            </Link>
            {date !== today && (
              <Link className={s.pill} to={`/reflect/${today}`}>
                Today
              </Link>
            )}
            <Link className={s.round} to={`/reflect/${addDays(date, 1)}`} aria-label="Next day">
              <ChevronRight size={19} />
            </Link>
          </div>
        </div>
      </header>
      <aside className={s.side}>
        {date === today && (
          <div className={s.week}>
            <WeekBanner today={today} />
          </div>
        )}
        <MonthPicker key={date.slice(0, 7)} date={date} today={today} />
        {!future && <chronicle.DayTime date={date} />}
        {!future && <chronicle.FocusPanel from={date} to={date} />}
        <nav className={s.more} aria-label="Look back">
          <Link to="/reflect/plan">This week</Link>
          <Link to={`/reflect/week/${date}`}>Your week</Link>
          <Link to="/reflect/insights">Insights</Link>
        </nav>
      </aside>
      <div className={s.main}>
        {date === today && notice}
        {future && (
          <p className={s.ahead}>
            <Sparkles size={16} />
            This day hasn’t happened yet. You can plan it and pick its tasks.
          </p>
        )}
        <div className={s.chapters} key={date}>
          <Chapter index={0} sky="dawn" title="Start of day" about="What you’re walking into">
            <capture.DayPlan date={date} />
            <commit.DayTasks date={date} />
            <div className={s.wide}>
              <commit.DayCalendar date={date} />
            </div>
            {!future && <capture.DayMoment date={date} moment="start" />}
            {date === today && <DidItComeTrue />}
            {!future && <OnThisDay date={date} />}
          </Chapter>
          {!future && (
            <>
              <Chapter index={1} sky="day" title="During the day" about="Who and what filled it">
                <connect.DayInteractions date={date} />
                <capture.DayJournal date={date} />
                <capture.DayMoment date={date} moment="day" />
                <capture.DayEvents date={date} />
                <div className={s.wide}>
                  <Photos kind="day" targetId={date} />
                </div>
              </Chapter>
              <Chapter index={2} sky="night" title="End of day" about="What you’re left with">
                <PlannedActual date={date} />
                <capture.DayMoment date={date} moment="end" />
                <capture.DayProgress date={date} />
                <commit.DayDone date={date} />
              </Chapter>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
