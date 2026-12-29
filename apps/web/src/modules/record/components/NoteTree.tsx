import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { NoteSummary } from '../api/record-api';
import { noteName } from '../domain/tree';
import s from '../record.module.css';

const DRAG = 'application/x-lesfric-note';

interface Props {
  notes: NoteSummary[];
  onMove: (id: string, parentNoteId: string | null) => void;
}

/** The note hierarchy. Drag a note onto another to put it inside. */
export function NoteTree({ notes, onMove }: Props) {
  // Folders start closed, so a long list stays short. The way to the note on screen is opened.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState<string | null>(null);
  const current = /\/notes\/([^/]+)/.exec(useLocation().pathname)?.[1];
  if (current && current !== shown && notes.some((n) => n.id === current)) {
    setShown(current);
    const way = new Set(opened);
    for (let id: string | null = current; id;) {
      way.add(id);
      id = notes.find((n) => n.id === id)?.parentNoteId ?? null;
    }
    setOpened(way);
  }
  const [over, setOver] = useState<string | null>(null);

  const drop = (parentNoteId: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return;
      e.preventDefault();
      setOver(parentNoteId ?? 'top');
    },
    onDragLeave: () => {
      setOver(null);
    },
    onDrop: (e: DragEvent) => {
      const id = e.dataTransfer.getData(DRAG);
      setOver(null);
      if (id && id !== parentNoteId) onMove(id, parentNoteId);
    },
  });

  const branch = (parentNoteId: string | null, depth: number) =>
    notes
      .filter((n) => n.parentNoteId === parentNoteId)
      .sort((a, b) => a.order - b.order)
      .map((note) => {
        const parent = notes.some((n) => n.parentNoteId === note.id);
        const open = opened.has(note.id);
        return (
          <li key={note.id}>
            <div
              className={s.row}
              data-over={over === note.id || undefined}
              style={{ paddingLeft: depth * 16 }}
              {...drop(note.id)}
            >
              <button
                type="button"
                className={s.twisty}
                disabled={!parent && !note.isFolder}
                aria-label={open ? 'Collapse' : 'Expand'}
                onClick={() => {
                  setOpened((was) => {
                    const next = new Set(was);
                    if (!next.delete(note.id)) next.add(note.id);
                    return next;
                  });
                }}
              >
                {note.isFolder && !parent ? (
                  <Folder size={14} />
                ) : !parent ? (
                  <FileText size={14} />
                ) : note.isFolder ? (
                  open ? (
                    <FolderOpen size={15} />
                  ) : (
                    <Folder size={15} />
                  )
                ) : open ? (
                  <ChevronDown size={15} />
                ) : (
                  <ChevronRight size={15} />
                )}
              </button>
              <NavLink
                to={`/record/notes/${note.id}`}
                className={s.noteLink ?? ''}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG, note.id);
                }}
              >
                {noteName(note)}
              </NavLink>
            </div>
            {parent && open && <ul className={s.tree}>{branch(note.id, depth + 1)}</ul>}
          </li>
        );
      });

  return (
    <>
      <ul className={s.tree}>{branch(null, 0)}</ul>
      <div className={s.topDrop} data-over={over === 'top' || undefined} {...drop(null)}>
        Drop here to make it a subject
      </div>
    </>
  );
}
