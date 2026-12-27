import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { useCollectDeps } from '../hooks/collect-context';
import { useDay } from '../hooks/queries';
import { DayCalendar, type Lane } from './DayCalendar';
import { length } from '../domain/duration';
import { useClock } from './DraftCard';
import s from './collect.module.css';

/** What each device's automatic tracking saw, whether or not any of it was approved. */
export function TrackedScreen() {
  const { timezone } = useCollectDeps();
  const clock = useClock();
  const today = todayIn(timezone);
  const [date, setDate] = useState(today);
  const day = useDay(date, date === today);
  const tracked = day.data?.tracked ?? [];
  const lanes: Lane[] = tracked.map((track) => ({
    name: track.name,
    blocks: track.blocks.map((b) => ({
      key: `${track.deviceId} ${b.start}`,
      start: b.start,
      end: b.end,
      label: b.label,
      kind: b.short ? 'short' : 'seen',
    })),
  }));

  return (
    <>
      <div className={s.bar}>
        <Button
          icon
          aria-label="Previous day"
          onClick={() => {
            setDate(addDays(date, -1));
          }}
        >
          <ChevronLeft size={18} />
        </Button>
        <b>{date === today ? 'Today' : shortDate(date, today)}</b>
        <Button
          icon
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => {
            setDate(addDays(date, 1));
          }}
        >
          <ChevronRight size={18} />
        </Button>
      </div>
      <ErrorNote error={day.error} />
      {day.data && tracked.length === 0 && <p className={s.empty}>Nothing was tracked.</p>}
      <DayCalendar date={date} lanes={lanes} />
      {tracked.map((track) => (
        <article key={track.deviceId} className={s.card}>
          <header className={s.head}>
            <h3>{track.name}</h3>
          </header>
          {track.blocks.map((b) => (
            <details key={b.start}>
              <summary>
                <span className={s.when}>
                  {clock(b.start)} – {clock(b.end)}
                </span>{' '}
                {b.label} · {b.focus}%{b.short && ' · short'}
              </summary>
              <p className={s.chips}>
                {b.apps.map((a) => (
                  <span key={a.label}>
                    {a.label} {length(a.seconds * 1000)}
                  </span>
                ))}
              </p>
            </details>
          ))}
        </article>
      ))}
    </>
  );
}
