import { StatPanels } from '../../stats';
import { useMutation } from '@tanstack/react-query';
import { FolderPlus, Plus, Sparkles } from 'lucide-react';
import { Route, Routes, useLocation, useNavigate } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { NoteTree } from '../components/NoteTree';
import { useJobs, useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';
import { NewFromChatPage } from './NewFromChatPage';
import { NotePage } from './NotePage';
import { ReviewPage } from './ReviewPage';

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
  const move = useMutation({
    mutationFn: (v: { id: string; parentNoteId: string | null }) =>
      api.updateNote(v.id, { parentNoteId: v.parentNoteId }),
    onSuccess: refresh,
  });

  return (
    <div className={s.page}>
      <aside className={s.side}>
        <Button variant="primary" onClick={() => void navigate('/record/new')}>
          <Sparkles size={16} /> Notes from a chat
        </Button>
        <Button
          onClick={() => {
            create.mutate(false);
          }}
        >
          <Plus size={16} /> Blank note
        </Button>
        <Button
          onClick={() => {
            create.mutate(true);
          }}
        >
          <FolderPlus size={16} /> New folder
        </Button>
        <ErrorNote error={notes.error ?? create.error ?? move.error} />
        <NoteTree
          notes={notes.data ?? []}
          onMove={(id, parentNoteId) => {
            move.mutate({ id, parentNoteId });
          }}
        />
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
      </aside>
      {/* Keyed, so another note starts at its top. */}
      <div key={pathname} className={s.content}>
        <Routes>
          <Route
            index
            element={
              <>
                <p className={s.quiet}>
                  Pick a note, or turn a ChatGPT conversation into study notes.
                </p>
                <StatPanels section="record" />
              </>
            }
          />
          <Route path="new" element={<NewFromChatPage />} />
          <Route path="notes/:id" element={<NotePage />} />
          <Route path="jobs/:id" element={<ReviewPage />} />
        </Routes>
      </div>
    </div>
  );
}
