const clock = (at: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);

function length(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${String(minutes)}m`;
  return minutes % 60 === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(minutes % 60)}m`;
}

/** The line a journal page keeps in place of a time entry. It is filled in when the page is read. */
export const entryToken = (entryId: string) => `{{entry:${entryId}}}`;
const TOKEN_LINE = /^\{\{entry:([\w-]+)\}\}$/;

export interface JournalEntry {
  id: string;
  label: string;
  description: string | null;
  start: Date;
  end: Date | null;
}

/** The ids of the time entries a page refers to. */
export function entryIdsIn(text: string): string[] {
  return text
    .split('\n')
    .map((line) => TOKEN_LINE.exec(line.trim())?.[1])
    .filter((id): id is string => id !== undefined);
}

function describe(entry: JournalEntry, timezone: string): string {
  const end = entry.end;
  const when = end
    ? `${clock(entry.start, timezone)}–${clock(end, timezone)} · ${length(end.getTime() - entry.start.getTime())}`
    : `${clock(entry.start, timezone)}–now`;
  const head = `**${entry.label}** · ${when}`;
  const description = entry.description?.trim();
  return description ? `${head}\n\n${description}` : head;
}

/**
 * The page as it reads: what was written stays as written, and each time entry line is replaced
 * by that entry's details as they are now. An entry that is gone leaves nothing behind.
 */
export function renderJournal(
  text: string,
  entries: ReadonlyMap<string, JournalEntry>,
  timezone: string,
): string {
  return text
    .split('\n')
    .flatMap((line) => {
      const id = TOKEN_LINE.exec(line.trim())?.[1];
      if (id === undefined) return [line];
      const entry = entries.get(id);
      return entry ? [describe(entry, timezone)] : [];
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
