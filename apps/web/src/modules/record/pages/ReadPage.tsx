import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { BlockPreview } from '../components/BlockPreview';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';

/** Rereading: the key points of a note and those under it, one at a time. Nothing is scored. */
export function ReadPage() {
  const { id = '' } = useParams();
  const api = useRecordApi();
  const pages = useQuery({
    queryKey: ['record', 'revision', id],
    queryFn: () => api.revision(id),
    gcTime: 0,
  });
  const [at, setAt] = useState(0);
  if (pages.error) return <ErrorNote error={pages.error} />;
  if (!pages.data) return <p className={s.quiet}>Loading…</p>;
  const page = pages.data[at];
  if (!page) return <p className={s.quiet}>Nothing written here to revise yet.</p>;
  return (
    <article>
      <p className={s.quiet}>
        {page.title} · {at + 1} of {pages.data.length}
      </p>
      <h2>{page.title}</h2>
      <BlockPreview blocks={page.blocks} />
      <div className={s.tools}>
        <Button
          disabled={at === 0}
          onClick={() => {
            setAt(at - 1);
          }}
        >
          Previous
        </Button>
        <Button
          variant="primary"
          disabled={at >= pages.data.length - 1}
          onClick={() => {
            setAt(at + 1);
          }}
        >
          Next
        </Button>
        <Link to={`/record/notes/${page.noteId}`}>Open note →</Link>
      </div>
    </article>
  );
}
