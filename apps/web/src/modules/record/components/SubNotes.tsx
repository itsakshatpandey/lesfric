import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Note, NoteSummary } from '../api/record-api';
import { noteName } from '../domain/tree';
import { useFreshNote } from '../hooks/queries';
import { useAutosave, type SaveState } from '../hooks/use-autosave';
import s from '../record.module.css';

// The editor is large, so it is only fetched once a note is opened.
const BlockEditor = lazy(() => import('./BlockEditor'));

/** True once the element has come within a screen of the viewport, and stays true. */
function useNear(ref: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const watch = new IntersectionObserver(
      (seen) => {
        if (seen.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: '800px 0px' },
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
    };
  }, [ref, near]);
  return near;
}

interface Props {
  notes: { note: NoteSummary; depth: number }[];
  /** Told how each note's saving is going, and when it goes away. */
  onState: (id: string, state: SaveState | null) => void;
}

/** Every note below the open one, one after the other, each of them editable here. */
export function SubNotes({ notes, onState }: Props) {
  return (
    <div className={s.subnotes}>
      {notes.map(({ note, depth }) => (
        <Section key={note.id} summary={note} depth={depth} onState={onState} />
      ))}
    </div>
  );
}

function Section({
  summary,
  depth,
  onState,
}: {
  summary: NoteSummary;
  depth: number;
  onState: Props['onState'];
}) {
  const ref = useRef<HTMLElement>(null);
  const near = useNear(ref);
  // Only fetched when it is about to be seen, so a big note doesn't load everything at once.
  return (
    <section ref={ref} className={s.section} data-depth={Math.min(depth, 4)}>
      {near ? (
        <Loaded summary={summary} onState={onState} />
      ) : (
        <h2 className={s.sectionTitle}>{noteName(summary)}</h2>
      )}
    </section>
  );
}

function Loaded({ summary, onState }: { summary: NoteSummary; onState: Props['onState'] }) {
  const { note, error } = useFreshNote(summary.id);
  if (error) return <ErrorNote error={error} />;
  if (!note) {
    return (
      <>
        <h2 className={s.sectionTitle}>{noteName(summary)}</h2>
        <p className={s.quiet}>Loading…</p>
      </>
    );
  }
  return <Body note={note} onState={onState} />;
}

function Body({ note, onState }: { note: Note; onState: Props['onState'] }) {
  const { state, error, change } = useAutosave(note);
  const [title, setTitle] = useState(note.title);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    onState(note.id, state);
  }, [note.id, state, onState]);
  useEffect(
    () => () => {
      onState(note.id, null);
    },
    [note.id, onState],
  );
  return (
    <>
      <header className={s.sectionHead}>
        <button
          type="button"
          className={s.twisty}
          aria-label={open ? `Hide ${noteName(note)}` : `Show ${noteName(note)}`}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <input
          className={s.sectionInput}
          value={title}
          maxLength={200}
          placeholder="Untitled"
          aria-label="Title of this sub-note"
          onChange={(e) => {
            setTitle(e.target.value);
            change({ title: e.target.value });
          }}
        />
        <span className={s.quiet} role="status">
          {state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved' : ''}
        </span>
        <Link
          to={`/record/notes/${note.id}`}
          className={s.sectionLink}
          aria-label={`Open ${noteName(note)} on its own`}
          title="Open on its own"
        >
          <ExternalLink size={15} />
        </Link>
      </header>
      <ErrorNote error={error} />
      {/* Hidden rather than removed, because the editor only reads its content once. */}
      <div hidden={!open}>
        <Suspense fallback={<p className={s.quiet}>Loading the editor…</p>}>
          <BlockEditor
            noteId={note.id}
            blocks={note.blocks}
            onChange={(blocks) => {
              change({ blocks });
            }}
          />
        </Suspense>
      </div>
    </>
  );
}
