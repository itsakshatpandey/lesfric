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
  taskIds: string[];
  /** Who it was done with, by name. */
  people: string[];
}

/** The ids of the time entries a page refers to. */
export function entryIdsIn(text: string): string[] {
  return text
    .split('\n')
    .map((line) => TOKEN_LINE.exec(line.trim())?.[1])
    .filter((id): id is string => id !== undefined);
}

function when(entry: JournalEntry, timezone: string): string {
  return `${clock(entry.start, timezone)}–${entry.end ? clock(entry.end, timezone) : 'now'}`;
}

const names = new Intl.ListFormat('en-GB', { type: 'conjunction' });
const distinct = (values: string[]) => [...new Set(values)];

/** Entries of one activity as a single block: all their times, people and notes. */
function describe(entries: readonly JournalEntry[], timezone: string): string {
  const inOrder = [...entries].sort((a, b) => a.start.getTime() - b.start.getTime());
  // One spelling of each name, however it was capitalised.
  const labels = new Map(
    inOrder.map((e) => [e.label.trim().toLowerCase(), e.label] as const).reverse(),
  );
  const title = [...labels.values()].reverse().join(' / ');
  const total = inOrder.reduce(
    (sum, e) => sum + (e.end ? e.end.getTime() - e.start.getTime() : 0),
    0,
  );
  const times = inOrder.map((e) => when(e, timezone)).join(', ');
  const head = `**${title}** · ${times}${total > 0 ? ` · ${length(total)}` : ''}`;
  const people = distinct(inOrder.flatMap((e) => e.people));
  const notes = distinct(inOrder.flatMap((e) => e.description?.trim() || []));
  return [head, ...(people.length > 0 ? [`With ${names.format(people)}`] : []), ...notes].join(
    '\n\n',
  );
}

/** Entries with the same name, or on the same tasks, are one activity. */
function activities(entries: readonly JournalEntry[]): JournalEntry[][] {
  let groups: { keys: Set<string>; entries: JournalEntry[] }[] = [];
  for (const entry of entries) {
    const keys = [`name:${entry.label.trim().toLowerCase()}`];
    if (entry.taskIds.length > 0) keys.push(`tasks:${[...entry.taskIds].sort().join()}`);
    const joined = groups.filter((g) => keys.some((k) => g.keys.has(k)));
    const merged = {
      keys: new Set([...keys, ...joined.flatMap((g) => [...g.keys])]),
      entries: [...joined.flatMap((g) => g.entries), entry],
    };
    const [first] = joined;
    if (!first) groups.push(merged);
    else {
      groups = groups.flatMap((g) => (g === first ? [merged] : joined.includes(g) ? [] : [g]));
    }
  }
  return groups.map((g) => g.entries);
}

/**
 * The page as it reads: what was written stays as written, and each time entry line is replaced
 * by that entry's details as they are now. An activity done more than once shows once, where it
 * first appears. An entry that is gone leaves nothing behind.
 */
export function renderJournal(
  text: string,
  entries: ReadonlyMap<string, JournalEntry>,
  timezone: string,
): string {
  const onPage = distinct(entryIdsIn(text)).flatMap((id) => entries.get(id) ?? []);
  // The block goes on the line of whichever of its entries the page mentions first.
  const blocks = new Map(
    activities(onPage).map((group) => {
      const ids = new Set(group.map((e) => e.id));
      return [onPage.find((e) => ids.has(e.id))?.id, describe(group, timezone)] as const;
    }),
  );
  const shown = new Set<string>();
  return text
    .split('\n')
    .flatMap((line) => {
      const id = TOKEN_LINE.exec(line.trim())?.[1];
      if (id === undefined) return [line];
      const block = blocks.get(id);
      if (!block || shown.has(id)) return [];
      shown.add(id);
      return [block];
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The page with a line for every entry given that it doesn't mention yet, each put before the
 * first entry that started later, so the day reads in order. What was written stays where it was.
 */
export function withEntries(
  text: string,
  entries: readonly JournalEntry[],
  starts: ReadonlyMap<string, Date>,
  timezone: string,
): string {
  const there = new Set(entryIdsIn(text));
  const missing = entries
    // Some older pages hold an entry's details as written text.
    .filter((e) => !there.has(e.id) && !text.includes(describe([e], timezone).split('\n')[0] ?? ''))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  if (missing.length === 0) return text;
  const lines = text ? text.split('\n') : [];
  for (const entry of missing) {
    const later = lines.findIndex((line) => {
      const id = TOKEN_LINE.exec(line.trim())?.[1];
      return id !== undefined && (starts.get(id)?.getTime() ?? 0) > entry.start.getTime();
    });
    if (later < 0) lines.push('', entryToken(entry.id));
    else lines.splice(later, 0, entryToken(entry.id), '');
  }
  return lines.join('\n').trim();
}
