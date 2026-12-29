import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { Rating, SessionCard } from '../api/record-api';
import { useCardSession, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../revise.module.css';

export function RevisePage() {
  const session = useCardSession();
  const refresh = useRefreshRecord();
  if (session.error) return <ErrorNote error={session.error} />;
  if (!session.data || !session.isFetchedAfterMount) return <p>Loading…</p>;
  return (
    <Session
      cards={session.data.cards}
      // What is still due after this round is only known by asking again.
      more={session.data.due - session.data.cards.length}
      next={refresh}
    />
  );
}

interface Turn {
  card: SessionCard;
  /** Forgotten earlier in this session, so it was already scored. */
  again: boolean;
  key: number;
}

function Session({
  cards,
  more,
  next,
}: {
  cards: SessionCard[];
  more: number;
  next: () => Promise<void>;
}) {
  const api = useRecordApi();
  const [queue, setQueue] = useState<Turn[]>(() =>
    cards.map((card, key) => ({ card, again: false, key })),
  );
  const [total] = useState(cards.length);
  const score = useMutation({
    mutationFn: (v: { id: string; rating: Rating }) => api.reviewCard(v.id, v.rating),
  });
  const turn = queue[0];

  if (!turn) {
    return (
      <div className={s.card}>
        <h2>{total === 0 ? 'Nothing to revise right now' : 'Done for now'}</h2>
        <ErrorNote error={score.error} />
        {more > 0 && (
          <Button variant="primary" onClick={() => void next()}>
            {more} more waiting
          </Button>
        )}
        <Link to="/reflect">Back to Reflect</Link>
      </div>
    );
  }
  const left = new Set(queue.map((t) => t.card.id)).size;
  return (
    <>
      <ErrorNote error={score.error} />
      <Question
        key={turn.key}
        card={turn.card}
        again={turn.again}
        progress={`${String(total - left + 1)} of ${String(total)}`}
        onRate={(rating) => {
          if (!turn.again) score.mutate({ id: turn.card.id, rating });
          setQueue(([first, ...rest]) =>
            first && rating === 'again'
              ? [...rest, { card: first.card, again: true, key: first.key + total }]
              : rest,
          );
        }}
        onDrop={() => {
          void api.deleteCard(turn.card.id);
          setQueue((all) => all.filter((t) => t.card.id !== turn.card.id));
        }}
        onEdit={(question, answer) => {
          void api.editCard(turn.card.id, { question, answer });
          setQueue(([first, ...rest]) =>
            first ? [{ ...first, card: { ...first.card, question, answer } }, ...rest] : rest,
          );
        }}
      />
    </>
  );
}

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const wait = (days: number) =>
  days < 1 ? 'today' : days === 1 ? 'in 1 day' : `in ${String(days)} days`;

function Question({
  card,
  again,
  progress,
  onRate,
  onDrop,
  onEdit,
}: {
  card: SessionCard;
  again: boolean;
  progress: string;
  onRate: (rating: Rating) => void;
  onDrop: () => void;
  onEdit: (question: string, answer: string) => void;
}) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [order] = useState(() => shuffled(card.options.map((_, i) => i)));
  const [edit, setEdit] = useState<{ question: string; answer: string } | null>(null);

  // Whether the screen can tell by itself. Null: you are the judge.
  const right =
    card.type === 'mcq'
      ? picked[0] === 0
      : card.type === 'order'
        ? // Two steps may read the same, so the words are compared, not the positions.
          picked.every((p, i) => card.options[p] === card.options[i])
        : card.type === 'cloze'
          ? card.answer.split('|').some((a) => plain(a) === plain(typed))
          : null;

  const choose = (i: number) => {
    if (card.type === 'mcq') {
      setPicked([i]);
      setShown(true);
    } else {
      const next = [...picked, i];
      setPicked(next);
      if (next.length === card.options.length) setShown(true);
    }
  };

  if (edit) {
    return (
      <div className={s.card}>
        <textarea
          rows={3}
          aria-label="Question"
          value={edit.question}
          onChange={(e) => {
            setEdit({ ...edit, question: e.target.value });
          }}
        />
        <textarea
          rows={5}
          aria-label="Answer"
          value={edit.answer}
          onChange={(e) => {
            setEdit({ ...edit, answer: e.target.value });
          }}
        />
        <div className={s.actions}>
          <Button
            variant="primary"
            disabled={!edit.question.trim()}
            onClick={() => {
              onEdit(edit.question.trim(), edit.answer.trim());
              setEdit(null);
            }}
          >
            Save
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setEdit(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={s.card}>
      <p className={s.meta}>
        {progress} · {card.noteTitle}
        {again && ' · once more'}
      </p>
      <h3 className={s.question}>{card.question}</h3>

      {(card.type === 'mcq' || card.type === 'order') && (
        <div className={s.options}>
          {order.map((i) => {
            const place = picked.indexOf(i);
            return (
              <button
                key={i}
                type="button"
                className={s.option}
                disabled={shown || place !== -1}
                data-picked={place !== -1 || undefined}
                data-right={(shown && card.type === 'mcq' && i === 0) || undefined}
                onClick={() => {
                  choose(i);
                }}
              >
                {card.type === 'order' && place !== -1 && <b>{place + 1}. </b>}
                {card.options[i]}
              </button>
            );
          })}
        </div>
      )}

      {!shown && card.type !== 'mcq' && card.type !== 'order' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setShown(true);
          }}
        >
          <input
            className={s.typed}
            value={typed}
            aria-label="Your answer"
            placeholder={card.type === 'cloze' ? 'Fill in the blank' : 'Your answer (optional)'}
            onChange={(e) => {
              setTyped(e.target.value);
            }}
          />
          <Button variant="primary" type="submit">
            {card.type === 'cloze' ? 'Check' : 'Show answer'}
          </Button>
        </form>
      )}

      {shown && (
        <>
          {right !== null && <p className={s.verdict}>{right ? 'Correct' : 'Not quite'}</p>}
          {typed && <p className={s.meta}>You wrote: {typed}</p>}
          {card.type === 'order' && (
            <ol>
              {card.options.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}
          {card.answer && (
            <p className={s.answer}>
              {card.type === 'cloze' ? card.answer.split('|').join(' or ') : card.answer}
            </p>
          )}
          <p>
            <Link
              to={`/record/notes/${card.noteId}${card.blockId ? `?block=${card.blockId}` : ''}`}
            >
              Open note: {card.noteTitle} →
            </Link>
          </p>
          <div className={s.actions}>
            {right === false ? (
              <>
                <Button
                  variant="primary"
                  onClick={() => {
                    onRate('again');
                  }}
                >
                  Continue
                </Button>
                {card.type === 'cloze' && (
                  <Button
                    onClick={() => {
                      onRate('good');
                    }}
                  >
                    I was right
                  </Button>
                )}
              </>
            ) : (
              (['again', 'hard', 'good'] as const)
                .filter((r) => right === null || r !== 'again')
                .map((r) => (
                  <Button
                    key={r}
                    variant={r === 'good' ? 'primary' : 'default'}
                    onClick={() => {
                      onRate(r);
                    }}
                  >
                    {r === 'again' ? 'Forgot' : r === 'hard' ? 'Hard' : 'Got it'}
                    {!again && <small> {wait(card.days[r])}</small>}
                  </Button>
                ))
            )}
          </div>
        </>
      )}

      <div className={s.foot}>
        <Button
          variant="ghost"
          onClick={() => {
            setEdit({ question: card.question, answer: card.answer });
          }}
        >
          Edit
        </Button>
        <Button variant="ghost" onClick={onDrop}>
          Drop this question
        </Button>
      </div>
    </div>
  );
}
