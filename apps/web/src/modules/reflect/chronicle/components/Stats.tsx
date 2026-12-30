import { shares } from '../../../../shared/lib/shares';
import { ArrowDownRight, ArrowUpRight, ChevronRight, Download } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import {
  periodSpan,
  previousSpan,
  THIS_WEEK,
  weekPeriod,
  type Period,
} from '../../../../shared/lib/period';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import { PeriodPicker } from '../../../../shared/ui/PeriodPicker';
import type { Category, Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { duration } from '../domain/entries';
import {
  breakdown,
  buckets,
  dayCount,
  groupings,
  heatmap,
  previousRange,
  toCsv,
  totals,
  type Bucket,
  type Group,
  type Grouping,
  type Range,
} from '../domain/stats';
import { FocusView } from './FocusPanel';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useCategories, useEntries, useNow } from '../hooks/queries';
import s from './stats.module.css';

/**
 * Time statistics for a range of dates: all tracked time, one category's, or with `null` the
 * time that has no category.
 */
export function Stats({
  categoryId,
  week,
}: {
  categoryId?: string | null;
  /** The Monday of the only week to show, with no choice of period. */
  week?: string;
}) {
  const { timezone } = useChronicleDeps();
  const today = todayIn(timezone);
  const now = useNow(60_000);
  const [period, setPeriod] = useState<Period>(() => (week ? weekPeriod(week, today) : THIS_WEEK));
  const [custom, setCustom] = useState<Range>(() => ({ from: addDays(today, -29), to: today }));
  const everything = period.unit === 'all time';
  const picked =
    period.unit === 'custom'
      ? custom
      : (periodSpan(period, today) ?? { from: '2000-01-01', to: today });
  const valid = picked.from <= picked.to && dayCount(picked) <= 36_600;
  const asked = valid ? picked : { from: today, to: today };
  // All time has nothing before it to compare with.
  const before = everything ? null : (previousSpan(period, today) ?? previousRange(asked));

  const categories = useCategories();
  const current = useEntries(asked.from, asked.to);
  const previous = useEntries(before?.from ?? today, before?.to ?? today);

  // On a category's own page, only the shares of the entries that went to it.
  const keep = (list: Entry[] | undefined): Entry[] =>
    categoryId === undefined
      ? (list ?? [])
      : (list ?? []).flatMap((e) => shares(e)).filter((e) => e.categoryId === categoryId);
  const entries = keep(current.data);
  const all = categories.data ?? [];
  // All time starts where the records do, not where the request did.
  const first = entries.reduce((min, e) => (min === '' || e.start < min ? e.start : min), '');
  const safe = everything
    ? { from: first ? zonedParts(new Date(first), timezone).date : today, to: today }
    : asked;
  const ctx = { range: safe, timezone, now };
  const sum = totals(entries, ctx);
  const past = before
    ? totals(keep(previous.data), { range: before, timezone, now })
    : { total: 0, perDay: 0, daysTracked: 0, entries: 0, average: 0, longest: 0 };

  function download() {
    const url = URL.createObjectURL(
      new Blob([toCsv(entries, all, timezone)], { type: 'text/csv' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `chronicle-${safe.from}-to-${safe.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={s.stats}>
      <div className={s.controls}>
        {!week && <PeriodPicker value={period} onChange={setPeriod} today={today} custom />}
        {period.unit === 'custom' && (
          <>
            <div className={s.date}>
              <DateField
                label="From"
                required
                value={custom.from}
                onChange={(from) => {
                  setCustom({ ...custom, from });
                }}
              />
            </div>
            <div className={s.date}>
              <DateField
                label="To"
                required
                value={custom.to}
                onChange={(to) => {
                  setCustom({ ...custom, to });
                }}
              />
            </div>
          </>
        )}
        <Button onClick={download} disabled={sum.entries === 0}>
          <Download size={16} />
          Export CSV
        </Button>
      </div>
      {!valid && (
        <p className={s.problem} role="alert">
          Pick a start date before the end date.
        </p>
      )}
      <ErrorNote error={current.error ?? previous.error ?? categories.error} />

      <div className={s.cards}>
        <Figure
          hero
          label="Total tracked"
          value={duration(sum.total)}
          now={sum.total}
          before={past.total}
          testid="stat-total"
        />
        <Figure
          label="Daily average"
          value={duration(sum.perDay)}
          now={sum.perDay}
          before={past.perDay}
        />
        <Figure
          label="Days tracked"
          value={`${String(sum.daysTracked)} / ${String(dayCount(safe))}`}
          now={sum.daysTracked}
          before={past.daysTracked}
        />
        <Figure
          label="Time entries"
          value={String(sum.entries)}
          now={sum.entries}
          before={past.entries}
          testid="stat-entries"
        />
        <Figure
          label="Average entry"
          value={duration(sum.average)}
          now={sum.average}
          before={past.average}
        />
        <Figure
          label="Longest entry"
          value={duration(sum.longest)}
          now={sum.longest}
          before={past.longest}
        />
      </div>

      {sum.entries === 0 ? (
        current.data && <p className={s.empty}>No time tracked in this period.</p>
      ) : (
        <>
          <Trend data={buckets(entries, all, ctx)} categories={all} today={today} />
          <Breakdown
            entries={entries}
            categories={all}
            ctx={ctx}
            inCategory={categoryId !== undefined}
          />
          <Heat grid={heatmap(entries, ctx)} />
          <FocusView entries={entries} categories={all} range={safe} />
        </>
      )}
    </div>
  );
}

function Figure({
  label,
  value,
  now,
  before,
  hero,
  testid,
}: {
  label: string;
  value: string;
  now: number;
  before: number;
  hero?: boolean;
  testid?: string;
}) {
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className={s.figure} data-hero={hero || undefined}>
      <span>{label}</span>
      <b className="mono" data-testid={testid}>
        {value}
      </b>
      <small>
        {change === null ? (
          'nothing to compare yet'
        ) : change === 0 ? (
          'same as the period before'
        ) : (
          <>
            {change > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {Math.abs(change)}% vs the period before
          </>
        )}
      </small>
    </div>
  );
}

const month = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

function Trend({
  data,
  categories,
  today,
}: {
  data: Bucket[];
  categories: Category[];
  today: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...data.map((b) => b.total), 1);
  const look = (id: string) => {
    const c = categories.find((c) => c.id === id);
    return c
      ? { name: c.name, color: categoryColors[c.color] as string }
      : { name: 'No category', color: NO_CATEGORY as string };
  };
  const ids = [...new Set(data.flatMap((b) => b.parts.map((p) => p.id)))];
  const label = (b: Bucket) => {
    if (b.unit === 'year') return b.from.slice(0, 4);
    if (b.unit === 'month') return month.format(new Date(`${b.from}T00:00:00Z`)).replace(' ', ' ’');
    return (b.unit === 'week' ? 'Week of ' : '') + shortDate(b.from, today);
  };
  const shown = active === null ? undefined : data[active];
  const unit = data[0]?.unit ?? 'day';

  return (
    <section className={s.panel}>
      <header>
        <h3>Time per {unit}</h3>
        <span className={s.readout}>
          {shown ? `${label(shown)} · ${duration(shown.total)}` : `peak ${duration(max)}`}
        </span>
      </header>
      <div
        className={s.bars}
        data-testid="stats-bars"
        onPointerLeave={() => {
          setActive(null);
        }}
      >
        {data.map((b, i) => (
          <div
            key={b.from}
            className={s.slot}
            data-dim={(active !== null && active !== i) || undefined}
            title={[
              `${label(b)} · ${duration(b.total)}`,
              ...b.parts.map((p) => `${look(p.id).name}: ${duration(p.ms)}`),
            ].join('\n')}
            onPointerEnter={() => {
              setActive(i);
            }}
          >
            <div className={s.stack} style={{ height: `${String((b.total / max) * 100)}%` }}>
              {b.parts.map((p) => (
                <i key={p.id} style={{ flexGrow: p.ms, background: look(p.id).color }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={s.axis}>
        <span>{data[0] && label(data[0])}</span>
        <span>{data.length > 1 && data.at(-1) && label(data.at(-1) as Bucket)}</span>
      </div>
      {ids.length > 1 && (
        <ul className={s.legend}>
          {ids.map((id) => (
            <li key={id}>
              <i style={{ background: look(id).color }} />
              {look(id).name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Breakdown({
  entries,
  categories,
  ctx,
  inCategory,
}: {
  entries: Entry[];
  categories: Category[];
  ctx: { range: Range; timezone: string; now: number };
  inCategory: boolean;
}) {
  const options = groupings.filter((g) => !inCategory || g.value !== 'category');
  const [by, setBy] = useState<Grouping>(inCategory ? 'goal' : 'category');
  const groups = breakdown(entries, by, categories, ctx);
  const total = groups.reduce((sum, g) => sum + g.ms, 0);
  return (
    <section className={s.panel}>
      <header>
        <h3>Where it went</h3>
        <div className={s.by}>
          <Select label="Group by" value={by} options={options} onChange={setBy} />
        </div>
      </header>
      <ul className={s.groups} data-testid="stats-groups">
        {groups.map((g) => (
          <Row key={`${by}-${g.key}`} group={g} total={total} />
        ))}
      </ul>
    </section>
  );
}

function Row({ group, total }: { group: Group; total: number }) {
  const [open, setOpen] = useState(false);
  const share = total ? (group.ms / total) * 100 : 0;
  const expandable = group.children.length > 0;
  return (
    <li>
      <button
        type="button"
        className={s.group}
        aria-expanded={expandable ? open : undefined}
        disabled={!expandable}
        style={
          {
            '--color': group.color ?? 'var(--ink)',
            '--share': `${String(share)}%`,
          } as CSSProperties
        }
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span className={s.groupName}>
          <ChevronRight size={15} />
          {group.name}
        </span>
        <span className={s.count}>
          {group.entries === 1 ? '1 entry' : `${String(group.entries)} entries`}
        </span>
        <b className="mono">{duration(group.ms)}</b>
        <span className={`${s.pct ?? ''} mono`}>{Math.round(share)}%</span>
        <i />
      </button>
      {open && (
        <ul className={s.children}>
          {group.children.map((c) => (
            <li key={c.key}>
              <span>{c.name}</span>
              <b className="mono">{duration(c.ms)}</b>
              <span className={`${s.pct ?? ''} mono`}>{Math.round((c.ms / group.ms) * 100)}%</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Heat({ grid }: { grid: number[][] }) {
  const max = Math.max(...grid.flat(), 1);
  return (
    <section className={s.panel}>
      <header>
        <h3>When you work</h3>
        <span className={s.readout}>darker means more time</span>
      </header>
      <div className={s.heat} data-testid="stats-heat">
        {grid.map((row, day) => (
          <div key={weekdays[day]} className={s.heatRow}>
            <span>{weekdays[day]}</span>
            {row.map((ms, hour) => (
              <i
                key={hour}
                title={`${weekdays[day] ?? ''} ${String(hour).padStart(2, '0')}:00 · ${duration(ms)}`}
                style={{ '--heat': ms ? 0.12 + 0.88 * (ms / max) : 0 } as CSSProperties}
              />
            ))}
          </div>
        ))}
        <div className={s.heatRow}>
          <span />
          {[0, 6, 12, 18].map((h) => (
            <small key={h}>{String(h).padStart(2, '0')}:00</small>
          ))}
        </div>
      </div>
    </section>
  );
}
