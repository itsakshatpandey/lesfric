import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useInteractions, usePeople } from '../hooks/queries';
import s from './connect.module.css';

/** How many of the latest interactions are offered, besides those already chosen. */
const OFFERED = 12;

/** Which interactions a thought or feeling is about. Hidden until there is one to pick. */
export function InteractionPicker({
  personIds,
  value,
  onChange,
}: {
  /** Offers only interactions with one of these people, if any are given. */
  personIds: string[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { timezone } = useConnectDeps();
  const today = todayIn(timezone);
  const feed = useInteractions(addDays(today, -365), today);
  const people = usePeople();
  const all = feed.data ?? [];
  const latest = new Set(
    all
      .filter((i) => personIds.length === 0 || i.personIds.some((id) => personIds.includes(id)))
      .slice(0, OFFERED)
      .map((i) => i.id),
  );
  const shown = all.filter((i) => latest.has(i.id) || value.includes(i.id));
  if (shown.length === 0) return null;
  return (
    <div className={s.group}>
      <span>About an interaction (optional)</span>
      <div className={s.options} role="group" aria-label="Interactions">
        {shown.map((i) => {
          const date = i.start ? zonedParts(new Date(i.start), timezone).date : (i.date ?? today);
          const names = i.personIds.flatMap(
            (id) => people.data?.find((p) => p.id === id)?.name ?? [],
          );
          const label = [
            date === today ? 'Today' : shortDate(date, today),
            nameList(names),
            i.topic ?? i.timeEntry?.label,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <button
              key={i.id}
              type="button"
              className={s.option}
              title={label}
              aria-pressed={value.includes(i.id)}
              onClick={() => {
                onChange(
                  value.includes(i.id) ? value.filter((id) => id !== i.id) : [...value, i.id],
                );
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
