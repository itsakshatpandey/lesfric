import { useMutation } from '@tanstack/react-query';
import { FilePlus, FolderPlus, Sparkles } from 'lucide-react';
import { Route, Routes, useLocation, useNavigate } from 'react-router';
import { withFields } from '../../../shared/lib/cache';
import { useInstant } from '../../../shared/lib/saving';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { NoteTree } from '../components/NoteTree';
import { useJobs, useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';
import { NewFromChatPage } from './NewFromChatPage';
import { NotePage } from './NotePage';
import { ReadPage } from './ReadPage';
import { ReviewPage } from './ReviewPage';
import { RevisePage } from './RevisePage';

export function RecordPage() {
  const api = useRecordApi();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  const jobs = useJobs();

  const create = useMutation({
    mutationFn: (isFolder: boolean) => api.createNote({ isFolder }),
    onSuccess: async (note) => {
      await refresh();
      void navigate(`/record/notes/${note.id}`);
    },
  });
  const move = useInstant(
    'Moving a note',
    (v: { id: string; parentNoteId: string | null }) =>
      api.updateNote(v.id, { parentNoteId: v.parentNoteId }),
    ({ id, parentNoteId }) => withFields(id, { parentNoteId }),
  );

  return (
    <div className={s.page}>
      <aside className={s.side}>
        <div className={s.make}>
          <Button variant="primary" onClick={() => void navigate('/record/new')}>
            <Sparkles size={16} /> From a chat
          </Button>
          <Button
            icon
            aria-label="Blank note"
            title="Blank note"
            onClick={() => {
              create.mutate(false);
            }}
          >
            <FilePlus size={17} />
          </Button>
          <Button
            icon
            aria-label="New folder"
            title="New folder"
            onClick={() => {
              create.mutate(true);
            }}
          >
            <FolderPlus size={17} />
          </Button>
        </div>
        <ErrorNote error={notes.error ?? create.error} />
        {(jobs.data?.length ?? 0) > 0 && (
          <>
            <h3 className={s.quiet}>Waiting for you</h3>
            {jobs.data?.map((job) => (
              <Button key={job.id} onClick={() => void navigate(`/record/jobs/${job.id}`)}>
                <span className={s.jobName}>{job.title}</span>
                <span className={s.quiet}>
                  {job.status === 'review' ? 'review' : 'paste reply'}
                </span>
              </Button>
            ))}
          </>
        )}
        <NoteTree
          notes={notes.data ?? []}
          onMove={(id, parentNoteId) => {
            move.mutate({ id, parentNoteId });
          }}
        />
      </aside>
      {/* Keyed, so another note starts at its top. */}
      <div key={pathname} className={s.content}>
        <Routes>
          <Route
            index
            element={
              <p className={s.quiet}>
                Pick a note, or turn a ChatGPT conversation into study notes.
              </p>
            }
          />
          <Route path="new" element={<NewFromChatPage />} />
          <Route path="notes/:id" element={<NotePage />} />
          <Route path="jobs/:id" element={<ReviewPage />} />
          <Route path="revise" element={<RevisePage />} />
          <Route path="read/:id" element={<ReadPage />} />
        </Routes>
      </div>
    </div>
  );
}
