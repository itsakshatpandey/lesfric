import { useMutation } from '@tanstack/react-query';
import { Download, History, Layers, Plus, Sparkles, Trash2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Note } from '../api/record-api';
import { DeleteNoteDialog, VersionsDialog } from '../components/NoteDialogs';
import { GoalPicker } from '../components/GoalPicker';
import { FolderView } from '../components/FolderView';
import { RevisionControls } from '../components/RevisionControls';
import { SubNotes } from '../components/SubNotes';
import { below } from '../domain/tree';
import { useNote, useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import { useAutosave, type SaveState } from '../hooks/use-autosave';
import s from '../record.module.css';

// The editor is large, so it is only fetched once a note is opened.
const BlockEditor = lazy(() => import('../components/BlockEditor'));

const TOGETHER = 'record.sub-notes-inline';

/** Brings the block named in the address into view, once the editor has drawn it. */
function useScrollToBlock() {
  const [params] = useSearchParams();
  const block = params.get('block');
  useEffect(() => {
    if (!block) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const found = document.querySelector(`[data-id="${CSS.escape(block)}"]`);
      found?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      tries += 1;
      if (found || tries > 40) window.clearInterval(timer);
    }, 100);
    return () => {
      window.clearInterval(timer);
    };
  }, [block]);
}

export function NotePage() {
  const { id = '' } = useParams();
  const note = useNote(id);
  // Changing it mounts the editor again, on freshly loaded content.
  const [generation, setGeneration] = useState(0);
  if (note.error) return <ErrorNote error={note.error} />;
  if (!note.data) return <p className={s.quiet}>Loading…</p>;
  if (note.data.isFolder) return <FolderView key={id} folder={note.data} />;
  return (
    <OpenNote
      key={`${id}-${String(generation)}`}
      note={note.data}
      reload={async () => {
        await note.refetch();
        setGeneration((g) => g + 1);
      }}
    />
  );
}

function OpenNote({ note, reload }: { note: Note; reload: () => Promise<void> }) {
  const api = useRecordApi();
  useScrollToBlock();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  const { state, error, change, flush } = useAutosave(note);
  const [title, setTitle] = useState(note.title);
  const [dialog, setDialog] = useState<'delete' | 'versions' | null>(null);
  const hasChildren = notes.data?.some((n) => n.parentNoteId === note.id) ?? false;
  const [together, setTogether] = useState(() => localStorage.getItem(TOGETHER) !== 'off');
  const inline =
    together && hasChildren ? below(notes.data ?? [], note.id).filter((x) => !x.note.isFolder) : [];
  // How saving is going in each note shown below this one.
  const [inner, setInner] = useState<Record<string, SaveState>>({});
  const onInner = useCallback((id: string, next: SaveState | null) => {
    setInner((was) => {
      if (next === null) {
        const { [id]: _gone, ...rest } = was;
        return _gone === undefined ? was : rest;
      }
      return was[id] === next ? was : { ...was, [id]: next };
    });
  }, []);
  const states = [state, ...Object.values(inner)];
  const overall: SaveState = states.includes('error')
    ? 'error'
    : states.includes('saving')
      ? 'saving'
      : 'saved';

  const [goalIds, setGoalIds] = useState(note.goalIds);
  const link = useMutation({
    mutationFn: (next: string[]) => api.updateNote(note.id, { goalIds: next }),
    onSuccess: refresh,
  });
  const addChild = useMutation({
    mutationFn: () => api.createNote({ parentNoteId: note.id }),
    onSuccess: async (child) => {
      await refresh();
      // With the sub-notes shown here, the new one appears below, ready to be written in.
      if (!(together && hasChildren)) void navigate(`/record/notes/${child.id}`);
    },
  });
  const exportPdf = useMutation({
    mutationFn: async (children: boolean) => {
      await flush();
      const url = URL.createObjectURL(await api.exportPdf(note.id, children));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${title || 'note'}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const restore = useMutation({
    mutationFn: async (version: { title: string; blocks: Note['blocks'] }) => {
      await flush();
      const now = await api.getNote(note.id);
      await api.updateNote(note.id, {
        revision: now.revision,
        title: version.title,
        blocks: version.blocks,
        keepVersion: true,
      });
      await reload();
    },
  });

  return (
    <article className={inline.length > 0 ? s.together : undefined}>
      <div className={s.tools}>
        <span className={s.quiet} role="status">
          {overall === 'saving' ? 'Saving…' : overall === 'error' ? 'Not saved' : 'Saved'}
        </span>
        {hasChildren && (
          <Button
            aria-pressed={together}
            title="Show every sub-note below this one, so they can all be read and edited here"
            onClick={() => {
              localStorage.setItem(TOGETHER, together ? 'off' : 'on');
              setTogether(!together);
            }}
          >
            <Layers size={16} /> {together ? 'Showing sub-notes' : 'Show sub-notes'}
          </Button>
        )}
        <Button variant="primary" onClick={() => void navigate(`/record/new?target=${note.id}`)}>
          <Sparkles size={16} /> Build on this
        </Button>
        <RevisionControls noteId={note.id} canAsk={note.blocks.length > 0} />
        <Button
          onClick={() => {
            addChild.mutate();
          }}
        >
          <Plus size={16} /> Sub-note
        </Button>
        <Button
          disabled={exportPdf.isPending}
          onClick={() => {
            exportPdf.mutate(false);
          }}
        >
          <Download size={16} /> PDF
        </Button>
        {hasChildren && (
          <Button
            disabled={exportPdf.isPending}
            onClick={() => {
              exportPdf.mutate(true);
            }}
          >
            <Download size={16} /> PDF with sub-notes
          </Button>
        )}
        <Button
          icon
          aria-label="Earlier versions"
          title="Earlier versions"
          onClick={() => {
            setDialog('versions');
          }}
        >
          <History size={17} />
        </Button>
        <Button
          icon
          aria-label="Delete note"
          title="Delete note"
          onClick={() => {
            setDialog('delete');
          }}
        >
          <Trash2 size={17} />
        </Button>
      </div>
      <ErrorNote
        error={error ?? exportPdf.error ?? restore.error ?? addChild.error ?? link.error}
      />
      {state === 'error' && <Button onClick={() => void reload()}>Reload this note</Button>}
      <input
        className={s.title}
        value={title}
        maxLength={200}
        placeholder="Untitled"
        aria-label="Title"
        onChange={(e) => {
          setTitle(e.target.value);
          change({ title: e.target.value });
        }}
      />
      <GoalPicker
        value={goalIds}
        onChange={(next) => {
          setGoalIds(next);
          link.mutate(next);
        }}
      />
      <Suspense fallback={<p className={s.quiet}>Loading the editor…</p>}>
        <BlockEditor
          noteId={note.id}
          blocks={note.blocks}
          onChange={(blocks) => {
            change({ blocks });
          }}
        />
      </Suspense>
      {inline.length > 0 && <SubNotes notes={inline} onState={onInner} />}
      {dialog === 'delete' && (
        <DeleteNoteDialog
          noteId={note.id}
          hasChildren={hasChildren}
          onClose={() => {
            setDialog(null);
          }}
          onDeleted={() => {
            void refresh();
            void navigate('/record');
          }}
        />
      )}
      {dialog === 'versions' && (
        <VersionsDialog
          noteId={note.id}
          onClose={() => {
            setDialog(null);
          }}
          onRestore={(version) => {
            setDialog(null);
            restore.mutate(version);
          }}
        />
      )}
    </article>
  );
}
