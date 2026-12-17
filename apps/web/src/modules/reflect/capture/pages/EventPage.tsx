import { ArrowLeft, Heart, MessageSquare, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { EventDialog } from '../components/EventDialog';
import { FeelingDialog } from '../components/FeelingDialog';
import { ThoughtDialog } from '../components/ThoughtDialog';
import { Track } from '../components/Track';
import { clockText } from '../domain/when';
import { useCaptureDeps } from '../hooks/capture-context';
import { useEvent, useFeelings, useThoughts } from '../hooks/queries';
import s from './capture-page.module.css';

/** One event, with everything the user thought and felt about it. */
export function EventPage() {
  const { id = '' } = useParams();
  const { timezone } = useCaptureDeps();
  const navigate = useNavigate();
  const event = useEvent(id);
  const feelings = useFeelings({ eventId: id });
  const thoughts = useThoughts({ eventId: id });
  const [open, setOpen] = useState<'edit' | 'thought' | 'feeling' | null>(null);
  const close = () => {
    setOpen(null);
  };
  const today = todayIn(timezone);
  const when = event.data && zonedParts(new Date(event.data.at), timezone);

  return (
    <>
      <Link to="/capture/events" className={s.back}>
        <ArrowLeft size={16} />
        Events
      </Link>
      <ErrorNote error={event.error ?? feelings.error ?? thoughts.error} />
      {event.data && when && (
        <>
          <section className={`${s.hero ?? ''} rise`}>
            <small>
              {when.date === today ? 'Today' : shortDate(when.date, today)} ·{' '}
              {clockText(when.minutes)}
            </small>
            <h1>{event.data.description}</h1>
            <div>
              <Button
                onClick={() => {
                  setOpen('edit');
                }}
              >
                <Pencil size={15} />
                Edit
              </Button>
            </div>
          </section>
          <section className={`${s.panel ?? ''} rise`}>
            <header>
              <h3>What you thought and felt</h3>
              <div className={s.buttons}>
                <Button
                  onClick={() => {
                    setOpen('thought');
                  }}
                >
                  <MessageSquare size={15} />
                  Thought
                </Button>
                <Button
                  onClick={() => {
                    setOpen('feeling');
                  }}
                >
                  <Heart size={15} />
                  Feeling
                </Button>
              </div>
            </header>
            <Track
              feelings={feelings.data ?? []}
              thoughts={thoughts.data ?? []}
              empty="Nothing yet."
            />
          </section>
        </>
      )}
      {open === 'edit' && event.data && (
        <EventDialog
          event={event.data}
          onClose={close}
          onDeleted={() => void navigate('/capture/events', { replace: true })}
        />
      )}
      {open === 'thought' && <ThoughtDialog eventIds={[id]} onClose={close} />}
      {open === 'feeling' && <FeelingDialog eventIds={[id]} onClose={close} />}
    </>
  );
}
