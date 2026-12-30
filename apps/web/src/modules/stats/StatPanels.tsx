import type { StatPanel, StatRange, StatSection } from '@lesfric/contracts';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../shared/ui/Button';
import { ErrorNote } from '../../shared/ui/ErrorNote';
import { Pills } from '../../shared/ui/Pills';
import type { StatsView } from './api';
import { AS_OF_CHOICES, asOfDate, FADE_CHOICES, FADE_DAYS, useFade, useMinDays } from './choices';
import { useStatsApi } from './context';
import s from './stats.module.css';

const ranges = ['After December 2026', 'Last 90 days', 'Last year', 'All time'] as const;
const values: Record<(typeof ranges)[number], StatRange> = {
  'After December 2026': 'new',
  'All time': 'all',
  'Last year': 'year',
  'Last 90 days': 'quarter',
};
/** A long list shows this many until it is opened. */
const SHORT = 8;

export function Panel({
  panel,
  full,
  index,
  share = false,
}: {
  panel: StatPanel;
  full: boolean;
  index: number;
  /** The bars are shares of the largest, not sways either side of a middle. */
  share?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rows = full || open ? panel.rows : panel.rows.slice(0, SHORT);
  return (
    <section
      className={`${s.panel ?? ''} ${full ? (s.wide ?? '') : ''} rise`}
      style={{ animationDelay: `${String(index * 30)}ms` }}
      aria-label={panel.title}
    >
      <h3>{panel.title}</h3>
      <p className={s.hint}>{panel.hint}</p>
      {panel.rows.length === 0 ? (
        <p className={s.empty}>{panel.empty}</p>
      ) : (
        <ol className={s.rows}>
          {rows.map((r, i) => {
            const body = (
              <>
                {full && <span className={s.place}>{i + 1}</span>}
                <span className={s.body}>
                  <span className={s.line}>
                    <b>{r.label}</b>
                    <span className="mono">{r.value}</span>
                  </span>
                  {r.score !== null && (
                    <span className={s.axis} data-share={share || undefined}>
                      <i
                        data-down={r.score < 0 || undefined}
                        style={
                          share
                            ? { left: 0, width: `${String(r.score * 100)}%` }
                            : r.score < 0
                              ? { right: '50%', width: `${String(-r.score * 50)}%` }
                              : { left: '50%', width: `${String(r.score * 50)}%` }
                        }
                      />
                    </span>
                  )}
                  {(r.note !== null || r.thin) && (
                    <small>
                      {r.thin && <em>few days</em>}
                      {r.note}
                    </small>
                  )}
                </span>
              </>
            );
            return (
              <li key={r.id}>
                {r.personId ? (
                  <Link to={`/connect/people/${r.personId}`} className={s.row}>
                    {body}
                  </Link>
                ) : (
                  <span className={s.row}>{body}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {!full && panel.rows.length > SHORT && (
        <button
          type="button"
          className={s.more}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? 'Show fewer' : `Show all ${String(panel.rows.length)}`}
        </button>
      )}
    </section>
  );
}

/** Typed freely, and applied on leaving the box or pressing Enter. */
function MinDaysField({ value, onCommit }: { value: number; onCommit: (typed: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      className={s.days}
      type="number"
      inputMode="numeric"
      min={1}
      max={365}
      aria-label="Days needed to count"
      value={draft ?? String(value)}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

function Panels({
  queryKey,
  load,
  full,
  title,
  people = false,
}: {
  queryKey: string;
  load: (view: StatsView) => Promise<{ panels: StatPanel[] }>;
  /** Whether these say anything about people, which is where old days can fade. */
  people?: boolean;
  full: boolean;
  title?: ReactNode;
}) {
  const [range, setRange] = useState<(typeof ranges)[number]>('After December 2026');
  const [min, setMin] = useMinDays();
  const [fade, setFade] = useFade();
  const [when, setWhen] = useState<(typeof AS_OF_CHOICES)[number]>('Now');
  const [options, setOptions] = useState(false);
  const view = {
    range: values[range],
    min,
    fade: FADE_DAYS[fade],
    asOf: asOfDate(when),
  };
  const stats = useQuery({
    queryKey: ['stats', queryKey, view],
    queryFn: () => load(view),
  });
  return (
    <div className={s.wrap}>
      <div className={s.head}>
        {title}
        <Pills label="How far back" options={ranges} value={range} onChange={setRange} small />
        <Button
          variant="ghost"
          aria-expanded={options}
          onClick={() => {
            setOptions(!options);
          }}
        >
          <SlidersHorizontal size={15} />
          {when === 'Now' ? 'Options' : `As of ${when}`}
        </Button>
      </div>
      {options && (
        <div className={s.options}>
          <div className={s.min}>
            <span>Days needed to count</span>
            <MinDaysField value={min} onCommit={setMin} />
          </div>
          <div className={s.min}>
            <span>As it stood</span>
            <Pills
              label="As it stood"
              options={AS_OF_CHOICES}
              value={when}
              onChange={setWhen}
              small
            />
          </div>
          {people && (
            <div className={s.min}>
              <span>Old days count half after</span>
              <Pills
                label="Old days count half after"
                options={FADE_CHOICES}
                value={fade}
                onChange={setFade}
                small
              />
            </div>
          )}
        </div>
      )}
      <ErrorNote error={stats.error} />
      {stats.isPending && <p className={s.hint}>Working it out…</p>}
      <div className={s.grid}>
        {stats.data?.panels.map((panel, i) => (
          <Panel key={panel.id} panel={panel} full={full} index={i} />
        ))}
      </div>
    </div>
  );
}

/** The patterns for one topic. */
export function StatPanels({ section, full = false }: { section: StatSection; full?: boolean }) {
  const api = useStatsApi();
  return (
    <Panels
      queryKey={section}
      load={(view) => api.section(section, view)}
      people={section === 'ranking' || section === 'connect'}
      full={full}
    />
  );
}

/** How one person has gone with your mood. */
export function PersonStats({ personId }: { personId: string }) {
  const api = useStatsApi();
  return (
    <Panels
      queryKey={personId}
      load={(view) => api.person(personId, view)}
      people
      full={false}
      title={<h2>Patterns</h2>}
    />
  );
}
