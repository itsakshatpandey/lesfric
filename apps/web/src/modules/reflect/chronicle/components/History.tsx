import { Layers, Pencil, Play, Trash2 } from 'lucide-react';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { CSSProperties } from 'react';
import { shortDate, zonedParts } from '../../../../shared/lib/dates';
import { Menu, type MenuItem } from '../../../../shared/ui/Menu';
import type { Category, Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { clock, duration, entryLabel, goalNames } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import s from './history.module.css';

export interface EntryActions {
  onEdit: (entry: Entry) => void;
  onContinue: (entry: Entry) => void;
  onKeep: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

interface Props extends EntryActions {
  entries: Entry[];
  categories: Category[];
  today: string;
  now: number;
}

/** Entries grouped by the day they started on, newest first, with each day's total. */
export function History({ entries, categories, today, now, ...actions }: Props) {
  const { timezone } = useChronicleDeps();
  const unsaved = useUnsaved();
  if (entries.length === 0) {
    return <p className={s.empty}>Nothing logged in the last 30 days.</p>;
  }

  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const day = zonedParts(new Date(entry.start), timezone).date;
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  const length = (e: Entry) => (e.end ? Date.parse(e.end) : now) - Date.parse(e.start);

  return (
    <div className={s.days}>
      {[...days].map(([day, list], i) => (
        <section key={day} className="rise" style={{ '--i': Math.min(i, 8) } as CSSProperties}>
          <header className={s.head}>
            <h3>{day === today ? 'Today' : shortDate(day, today)}</h3>
            <span className="mono">{duration(list.reduce((sum, e) => sum + length(e), 0))}</span>
          </header>
          <ul className={s.list}>
            {list.map((entry) => {
              const category = categories.find((c) => c.id === entry.categoryId);
              const from = clock(zonedParts(new Date(entry.start), timezone).minutes);
              const to = entry.end
                ? clock(zonedParts(new Date(entry.end), timezone).minutes)
                : 'now';
              const items: MenuItem[] = [
                {
                  label: 'Continue',
                  icon: <Play size={14} />,
                  onSelect: () => {
                    actions.onContinue(entry);
                  },
                },
                {
                  label: 'Edit',
                  icon: <Pencil size={14} />,
                  onSelect: () => {
                    actions.onEdit(entry);
                  },
                },
                ...(entry.overlaps && entry.end
                  ? [
                      {
                        label: 'Keep this one',
                        icon: <Layers size={14} />,
                        onSelect: () => {
                          actions.onKeep(entry);
                        },
                      },
                    ]
                  : []),
                {
                  label: 'Delete',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onSelect: () => {
                    actions.onDelete(entry);
                  },
                },
              ];
              return (
                <li
                  key={entry.id}
                  {...unsaved(entry.id)}
                  className={s.row}
                  data-testid="entry-row"
                  style={
                    {
                      '--color': category ? categoryColors[category.color] : NO_CATEGORY,
                    } as CSSProperties
                  }
                >
                  <i />
                  <div className={s.body}>
                    <div className={s.name}>{entryLabel(entry)}</div>
                    <div className={s.sub}>
                      <span className="mono">
                        {from} – {to}
                      </span>
                      {category && <span>{category.name}</span>}
                      {entry.tasks.length > 0 && (
                        <span>
                          {entry.title ? `${entry.tasks.map((t) => t.name).join(', ')} · ` : ''}
                          {goalNames(entry) || 'No goal'}
                        </span>
                      )}
                      {entry.focus !== null && <span>{entry.focus}% focus</span>}
                      {entry.overlaps && <span className={s.overlap}>overlaps</span>}
                    </div>
                  </div>
                  <b className="mono">{duration(length(entry))}</b>
                  {entry.end === null ? (
                    <span />
                  ) : (
                    <button
                      type="button"
                      className={s.again}
                      aria-label={`Continue ${entryLabel(entry)}`}
                      title="Continue"
                      onClick={() => {
                        actions.onContinue(entry);
                      }}
                    >
                      <Play size={15} fill="currentColor" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={s.remove}
                    aria-label={`Delete ${entryLabel(entry)}`}
                    title="Delete"
                    onClick={() => {
                      actions.onDelete(entry);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                  <Menu label={`Actions for ${entryLabel(entry)}`} items={items} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
