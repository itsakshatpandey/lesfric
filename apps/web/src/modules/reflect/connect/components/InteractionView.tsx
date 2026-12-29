import { Photos } from '../../album';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Fact, Facts, Heading, Prose, ViewDialog } from '../../../../shared/ui/Detail';
import type { Interaction } from '../api/connect-api';
import { clock, duration, initiatedLabel, nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useMediums, usePeople } from '../hooks/queries';
import { PersonNames } from './Names';

/** How the interaction went: the medium, who reached out, the topic and the reason. */
export function InteractionDetailsView({
  personIds,
  medium,
  initiatedBy,
  topic,
  reason,
}: {
  personIds: string[];
  medium: string | null;
  initiatedBy: string[];
  topic: string | null;
  reason: string | null;
}) {
  const people = usePeople();
  const mediums = useMediums();
  const namesOf = (ids: string[]) =>
    ids.flatMap((id) => people.data?.find((p) => p.id === id)?.name ?? []);
  return (
    <>
      <Fact label="With">{personIds.length > 0 && <PersonNames ids={personIds} />}</Fact>
      <Fact label="Medium">{mediums.label(medium)}</Fact>
      <Fact label="Who reached out">{initiatedLabel(initiatedBy, namesOf)}</Fact>
      <Fact label="Topic">{topic}</Fact>
      <Fact label="Reason">{reason}</Fact>
    </>
  );
}

/** A standalone interaction, read-only. Edit turns it into the form. */
export function InteractionView({
  interaction,
  onEdit,
  onClose,
}: {
  interaction: Interaction;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { timezone, Linked } = useConnectDeps();
  const people = usePeople();
  const today = todayIn(timezone);
  const names = interaction.personIds.flatMap(
    (id) => people.data?.find((p) => p.id === id)?.name ?? [],
  );
  const day = interaction.start
    ? zonedParts(new Date(interaction.start), timezone).date
    : (interaction.date ?? today);
  const when = interaction.start
    ? [
        day === today ? 'Today' : shortDate(day, today),
        `${clock(zonedParts(new Date(interaction.start), timezone).minutes)}${
          interaction.end
            ? ` – ${clock(zonedParts(new Date(interaction.end), timezone).minutes)} · ${duration(
                Date.parse(interaction.end) - Date.parse(interaction.start),
              )}`
            : ''
        }`,
      ].join(' · ')
    : `${day === today ? 'Today' : shortDate(day, today)} · Here and there`;
  return (
    <ViewDialog title="Interaction" onEdit={onEdit} onClose={onClose}>
      <Heading title={interaction.topic ?? `With ${nameList(names)}`} sub={when} />
      {interaction.summary && <Prose text={interaction.summary} />}
      <Facts>
        <InteractionDetailsView
          personIds={interaction.personIds}
          medium={interaction.medium}
          initiatedBy={interaction.initiatedBy}
          topic={interaction.topic}
          reason={interaction.reason}
        />
        <Fact label="Time entry">
          {interaction.timeEntry && `Tracked as “${interaction.timeEntry.label}”`}
        </Fact>
      </Facts>
      <Photos kind="interaction" targetId={interaction.id} plain />
      <Linked interactionId={interaction.id} personIds={interaction.personIds} />
    </ViewDialog>
  );
}
