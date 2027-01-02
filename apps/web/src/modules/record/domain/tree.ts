interface Node {
  id: string;
  parentNoteId: string | null;
  title: string;
  order: number;
}

/** The notes in reading order, each with its depth. */
export function inTreeOrder<T extends Node>(notes: readonly T[]): { note: T; depth: number }[] {
  const ids = new Set(notes.map((n) => n.id));
  const walk = (parent: string | null, depth: number): { note: T; depth: number }[] =>
    notes
      .filter((n) =>
        parent === null
          ? n.parentNoteId === null || !ids.has(n.parentNoteId)
          : n.parentNoteId === parent,
      )
      .sort((a, b) => a.order - b.order)
      .flatMap((note) => [{ note, depth }, ...walk(note.id, depth + 1)]);
  return walk(null, 0);
}

/** Everything below a note, in reading order, each with its depth below the note (1 = child). */
export function below<T extends Node>(
  notes: readonly T[],
  id: string,
): { note: T; depth: number }[] {
  const walk = (parent: string, depth: number): { note: T; depth: number }[] =>
    notes
      .filter((n) => n.parentNoteId === parent)
      .sort((a, b) => a.order - b.order)
      .flatMap((note) => [{ note, depth }, ...walk(note.id, depth + 1)]);
  return walk(id, 1);
}

/**
 * The notes that match, each followed by everything below it, in reading order. A match that
 * is already below another one is listed once. Depth is 1 for the topmost match.
 */
export function withBelow<T extends Node>(
  notes: readonly T[],
  matches: (note: T) => boolean,
): { note: T; depth: number }[] {
  let top: number | null = null;
  return inTreeOrder(notes).flatMap(({ note, depth }) => {
    if (top !== null && depth <= top) top = null;
    if (top === null && matches(note)) top = depth;
    return top === null ? [] : [{ note, depth: depth - top + 1 }];
  });
}

export const noteName = (note: { title: string }) => note.title || 'Untitled';

/** Whether a note is asked about: it follows the nearest switch at or above it, on by default. */
export function isRevised(
  notes: readonly { id: string; parentNoteId: string | null; revise: boolean | null }[],
  id: string,
): boolean {
  let at = notes.find((n) => n.id === id);
  while (at && at.revise === null) {
    const parent: string | null = at.parentNoteId;
    at = notes.find((n) => n.id === parent);
  }
  return at?.revise ?? true;
}
