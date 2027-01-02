import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { withBelow } from '../domain/tree';
import { useNotes } from '../hooks/queries';
import { useRecordDeps } from '../hooks/record-context';
import s from '../record.module.css';
import { SubNotes } from './SubNotes';

/**
 * The notes taken about a goal and all the goals under it, shown in full and editable, the
 * way they are in Record. A note about a sub-goal says which one. Starts collapsed, and
 * nothing is fetched until it is opened.
 */
export function GoalNotes({ goalId }: { goalId: string }) {
  const { goals } = useRecordDeps();
  const [open, setOpen] = useState(false);
  // Once opened it stays loaded, so that collapsing it loses nothing.
  const [wanted, setWanted] = useState(false);
  const notes = useNotes(wanted);
  const all = useQuery({
    queryKey: ['record', 'goal-options'],
    queryFn: goals,
    enabled: wanted,
  });
  const loading = notes.isPending || all.isPending;
  const ignore = useCallback(() => undefined, []);
  const byId = new Map((all.data ?? []).map((g) => [g.id, g]));
  // The goal itself, then everything beneath it.
  const inside = new Set<string>([goalId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const g of all.data ?? []) {
      if (g.parentGoalId && inside.has(g.parentGoalId) && !inside.has(g.id)) {
        inside.add(g.id);
        grew = true;
      }
    }
  }
  // Sub-notes come with the note they are under, linked or not.
  const mine = withBelow(notes.data ?? [], (n) => n.goalIds.some((id) => inside.has(id))).filter(
    (x) => !x.note.isFolder,
  );

  return (
    <section className={s.goalNotes}>
      <h3>
        <button
          type="button"
          className={s.goalNotesToggle}
          aria-expanded={open}
          onClick={() => {
            setWanted(true);
            setOpen(!open);
          }}
        >
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          Notes {mine.length > 0 && <small className={s.quiet}>{mine.length}</small>}
        </button>
      </h3>
      {/* Hidden rather than removed, so that unsaved typing survives collapsing. */}
      <div hidden={!open}>
        {!wanted ? null : (notes.error ?? all.error) ? (
          <ErrorNote error={notes.error ?? all.error} />
        ) : loading ? (
          <p className={s.quiet}>Loading…</p>
        ) : mine.length === 0 ? (
          <p className={s.quiet}>
            No notes are linked to this goal or its sub-goals. Link one from its page in Record.
          </p>
        ) : (
          mine.map(({ note, depth }) => {
            const others = note.goalIds
              .filter((id) => id !== goalId && inside.has(id))
              .map((id) => byId.get(id)?.name)
              .filter(Boolean);
            return (
              <div key={note.id}>
                {others.length > 0 && <p className={s.quiet}>About {others.join(', ')}</p>}
                <SubNotes notes={[{ note, depth }]} onState={ignore} />
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
