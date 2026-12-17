import { zonedParts, todayIn } from '../../../../shared/lib/dates';
import type { Interaction } from '../api/connect-api';
import { useConnectDeps } from '../hooks/connect-context';
import { InteractionDialog, type InteractionDialogMode } from './InteractionDialog';

export type Opened = InteractionDialogMode | { kind: 'entry'; id: string; date: string };

/** What clicking an item of the feed opens: its own dialog, or the time entry it is. */
export function openingFor(item: Interaction, timezone: string): Opened {
  if (item.kind === 'interaction') return { kind: 'edit', interaction: item };
  return {
    kind: 'entry',
    id: item.id,
    date: item.start ? zonedParts(new Date(item.start), timezone).date : todayIn(timezone),
  };
}

export function OpenInteraction({ opened, onClose }: { opened: Opened; onClose: () => void }) {
  const { EntryEditor } = useConnectDeps();
  return opened.kind === 'entry' ? (
    <EntryEditor id={opened.id} date={opened.date} onClose={onClose} />
  ) : (
    <InteractionDialog mode={opened} onClose={onClose} />
  );
}
