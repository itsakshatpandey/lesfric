import { useCallback, useState, type ReactNode } from 'react';
import { zonedParts } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Day } from '../api/collect-api';
import { length } from '../domain/duration';
import { focusWith } from '../domain/focus';
import { useCollectDeps } from '../hooks/collect-context';
import { useSettings, useWrite } from '../hooks/queries';
import { useClock } from './DraftCard';
import s from './collect.module.css';

type Affected = Day['affected'][number];
type Asked = Affected & { date: string };

/**
 * For after an entry is saved: `check` looks at what every device did meanwhile, and if anything
 * pulled attention away, `dialog` asks which of it counts and sets the focus. Where the server
 * has Collect switched off it does nothing.
 */
export function useEntryCheck(): {
  check: (entry: { id: string; start: string }) => void;
  dialog: ReactNode;
} {
  const { api, timezone } = useCollectDeps();
  const on = useSettings().data !== undefined;
  const [asked, setAsked] = useState<Asked | null>(null);

  const check = useCallback(
    (entry: { id: string; start: string }) => {
      if (!on) return;
      const { date } = zonedParts(new Date(entry.start), timezone);
      api.day(date).then(
        ({ affected }) => {
          const found = affected.find((a) => a.id === entry.id);
          // Already counted, or so little that ticking it changes nothing.
          if (!found || found.focus === found.next) return;
          if (focusWith(found, new Set(found.by.map((b) => b.label))) === 100) return;
          setAsked({ ...found, date });
        },
        // The entry itself is saved, and Collect still lists it under Distractions.
        () => undefined,
      );
    },
    [api, on, timezone],
  );
  return {
    check,
    dialog: asked && (
      <Ask
        key={asked.id}
        entry={asked}
        onClose={() => {
          setAsked(null);
        }}
      />
    ),
  };
}

function Ask({ entry, onClose }: { entry: Asked; onClose: () => void }) {
  const { api } = useCollectDeps();
  const clock = useClock();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(
    () => new Set(entry.by.filter((b) => b.counted).map((b) => b.label)),
  );
  const focus = focusWith(entry, ticked);
  const save = useWrite(async () => {
    await api.allow({
      device: entry.deviceId,
      start: entry.start,
      end: entry.end,
      labels: entry.by.filter((b) => !ticked.has(b.label)).map((b) => b.label),
      counted: [...ticked],
    });
    await api.applyFocus({ date: entry.date, entryIds: [entry.id] });
    onClose();
  });
  return (
    <Dialog title="What distracted you?" onClose={onClose}>
      <p className={s.when}>
        {entry.label} · {clock(entry.start)} – {clock(entry.end)}
      </p>
      <div className={s.askFocus}>
        <b className="mono">{focus}%</b>
        <span>focus{entry.focus !== null && `, now ${String(entry.focus)}%`}</span>
      </div>
      <div className={s.askList} role="group" aria-label="What counts as distraction">
        {entry.by.map((b) => (
          <label key={b.label} className={s.check}>
            <input
              type="checkbox"
              checked={ticked.has(b.label)}
              onChange={(e) => {
                const next = new Set(ticked);
                if (e.target.checked) next.add(b.label);
                else next.delete(b.label);
                setTicked(next);
              }}
            />
            <span>{b.label}</span>
            <b>{b.seconds < 60 ? `${String(b.seconds)}s` : length(b.seconds * 1000)}</b>
          </label>
        ))}
      </div>
      <ErrorNote error={save.error} />
      <DialogActions>
        <Button onClick={onClose}>Not now</Button>
        <Button
          variant="primary"
          autoFocus
          disabled={save.isPending}
          onClick={() => {
            save.mutate(undefined);
          }}
        >
          Set focus to {focus}%
        </Button>
      </DialogActions>
    </Dialog>
  );
}
