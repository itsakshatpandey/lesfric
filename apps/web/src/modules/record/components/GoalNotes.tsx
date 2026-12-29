import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useNotes } from '../hooks/queries';
import { useRecordDeps } from '../hooks/record-context';
import s from '../record.module.css';
import { SubNotes } from './SubNotes';

const CLOSED = 'lesfric.goalNotes.closed';

/**
 * The notes taken about a goal and all the goals under it, shown in full and editable, the
 * way they are in Record. A note about a sub-goal says which one.
 */
export function GoalNotes({ goalId }: { goalId: string }) {
  const { goals } = useRecordDeps();
  const notes = useNotes();
  const all = useQuery({ queryKey: ['record', 'goal-options'], queryFn: goals });
  const ignore = useCallback(() => undefined, []);
  // Remembered in this browser, for all goals.
  const [open, setOpen] = useState(() => localStorage.getItem(CLOSED) !== 'yes');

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
  const mine = (notes.data ?? [])
    .filter((n) => !n.isFolder && n.goalIds.some((id) => inside.has(id)))
    .sort((a, b) => a.order - b.order);

  return (
    <section className={s.goalNotes}>
      <h3>
        <button
          type="button"
          className={s.goalNotesToggle}
          aria-expanded={open}
          onClick={() => {
            localStorage.setItem(CLOSED, open ? 'yes' : 'no');
            setOpen(!open);
          }}
        >
          {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          Notes {mine.length > 0 && <small className={s.quiet}>{mine.length}</small>}
        </button>
      </h3>
      {/* Hidden rather than removed, so that unsaved typing survives collapsing. */}
      <div hidden={!open}>
        {mine.length === 0 ? (
          <p className={s.quiet}>
            No notes are linked to this goal or its sub-goals. Link one from its page in Record.
          </p>
        ) : (
          mine.map((note) => {
            const others = note.goalIds
              .filter((id) => id !== goalId && inside.has(id))
              .map((id) => byId.get(id)?.name)
              .filter(Boolean);
            return (
              <div key={note.id}>
                {others.length > 0 && <p className={s.quiet}>About {others.join(', ')}</p>}
                <SubNotes notes={[{ note, depth: 1 }]} onState={ignore} />
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
