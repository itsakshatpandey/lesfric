import type { GoalReportResponse } from '@lesfric/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState, type CSSProperties } from 'react';
import { todayIn } from '../../shared/lib/dates';
import {
  periodSpan,
  previousSpan,
  THIS_WEEK,
  weekPeriod,
  type Period,
} from '../../shared/lib/period';
import { ErrorNote } from '../../shared/ui/ErrorNote';
import { PeriodPicker } from '../../shared/ui/PeriodPicker';
import { useStatsApi } from './context';
import { Panel } from './StatPanels';
import s from './stats.module.css';

const time = (minutes: number) =>
  minutes < 60
    ? `${String(minutes)}m`
    : `${String(Math.floor(minutes / 60))}h${minutes % 60 ? ` ${String(minutes % 60)}m` : ''}`;

/** How it compares with the period before, in words. */
function change({ focusedMinutes: now, previousFocusedMinutes: before }: GoalReportResponse) {
  if (before === null) return 'focused time on goals';
  const by = now - before;
  if (by === 0) return 'the same as before';
  return `${time(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than before`;
}

/** Goal statistics for a period, or for one week when `week` (its Monday) is given. */
export function GoalReport({ week, timezone }: { week?: string; timezone: string }) {
  const api = useStatsApi();
  const today = todayIn(timezone);
  const [period, setPeriod] = useState<Period>(() => (week ? weekPeriod(week, today) : THIS_WEEK));
  const span = periodSpan(period, today) ?? { from: '2020-01-01', to: today };
  const before = previousSpan(period, today);
  const asked = {
    ...span,
    ...(before && { beforeFrom: before.from, beforeTo: before.to }),
  };
  const report = useQuery({
    queryKey: ['stats', 'goals', asked],
    queryFn: () => api.goals(asked),
  });
  const data = report.data;
  // Over everything, the months before the first one worked in say nothing.
  const first = data && period.unit === 'all time' ? data.series.findIndex((x) => x.minutes) : 0;
  const bars = data?.series.slice(Math.max(0, first)) ?? [];
  const most = Math.max(1, ...bars.map((b) => b.minutes));
  return (
    <div className={s.wrap}>
      {!week && <PeriodPicker value={period} onChange={setPeriod} today={today} />}
      <ErrorNote error={report.error} />
      {data && (
        <>
          <dl className={`${s.numbers ?? ''} rise`}>
            <div>
              <dt>{change(data)}</dt>
              <dd>{time(data.focusedMinutes)}</dd>
            </div>
            <div>
              <dt>of your tracked time</dt>
              <dd>{data.share === null ? '–' : `${String(data.share)}%`}</dd>
            </div>
            <div>
              <dt>days with goal time, of {data.days}</dt>
              <dd>{data.daysWorked}</dd>
            </div>
            <div>
              <dt>tasks finished</dt>
              <dd>{data.tasksDone}</dd>
            </div>
          </dl>
          {data.focusedMinutes > 0 && (
            <figure className={`${s.bars ?? ''} rise`} aria-label="Goal time over the period">
              {bars.map((b, i) => (
                <span key={b.label} title={`${b.label}: ${time(b.minutes)}`}>
                  <i
                    style={
                      { height: `${String((b.minutes / most) * 100)}%`, '--i': i } as CSSProperties
                    }
                  />
                </span>
              ))}
              <figcaption>
                <span>{bars[0]?.label}</span>
                <span>{bars.at(-1)?.label}</span>
              </figcaption>
            </figure>
          )}
          <div className={s.grid}>
            {data.panels.map((panel, i) => (
              <Panel key={panel.id} panel={panel} full={false} index={i} share />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
