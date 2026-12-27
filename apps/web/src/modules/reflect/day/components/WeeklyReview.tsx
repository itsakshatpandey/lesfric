import type { AimMark, Decision, GoalPace } from '@lesfric/contracts';
import { useState } from 'react';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import { hoursText } from '../domain/format';
import { aimedMinutes, paceLine, suggestions, type Suggestion } from '../domain/review';
import { useChange, useWeekReview } from '../hooks/review';
import { useToday } from '../hooks/queries';
import { AimDialog, useSetAim } from './Aim';
import { PlanDialog } from './Plans';
import s from './review.module.css';

const marks: { value: AimMark; label: string }[] = [
  { value: 'done', label: 'Done' },
  { value: 'partly', label: 'Partly' },
  { value: 'no', label: 'No' },
];

function AimRow({ goal, week }: { goal: GoalPace; week: string }) {
  const [editing, setEditing] = useState(false);
  const save = useSetAim();
  const aim = goal.aim;
  return (
    <li className={d.row}>
      <span className={s.grow}>
        {goal.name}
        <br />
        <small className={s.quiet}>
          {aim?.text ? `${aim.text} · ` : ''}
          {paceLine(goal)}
        </small>
        {aim?.text && (
          <span className={s.actions}>
            {marks.map((m) => (
              <Button
                key={m.value}
                variant={aim.mark === m.value ? 'primary' : 'default'}
                aria-pressed={aim.mark === m.value}
                disabled={save.isPending}
                onClick={() => {
                  save.mutate({ goal, week, text: aim.text, hours: aim.hours, mark: m.value });
                }}
              >
                {m.label}
              </Button>
            ))}
          </span>
        )}
        <ErrorNote error={save.error} />
      </span>
      <button
        type="button"
        className={d.add}
        onClick={() => {
          setEditing(true);
        }}
      >
        {aim ? 'Edit' : 'Aim'}
      </button>
      {editing && (
        <AimDialog
          goal={goal}
          week={week}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </li>
  );
}

function Suggested({ suggestion, week }: { suggestion: Suggestion; week: string }) {
  const { goal, why, lowerTo } = suggestion;
  const [moving, setMoving] = useState(false);
  const next = addDays(week, 7);
  const lower = useChange(async (api, hours: number) => {
    await api.setAim(goal.goalId, next, { text: goal.aim?.text ?? null, hours, mark: null });
    await api.decide({
      goalId: goal.goalId,
      action: 'lower_aim',
      text: `Aim for ${goal.name} lowered to ${String(hours)}h a week`,
      until: null,
    });
  });
  const decide = useChange(async (api, action: 'pause' | 'keep') => {
    if (action === 'pause') await api.pauseGoal(goal.goalId);
    await api.decide({
      goalId: goal.goalId,
      action,
      text: action === 'pause' ? `Paused ${goal.name}` : `Kept ${goal.name} as it is`,
      until: null,
    });
  });
  // A move is tried for two weeks, then asked about.
  const moved = useChange<undefined>((api) =>
    api.decide({
      goalId: goal.goalId,
      action: 'move',
      text: `Gave ${goal.name} a set time`,
      until: addDays(week, 21),
    }),
  );
  return (
    <li className={d.row}>
      <span className={s.grow}>
        {why}
        <span className={s.actions}>
          {lowerTo !== null && (
            <Button
              onClick={() => {
                lower.mutate(lowerTo);
              }}
            >
              Lower to {lowerTo}h
            </Button>
          )}
          <Button
            onClick={() => {
              setMoving(true);
            }}
          >
            Set a time
          </Button>
          <Button
            onClick={() => {
              decide.mutate('pause');
            }}
          >
            Pause
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              decide.mutate('keep');
            }}
          >
            Keep as is
          </Button>
        </span>
        <ErrorNote error={lower.error ?? decide.error ?? moved.error} />
      </span>
      {moving && (
        <PlanDialog
          about={{ label: `Work on ${goal.name}`, goalId: goal.goalId }}
          onSaved={() => {
            moved.mutate(undefined);
          }}
          onClose={() => {
            setMoving(false);
          }}
        />
      )}
    </li>
  );
}

function DecisionRow({ decision, today }: { decision: Decision; today: string }) {
  const judge = useChange((api, verdict: 'keep' | 'undo') => api.judge(decision.id, verdict));
  const due = decision.until !== null && decision.until <= today && decision.verdict === null;
  const { beforeMinutes: before, sinceMinutes: since } = decision;
  return (
    <li className={d.row}>
      <span className={s.grow}>
        {decision.text}
        <br />
        <small className={s.quiet}>
          {shortDate(decision.date, today)}
          {before !== null && since !== null
            ? ` · ${hoursText(before)} a week before, ${hoursText(since)} since`
            : ''}
          {decision.verdict ? ` · ${decision.verdict === 'keep' ? 'kept' : 'undone'}` : ''}
        </small>
        {due && (
          <span className={s.actions}>
            <Button
              onClick={() => {
                judge.mutate('keep');
              }}
            >
              It helped, keep it
            </Button>
            <Button
              onClick={() => {
                judge.mutate('undo');
              }}
            >
              Undo it
            </Button>
          </span>
        )}
      </span>
    </li>
  );
}

function Experiment({ week }: { week: string }) {
  const today = useToday();
  const [text, setText] = useState('');
  const start = useChange((api, value: string) =>
    api.decide({ goalId: null, action: 'experiment', text: value, until: addDays(week, 21) }),
  );
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          start.mutate(text.trim(), {
            onSuccess: () => {
              setText('');
            },
          });
        }
      }}
    >
      <TextField
        label="Try something for two weeks (optional)"
        placeholder="No phone before 11"
        maxLength={300}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <ErrorNote error={start.error} />
      {text.trim() && (
        <div>
          <Button type="submit" variant="primary" disabled={start.isPending}>
            Start from {shortDate(today, today)}
          </Button>
        </div>
      )}
    </form>
  );
}

/** Mark the week's aims, act on what keeps slipping, and see how earlier changes went. */
export function WeeklyReview({ week }: { week: string }) {
  const today = useToday();
  const review = useWeekReview(week);
  const data = review.data;
  if (!data) return <ErrorNote error={review.error} />;
  const goals = data.goals.filter((g) => g.status === 'active' || g.aim !== null);
  // Aimed goals first: they are what the review is about.
  const sorted = [...goals].sort((a, b) => Number(b.aim !== null) - Number(a.aim !== null));
  const slipping = suggestions(data.goals);
  const aimed = aimedMinutes(data.goals);
  return (
    <div className={s.stack}>
      <DayCard title="Aims">
        {aimed > 0 && data.usualMinutes !== null && aimed > data.usualMinutes && (
          <p className={d.empty}>
            Your aims add up to {hoursText(Math.round(aimed))}; a usual week has{' '}
            {hoursText(data.usualMinutes)} on goals.
          </p>
        )}
        <ul className={d.list}>
          {sorted.map((g) => (
            <AimRow key={g.goalId} goal={g} week={data.week} />
          ))}
        </ul>
        {goals.length === 0 && <p className={d.empty}>No goals in play.</p>}
      </DayCard>
      {slipping.length > 0 && (
        <DayCard title="Slipping">
          <ul className={d.list}>
            {slipping.map((x) => (
              <Suggested key={x.goal.goalId} suggestion={x} week={data.week} />
            ))}
          </ul>
        </DayCard>
      )}
      <DayCard title="Changes and experiments">
        <ul className={d.list}>
          {data.decisions.map((x) => (
            <DecisionRow key={x.id} decision={x} today={today} />
          ))}
        </ul>
        <Experiment week={data.week} />
      </DayCard>
    </div>
  );
}
