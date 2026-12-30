import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextArea } from '../../../shared/ui/Field';
import type { ReachJob, ReachResume } from '../api/reach-api';
import { plural } from '../domain/format';
import { useReachApi, useWrite } from '../hooks/queries';
import s from '../reach.module.css';
import { ChatStep } from './ChatStep';
import { download } from './download';

export function DownloadPdf({ id }: { id: string }) {
  const api = useReachApi();
  const get = useMutation({
    mutationFn: () => api.pdf(id),
    onSuccess: ({ blob, name }) => {
      download(blob, name);
    },
  });
  return (
    <>
      <Button
        disabled={get.isPending}
        onClick={() => {
          get.mutate();
        }}
      >
        {get.isPending ? 'Preparing…' : 'Download PDF'}
      </Button>
      <ErrorNote error={get.error} />
    </>
  );
}

/** The resume as text, the way it will read. */
export function ResumeText({ resume }: { resume: ReachResume }) {
  const { content } = resume;
  return (
    <div className={s.stack}>
      <b>
        {content.contact.firstName} {content.contact.lastName}
      </b>
      {content.education.map((e) => (
        <span key={e.id}>
          {e.school}, {e.degree} ({e.dates})
        </span>
      ))}
      {content.items.map((item) => (
        <div key={item.id}>
          <b>
            {item.title}
            {item.organisation && `, ${item.organisation}`}
          </b>{' '}
          <span className={s.quiet}>{item.dates}</span>
          <ul>
            {item.bullets.map((b) => (
              <li key={b.id}>{b.text}</li>
            ))}
          </ul>
        </div>
      ))}
      {content.skills.map((g) => (
        <span key={g.id}>
          <b>{g.group}:</b> {g.items.join(', ')}
        </span>
      ))}
    </div>
  );
}

export function Changes({ resume }: { resume: ReachResume }) {
  return (
    <>
      {resume.changes.length > 0 && (
        <details>
          <summary>{plural(resume.changes.length, 'change')} from your full resume</summary>
          <div className={s.stack}>
            {resume.changes.map((c, i) => (
              <div key={i} className={s.change}>
                {c.kind === 'skill' ? (
                  <span>Added from your skill set: {c.after}</span>
                ) : c.kind === 'dropped' ? (
                  <span className={s.was}>Left out: {c.before}</span>
                ) : (
                  <>
                    <span>{c.after}</span>
                    <span className={s.was}>Was: {c.before}</span>
                  </>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
      {resume.refused.length > 0 && (
        <details>
          <summary>Kept your wording ({resume.refused.length})</summary>
          <div className={s.stack}>
            {resume.refused.map((r) => (
              <div key={r.bulletId} className={s.change}>
                <span className={s.was}>Tried: {r.tried}</span>
                <span>{r.why}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {resume.gaps.length > 0 && <span className={s.quiet}>Gaps: {resume.gaps.join(' · ')}</span>}
    </>
  );
}

function Editor({ resume, onDone }: { resume: ReachResume; onDone: () => void }) {
  const [content, setContent] = useState(resume.content);
  const save = useWrite((api) => api.patchResume(resume.id, { content }));
  const lines = (id: string, text: string) => {
    setContent({
      ...content,
      items: content.items.map((item) =>
        item.id !== id
          ? item
          : {
              ...item,
              bullets: text.split('\n').map((t, i) => ({
                id: item.bullets[i]?.id ?? crypto.randomUUID(),
                text: t,
              })),
            },
      ),
    });
  };
  return (
    <div className={s.stack}>
      {content.items.map((item) => (
        <TextArea
          key={item.id}
          label={`${item.title} (one line per point)`}
          rows={Math.max(3, item.bullets.length * 2)}
          value={item.bullets.map((b) => b.text).join('\n')}
          onChange={(e) => {
            lines(item.id, e.target.value);
          }}
        />
      ))}
      <ErrorNote error={save.error} />
      <div className={s.row}>
        <Button
          variant="primary"
          disabled={save.isPending}
          onClick={() => {
            const trimmed = {
              ...content,
              items: content.items.map((item) => ({
                ...item,
                bullets: item.bullets.filter((b) => b.text.trim()),
              })),
            };
            setContent(trimmed);
            save.mutate(undefined, { onSuccess: onDone });
          }}
        >
          Save
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function ResumePanel({ job }: { job: ReachJob }) {
  const [editing, setEditing] = useState(false);
  const [showing, setShowing] = useState(false);
  const api = useReachApi();
  const [asking, setAsking] = useState(false);
  const make = useWrite((a, from: { reply: string } | { plain: true }) =>
    a.makeResume(job.id, from),
  );
  const close = () => {
    setAsking(false);
  };
  const resume = job.resume;
  const locked = !!resume?.lockedAt;
  return (
    <section className={s.card}>
      <h3>Resume for this job</h3>
      {resume && (
        <>
          <span className={s.quiet}>
            {resume.general ? 'Your general resume' : 'Tailored to this job'} ·{' '}
            {plural(resume.pages, 'page')}
            {locked && ' · sent, so it no longer changes'}
          </span>
          {resume.pages > 1 && <span className={s.warn}>This is {resume.pages} pages</span>}
          {resume.notShown.length > 0 && (
            <span>Not shown in this version: {resume.notShown.join(', ')}</span>
          )}
          <Changes resume={resume} />
          {showing && <ResumeText resume={resume} />}
          {editing && !locked && (
            <Editor
              resume={resume}
              onDone={() => {
                setEditing(false);
              }}
            />
          )}
        </>
      )}
      {!asking && <ErrorNote error={make.error} />}
      {asking && !locked && (
        <ChatStep
          name={`resume-${job.id}`}
          load={() => api.resumePrompt(job.id)}
          busy={make.isPending}
          error={make.error}
          action="Make the resume"
          onReply={(reply) => {
            make.mutate({ reply }, { onSuccess: close });
          }}
        />
      )}
      {!resume && !asking && (
        <span className={s.quiet}>
          Tailoring takes one copy and paste with ChatGPT. Reach checks the answer against your own
          resume, so nothing untrue gets in.
        </span>
      )}
      <div className={s.row}>
        {!locked && !asking && (
          <Button
            variant={resume ? 'default' : 'primary'}
            disabled={make.isPending || !job.description}
            title={job.description ? undefined : 'Paste the description first'}
            onClick={() => {
              setAsking(true);
            }}
          >
            {resume ? 'Tailor again' : 'Tailor my resume'}
          </Button>
        )}
        {!locked && !resume && (
          <Button
            variant="ghost"
            disabled={make.isPending}
            onClick={() => {
              make.mutate({ plain: true }, { onSuccess: close });
            }}
          >
            Use it as it is
          </Button>
        )}
        {asking && (
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
        )}
        {resume && (
          <>
            <DownloadPdf id={resume.id} />
            <Button
              variant="ghost"
              onClick={() => {
                setShowing(!showing);
              }}
            >
              {showing ? 'Hide text' : 'Show text'}
            </Button>
            {!locked && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(!editing);
                }}
              >
                Edit
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
