import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextArea } from '../../../shared/ui/Field';
import type { ReachResume } from '../api/reach-api';
import { useWrite } from '../hooks/queries';
import s from '../reach.module.css';

type Answer = ReachResume['answers'][number];

const FROM = {
  saved: 'saved before',
  profile: 'from your resume',
  drafted: 'drafted',
  you: 'yours',
};

function Field({ answer, onChange }: { answer: Answer; onChange: (value: string) => void }) {
  if (answer.options.length) {
    return (
      <Select
        label={answer.question}
        value={answer.answer ?? ''}
        options={[
          { value: '', label: 'Choose…' },
          ...answer.options.map((o) => ({ value: o, label: o })),
        ]}
        onChange={onChange}
      />
    );
  }
  return (
    <TextArea
      label={answer.question}
      rows={2}
      value={answer.answer ?? ''}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

export function Answers({ resume }: { resume: ReachResume }) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');
  const save = useWrite((api) =>
    api.patchResume(resume.id, {
      answers: resume.answers.map((a) => {
        const typed = edits[a.question];
        return typed === undefined ? a : { ...a, answer: typed || null };
      }),
    }),
  );
  const locked = !!resume.lockedAt;
  if (!resume.answers.length) return null;
  // What needs the user comes first.
  const sorted = [...resume.answers].sort((a, b) => Number(!!a.answer) - Number(!!b.answer));
  return (
    <section className={s.card}>
      <h3>Answers for the form</h3>
      {sorted.map((a) => {
        const value = edits[a.question] ?? a.answer ?? '';
        return (
          <div key={a.question} className={s.stack}>
            {locked ? (
              <>
                <span className={s.quiet}>{a.question}</span>
                <span className={s.text}>{a.answer ?? 'Not answered'}</span>
              </>
            ) : (
              <Field
                answer={{ ...a, answer: value }}
                onChange={(text) => {
                  setEdits({ ...edits, [a.question]: text });
                }}
              />
            )}
            <div className={s.row}>
              <span className={a.answer ? `${s.quiet ?? ''} ${s.small ?? ''}` : s.warn}>
                {a.answer ? FROM[a.from ?? 'you'] : 'Needs you'}
              </span>
              <span className={s.grow} />
              {value && (
                <button
                  type="button"
                  className={s.link}
                  onClick={() => {
                    void navigator.clipboard.writeText(value).then(() => {
                      setCopied(a.question);
                    });
                  }}
                >
                  {copied === a.question ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <ErrorNote error={save.error} />
      {!locked && Object.keys(edits).length > 0 && (
        <Button
          variant="primary"
          disabled={save.isPending}
          onClick={() => {
            save.mutate(undefined, {
              onSuccess: () => {
                setEdits({});
              },
            });
          }}
        >
          Save answers
        </Button>
      )}
    </section>
  );
}
