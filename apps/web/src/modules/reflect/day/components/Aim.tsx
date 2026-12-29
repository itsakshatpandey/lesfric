import type { AimMark, GoalPace } from '@lesfric/contracts';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import { useChange } from '../hooks/review';
import s from './review.module.css';

export function useSetAim() {
  return useChange(
    (
      api,
      v: {
        goal: GoalPace;
        week: string;
        text: string | null;
        hours: number | null;
        mark: AimMark | null;
      },
    ) => api.setAim(v.goal.goalId, v.week, { text: v.text, hours: v.hours, mark: v.mark }),
  );
}

/** What one goal should get this week, in words, hours or both. Emptied, the aim is dropped. */
export function AimDialog({
  goal,
  week,
  onClose,
}: {
  goal: GoalPace;
  week: string;
  onClose: () => void;
}) {
  const [text, setText] = useState(goal.aim?.text ?? '');
  const [hours, setHours] = useState(goal.aim?.hours ? String(goal.aim.hours) : '');
  const save = useSetAim();

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    save.mutate(
      {
        goal,
        week,
        text: text.trim() || null,
        hours: hours.trim() ? Number(hours) : null,
        mark: goal.aim?.mark ?? null,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog title={`This week: ${goal.name}`} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="Aim, in your words (optional)"
          placeholder="Half the course"
          maxLength={200}
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <TextField
          label="Hours (optional)"
          type="number"
          min={0.5}
          max={168}
          step={0.5}
          value={hours}
          onChange={(e) => {
            setHours(e.target.value);
          }}
        />
        <p className={s.quiet}>It stays the same next week until you change it.</p>
        <ErrorNote error={save.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
