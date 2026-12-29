import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { isNew } from '../../../../shared/lib/saving';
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
  /** `people` are those of an interaction just chosen, for the record to take on. */
  onChange: (ids: string[], people: string[]) => void;
}) {
  const { timezone } = useConnectDeps();
  const today = todayIn(timezone);
  const feed = useInteractions(addDays(today, -365), today);
  const people = usePeople();
  // One that isn't saved yet has no id to link to.
  const all = (feed.data ?? []).filter((i) => !isNew(i.id));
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
                if (value.includes(i.id)) {
                  onChange(
                    value.filter((id) => id !== i.id),
                    [],
                  );
                } else onChange([...value, i.id], i.personIds);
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
