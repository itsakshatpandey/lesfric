import type { WeekChoice, WeekReview } from '@lesfric/contracts';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorNote } from '../../../../../shared/ui/ErrorNote';
import { hoursText } from '../../domain/format';
import { useChange } from '../../hooks/review';
import s from './written.module.css';

const SAVE_AFTER_MS = 900;
/** How many categories are offered before "More". */
const OFFERED = 8;

const timeOf = (c: WeekChoice) =>
  [
    c.trackedMinutes > 0 ? `${hoursText(c.trackedMinutes)} so far` : '',
    c.usualMinutes ? `usually ${hoursText(c.usualMinutes)}` : '',
  ]
    .filter(Boolean)
    .join(', ');

/** One category's plan. It saves itself shortly after the typing stops. */
function Card({
  category,
  week,
  saved,
  before,
  fresh,
}: {
  category: WeekChoice;
  week: string;
  saved: string;
  /** What was planned last week. */
  before: string | undefined;
  /** Just added, so ready to type in. */
  fresh: boolean;
}) {
  const [text, setText] = useState(saved);
  const area = useRef<HTMLTextAreaElement>(null);
  const sent = useRef(saved);
  const write = useChange((api, value: string) => api.writePlan(category.id, week, value));
  const { mutate } = write;
  const save = (value: string) => {
    if (value.trim() === sent.current.trim()) return;
    sent.current = value;
    mutate(value, {
      onError: () => {
        // Left unsaved, so the next change or leaving the box tries again.
        sent.current = saved;
      },
    });
  };
  const latest = useRef(save);
  latest.current = save;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      latest.current(text);
    }, SAVE_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${String(el.scrollHeight)}px`;
  }, [text]);

  const dirty = text.trim() !== saved.trim();
  return (
    <li>
      <header>
        <h4>{category.name}</h4>
        <small>{timeOf(category)}</small>
      </header>
      <textarea
        ref={area}
        aria-label={`Plan for ${category.name}`}
        placeholder="What do you want to do here this week?"
        // The person just asked for this box.
        autoFocus={fresh}
        rows={3}
        maxLength={5000}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onBlur={() => {
          save(text);
        }}
      />
      {before && !text && (
        <div className={s.before}>
          <p>{before}</p>
          <button
            type="button"
            onClick={() => {
              setText(before);
              area.current?.focus();
            }}
          >
            Use last week’s
          </button>
        </div>
      )}
      <small className={s.state} role="status">
        {write.isPending ? 'Saving…' : text.trim() ? (dirty ? 'Not saved yet' : 'Saved') : ''}
      </small>
      <ErrorNote error={write.error} />
    </li>
  );
}

/** What is planned for the week in words, a box for each category that has something to say. */
export function WrittenPlans({ review }: { review: WeekReview }) {
  const [added, setAdded] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const now = new Map(review.written.map((w) => [w.categoryId, w.text]));
  const before = new Map(review.writtenBefore.map((w) => [w.categoryId, w.text]));
  // A box stays once it is there, even if its text is cleared.
  const [first] = useState(() => new Set([...now.keys(), ...before.keys()]));
  const open = [
    ...review.categories.filter((c) => first.has(c.id) && !added.includes(c.id)),
    ...added.flatMap((id) => review.categories.find((c) => c.id === id) ?? []),
  ];
  const rest = review.categories
    .filter((c) => !open.includes(c))
    .sort((a, b) => (b.usualMinutes ?? 0) - (a.usualMinutes ?? 0));
  return (
    <section id="written" className={s.card} aria-label="Plan by category">
      <h3>Plan by category</h3>
      {open.length > 0 && (
        <ul className={s.boxes}>
          {open.map((c) => (
            <Card
              key={c.id}
              category={c}
              week={review.week}
              saved={now.get(c.id) ?? ''}
              before={before.get(c.id)}
              fresh={added.includes(c.id)}
            />
          ))}
        </ul>
      )}
      <div className={s.more}>
        {(all ? rest : rest.slice(0, OFFERED)).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setAdded([...added, c.id]);
            }}
          >
            <Plus size={14} />
            {c.name}
          </button>
        ))}
        {!all && rest.length > OFFERED && (
          <button
            type="button"
            data-quiet
            onClick={() => {
              setAll(true);
            }}
          >
            {rest.length - OFFERED} more
          </button>
        )}
      </div>
    </section>
  );
}

/** The week's written plans next to the time each category got. */
export function WrittenResults({ review }: { review: WeekReview }) {
  const rows = review.written.flatMap(({ categoryId, text }) => {
    const category = review.categories.find((c) => c.id === categoryId);
    return category ? [{ category, text }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <section className={s.card} aria-label="What you planned">
      <h3>What you planned</h3>
      <ul className={s.read}>
        {rows.map(({ category, text }) => (
          <li key={category.id}>
            <header>
              <h4>{category.name}</h4>
              <small>
                {category.trackedMinutes > 0
                  ? `${hoursText(category.trackedMinutes)} tracked`
                  : 'nothing tracked'}
              </small>
            </header>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
