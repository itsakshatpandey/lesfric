import type { WeekReview, WeekTarget } from '@lesfric/contracts';
import { ChevronDown } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { shortDate } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { hoursText } from '../domain/format';
import { changeLines, percent, planDay } from '../domain/review';
import { useSetTarget } from '../hooks/review';
import { requestOf } from './plan/model';
import t from './plan/tracks.module.css';
import s from './review.module.css';

function Result({
  target,
  week,
  order,
  dayOf,
  planned,
}: {
  target: WeekTarget;
  week: string;
  order: number;
  dayOf: (iso: string) => string;
  /** The day the week was planned. */
  planned: string | null;
}) {
  const [open, setOpen] = useState(false);
  const save = useSetTarget(week);
  const tick = (at: number) => {
    const lines = target.lines.map((l, i) => (i === at ? { ...l, done: !l.done } : l));
    save.mutate({ id: target.id, target: requestOf(target, { lines }) });
  };
  const { firstMinutes: first, minutes, focusedMinutes: focused } = target;
  const longest = Math.max(1, first, minutes, focused);
  const since = target.changes[0] && dayOf(target.changes[0].at);
  const part = (m: number) => `${String((m / longest) * 100)}%`;
  return (
    <li style={{ '--i': order } as CSSProperties}>
      <button
        type="button"
        className={t.head}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span>
          {target.main ? '♛ ' : ''}
          {target.name}
        </span>
        <small>
          {hoursText(focused)} of {hoursText(first)}
          {since && since !== planned ? ` · added ${since}` : ''}
        </small>
        <b>{target.dropped ? 'dropped' : `${String(percent(focused, first))}%`}</b>
        <ChevronDown size={16} />
      </button>
      <div className={t.track}>
        <i style={{ '--w': part(minutes) } as CSSProperties} />
        <em style={{ '--w': part(focused) } as CSSProperties} />
        <u style={{ '--at': part(first) } as CSSProperties} title="First target" />
      </div>
      {open && (
        <div className={t.log}>
          <span>
            {hoursText(focused)} focused out of {hoursText(target.trackedMinutes)} tracked
          </span>
          {changeLines(target, dayOf).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      )}
      {target.lines.map((line, i) => (
        <label key={`${String(i)}-${line.text}`} className={t.tick}>
          <input
            type="checkbox"
            checked={line.done}
            disabled={target.dropped}
            onChange={() => {
              tick(i);
            }}
          />
          {line.text}
        </label>
      ))}
    </li>
  );
}

/** Each target of a week against what happened, judged by what was first set. */
export function WeekResults({
  review,
  today,
  localDate,
}: {
  review: WeekReview;
  today: string;
  localDate: (iso: string) => string;
}) {
  const dayOf = (iso: string) => shortDate(localDate(iso), today);
  const timed = review.targets.filter((x) => x.kind !== 'person');
  return (
    <section className={t.card} aria-label="Targets">
      <h3>Targets</h3>
      {timed.length === 0 && <p className={t.quiet}>No targets were set this week.</p>}
      <ul>
        {timed.map((x, i) => (
          <Result
            key={x.id}
            target={x}
            week={review.week}
            order={i}
            dayOf={dayOf}
            planned={planDay(review.targets, dayOf)}
          />
        ))}
      </ul>
    </section>
  );
}

/** 'Calm, Anxious ×2' */
const tally = (names: readonly string[]) =>
  [...new Set(names)]
    .map((name) => {
      const times = names.filter((x) => x === name).length;
      return times > 1 ? `${name} ×${String(times)}` : name;
    })
    .join(', ');

/** Who was picked and seen, who was missed, and what was felt after seeing each. */
export function PeopleResults({
  review,
  feelings,
}: {
  review: WeekReview;
  /** For each person, what was logged about them in the week. */
  feelings: ReadonlyMap<string, string[]>;
}) {
  const save = useSetTarget(review.week);
  const tick = (target: WeekTarget, at: number) => {
    const lines = target.lines.map((l, i) => (i === at ? { ...l, done: !l.done } : l));
    save.mutate({ id: target.id, target: requestOf(target, { lines }) });
  };
  const picks = review.targets.filter((x) => x.kind === 'person' && !x.dropped);
  const picked = new Set(picks.map((x) => x.id));
  const others = review.people.filter((p) => p.seen && !picked.has(p.id));
  if (picks.length === 0 && others.length === 0) return null;
  const { minutes, usualMinutes } = review.peopleTime;
  const rows = [
    ...picks.map((x) => ({ id: x.id, name: x.name, target: x })),
    ...others.map((p) => ({ id: p.id, name: p.name, target: null })),
  ];
  return (
    <DayCard title="People">
      <p className={d.empty}>
        {hoursText(minutes)} with people
        {usualMinutes !== null ? ` · usually ${hoursText(usualMinutes)}` : ''}
      </p>
      <ul className={d.list}>
        {rows.map((r) => {
          const person = review.people.find((p) => p.id === r.id);
          const felt = feelings.get(r.id);
          return (
            <li key={r.id} className={d.row}>
              <span className={s.grow}>
                <span className={s.named}>
                  {r.name}
                  <small className={s.quiet}>
                    {!person?.seen ? 'missed' : r.target ? 'seen' : 'seen, not picked'}
                  </small>
                </span>
                {felt && <small className={s.quiet}>Felt: {tally(felt)}</small>}
                {r.target?.lines.map((line, i) => (
                  <label key={`${String(i)}-${line.text}`} className={s.tick}>
                    <input
                      type="checkbox"
                      checked={line.done}
                      onChange={() => {
                        tick(r.target, i);
                      }}
                    />
                    {line.text}
                  </label>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </DayCard>
  );
}
