import { Heart, MessageSquare, Star } from 'lucide-react';
import { useCallback, useState } from 'react';
import { EventDialog } from './EventDialog';
import { FeelingDialog } from './FeelingDialog';
import { ThoughtDialog } from './ThoughtDialog';
import s from './event-button.module.css';

const actions = [
  { key: 'feeling', label: 'Feeling', title: 'Log a feeling', Icon: Heart },
  { key: 'thought', label: 'Thought', title: 'Write down a thought', Icon: MessageSquare },
  { key: 'event', label: 'Event', title: 'Add an event', Icon: Star },
] as const;

/** Logs a feeling, thought or event from wherever it is placed. The Chronicle timer shows it. */
export function TimerActions() {
  const [open, setOpen] = useState<(typeof actions)[number]['key'] | null>(null);
  const close = useCallback(() => {
    setOpen(null);
  }, []);
  return (
    <>
      <div className={s.group}>
        {actions.map(({ key, label, title, Icon }) => (
          <button
            key={key}
            type="button"
            className={s.button}
            title={title}
            aria-label={title}
            onClick={() => {
              setOpen(key);
            }}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {open === 'feeling' && <FeelingDialog onClose={close} />}
      {open === 'thought' && <ThoughtDialog onClose={close} />}
      {open === 'event' && <EventDialog onClose={close} />}
    </>
  );
}
