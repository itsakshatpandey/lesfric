import type { Moment } from '../api/capture-api';
import { useEventsById, useRecentEvents } from '../hooks/queries';
import s from './forms.module.css';

const moments: { value: Moment; label: string }[] = [
  { value: 'start', label: 'Start of day' },
  { value: 'day', label: 'During the day' },
  { value: 'end', label: 'End of day' },
];

export function MomentField({
  value,
  onChange,
}: {
  value: Moment;
  onChange: (value: Moment) => void;
}) {
  return (
    <div className={s.group}>
      <span>Part of the day</span>
      <div className={s.options} role="group" aria-label="Part of the day">
        {moments.map((m) => (
          <button
            key={m.value}
            type="button"
            className={s.option}
            aria-pressed={m.value === value}
            onClick={() => {
              onChange(m.value);
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which events a thought or feeling is about. Hidden until there is an event to pick. */
export function EventsField({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  // The latest few, plus whatever is already chosen.
  const events = useRecentEvents(12);
  const latest = events.data ?? [];
  const older = useEventsById(
    events.data ? value.filter((id) => !latest.some((e) => e.id === id)) : [],
  );
  const shown = [...latest, ...older];
  if (shown.length === 0) return null;
  return (
    <div className={s.group}>
      <span>About an event (optional)</span>
      <div className={s.options} role="group" aria-label="Events">
        {shown.map((e) => (
          <button
            key={e.id}
            type="button"
            className={s.option}
            title={e.description}
            aria-pressed={value.includes(e.id)}
            onClick={() => {
              onChange(value.includes(e.id) ? value.filter((id) => id !== e.id) : [...value, e.id]);
            }}
          >
            {e.description}
          </button>
        ))}
      </div>
    </div>
  );
}
