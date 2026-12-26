import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Fact, Facts, Heading, Prose, ViewDialog } from '../../../../shared/ui/Detail';
import { Tags } from '../../../../shared/ui/Detail';
import type { Feeling, Moment, Progress, Thought } from '../api/capture-api';
import { clockText } from '../domain/when';
import { useCaptureDeps } from '../hooks/capture-context';
import { useEvents, useFeelingTypes, useGoalOptions } from '../hooks/queries';

const momentName: Record<Moment, string> = {
  start: 'Start of the day',
  day: 'During the day',
  end: 'End of the day',
};

function useWhen(at: string) {
  const { timezone } = useCaptureDeps();
  const today = todayIn(timezone);
  const { date, minutes } = zonedParts(new Date(at), timezone);
  return `${date === today ? 'Today' : shortDate(date, today)} · ${clockText(minutes)}`;
}

/** The events a record is about. */
function EventNames({ ids }: { ids: string[] }) {
  const events = useEvents();
  if (ids.length === 0) return null;
  return (
    <Tags>
      {ids.map((id) => (
        <li key={id}>{events.data?.find((e) => e.id === id)?.description ?? 'An event'}</li>
      ))}
    </Tags>
  );
}

interface Common {
  onEdit: () => void;
  onClose: () => void;
}

/** The people, events and interactions a feeling or thought is about. */
function About({
  personIds,
  eventIds,
  interactionIds,
}: {
  personIds: string[];
  eventIds: string[];
  interactionIds: string[];
}) {
  const { PersonNames, InteractionNames } = useCaptureDeps();
  return (
    <>
      <Fact label="About">{personIds.length > 0 && <PersonNames ids={personIds} />}</Fact>
      <Fact label="Event">{eventIds.length > 0 && <EventNames ids={eventIds} />}</Fact>
      <Fact label="Interaction">
        {interactionIds.length > 0 && <InteractionNames ids={interactionIds} />}
      </Fact>
    </>
  );
}

export function FeelingView({ feeling, onEdit, onClose }: Common & { feeling: Feeling }) {
  const types = useFeelingTypes();
  const type = types.data?.find((t) => t.id === feeling.feelingTypeId);
  const when = useWhen(feeling.at);
  return (
    <ViewDialog title="Feeling" onEdit={onEdit} onClose={onClose}>
      <Heading title={type?.name ?? 'Feeling'} color={type?.color} sub={when} />
      {feeling.note && <Prose text={feeling.note} />}
      <Facts>
        <Fact label="How it turned out">{feeling.outcome && <Prose text={feeling.outcome} />}</Fact>
        <Fact label="Part of the day">{momentName[feeling.moment]}</Fact>
        <About
          personIds={feeling.personIds}
          eventIds={feeling.eventIds}
          interactionIds={feeling.interactionIds}
        />
      </Facts>
    </ViewDialog>
  );
}

export function ThoughtView({ thought, onEdit, onClose }: Common & { thought: Thought }) {
  const when = useWhen(thought.at);
  return (
    <ViewDialog title="Thought" onEdit={onEdit} onClose={onClose}>
      <Heading title="Thought" sub={when} />
      <Prose text={thought.text} />
      <Facts>
        <Fact label="Part of the day">{momentName[thought.moment]}</Fact>
        <About
          personIds={thought.personIds}
          eventIds={thought.eventIds}
          interactionIds={thought.interactionIds}
        />
      </Facts>
    </ViewDialog>
  );
}

export function ProgressView({ note, onEdit, onClose }: Common & { note: Progress }) {
  const { timezone } = useCaptureDeps();
  const goals = useGoalOptions();
  const today = todayIn(timezone);
  return (
    <ViewDialog title="Progress" onEdit={onEdit} onClose={onClose}>
      <Heading title="Progress" sub={note.date === today ? 'Today' : shortDate(note.date, today)} />
      <Prose text={note.text} />
      <Facts>
        <Fact label="Goals">
          {note.goalIds.length > 0 && (
            <Tags>
              {note.goalIds.map((id) => (
                <li key={id}>{goals.data?.find((g) => g.id === id)?.name ?? 'A goal'}</li>
              ))}
            </Tags>
          )}
        </Fact>
      </Facts>
    </ViewDialog>
  );
}
