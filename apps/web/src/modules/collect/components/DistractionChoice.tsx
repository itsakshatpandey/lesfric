import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Allow, Day } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { useWrite } from '../hooks/queries';
import { length } from '../domain/duration';
import s from './collect.module.css';

type Item = Day['drafts'][number]['detours'][number];

const span = (seconds: number) => (seconds < 60 ? `${String(seconds)}s` : length(seconds * 1000));

/**
 * What pulled attention away in one stretch. Tap one to choose which of them really count:
 * all start out chosen, and the unticked ones are left out of the focus.
 */
export function DistractionChoice({
  items,
  range,
  entry,
}: {
  items: Item[];
  range: Omit<Allow, 'labels' | 'counted'>;
  /** A logged entry, whose focus is saved again after the choice. */
  entry?: { id: string; date: string };
}) {
  const { api } = useCollectDeps();
  const [choosing, setChoosing] = useState<Set<string> | null>(null);
  const save = useWrite(async (counted: Set<string>) => {
    await api.allow({
      ...range,
      labels: items.filter((i) => !counted.has(i.label)).map((i) => i.label),
      counted: [...counted],
    });
    if (entry) await api.applyFocus({ date: entry.date, entryIds: [entry.id] });
    setChoosing(null);
  });
  if (items.length === 0) return null;

  if (!choosing) {
    return (
      <p className={s.chips}>
        {items.map((i) => (
          <button
            key={i.label}
            type="button"
            className={s.distraction}
            data-off={!i.counted || undefined}
            title="Choose which of these count"
            onClick={() => {
              setChoosing(new Set(items.filter((x) => x.counted).map((x) => x.label)));
            }}
          >
            {i.label} {span(i.seconds)}
          </button>
        ))}
      </p>
    );
  }
  return (
    <div className={s.choice} role="group" aria-label="What counts as distraction">
      <small>Ticked ones count against focus.</small>
      {items.map((i) => (
        <label key={i.label} className={s.check}>
          <input
            type="checkbox"
            checked={choosing.has(i.label)}
            onChange={(e) => {
              const next = new Set(choosing);
              if (e.target.checked) next.add(i.label);
              else next.delete(i.label);
              setChoosing(next);
            }}
          />
          {i.label} <b>{span(i.seconds)}</b>
        </label>
      ))}
      <ErrorNote error={save.error} />
      <div className={s.actions}>
        <Button
          variant="primary"
          disabled={save.isPending}
          onClick={() => {
            save.mutate(choosing);
          }}
        >
          Save
        </Button>
        <Button
          onClick={() => {
            setChoosing(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
