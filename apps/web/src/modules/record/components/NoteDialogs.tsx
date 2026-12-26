import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { NoteDeleteStrategy, NoteVersionResponse } from '../api/record-api';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';
import { BlockPreview } from './BlockPreview';

export function DeleteNoteDialog({
  noteId,
  hasChildren,
  onClose,
  onDeleted,
}: {
  noteId: string;
  hasChildren: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const api = useRecordApi();
  const remove = useMutation({
    mutationFn: (strategy: NoteDeleteStrategy) => api.deleteNote(noteId, strategy),
    onSuccess: onDeleted,
  });
  return (
    <Dialog title="Delete this note?" onClose={onClose}>
      <p>
        {hasChildren
          ? 'It has notes inside it. Delete the whole branch, or move them up a level?'
          : 'This cannot be undone.'}
      </p>
      <ErrorNote error={remove.error} />
      <DialogActions>
        {hasChildren && (
          <Button
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate('reparent');
            }}
          >
            Move them up
          </Button>
        )}
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate('cascade');
          }}
        >
          {hasChildren ? 'Delete the branch' : 'Delete'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function VersionsDialog({
  noteId,
  onClose,
  onRestore,
}: {
  noteId: string;
  onClose: () => void;
  onRestore: (version: NoteVersionResponse) => void;
}) {
  const api = useRecordApi();
  const versions = useQuery({
    queryKey: ['record', 'versions', noteId],
    queryFn: () => api.listVersions(noteId),
    gcTime: 0,
  });
  return (
    <Dialog title="Earlier versions" onClose={onClose}>
      <ErrorNote error={versions.error} />
      {versions.data?.length === 0 && <p>No earlier versions yet.</p>}
      {versions.data?.map((v) => (
        <details key={v.id} className={s.version}>
          <summary>{new Date(v.savedAt).toLocaleString()}</summary>
          <BlockPreview blocks={v.blocks} />
          <Button
            onClick={() => {
              onRestore(v);
            }}
          >
            Restore this one
          </Button>
        </details>
      ))}
    </Dialog>
  );
}
