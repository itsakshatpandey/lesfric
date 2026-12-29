import { Heart, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useFeelings, useThoughts } from '../hooks/queries';
import { FeelingDialog } from './FeelingDialog';
import { ThoughtDialog } from './ThoughtDialog';
import { Track } from './Track';
import s from './impressions.module.css';

/**
 * The thoughts and feelings about one event or interaction, for showing under it in a list,
 * with buttons to add more. Every instance reads from the same two requests.
 */
export function Linked({
  eventId,
  interactionId,
  personIds = [],
}: {
  eventId?: string;
  interactionId?: string;
  /** Who a new thought or feeling starts out being about. */
  personIds?: string[];
}) {
  const feelings = useFeelings({ linked: 'true' });
  const thoughts = useThoughts({ linked: 'true' });
  const [adding, setAdding] = useState<'thought' | 'feeling' | null>(null);
  const close = () => {
    setAdding(null);
  };
  const about = (r: { eventIds: string[]; interactionIds: string[] }) =>
    (eventId !== undefined && r.eventIds.includes(eventId)) ||
    (interactionId !== undefined && r.interactionIds.includes(interactionId));
  const start = {
    personIds,
    eventIds: eventId ? [eventId] : [],
    interactionIds: interactionId ? [interactionId] : [],
  };

  return (
    <div className={s.linked}>
      <ErrorNote error={feelings.error ?? thoughts.error} />
      <Track
        flat
        feelings={(feelings.data ?? []).filter(about)}
        thoughts={(thoughts.data ?? []).filter(about)}
      />
      <div className={s.buttons}>
        <Button
          variant="ghost"
          onClick={() => {
            setAdding('thought');
          }}
        >
          <MessageSquare size={14} />
          Thought
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setAdding('feeling');
          }}
        >
          <Heart size={14} />
          Feeling
        </Button>
      </div>
      {adding === 'thought' && <ThoughtDialog {...start} onClose={close} />}
      {adding === 'feeling' && <FeelingDialog {...start} onClose={close} />}
    </div>
  );
}
