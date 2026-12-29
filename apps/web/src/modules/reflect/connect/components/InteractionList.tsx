import { Clock3 } from 'lucide-react';
import { useCallback, useState, type CSSProperties } from 'react';
import { LoadMore } from '../../../../shared/ui/LoadMore';
import { shortDate, zonedParts } from '../../../../shared/lib/dates';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Interaction } from '../api/connect-api';
import { clock, duration, initiatedLabel, nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useMediums } from '../hooks/queries';
import { Avatars } from './Avatar';
import s from './list.module.css';

interface Props {
  items: Interaction[];
  namesOf: (personIds: string[]) => string[];
  today: string;
  now: number;
  empty: string;
  onOpen: (item: Interaction) => void;
}

/** Interactions grouped by the day they started on, newest first. */
export function InteractionList({ items, namesOf, today, now, empty, onOpen }: Props) {
  const mediums = useMediums();
  const unsaved = useUnsaved();
  const { timezone, Linked } = useConnectDeps();
  // A long history is drawn a screenful or so at a time.
  const [drawn, setDrawn] = useState(50);
  const more = useCallback(() => {
    setDrawn((n) => n + 50);
  }, []);
  if (items.length === 0) return <p className={s.empty}>{empty}</p>;

  const days = new Map<string, Interaction[]>();
  for (const item of items.slice(0, drawn)) {
    const day = item.start ? zonedParts(new Date(item.start), timezone).date : (item.date ?? today);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  const length = (i: Interaction) =>
    i.start ? (i.end ? Date.parse(i.end) : now) - Date.parse(i.start) : 0;
  const time = (iso: string) => clock(zonedParts(new Date(iso), timezone).minutes);

  return (
    <div className={s.days}>
      {[...days].map(([day, list], index) => (
        <section key={day} className="rise" style={{ '--i': Math.min(index, 8) } as CSSProperties}>
          <h3 className={s.head}>{day === today ? 'Today' : shortDate(day, today)}</h3>
          <ul className={s.list}>
            {list.map((item) => {
              const names = namesOf(item.personIds);
              const initiated = initiatedLabel(item.initiatedBy, namesOf);
              const title = item.kind === 'entry' ? item.timeEntry?.label : nameList(names);
              return (
                <li key={`${item.kind}-${item.id}`} {...unsaved(item.id)}>
                  <button
                    type="button"
                    className={s.row}
                    data-testid="interaction-row"
                    onClick={() => {
                      onOpen(item);
                    }}
                  >
                    <Avatars names={names} size={32} />
                    <span className={s.body}>
                      <b>{title}</b>
                      <span className={s.sub}>
                        <span className="mono">
                          {item.start
                            ? `${time(item.start)} – ${item.end ? time(item.end) : 'now'}`
                            : 'Here and there'}
                        </span>
                        {item.kind === 'entry' && <span>with {nameList(names)}</span>}
                        {item.medium && <span>{mediums.label(item.medium)}</span>}
                        {initiated && <span>{initiated}</span>}
                        {item.topic && <span>{item.topic}</span>}
                        {item.timeEntry && (
                          <span className={s.tracked}>
                            <Clock3 size={12} />
                            {item.kind === 'entry' ? 'time entry' : `in ${item.timeEntry.label}`}
                          </span>
                        )}
                      </span>
                      {item.summary && <span className={s.summary}>{item.summary}</span>}
                    </span>
                    {item.start && (
                      <b className={`${s.length ?? ''} mono`}>{duration(length(item))}</b>
                    )}
                  </button>
                  <Linked interactionId={item.id} personIds={item.personIds} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {drawn < items.length && <LoadMore onMore={more} />}
    </div>
  );
}
