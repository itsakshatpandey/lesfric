import { useState } from 'react';
import { todayIn, zonedInstant, zonedParts } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextField } from '../../../shared/ui/Field';
import type { Live } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { useDay, useWrite } from '../hooks/queries';
import { useClock } from './DraftCard';
import s from './collect.module.css';

/** Moves where the running timer starts or ends, and settles where it crosses logged entries. */
export function LiveTimes({ live }: { live: Live }) {
  const { api, timezone } = useCollectDeps();
  const clock = useClock();
  const day = useDay(todayIn(timezone), true);
  const [from, setFrom] = useState(clock(live.start));
  const [to, setTo] = useState('');

  const entries = day.data?.entries ?? [];
  const start = Date.parse(live.start);
  /** The entry that ended last before the timer began. */
  const before = entries
    .flatMap((e) => (e.end && Date.parse(e.end) <= start ? [{ ...e, end: e.end }] : []))
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0];
  /** Entries still going when the timer began. */
  const across = entries.filter(
    (e) => Date.parse(e.start) < start && (e.end === null || Date.parse(e.end) > start),
  );

  /** A time of day as the latest such moment, so one from before midnight means yesterday. */
  const moment = (value: string) => {
    const [h = 0, m = 0] = value.split(':').map(Number);
    const today = zonedParts(new Date(), timezone).date;
    const at = zonedInstant(today, h * 60 + m, timezone);
    return (at.getTime() > Date.now() ? new Date(at.getTime() - 86_400_000) : at).toISOString();
  };

  const move = useWrite(async (at: string) => {
    if (Date.parse(at) <= Date.parse(live.ownStart)) {
      await api.start({ device: live.deviceId, own: live.ownStart, from: at });
      return;
    }
    // Later than the device saw: what is before it becomes a draft of its own.
    await api.start({ device: live.deviceId, own: live.ownStart, from: live.ownStart });
    await api.stop(live.deviceId, at);
  });
  const end = useWrite((at: string) => api.stop(live.deviceId, at));
  const cut = useWrite((id: string) => api.cutEntry(id, live.start));
  const busy = move.isPending || end.isPending || cut.isPending;

  return (
    <div className={`${s.form ?? ''} ${s.onHero ?? ''}`}>
      <div className={s.row}>
        <TextField
          label="Started"
          type="time"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
          }}
        />
        <TextField
          label="Ended (empty while it runs)"
          type="time"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
          }}
        />
      </div>
      <div className={s.actions}>
        <Button
          variant="primary"
          disabled={
            busy ||
            !from ||
            (!to && from === clock(live.start)) ||
            (to !== '' && Date.parse(moment(to)) <= start)
          }
          onClick={() => {
            if (from !== clock(live.start)) move.mutate(moment(from));
            if (to) end.mutate(moment(to));
          }}
        >
          Save times
        </Button>
        {before && Date.parse(before.end) < start && (
          <Button
            disabled={busy}
            onClick={() => {
              setFrom(clock(before.end));
              move.mutate(before.end);
            }}
          >
            Start at {clock(before.end)}, when “{before.label}” ended
          </Button>
        )}
        {across.map((e) => (
          <Button
            key={e.id}
            disabled={busy}
            onClick={() => {
              cut.mutate(e.id);
            }}
          >
            End “{e.label}” at {clock(live.start)}
          </Button>
        ))}
      </div>
      <ErrorNote error={move.error ?? end.error ?? cut.error ?? day.error} />
    </div>
  );
}
