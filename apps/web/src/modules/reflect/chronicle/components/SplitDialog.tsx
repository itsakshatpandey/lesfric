import { useState, type SyntheticEvent } from 'react';
import { zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { Entry } from '../api/chronicle-api';
import { clock, duration, entryLabel, parseClock } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useSplitEntry } from '../hooks/queries';
import s from './entry-form.module.css';

interface Props {
  entry: Entry;
  onBack: () => void;
  onDone: () => void;
}

/** Cuts one entry in two. It starts out halfway through. */
export function SplitDialog({ entry, onBack, onDone }: Props) {
  const { timezone } = useChronicleDeps();
  const split = useSplitEntry();
  const [openedAt] = useState(() => Date.now());
  const start = Date.parse(entry.start);
  const end = entry.end ? Date.parse(entry.end) : openedAt;
  const middle = zonedParts(new Date(Math.round((start + end) / 120_000) * 60_000), timezone);
  const [date, setDate] = useState(middle.date);
  const [time, setTime] = useState(clock(middle.minutes));

  const minutes = parseClock(time);
  const at = minutes === null ? null : zonedInstant(date, minutes, timezone).getTime();
  const inside = at !== null && at > start && at < end;
  const overDays =
    zonedParts(new Date(start), timezone).date !== zonedParts(new Date(end), timezone).date;
  const label = (ms: number) => clock(zonedParts(new Date(ms), timezone).minutes);

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!inside) return;
    split.mutate({ id: entry.id, at: new Date(at).toISOString() }, { onSuccess: onDone });
  }

  return (
    <Dialog title={`Split “${entryLabel(entry)}”`} onClose={onBack}>
      <form className={s.form} onSubmit={submit}>
        {overDays && <DateField label="Split on" required value={date} onChange={setDate} />}
        <TextField
          label="Split at"
          required
          autoFocus
          inputMode="numeric"
          value={time}
          onChange={(e) => {
            setTime(e.target.value);
          }}
        />
        {inside ? (
          <p className={s.length}>
            {label(start)} – {label(at)} ({duration(at - start)}), then {label(at)} –{' '}
            {entry.end ? label(end) : 'now'} ({duration(end - at)})
          </p>
        ) : (
          <p className={s.problem} role="alert">
            Pick a time between {label(start)} and {entry.end ? label(end) : 'now'}
          </p>
        )}
        <ErrorNote error={split.error} />
        <DialogActions>
          <Button onClick={onBack}>Back</Button>
          <Button type="submit" variant="primary" disabled={!inside || split.isPending}>
            Split
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
