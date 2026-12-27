import { useEffect, useState } from 'react';
import { Ring } from '../../../shared/ui/Ring';
import type { Day, Live } from '../api/collect-api';
import { LiveActions } from './LiveActions';
import { DistractionChoice } from './DistractionChoice';
import { length } from '../domain/duration';
import { useClock } from './DraftCard';
import s from './collect.module.css';

const two = (n: number) => String(n).padStart(2, '0');

const span = (seconds: number) => (seconds < 60 ? `${String(seconds)}s` : length(seconds * 1000));

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, []);
  return now;
}

/** What is going on right now, counting up second by second. */
export function LiveTimer({ live }: { live: Live | null }) {
  const now = useNow();
  const clock = useClock();
  if (!live) {
    return (
      <section className={s.hero} aria-label="Live timer">
        <div>
          <span className={s.eyebrow}>Live timer</span>
          <h2>Nothing running</h2>
          <p>It starts when a device reports something you are doing.</p>
        </div>
      </section>
    );
  }
  const seconds = Math.max(0, Math.floor((now - Date.parse(live.start)) / 1000));
  const lost = live.detours.reduce((sum, d) => sum + (d.counted ? d.seconds : 0), 0);
  return (
    <section className={s.hero} aria-label={`Live timer on ${live.devices.join()}`}>
      <div>
        <span className={s.eyebrow}>
          <i className={s.dot} /> Now on {live.devices.join()}
        </span>
        <h2>{live.label}</h2>
        <time className={s.ticker}>
          {Math.floor(seconds / 3600)}:{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)}
        </time>
        <p>
          since {clock(live.start)}
          {live.pending && ` · may be switching to ${live.pending}`}
        </p>
        <p className={s.lost}>{lost ? `Distracted for ${span(lost)}` : 'Not distracted so far'}</p>
        <DistractionChoice
          items={live.detours}
          range={{ device: live.deviceId, start: live.start, end: null }}
        />
        <LiveActions live={live} />
      </div>
      <div className={s.gauge}>
        <Ring
          value={live.focus / 100}
          size={112}
          stroke={11}
          track="rgb(127 127 127 / 0.28)"
          color="var(--on-ink)"
        />
        <span className={s.ringCaption}>focus</span>
      </div>
    </section>
  );
}

export function DayStats({ day }: { day: Day }) {
  const lost = day.distractions.reduce((sum, d) => sum + d.seconds, 0);
  const focus = day.trackedSeconds ? Math.round(100 - (lost / day.trackedSeconds) * 100) : null;
  return (
    <dl className={s.stats}>
      <div>
        <dt>Tracked</dt>
        <dd>{length(day.trackedSeconds * 1000)}</dd>
      </div>
      <div>
        <dt>Distracted</dt>
        <dd>{length(lost * 1000)}</dd>
      </div>
      <div>
        <dt>Focus</dt>
        <dd>{focus === null ? '–' : `${String(focus)}%`}</dd>
      </div>
    </dl>
  );
}

export function Distractions({ items }: { items: Day['distractions'] }) {
  const most = items[0]?.seconds ?? 0;
  const total = items.reduce((sum, d) => sum + d.seconds, 0);
  return (
    <section className={s.card} aria-label="Distractions">
      <header className={s.head}>
        <h3>Distractions</h3>
        <b>{length(total * 1000)}</b>
      </header>
      {items.length === 0 && <p>None so far. Keep it that way.</p>}
      <ul className={s.bars}>
        {items.map((d, i) => (
          <li key={d.label} style={{ animationDelay: `${String(i * 45)}ms` }}>
            <span className={s.avatar}>{d.label.slice(0, 1).toUpperCase()}</span>
            <div>
              <span className={s.barText}>
                <b>{d.label}</b>
                <small>
                  {d.visits} {d.visits === 1 ? 'visit' : 'visits'}
                </small>
                <strong>{length(d.seconds * 1000)}</strong>
              </span>
              <span className={s.track}>
                <span style={{ width: `${String(Math.max(3, (d.seconds / most) * 100))}%` }} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
