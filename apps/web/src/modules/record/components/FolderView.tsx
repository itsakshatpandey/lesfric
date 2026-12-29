import { useMutation } from '@tanstack/react-query';
import { FilePlus, FileText, Folder, FolderPlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Note } from '../api/record-api';
import { noteName } from '../domain/tree';
import { useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';
import { DeleteNoteDialog } from './NoteDialogs';
import { RevisionControls } from './RevisionControls';

/** A folder: a name and what is inside it. It has no text of its own. */
export function FolderView({ folder }: { folder: Note }) {
  const api = useRecordApi();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  const [title, setTitle] = useState(folder.title);
  const [deleting, setDeleting] = useState(false);
  const inside = (notes.data ?? [])
    .filter((n) => n.parentNoteId === folder.id)
    .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.order - b.order);

  const add = useMutation({
    mutationFn: (isFolder: boolean) => api.createNote({ parentNoteId: folder.id, isFolder }),
    onSuccess: async (made) => {
      await refresh();
      void navigate(`/record/notes/${made.id}`);
    },
  });
  const rename = useMutation({
    mutationFn: (next: string) =>
      api.updateNote(folder.id, { revision: folder.revision, title: next }),
    onSuccess: refresh,
  });

  return (
    <article>
      <div className={s.tools}>
        <Button
          onClick={() => {
            add.mutate(false);
          }}
        >
          <FilePlus size={16} /> Note here
        </Button>
        <Button
          onClick={() => {
            add.mutate(true);
          }}
        >
          <FolderPlus size={16} /> Folder here
        </Button>
        <RevisionControls noteId={folder.id} canAsk={false} />
        <Button
          icon
          aria-label="Delete folder"
          title="Delete folder"
          onClick={() => {
            setDeleting(true);
          }}
        >
          <Trash2 size={17} />
        </Button>
      </div>
      <ErrorNote error={add.error ?? rename.error} />
      <input
        className={s.title}
        value={title}
        maxLength={200}
        placeholder="Untitled folder"
        aria-label="Folder name"
        onChange={(e) => {
          setTitle(e.target.value);
        }}
        onBlur={() => {
          if (title.trim() !== folder.title) rename.mutate(title.trim());
        }}
      />
      {inside.length === 0 ? (
        <p className={s.quiet}>Empty. Add a note here, or drag notes onto this folder.</p>
      ) : (
        <ul className={s.folderList}>
          {inside.map((n) => (
            <li key={n.id}>
              <Link to={`/record/notes/${n.id}`}>
                {n.isFolder ? <Folder size={16} /> : <FileText size={16} />}
                {noteName(n)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <DeleteNoteDialog
          noteId={folder.id}
          hasChildren={inside.length > 0}
          onClose={() => {
            setDeleting(false);
          }}
          onDeleted={() => {
            void refresh();
            void navigate('/record');
          }}
        />
      )}
    </article>
  );
}
