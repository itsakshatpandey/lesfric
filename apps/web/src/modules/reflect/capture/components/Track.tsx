import { useState, type CSSProperties } from 'react';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Feeling, Thought } from '../api/capture-api';
import { clockText } from '../domain/when';
import { useCaptureDeps } from '../hooks/capture-context';
import { useFeelingTypes } from '../hooks/queries';
import { FeelingDialog } from './FeelingDialog';
import { ThoughtCheck } from './ThoughtCheck';
import { ThoughtDialog } from './ThoughtDialog';
import s from './impressions.module.css';

type Item =
  | { kind: 'thought'; at: string; thought: Thought }
  | { kind: 'feeling'; at: string; feeling: Feeling };

/** Feelings and thoughts in one list, newest first and grouped by day. Click one to edit it. */
export function Track({
  feelings,
  thoughts,
  empty,
  flat,
}: {
  feelings: readonly Feeling[];
  thoughts: readonly Thought[];
  empty?: string;
  /** One short list with the day on each row, instead of a heading for each day. */
  flat?: boolean;
}) {
  const { timezone } = useCaptureDeps();
  const types = useFeelingTypes();
  const unsaved = useUnsaved();
  const [editing, setEditing] = useState<Item | null>(null);
  const today = todayIn(timezone);
  const close = () => {
    setEditing(null);
  };
  const dayName = (date: string) => (date === today ? 'Today' : shortDate(date, today));

  const items: Item[] = [
    ...thoughts.map((t) => ({ kind: 'thought' as const, at: t.at, thought: t })),
    ...feelings.map((f) => ({ kind: 'feeling' as const, at: f.at, feeling: f })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const days = new Map<string, { item: Item; minutes: number }[]>();
  for (const item of items) {
    const { date, minutes } = zonedParts(new Date(item.at), timezone);
    const day = days.get(date) ?? [];
    day.push({ item, minutes });
    days.set(date, day);
  }

  if (items.length === 0) return empty ? <p className={s.muted}>{empty}</p> : null;
  return (
    <>
      <div className={flat ? undefined : s.days}>
        {[...days].map(([date, rows]) => (
          <section key={date}>
            {!flat && <h4>{dayName(date)}</h4>}
            <ul className={s.impressions}>
              {rows.map(({ item, minutes }) => {
                const type =
                  item.kind === 'feeling'
                    ? types.data?.find((t) => t.id === item.feeling.feelingTypeId)
                    : undefined;
                const text = item.kind === 'thought' ? item.thought.text : item.feeling.note;
                return (
                  <li
                    key={item.kind === 'thought' ? item.thought.id : item.feeling.id}
                    {...unsaved(item.kind === 'thought' ? item.thought.id : item.feeling.id)}
                    className={s.line}
                  >
                    {item.kind === 'thought' && item.thought.actionable && (
                      <ThoughtCheck thought={item.thought} />
                    )}
                    <button
                      type="button"
                      className={s.impression}
                      data-testid="impression"
                      onClick={() => {
                        setEditing(item);
                      }}
                    >
                      <small>
                        {type && <i style={{ '--color': type.color } as CSSProperties} />}
                        <b>{item.kind === 'thought' ? 'Thought' : (type?.name ?? 'Feeling')}</b>
                        {flat && `${dayName(date)} `}
                        {item.kind === 'feeling' && item.feeling.untimed
                          ? item.feeling.moment === 'day'
                            ? ''
                            : `${item.feeling.moment} of day`
                          : clockText(minutes)}
                      </small>
                      {text && <p>{text}</p>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {editing?.kind === 'thought' && <ThoughtDialog thought={editing.thought} onClose={close} />}
      {editing?.kind === 'feeling' && <FeelingDialog feeling={editing.feeling} onClose={close} />}
    </>
  );
}
