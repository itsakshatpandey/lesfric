import { Dialog } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useEntries } from '../hooks/queries';
import { EntryDialog } from './EntryDialog';

/** Opens the editor for an entry known only by its id and a local date it covers. */
export function EntryEditor({
  id,
  date,
  onClose,
}: {
  id: string;
  date: string;
  onClose: () => void;
}) {
  const entries = useEntries(date, date);
  const entry = entries.data?.find((e) => e.id === id);
  if (entry) return <EntryDialog mode={{ kind: 'edit', entry }} onClose={onClose} />;
  if (entries.error || (entries.data && !entries.isFetching)) {
    return (
      <Dialog title="Time entry" onClose={onClose}>
        {entries.error ? (
          <ErrorNote error={entries.error} />
        ) : (
          <p>This time entry no longer exists.</p>
        )}
      </Dialog>
    );
  }
  return null;
}
