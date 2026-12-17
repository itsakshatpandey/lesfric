import { useEffect } from 'react';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { dayStyles as d } from '../../../../shared/ui/DayCard';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { useLocalDate, useToday, useYear } from '../hooks/queries';

/**
 * Shown right after a difficult feeling is logged: the last few times it came up, and what
 * the next day looked like. Closes itself if there is nothing to show.
 */
export function Nudge({
  feelingTypeId,
  exceptId,
  onClose,
}: {
  feelingTypeId: string;
  exceptId: string;
  onClose: () => void;
}) {
  const today = useToday();
  const localDate = useLocalDate();
  const year = useYear();
  const data = year.data;
  const settled = data !== undefined && !year.isFetching;
  const past = (data?.records.feelings ?? [])
    .filter((f) => f.feelingTypeId === feelingTypeId && f.id !== exceptId)
    .slice(0, 3);
  const nothing = year.isError || (settled && past.length === 0);
  useEffect(() => {
    if (nothing) onClose();
  }, [nothing, onClose]);
  if (!data || past.length === 0) return null;

  const type = data.records.feelingTypes.find((t) => t.id === feelingTypeId);
  const after = (date: string) => {
    const next = data.days.get(addDays(date, 1));
    if (!next) return null;
    const what = [
      ...[...next.categories.keys()].flatMap((id) => data.names.categories.get(id) ?? []),
      ...[...next.goals.keys()].flatMap((id) => data.names.goals.get(id) ?? []),
      ...[...next.people].flatMap((id) => data.names.people.get(id) ?? []),
    ];
    return what.length > 0 ? what.slice(0, 4).join(', ') : null;
  };
  return (
    <Dialog title={`You’ve felt ${(type?.name ?? 'this').toLowerCase()} before`} onClose={onClose}>
      <ul className={d.list} data-testid="nudge">
        {past.map((f) => {
          const date = localDate(f.at);
          const next = after(date);
          return (
            <li key={f.id} className={d.row}>
              <span className={d.body}>
                <small>{shortDate(date, today)}</small>
                {f.note && <span className={d.clamp}>{f.note}</span>}
                {f.outcome && <span>How it turned out: {f.outcome}</span>}
                {next && <small>The day after: {next}</small>}
              </span>
            </li>
          );
        })}
      </ul>
      <DialogActions>
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
