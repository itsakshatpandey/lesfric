import { useState } from 'react';
import { todayIn, zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { DateField } from '../../../../shared/ui/DateField';
import { TextField } from '../../../../shared/ui/Field';
import { clockText, parseClockText } from '../domain/when';
import s from './forms.module.css';

/** State for a "when did this happen" pair of fields, in the user's timezone. */
export function useWhen(
  original: string | undefined,
  timezone: string,
  /** Where the fields of a new record start out, when that isn't now. */
  preset?: { date: string; minutes: number },
) {
  const [openedAt] = useState(() => new Date());
  const initial = preset ?? zonedParts(original ? new Date(original) : openedAt, timezone);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(clockText(initial.minutes));
  const untouched = date === initial.date && time === clockText(initial.minutes);

  /**
   * What to send as `at`: nothing if the fields weren't touched (so an edit keeps its
   * seconds and a new record gets the server's "now"), or a problem to show.
   */
  function resolve(): { at?: string } | { problem: string } {
    if (untouched && !preset) return {};
    const minutes = parseClockText(time);
    if (minutes === null) return { problem: 'Write the time like 9:30 or 18:05' };
    const at = zonedInstant(date, minutes, timezone);
    if (at.getTime() > Date.now()) return { problem: 'That hasn’t happened yet' };
    return { at: at.toISOString() };
  }

  return { date, setDate, time, setTime, resolve, today: todayIn(timezone) };
}

export function WhenFields({ when }: { when: ReturnType<typeof useWhen> }) {
  return (
    <div className={s.when}>
      <DateField label="On" required value={when.date} onChange={when.setDate} />
      <TextField
        label="At"
        required
        inputMode="numeric"
        placeholder="15:40"
        value={when.time}
        onChange={(e) => {
          when.setTime(e.target.value);
        }}
      />
    </div>
  );
}
