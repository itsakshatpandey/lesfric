import type { Plan, PlanRequest } from '@lesfric/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../../shared/ui/Field';
import { Pills } from '../../../../shared/ui/Pills';
import { clockOfMinute, planWhen } from '../domain/review';
import { useChange, useChoices, usePlans } from '../hooks/review';
import s from './review.module.css';

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const triggers = ['At a time', 'After something'] as const;

/** A new or edited if-then plan. `about` fills in what it is for. */
export function PlanDialog({
  plan,
  about,
  onClose,
  onSaved,
}: {
  plan?: Plan;
  about?: { label: string; goalId: string | null };
  onClose: () => void;
  onSaved?: () => void;
}) {
  const choices = useChoices();
  const [label, setLabel] = useState(plan?.label ?? about?.label ?? '');
  const [taskId, setTaskId] = useState(plan?.taskId ?? '');
  const [trigger, setTrigger] = useState<(typeof triggers)[number]>(
    plan?.trigger === 'after' ? 'After something' : 'At a time',
  );
  const [time, setTime] = useState(clockOfMinute(plan?.minute ?? 19 * 60));
  const [days, setDays] = useState<number[]>(plan?.days.length ? plan.days : [1, 2, 3, 4, 5, 6, 7]);
  const [after, setAfter] = useState(plan?.afterCategoryId ?? '');
  const save = useChange((api, v: PlanRequest) => api.savePlan(v, plan?.id));

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    const [h = 0, m = 0] = time.split(':').map(Number);
    const atTime = trigger === 'At a time';
    save.mutate(
      {
        label: label.trim(),
        taskId: taskId || null,
        goalId: plan?.goalId ?? about?.goalId ?? null,
        trigger: atTime ? 'time' : 'after',
        minute: atTime ? h * 60 + m : null,
        days: atTime ? days : [],
        afterCategoryId: atTime ? null : after || null,
        active: true,
      },
      {
        onSuccess: () => {
          onSaved?.();
          onClose();
        },
      },
    );
  }

  return (
    <Dialog title={plan ? 'Edit plan' : 'New if-then plan'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="I will"
          required
          autoFocus
          maxLength={200}
          placeholder="Start DSA at my desk"
          value={label}
          onChange={(e) => {
            setLabel(e.target.value);
          }}
        />
        <Select
          label="Task to start (optional)"
          value={taskId}
          options={[
            { value: '', label: 'No task' },
            ...(choices.data?.tasks ?? []).map((t) => ({
              value: t.id,
              label: t.goalName ? `${t.name} · ${t.goalName}` : t.name,
            })),
          ]}
          onChange={setTaskId}
        />
        <Pills label="When" options={triggers} value={trigger} onChange={setTrigger} />
        {trigger === 'At a time' ? (
          <>
            <TextField
              label="Time"
              type="time"
              required
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
              }}
            />
            <div className={s.days} role="group" aria-label="Days">
              {week.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={days.includes(i + 1)}
                  onClick={() => {
                    setDays(
                      days.includes(i + 1) ? days.filter((x) => x !== i + 1) : [...days, i + 1],
                    );
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <Select
            label="When a timer on this stops"
            value={after}
            options={[
              { value: '', label: 'Choose a category…' },
              ...(choices.data?.categories ?? [])
                .filter((c) => !c.archived || c.id === after)
                .map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={setAfter}
          />
        )}
        <p className={s.quiet}>Your phone reminds you once.</p>
        <ErrorNote error={save.error ?? choices.error} />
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

export function PlansCard() {
  const plans = usePlans();
  const choices = useChoices();
  const remove = useChange((api, id: string) => api.deletePlan(id));
  const [open, setOpen] = useState<{ plan?: Plan } | null>(null);
  const category = (id: string) =>
    choices.data?.categories.find((c) => c.id === id)?.name ?? '…';
  return (
    <DayCard
      title="If-then plans"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setOpen({});
          }}
        >
          <Plus size={14} />
          Plan
        </button>
      }
    >
      <ErrorNote error={plans.error ?? remove.error} />
      {plans.data?.length === 0 && (
        <p className={d.empty}>Decide when you’ll start something, and be reminded.</p>
      )}
      <ul className={d.list}>
        {plans.data?.map((p) => (
          <li key={p.id} className={d.row}>
            <button
              type="button"
              className={`${s.grow ?? ''} ${d.body ?? ''}`}
              style={{ all: 'unset', flex: 1, cursor: 'pointer' }}
              onClick={() => {
                setOpen({ plan: p });
              }}
            >
              {p.label}
              <br />
              <small className={s.quiet}>{planWhen(p, category)}</small>
            </button>
            <Button
              icon
              variant="ghost"
              aria-label={`Delete plan: ${p.label}`}
              onClick={() => {
                remove.mutate(p.id);
              }}
            >
              <Trash2 size={15} />
            </Button>
          </li>
        ))}
      </ul>
      {open && (
        <PlanDialog
          {...(open.plan && { plan: open.plan })}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </DayCard>
  );
}
