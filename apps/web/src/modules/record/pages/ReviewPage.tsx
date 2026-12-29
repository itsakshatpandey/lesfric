import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import type { Job, NoteChange } from '../api/record-api';
import { BlockPreview } from '../components/BlockPreview';
import { PromptStep } from '../components/PromptStep';
import { inTreeOrder, noteName } from '../domain/tree';
import { useJob, useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';

export function ReviewPage() {
  const { id = '' } = useParams();
  const api = useRecordApi();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const job = useJob(id);

  const discard = useMutation({
    mutationFn: () => api.discardJob(id),
    onSuccess: async () => {
      await refresh();
      void navigate('/record');
    },
  });

  if (job.error) return <ErrorNote error={job.error} />;
  if (!job.data) return <p className={s.quiet}>Loading…</p>;
  const { status, title } = job.data;
  return (
    <div className={s.form}>
      <h2>{title}</h2>
      {status === 'awaiting_reply' && <PromptStep key={id} job={job.data} />}
      {status === 'applied' && <p>These notes are already in your tree.</p>}
      {status === 'review' && <Review job={job.data} />}
      <ErrorNote error={discard.error} />
      {status !== 'applied' && (
        <Button
          variant="ghost"
          onClick={() => {
            discard.mutate();
          }}
        >
          Discard
        </Button>
      )}
    </div>
  );
}

interface Choice {
  accepted: boolean;
  title: string;
  /** Undefined: where it was suggested. */
  parentNoteId?: string;
  /** Positions of the questions left unticked. */
  dropped?: number[];
}

function Review({ job }: { job: Job }) {
  const api = useRecordApi();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  // Corrections touch your own words, so they are off until you tick them.
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      job.changes.map((c) => [c.id, { accepted: c.type !== 'correct', title: c.title }]),
    ),
  );
  const set = (id: string, patch: Partial<Choice>) => {
    setChoices((all) => ({ ...all, [id]: { accepted: true, title: '', ...all[id], ...patch } }));
  };

  const apply = useMutation({
    mutationFn: () =>
      api.applyJob(job.id, {
        accept: job.changes
          .filter((c) => choices[c.id]?.accepted)
          .map((c) => {
            const choice = choices[c.id];
            return {
              changeId: c.id,
              ...(c.type === 'new' && { title: choice?.title ?? c.title }),
              cards: c.cards.map((_, i) => i).filter((i) => !choice?.dropped?.includes(i)),
              ...(choice?.parentNoteId !== undefined && {
                parentNoteId: choice.parentNoteId || null,
              }),
            };
          }),
      }),
    onSuccess: async ({ noteIds, skipped }) => {
      await refresh();
      if (skipped > 0) {
        window.alert(
          `${String(skipped)} correction(s) no longer matched your text and were left out.`,
        );
      }
      void navigate(noteIds[0] ? `/record/notes/${noteIds[0]}` : '/record');
    },
  });

  const places = [
    { value: '', label: 'On its own (a subject)' },
    ...inTreeOrder(notes.data ?? []).map(({ note, depth }) => ({
      value: note.id,
      label: `${'\u00a0\u00a0'.repeat(depth)}${noteName(note)}`,
    })),
  ];
  const heading = (c: NoteChange) =>
    c.type === 'new'
      ? 'New note'
      : c.type === 'correct'
        ? `Correction in ${c.title}`
        : c.type === 'cards'
          ? `Questions on ${c.title}`
          : `Add to ${c.title} · ${c.sectionTitle ?? 'at the end'}`;

  return (
    <>
      {job.changes.map((change) => {
        const choice = choices[change.id];
        const insideNew = job.changes.find((c) => c.id === change.parentChangeId);
        return (
          <section key={change.id} className={s.change} data-off={!choice?.accepted || undefined}>
            <label className={s.check}>
              <input
                type="checkbox"
                checked={choice?.accepted ?? false}
                onChange={(e) => {
                  set(change.id, { accepted: e.target.checked });
                }}
              />
              <b>{heading(change)}</b>
            </label>
            {change.type === 'new' && (
              <>
                <input
                  className={s.titleSmall}
                  aria-label="Title"
                  value={choice?.title ?? ''}
                  maxLength={200}
                  onChange={(e) => {
                    set(change.id, { title: e.target.value, accepted: choice?.accepted ?? true });
                  }}
                />
                {insideNew ? (
                  <p className={s.quiet}>Inside “{choices[insideNew.id]?.title}”</p>
                ) : (
                  <Select
                    label="Where it goes"
                    searchable
                    value={choice?.parentNoteId ?? change.parentNoteId ?? ''}
                    options={places}
                    onChange={(parentNoteId) => {
                      set(change.id, { parentNoteId, accepted: choice?.accepted ?? true });
                    }}
                  />
                )}
              </>
            )}
            {change.type === 'correct' && <del className={s.old}>{change.oldText}</del>}
            <BlockPreview blocks={change.blocks} />
            {change.cards.length > 0 && (
              <details className={s.cards} open={change.type === 'cards'}>
                <summary>
                  Questions ({change.cards.length - (choice?.dropped?.length ?? 0)})
                </summary>
                {change.cards.map((card, i) => (
                  <label key={i} className={s.check}>
                    <input
                      type="checkbox"
                      checked={!choice?.dropped?.includes(i)}
                      onChange={(e) => {
                        const rest = (choice?.dropped ?? []).filter((x) => x !== i);
                        set(change.id, {
                          accepted: choice?.accepted ?? true,
                          title: choice?.title ?? change.title,
                          dropped: e.target.checked ? rest : [...rest, i],
                        });
                      }}
                    />
                    <span>
                      {card.question}
                      <span className={s.quiet}>
                        {' '}
                        — {card.options.length > 0 ? card.options[0] : card.answer}
                      </span>
                    </span>
                  </label>
                ))}
              </details>
            )}
          </section>
        );
      })}
      <ErrorNote error={apply.error} />
      <Button
        variant="primary"
        disabled={apply.isPending || !job.changes.some((c) => choices[c.id]?.accepted)}
        onClick={() => {
          apply.mutate();
        }}
      >
        Add to my notes
      </Button>
    </>
  );
}
