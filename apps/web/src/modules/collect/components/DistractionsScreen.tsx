import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { useCollectDeps } from '../hooks/collect-context';
import { useDay, useWrite } from '../hooks/queries';
import { length } from '../domain/duration';
import { useClock } from './DraftCard';
import { Distractions } from './Overview';
import { DistractionChoice } from './DistractionChoice';
import s from './collect.module.css';

/** All of a day's distraction: by app, what it cost each time entry, and every single visit. */
export function DistractionsScreen() {
  const { api, timezone } = useCollectDeps();
  const clock = useClock();
  const today = todayIn(timezone);
  const [date, setDate] = useState(today);
  const day = useDay(date, date === today);
  const update = useWrite((entryIds?: string[]) =>
    api.applyFocus({ date, ...(entryIds && { entryIds }) }),
  );
  const affected = day.data?.affected ?? [];
  const stale = affected.filter((a) => a.focus !== a.next);
  const log = [...(day.data?.distractionLog ?? [])].reverse();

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
      <ErrorNote error={day.error ?? update.error} />
      {day.data && <Distractions items={day.data.distractions} />}

      {affected.length > 0 && (
        <>
          <h2 className={s.section}>What it cost your time entries</h2>
          {stale.length > 1 && (
            <Button
              variant="primary"
              disabled={update.isPending}
              onClick={() => {
                update.mutate(undefined);
              }}
            >
              Update all {stale.length}
            </Button>
          )}
          {affected.map((a) => (
            <article key={a.id} className={s.card}>
              <header className={s.head}>
                <div>
                  <h3>{a.label}</h3>
                  <span className={s.when}>
                    {clock(a.start)} – {clock(a.end)}
                  </span>
                </div>
                <b>
                  {a.focus !== a.next && a.focus !== null && `${String(a.focus)}% → `}
                  {a.next}%
                </b>
              </header>
              <DistractionChoice
                items={a.by}
                range={{ device: a.deviceId, start: a.start, end: a.end }}
                entry={{ id: a.id, date }}
              />
              {a.focus === a.next ? (
                <p>Counted.</p>
              ) : (
                <Button
                  disabled={update.isPending}
                  onClick={() => {
                    update.mutate([a.id]);
                  }}
                >
                  Set focus to {a.next}%
                </Button>
              )}
            </article>
          ))}
        </>
      )}

      {log.length > 0 && (
        <>
          <h2 className={s.section}>Every visit · {log.length}</h2>
          <ul className={`${s.card ?? ''} ${s.visits ?? ''}`}>
            {log.map((v) => (
              <li key={`${v.start}-${v.label}`}>
                <span className={s.when}>{clock(v.start)}</span>
                <b>{v.label}</b>
                <small>{v.device}</small>
                <strong>
                  {Math.round((Date.parse(v.end) - Date.parse(v.start)) / 1000) < 60
                    ? `${String(Math.round((Date.parse(v.end) - Date.parse(v.start)) / 1000))}s`
                    : length(Date.parse(v.end) - Date.parse(v.start))}
                </strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
