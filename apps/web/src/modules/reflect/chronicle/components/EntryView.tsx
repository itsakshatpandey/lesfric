import { goalNames } from '../domain/entries';
import { Photos } from '../../album';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Fact, Facts, Heading, Prose, ViewDialog } from '../../../../shared/ui/Detail';
import type { Entry } from '../api/chronicle-api';
import { categoryColors } from '../domain/colors';
import { clock, duration, entryLabel } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useCategories, useNow } from '../hooks/queries';

/** A time entry, read-only, with everything about it. Edit turns it into the form. */
export function EntryView({
  entry,
  onEdit,
  onClose,
}: {
  entry: Entry;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { timezone, people } = useChronicleDeps();
  const categories = useCategories();
  const now = useNow(30_000);
  const today = todayIn(timezone);
  const start = zonedParts(new Date(entry.start), timezone);
  const end = entry.end ? zonedParts(new Date(entry.end), timezone) : null;
  const category = categories.data?.find((c) => c.id === entry.categoryId);
  const ms = (entry.end ? Date.parse(entry.end) : now) - Date.parse(entry.start);
  const span = `${clock(start.minutes)} – ${
    end
      ? `${end.date === start.date ? '' : `${shortDate(end.date, today)} `}${clock(end.minutes)}`
      : 'now'
  }`;
  const when = [
    start.date === today ? 'Today' : shortDate(start.date, today),
    span,
    entry.end ? duration(ms) : `${duration(ms)} so far`,
  ].join(' · ');
  return (
    <ViewDialog title="Time entry" onEdit={onEdit} onClose={onClose}>
      <Heading
        title={entryLabel(entry)}
        color={category && categoryColors[category.color]}
        sub={when}
      />
      {entry.description && <Prose text={entry.description} />}
      <Facts>
        <Fact label={entry.tasks.length > 1 ? 'Tasks' : 'Task'}>
          {entry.tasks.map((t) => t.name).join(', ') || undefined}
        </Fact>
        <Fact label="Goal">{goalNames(entry) || undefined}</Fact>
        <Fact label="Category">{category?.name}</Fact>
        <Fact label="Focus">{entry.focus === null ? undefined : `${String(entry.focus)}%`}</Fact>
        <Fact label="Running">{entry.end === null ? 'The timer is still going' : undefined}</Fact>
        <Fact label="Overlap">
          {entry.overlaps ? 'Another entry covers some of this time' : undefined}
        </Fact>
        {entry.personIds.length > 0 && (
          <people.View
            personIds={entry.personIds}
            medium={entry.medium}
            initiatedBy={entry.initiatedBy}
            topic={entry.topic}
            reason={entry.reason}
          />
        )}
      </Facts>
      {entry.personIds.length > 0 && <Photos kind="interaction" targetId={entry.id} plain />}
    </ViewDialog>
  );
}
