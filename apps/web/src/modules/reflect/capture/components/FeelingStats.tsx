import { useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../../../../shared/lib/cx';
import { shortDate } from '../../../../shared/lib/dates';
import type { FeelingType } from '../api/capture-api';
import {
  timeBlocks,
  weekdays,
  type Average,
  type FeelingStats as Stats,
  type OverTime,
  type Unit,
} from '../domain/feeling-stats';
import { toneLabel } from '../domain/feelings';
import { useCaptureDeps } from '../hooks/capture-context';
import s from './feeling-stats.module.css';

const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}`;
const wholeTone = (n: number) => `${n > 0 ? '+' : ''}${String(n)}`;
const percent = (n: number) => `${String(Math.round(n * 100))}%`;
const times = (n: number) => (n === 1 ? 'once' : `${String(n)} times`);
/** Fewer than this says more about one day than about a habit. */
const ENOUGH = 3;

const month = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  year: '2-digit',
});

function bucketName(from: string, unit: Unit, today: string): string {
  if (unit === 'year') return from.slice(0, 4);
  if (unit === 'month') return month.format(new Date(`${from}T00:00:00Z`)).replace(' ', ' ’');
  return (unit === 'week' ? 'Week of ' : '') + shortDate(from, today);
}

/** The highest and lowest of those with enough behind them, if they differ. */
function extremes(list: readonly Average[]) {
  const solid = list
    .filter((x) => x.count >= ENOUGH && x.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
  const high = solid[0];
  const low = solid.at(-1);
  return high && low && (high.average ?? 0) - (low.average ?? 0) >= 0.5 ? { high, low } : null;
}

function Panel({
  title,
  note,
  wide,
  children,
}: {
  title: string;
  note?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cx(s.panel, wide && s.wide, 'rise')} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {note && <span>{note}</span>}
      </header>
      {children}
    </section>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={s.figure}>
      <span>{label}</span>
      <b className="mono">{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

/** A column a bucket. `mood` rises or falls from the middle; `count` stacks the three kinds. */
function Columns({
  data,
  unit,
  today,
  show,
}: {
  data: OverTime[];
  unit: Unit;
  today: string;
  show: 'mood' | 'count';
}) {
  const [active, setActive] = useState<OverTime | null>(null);
  const most = Math.max(1, ...data.map((b) => b.count));
  const describe = (b: OverTime) => {
    const name = bucketName(b.label, unit, today);
    if (b.average === null) return `${name} · nothing logged`;
    return show === 'mood'
      ? `${name} · ${signed(b.average)} (${toneLabel(b.average)}), from ${String(b.count)}`
      : `${name} · ${String(b.positive)} good, ${String(b.neutral)} neutral, ${String(b.negative)} bad`;
  };
  const first = data[0];
  const last = data.at(-1);
  return (
    <>
      <p className={s.readout}>
        {active ? describe(active) : show === 'mood' ? '−4 to +4' : `most: ${String(most)}`}
      </p>
      <div
        className={show === 'mood' ? s.mood : s.counts}
        onPointerLeave={() => {
          setActive(null);
        }}
      >
        {data.map((b) => (
          <div
            key={b.from}
            title={describe(b)}
            onPointerEnter={() => {
              setActive(b);
            }}
          >
            {show === 'mood' ? (
              b.average !== null && (
                <i
                  data-kind={b.average < 0 ? 'negative' : b.average > 0 ? 'positive' : 'neutral'}
                  style={{ height: `${String(Math.max(1.5, (Math.abs(b.average) / 4) * 50))}%` }}
                />
              )
            ) : (
              <span style={{ height: `${String((b.count / most) * 100)}%` }}>
                {(['positive', 'neutral', 'negative'] as const).map(
                  (kind) =>
                    b[kind] > 0 && <i key={kind} data-kind={kind} style={{ flexGrow: b[kind] }} />,
                )}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className={s.axis}>
        <span>{first && bucketName(first.label, unit, today)}</span>
        <span>{data.length > 1 && last && bucketName(last.label, unit, today)}</span>
      </div>
    </>
  );
}

/** Average mood for each of a few named things, either side of neutral. */
function MoodRows({ rows }: { rows: readonly Average[] }) {
  return (
    <ul className={s.rows}>
      {rows.map((r) => (
        <li key={r.label}>
          <span>{r.label}</span>
          <span className={s.track}>
            {r.average !== null && (
              <i
                data-kind={r.average < 0 ? 'negative' : 'positive'}
                style={{ '--w': Math.abs(r.average) / 4 } as CSSProperties}
              />
            )}
          </span>
          <b className="mono">{r.average === null ? '–' : signed(r.average)}</b>
          <small className="mono">{r.count}</small>
        </li>
      ))}
    </ul>
  );
}

export function FeelingStats({
  stats,
  types,
  today,
  compare,
  selected,
  onSelect,
}: {
  stats: Stats;
  types: readonly FeelingType[];
  today: string;
  /** Whether there is a period before to compare with. */
  compare: boolean;
  /** The feeling the track below is narrowed to. */
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { PersonNames } = useCaptureDeps();
  const type = (id: string) => types.find((t) => t.id === id);
  const dot = (id: string) => (
    <i className={s.dot} style={{ background: type(id)?.color }} aria-hidden="true" />
  );
  const name = (id: string) => type(id)?.name ?? 'Feeling';
  const { average, previousAverage, total, previousTotal, unit } = {
    ...stats,
    unit: stats.overTime.unit,
  };
  const most = stats.types[0]?.count ?? 1;
  const busiest = Math.max(1, ...stats.heat.flat());

  const notes: string[] = [];
  const top = stats.types[0];
  if (top && total >= ENOUGH) {
    notes.push(`${name(top.id)} is what you felt most: ${percent(top.share)} of everything.`);
  }
  if (compare && average !== null && previousAverage !== null && previousTotal >= ENOUGH) {
    const change = average - previousAverage;
    if (Math.abs(change) >= 0.5) {
      notes.push(
        `Your mood is ${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)} on the period before.`,
      );
    }
    const rose = [...stats.types].sort((a, b) => b.count - b.previous - (a.count - a.previous))[0];
    if (rose && rose.count - rose.previous >= ENOUGH) {
      notes.push(
        `${name(rose.id)} came up more: ${times(rose.count)}, against ${String(rose.previous)} before.`,
      );
    }
  }
  const day = extremes(stats.weekdays);
  if (day) {
    notes.push(
      `${day.high.label} tends to be your best weekday (${signed(day.high.average ?? 0)}) and ${day.low.label} your hardest (${signed(day.low.average ?? 0)}).`,
    );
  }
  const hour = extremes(stats.times);
  if (hour) {
    notes.push(
      `You feel best between ${hour.high.label} and worst between ${hour.low.label} (hours of the day).`,
    );
  }
  if (stats.recovery) {
    notes.push(
      `After a bad feeling, the next one (within a day) was good ${percent(stats.recovery.share)} of the time, out of ${String(stats.recovery.lows)}.`,
    );
  }

  return (
    <div className={s.stats}>
      <div className={s.figures}>
        <Figure
          label="Average mood"
          value={average === null ? '–' : signed(average)}
          note={
            average === null
              ? undefined
              : compare && previousAverage !== null
                ? `${toneLabel(average)} · was ${signed(previousAverage)}`
                : toneLabel(average)
          }
        />
        <Figure
          label="Feelings logged"
          value={String(total)}
          note={compare ? `${String(previousTotal)} the period before` : undefined}
        />
        <Figure
          label="Days with a feeling"
          value={`${String(stats.daysLogged)} / ${String(stats.days)}`}
          note={`${stats.perDay.toFixed(1)} on each of them`}
        />
        <Figure
          label="Good · neutral · bad"
          value={percent(stats.positive)}
          note={`${percent(stats.neutral)} neutral · ${percent(stats.negative)} bad`}
        />
        <Figure
          label="Ups and downs"
          value={stats.swing === null ? '–' : stats.swing.toFixed(1)}
          note="typical distance from average"
        />
        <Figure
          label="Longest run"
          value={`${String(stats.streak)} ${stats.streak === 1 ? 'day' : 'days'}`}
          note="logged in a row"
        />
      </div>

      <div className={s.grid}>
        {notes.length > 0 && (
          <Panel title="What stands out" wide>
            <ul className={s.notes}>
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
              {stats.best && stats.worst && (
                <li>
                  Best day: {shortDate(stats.best.date, today)} ({signed(stats.best.average)}).
                  Hardest: {shortDate(stats.worst.date, today)} ({signed(stats.worst.average)}).
                </li>
              )}
            </ul>
          </Panel>
        )}
        <Panel title={`Mood by ${unit}`}>
          <Columns data={stats.overTime.buckets} unit={unit} today={today} show="mood" />
        </Panel>
        <Panel
          title={`Feelings per ${unit}`}
          note={
            <span className={s.legend}>
              <i data-kind="positive" /> good <i data-kind="neutral" /> neutral{' '}
              <i data-kind="negative" /> bad
            </span>
          }
        >
          <Columns data={stats.overTime.buckets} unit={unit} today={today} show="count" />
        </Panel>

        <Panel title="Each feeling" note="pick one to narrow the track below" wide>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Feeling</th>
                  <th scope="col">Times</th>
                  <th scope="col">Share</th>
                  {compare && <th scope="col">Before</th>}
                  <th scope="col">How often</th>
                  <th scope="col">Usual weekday</th>
                  <th scope="col">Usual time</th>
                  <th scope="col">Last</th>
                </tr>
              </thead>
              <tbody>
                {stats.types.map((t) => (
                  <tr key={t.id}>
                    <th scope="row">
                      <button
                        type="button"
                        aria-pressed={t.id === selected}
                        onClick={() => {
                          onSelect(t.id === selected ? null : t.id);
                        }}
                      >
                        {dot(t.id)}
                        {name(t.id)}
                        <small>{wholeTone(type(t.id)?.tone ?? 0)}</small>
                      </button>
                    </th>
                    <td className="mono">
                      {t.count}
                      <span className={s.bar}>
                        <i
                          style={{
                            width: `${String((t.count / most) * 100)}%`,
                            background: type(t.id)?.color,
                          }}
                        />
                      </span>
                    </td>
                    <td className="mono">{percent(t.share)}</td>
                    {compare && <td className="mono">{t.previous}</td>}
                    <td>
                      {t.everyDays === null
                        ? '–'
                        : t.everyDays <= 1
                          ? 'daily'
                          : `every ${String(Math.round(t.everyDays))} days`}
                    </td>
                    <td>{t.weekday ?? '–'}</td>
                    <td className="mono">{t.time ?? '–'}</td>
                    <td>{shortDate(t.last, today)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Mood by weekday" note="the small number is how many">
          <MoodRows rows={stats.weekdays} />
        </Panel>
        <Panel title="Mood by time of day">
          <MoodRows rows={stats.times} />
          {stats.untimed > 0 && (
            <p className={s.hint}>
              Leaves out {stats.untimed} feelings imported from notes that had a date but no time.
            </p>
          )}
        </Panel>

        <Panel title="When you log them" note="darker means more">
          <div className={s.heat}>
            {stats.heat.map((row, d) => (
              <div key={weekdays[d]}>
                <span>{weekdays[d]}</span>
                {row.map((count, i) => (
                  <i
                    key={timeBlocks[i]}
                    title={`${weekdays[d] ?? ''} ${timeBlocks[i] ?? ''} · ${String(count)}`}
                    style={
                      { '--heat': count ? 0.15 + 0.85 * (count / busiest) : 0 } as CSSProperties
                    }
                  />
                ))}
              </div>
            ))}
            <div>
              <span />
              {timeBlocks.map((b) => (
                <small key={b}>{b.slice(0, 2)}</small>
              ))}
            </div>
          </div>
        </Panel>
        <Panel title="Part of the day, and what it was about">
          <MoodRows rows={stats.moments} />
          <hr className={s.rule} />
          <MoodRows rows={stats.about} />
        </Panel>

        <Panel title="Who they were about">
          {stats.people.length === 0 ? (
            <p className={s.hint}>No feelings about anyone in this period.</p>
          ) : (
            <ul className={s.people}>
              {stats.people.slice(0, 10).map((p) => (
                <li key={p.id}>
                  <PersonNames ids={[p.id]} />
                  <span>
                    {dot(p.top)}
                    mostly {name(p.top)}
                  </span>
                  <small className="mono">{p.count}</small>
                  <b className="mono">{signed(p.average)}</b>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="What follows what" note="on the same day">
          {stats.follows.length === 0 ? (
            <p className={s.hint}>No pair of feelings has repeated yet.</p>
          ) : (
            <ul className={s.follows}>
              {stats.follows.map((f) => (
                <li key={`${f.from} ${f.to}`}>
                  <span>
                    {dot(f.from)}
                    {name(f.from)} → {dot(f.to)}
                    {name(f.to)}
                  </span>
                  <small className="mono">{times(f.count)}</small>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
