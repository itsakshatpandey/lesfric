import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { todayIn } from '../../../../shared/lib/dates';
import {
  apiRange,
  periodSpan,
  RECENT,
  THIS_WEEK,
  weekPeriod,
  type Period,
} from '../../../../shared/lib/period';
import { PeriodPicker } from '../../../../shared/ui/PeriodPicker';
import { Pills } from '../../../../shared/ui/Pills';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Stats } from '../api/connect-api';
import { Avatar } from '../components/Avatar';
import { duration } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useStats } from '../hooks/queries';
import p from './connect-pages.module.css';
import s from './stats.module.css';

const mins = (m: number) => duration(m * 60_000);
const person = (id: string) => `/connect/people/${id}`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;

function Card({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className={`${p.panel ?? ''} rise`}>
      <div>
        <h3>{title}</h3>
        <p className={s.hint}>{hint}</p>
      </div>
      {children}
    </section>
  );
}

function YourPeople({ stats, period }: { stats: Stats; period: Period }) {
  const people = stats.people.filter((x) => x.minutes > 0).slice(0, 8);
  const max = Math.max(1, ...people.map((x) => x.minutes));
  const compared = period.unit !== 'all time' && period.unit !== RECENT;
  return (
    <Card
      title="Your people"
      hint={
        !compared
          ? `Time together, ${period.unit === RECENT ? 'since 1 December 2026' : 'over everything you have recorded'}`
          : `Time together, compared with the ${period.unit} before${period.offset === 0 ? ', up to the same day' : ''}`
      }
    >
      {people.length === 0 ? (
        <p className={p.muted}>No timed interactions in this period.</p>
      ) : (
        <ul className={s.rows}>
          {people.map((x) => {
            const change = x.minutes - x.previousMinutes;
            return (
              <li key={x.id}>
                <Link to={person(x.id)} className={s.row}>
                  <Avatar name={x.name} size={32} />
                  <span className={s.body}>
                    <span className={s.line}>
                      <b>{x.name}</b>
                      <span className="mono">{mins(x.minutes)}</span>
                    </span>
                    <span className={s.track}>
                      <i style={{ width: `${String((x.minutes / max) * 100)}%` }} />
                    </span>
                  </span>
                  {compared && (
                    <span className={`${s.delta ?? ''} mono`}>
                      {change > 0 && <ArrowUpRight size={14} />}
                      {change < 0 && <ArrowDownRight size={14} />}
                      {change === 0 ? 'same' : mins(Math.abs(change))}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const driftRanges = ['After December 2026', 'Past year'] as const;

function Drifting({ stats }: { stats: Stats }) {
  const [range, setRange] = useState<(typeof driftRanges)[number]>('After December 2026');
  const list = range === 'Past year' ? stats.drifting : stats.driftingRecent;
  return (
    <Card title="Drifting" hint="People it has been more than twice your usual gap since you saw">
      <div>
        <Pills label="Judged on" options={driftRanges} value={range} onChange={setRange} small />
      </div>
      {list.length === 0 ? (
        <p className={p.muted}>Nobody right now.</p>
      ) : (
        <ul className={`${s.rows ?? ''} ${s.scrolls ?? ''}`}>
          {list.map((x) => (
            <li key={x.id}>
              <Link to={person(x.id)} className={s.row}>
                <Avatar name={x.name} size={32} />
                <span className={s.body}>
                  <b>{x.name}</b>
                  <span className={s.small}>
                    You usually see them{' '}
                    {x.usualGapDays <= 1 ? 'every day' : `every ${String(x.usualGapDays)} days`}.
                    It’s been {x.daysSince}.
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OnYourMind({ stats }: { stats: Stats }) {
  return (
    <Card
      title="On your mind, not in your week"
      hint="People you wrote about but interacted with once or not at all"
    >
      {stats.onYourMind.length === 0 ? (
        <p className={p.muted}>Nobody in this period.</p>
      ) : (
        <ul className={s.rows}>
          {stats.onYourMind.map((x) => (
            <li key={x.id}>
              <Link to={person(x.id)} className={s.row}>
                <Avatar name={x.name} size={32} />
                <span className={s.body}>
                  <b>{x.name}</b>
                  <span className={s.small}>
                    {[
                      x.thoughts &&
                        `${String(x.thoughts)} ${x.thoughts === 1 ? 'thought' : 'thoughts'}`,
                      x.feelings &&
                        `${String(x.feelings)} ${x.feelings === 1 ? 'feeling' : 'feelings'}`,
                      x.minutes ? `${mins(x.minutes)} together` : 'no time together',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AloneVsTogether({ stats }: { stats: Stats }) {
  const t = stats.together;
  const share = t.trackedMinutes > 0 ? (t.togetherMinutes / t.trackedMinutes) * 100 : 0;
  const mood = (label: string, m: { average: number | null; days: number }) => (
    <div className={s.mood}>
      <span>{label}</span>
      <b className="mono">{m.average === null ? '–' : signed(m.average)}</b>
      <small>
        {m.days === 0
          ? 'no feelings logged'
          : `mood, from ${String(m.days)} ${m.days === 1 ? 'day' : 'days'}`}
      </small>
    </div>
  );
  return (
    <Card title="Alone vs together" hint="How much of your tracked time had someone in it">
      {t.trackedMinutes === 0 ? (
        <p className={p.muted}>Nothing tracked in this period.</p>
      ) : (
        <>
          <div className={s.share}>
            {share > 0 && <i style={{ flexGrow: share }} data-together />}
            {share < 100 && <i style={{ flexGrow: 100 - share }} />}
          </div>
          <div className={s.legend}>
            <span>
              <i data-together />
              With people <b className="mono">{mins(t.togetherMinutes)}</b> ({Math.round(share)}%)
            </span>
            <span>
              <i />
              Alone <b className="mono">{mins(t.trackedMinutes - t.togetherMinutes)}</b>
            </span>
          </div>
        </>
      )}
      <div className={s.moods}>
        {mood('Over 1h with people', t.moodWithPeople)}
        {mood('1h or less', t.moodAlone)}
      </div>
    </Card>
  );
}

function WhoForWhat({ stats }: { stats: Stats }) {
  const { categories, people } = stats.whoForWhat;
  // Only the categories someone actually spent time in get a column.
  const columns = categories
    .map((category, index) => ({ category, index }))
    .filter(({ index }) => people.some((x) => (x.minutes[index] ?? 0) > 0));
  const max = Math.max(1, ...people.flatMap((x) => x.minutes));
  return (
    <Card title="Who for what" hint="Time with each person, by the category it was tracked under">
      {people.length === 0 ? (
        <p className={p.muted}>Add people to your time entries and this fills in.</p>
      ) : (
        <div className={s.scroll}>
          <table className={s.heat}>
            <thead>
              <tr>
                <td />
                {columns.map(({ category }) => (
                  <th key={category.id ?? 'none'} scope="col">
                    {category.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((x) => (
                <tr key={x.id}>
                  <th scope="row">
                    <Link to={person(x.id)}>{x.name}</Link>
                  </th>
                  {columns.map(({ category, index }) => {
                    const value = x.minutes[index] ?? 0;
                    const strength = value === 0 ? 0 : 8 + (value / max) * 92;
                    return (
                      <td
                        key={category.id ?? 'none'}
                        className="mono"
                        data-strong={strength > 50 || undefined}
                        title={`${x.name} · ${category.name} · ${mins(value)}`}
                        style={
                          { '--strength': `${String(Math.round(strength))}%` } as CSSProperties
                        }
                      >
                        {value > 0 ? mins(value) : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function StatsPage({ week }: { week?: string }) {
  const { timezone, PeopleGraph } = useConnectDeps();
  const today = todayIn(timezone);
  const [period, setPeriod] = useState<Period>(() => (week ? weekPeriod(week, today) : THIS_WEEK));
  const stats = useStats(period.unit === RECENT ? 'new' : apiRange(period), period.offset);
  return (
    <>
      {!week && (
        <>
          <h1 className={`${p.title ?? ''} rise`}>Statistics</h1>
          <div className={p.toolbar}>
            <PeriodPicker value={period} onChange={setPeriod} today={today} recent />
          </div>
        </>
      )}
      <ErrorNote error={stats.error} />
      {period.unit === 'week' && <PeopleGraph week={periodSpan(period, today)?.from ?? today} />}
      {stats.data && (
        <div className={s.grid}>
          <YourPeople stats={stats.data} period={period} />
          <AloneVsTogether stats={stats.data} />
          <Drifting stats={stats.data} />
          <OnYourMind stats={stats.data} />
          <div className={s.wide}>
            <WhoForWhat stats={stats.data} />
          </div>
        </div>
      )}
    </>
  );
}
