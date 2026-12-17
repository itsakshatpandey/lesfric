import { Plus } from 'lucide-react';
import { useState } from 'react';
import { zonedParts } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Interaction } from '../api/connect-api';
import { clock, initiatedLabel, mediumLabel, nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useInteractions, usePeople } from '../hooks/queries';
import { OpenInteraction, openingFor, type Opened } from './OpenInteraction';

/** The people you interacted with on one day. */
export function DayInteractions({ date }: { date: string }) {
  const { timezone } = useConnectDeps();
  const feed = useInteractions(date, date);
  const people = usePeople();
  const [opened, setOpened] = useState<Opened | null>(null);
  const namesOf = (ids: string[]) =>
    ids.flatMap((id) => people.data?.find((p) => p.id === id)?.name ?? []);
  const line = (i: Interaction) =>
    [mediumLabel(i.medium), initiatedLabel(i.initiatedBy), i.topic].filter(Boolean).join(' · ');
  return (
    <DayCard
      title="People"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setOpened({ kind: 'create', date });
          }}
        >
          <Plus size={14} />
          Interaction
        </button>
      }
    >
      <ErrorNote error={feed.error ?? people.error} />
      {feed.data?.length === 0 ? (
        <p className={d.empty}>Nobody logged.</p>
      ) : (
        <ul className={d.list}>
          {feed.data?.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpened(openingFor(item, timezone));
                }}
              >
                <span className={d.body}>
                  <b>{nameList(namesOf(item.personIds))}</b>
                  {line(item) && <small>{line(item)}</small>}
                  {item.summary && <span className={d.clamp}>{item.summary}</span>}
                </span>
                {item.start && (
                  <span className={d.when}>
                    {clock(zonedParts(new Date(item.start), timezone).minutes)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {opened && (
        <OpenInteraction
          opened={opened}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
    </DayCard>
  );
}
