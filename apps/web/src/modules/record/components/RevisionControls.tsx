import { useMutation } from '@tanstack/react-query';
import { BookOpen, Brain, HelpCircle } from 'lucide-react';
import { useNavigate } from 'react-router';
import { withFields } from '../../../shared/lib/cache';
import { useInstant } from '../../../shared/lib/saving';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { isRevised } from '../domain/tree';
import { useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';

/** The switch for asking about a note and all under it, and the way to reread them. */
export function RevisionControls({ noteId, canAsk }: { noteId: string; canAsk: boolean }) {
  const api = useRecordApi();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  const on = isRevised(notes.data ?? [], noteId);
  const toggle = useInstant(
    'Switching revision',
    (revise: boolean) => api.updateNote(noteId, { revise }),
    (revise) => withFields(noteId, { revise }),
  );
  const ask = useMutation({
    mutationFn: () => api.createJob({ targetNoteId: noteId, cardsOnly: true }),
    onSuccess: async (job) => {
      await refresh();
      void navigate(`/record/jobs/${job.id}`);
    },
  });
  return (
    <>
      <Button
        aria-pressed={on}
        title="Ask me questions on this and everything under it"
        disabled={!notes.data}
        onClick={() => {
          toggle.mutate(!on);
        }}
      >
        <Brain size={16} /> {on ? 'Revision on' : 'Revision off'}
      </Button>
      <Button onClick={() => void navigate(`/record/read/${noteId}`)}>
        <BookOpen size={16} /> Revise
      </Button>
      {canAsk && (
        <Button
          disabled={ask.isPending}
          onClick={() => {
            ask.mutate();
          }}
        >
          <HelpCircle size={16} /> Make questions
        </Button>
      )}
      <ErrorNote error={ask.error} />
    </>
  );
}
