import type { WeekReview, WeekTarget } from '@lesfric/contracts';
import { Crown, X } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../../shared/ui/Button';
import * as chronicle from '../../../chronicle';
import { hoursText } from '../../domain/format';
import { Dial } from './Dial';
import { overdue, requestOf, usePickActions } from './model';
import s from './plan.module.css';

/** One pick: its time, what to do, and the buttons for it. */
export function PickPanel({
  review,
  target,
  onClose,
}: {
  review: WeekReview;
  target: WeekTarget;
  onClose: () => void;
}) {
  const { save, remove } = usePickActions(review.week);
  const [text, setText] = useState('');
  const change = (to: Parameters<typeof requestOf>[1]) => {
    save.mutate({ id: target.id, target: requestOf(target, to) });
  };
  const choice = (target.kind === 'category' ? review.categories : review.goals).find(
    (c) => c.id === target.id,
  );
  const person = review.people.find((p) => p.id === target.id);

  function add(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    change({ lines: [...target.lines, { text: text.trim(), done: false }] });
    setText('');
  }

  return (
    <aside className={s.panel} aria-label={target.name}>
      <header>
        <h2>{target.name}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>
          <X size={17} />
        </button>
      </header>
      {target.kind === 'person' ? (
        <p className={s.quiet}>
          {person?.seen ? 'Seen this week.' : 'Not seen yet this week.'}
          {person && !person.seen && overdue(person)
            ? ` It has been ${String(person.daysSince)} days; usually ${String(person.usualGapDays)}.`
            : ''}
        </p>
      ) : (
        <>
          <Dial
            key={target.id}
            minutes={target.minutes}
            onSet={(minutes) => {
              change({ minutes });
            }}
          />
          <p className={s.quiet}>
            {hoursText(target.focusedMinutes)} done
            {choice?.usualMinutes != null ? ` · usually ${hoursText(choice.usualMinutes)}` : ''}
            {target.kind === 'people' && review.peopleTime.usualMinutes !== null
              ? ` · usually ${hoursText(review.peopleTime.usualMinutes)}`
              : ''}
            {target.shortWeeks >= 2 ? ` · short ${String(target.shortWeeks)} weeks running` : ''}
          </p>
        </>
      )}
      {target.kind !== 'people' && (
        <>
          <h3>What I want to do</h3>
          <ul className={s.lines}>
            {target.lines.map((line, i) => (
              <li key={`${String(i)}-${line.text}`}>
                <label>
                  <input
                    type="checkbox"
                    checked={line.done}
                    onChange={(e) => {
                      change({
                        lines: target.lines.map((l, j) =>
                          j === i ? { ...l, done: e.target.checked } : l,
                        ),
                      });
                    }}
                  />
                  <span data-done={line.done || undefined}>{line.text}</span>
                </label>
                <button
                  type="button"
                  aria-label={`Remove: ${line.text}`}
                  onClick={() => {
                    change({ lines: target.lines.filter((_, j) => j !== i) });
                  }}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
          {target.lines.length < 20 && (
            <form onSubmit={add}>
              <input
                aria-label="Add a line"
                placeholder={target.kind === 'person' ? 'Ask about the interview' : 'Lecture 4'}
                maxLength={200}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                }}
              />
              <Button type="submit" disabled={!text.trim()}>
                Add
              </Button>
            </form>
          )}
        </>
      )}
      <div className={s.buttons}>
        {choice?.task && (
          <span className={s.start}>
            <chronicle.StartTaskTimer task={choice.task} />
            <small>{choice.task.name}</small>
          </span>
        )}
        {target.kind !== 'people' && (
          <Button
            variant={target.main ? 'primary' : 'default'}
            aria-pressed={target.main}
            onClick={() => {
              change({ main: !target.main });
            }}
          >
            <Crown size={15} />
            {target.main ? 'Main this week' : 'Make it the main one'}
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            remove.mutate(target.id);
            onClose();
          }}
        >
          Remove from the week
        </Button>
      </div>
    </aside>
  );
}
