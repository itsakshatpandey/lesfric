import { ChevronRight, Plus } from 'lucide-react';
import { useUnsaved } from '../../../../shared/lib/saving';
import { useState } from 'react';
import { Link } from 'react-router';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { LoadMore } from '../../../../shared/ui/LoadMore';
import { EventDialog } from '../components/EventDialog';
import { Linked } from '../components/Linked';
import { useCaptureDeps } from '../hooks/capture-context';
import { useEventPages } from '../hooks/queries';
import s from './capture-page.module.css';

export function EventsPage() {
  const { timezone } = useCaptureDeps();
  const events = useEventPages();
  const unsaved = useUnsaved();
  const [adding, setAdding] = useState(false);
  const today = todayIn(timezone);
  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>Events</h1>
        <Button
          variant="primary"
          onClick={() => {
            setAdding(true);
          }}
        >
          <Plus size={17} />
          Event
        </Button>
      </div>
      <ErrorNote error={events.error} />
      {events.data && events.data.length > 0 && (
        <ul className={`${s.rows ?? ''} rise`}>
          {events.data.map((event) => {
            const { date } = zonedParts(new Date(event.at), timezone);
            return (
              <li key={event.id} {...unsaved(event.id)}>
                <Link to={event.id} className={s.row}>
                  <span className={s.rowText}>
                    <small>{date === today ? 'Today' : shortDate(date, today)}</small>
                    <b>{event.description}</b>
                  </span>
                  <ChevronRight size={18} />
                </Link>
                <Linked eventId={event.id} />
              </li>
            );
          })}
        </ul>
      )}
      {events.hasMore && <LoadMore onMore={events.more} busy={events.busy} />}
      {events.data?.length === 0 && (
        <p className={`${s.panel ?? ''} ${s.muted ?? ''} rise`}>
          Moments worth remembering go here: got the interview, power cut, first run in months.
        </p>
      )}
      {adding && (
        <EventDialog
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
