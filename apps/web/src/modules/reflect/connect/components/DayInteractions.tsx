import { Plus } from 'lucide-react';
import { useState } from 'react';
import { zonedParts } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Interaction } from '../api/connect-api';
import { clock, initiatedLabel, nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useInteractions, usePeople, useMediums } from '../hooks/queries';
import { OpenInteraction, openingFor, type Opened } from './OpenInteraction';

/** The interactions of one day, each with the feelings and thoughts about it. */
export function DayInteractions({ date }: { date: string }) {
  const mediums = useMediums();
  const unsaved = useUnsaved();
  const { timezone, Linked } = useConnectDeps();
  const feed = useInteractions(date, date);
  const people = usePeople();
  const [opened, setOpened] = useState<Opened | null>(null);
  const namesOf = (ids: string[]) =>
    ids.flatMap((id) => people.data?.find((p) => p.id === id)?.name ?? []);
  const time = (iso: string) => clock(zonedParts(new Date(iso), timezone).minutes);
  const line = (i: Interaction) =>
    [
      i.start ? `${time(i.start)} – ${i.end ? time(i.end) : 'now'}` : 'Here and there',
      i.kind === 'entry' ? `with ${nameList(namesOf(i.personIds))}` : null,
      mediums.label(i.medium),
      initiatedLabel(i.initiatedBy, namesOf),
      i.topic,
      i.kind === 'interaction' && i.timeEntry ? `in ${i.timeEntry.label}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <DayCard
      title="Interactions"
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
        <p className={d.empty}>No interactions recorded.</p>
      ) : (
        <ul className={d.list}>
          {feed.data?.map((item) => (
            <li key={`${item.kind}-${item.id}`} {...unsaved(item.id)}>
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpened(openingFor(item, timezone));
                }}
              >
                <span className={d.body}>
                  <b>
                    {item.kind === 'entry'
                      ? item.timeEntry?.label
                      : nameList(namesOf(item.personIds))}
                  </b>
                  <small>{line(item)}</small>
                  {item.summary && <span className={d.clamp}>{item.summary}</span>}
                </span>
              </button>
              <Linked interactionId={item.id} personIds={item.personIds} />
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
