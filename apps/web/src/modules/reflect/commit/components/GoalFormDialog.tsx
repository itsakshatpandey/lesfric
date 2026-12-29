import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { Select, TextArea, TextField } from '../../../../shared/ui/Field';
import type { Goal, GoalStatus, PatchGoalRequest } from '../api/commit-api';
import {
  useCategories,
  useCreateGoal,
  useGoal,
  useGoalSaver,
  useUpdateGoal,
} from '../hooks/queries';
import { WriteError } from './DeadlineConflict';
import s from './forms.module.css';

type Props = {
  onClose: () => void;
  /** For a new goal: told which one was made, once it is saved. */
  onSaved?: (goal: Goal) => void;
  /** For a new goal: a name to start with. */
  initialName?: string;
} & ({ goal: Goal; parent?: never } | { goal?: never; parent: Pick<Goal, 'id' | 'name'> | null });

const statuses: GoalStatus[] = ['active', 'paused', 'achieved', 'abandoned'];

/** Creates a goal (top-level, or under `parent`) or edits `goal`. */
export function GoalFormDialog({ goal, parent, onClose, onSaved, initialName }: Props) {
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const saver = useGoalSaver();
  const [name, setName] = useState(goal?.name ?? initialName ?? '');
  const [description, setDescription] = useState(goal?.description ?? '');
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const [status, setStatus] = useState<GoalStatus>(goal?.status ?? 'active');
  const [mode, setMode] = useState(goal?.autoPauseMode ?? 'inherit');
  const [days, setDays] = useState(String(goal?.autoPauseAfterDays ?? 10));
  const nested = goal ? goal.parentGoalId !== null : parent !== null;
  const categories = useCategories();
  const parentId = goal ? goal.parentGoalId : (parent?.id ?? null);
  const parentGoal = useGoal(parentId);
  const inheritedId = parentGoal.data?.categoryId ?? null;
  const [categoryId, setCategoryId] = useState(goal?.categoryId ?? '');
  const [isRoot, setIsRoot] = useState(goal?.isRoot ?? false);
  const [isFocused, setIsFocused] = useState(goal?.isFocused ?? false);

  function fields() {
    return {
      name: name.trim(),
      description: description.trim() || null,
      deadline: deadline || null,
      autoPauseMode: mode,
      autoPauseAfterDays: mode === 'on' ? Number(days) : null,
      ...(nested && { isRoot }),
      isFocused,
    };
  }

  function save(clamp = false) {
    if (goal) {
      const patch: PatchGoalRequest = {
        ...fields(),
        ...(status !== goal.status && { status }),
        ...((categoryId || null) !== goal.categoryId && { categoryId: categoryId || null }),
      };
      // Another deadline can clash with those around it, with a choice to make, so then it waits.
      if (clamp || (deadline || null) !== goal.deadline) {
        update.mutate({ id: goal.id, patch, clamp }, { onSuccess: onClose });
      } else {
        saver.edit(goal.id, patch);
        onClose();
      }
    } else {
      const made = {
        ...fields(),
        ...(parent && { parentGoalId: parent.id }),
        ...(categoryId && !inheritedId && { categoryId }),
      };
      // Whoever wants the saved goal needs its id, and a deadline can clash with the parent's.
      if (onSaved || (deadline && parent)) {
        create.mutate(made, {
          onSuccess: (goal) => {
            onSaved?.(goal);
            onClose();
          },
        });
      } else {
        saver.add(made);
        onClose();
      }
    }
  }

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    save();
  }

  const error = goal ? update.error : create.error;
  return (
    <Dialog
      title={goal ? 'Edit goal' : parent ? `New sub-goal of ${parent.name}` : 'New goal'}
      onClose={onClose}
    >
      <form className={s.form} onSubmit={submit}>
        <TextField
          label="Name"
          required
          autoFocus
          maxLength={200}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <TextArea
          label="Description (optional)"
          maxLength={5000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
        />
        <div className={s.row}>
          <DateField label="Deadline (optional)" value={deadline} onChange={setDeadline} />
          {goal && (
            <Select
              label="Status"
              value={status}
              onChange={setStatus}
              options={statuses.map((v) => ({
                value: v,
                label: v.charAt(0).toUpperCase() + v.slice(1),
              }))}
            />
          )}
        </div>
        <div className={s.row}>
          <Select
            label="Auto-pause"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'inherit', label: nested ? 'Same as parent' : 'Not set' },
              { value: 'on', label: 'When idle for…' },
              { value: 'off', label: 'Never' },
            ]}
          />
          {mode === 'on' && (
            <TextField
              label="Days without activity"
              type="number"
              required
              min={1}
              max={365}
              value={days}
              onChange={(e) => {
                setDays(e.target.value);
              }}
            />
          )}
        </div>
        {inheritedId ? (
          <p className={s.inherited}>
            Category: <b>{categories.data?.find((c) => c.id === inheritedId)?.name ?? '…'}</b>, from{' '}
            {parentGoal.data?.name}
          </p>
        ) : (
          <Select
            label="Category (shared with its sub-goals)"
            value={categoryId}
            onChange={setCategoryId}
            options={[
              { value: '', label: 'No category' },
              ...(categories.data ?? [])
                .filter((c) => !c.archived || c.id === categoryId)
                .map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        )}
        {nested && (
          <label className={s.check}>
            <input
              type="checkbox"
              checked={isRoot}
              onChange={(e) => {
                setIsRoot(e.target.checked);
              }}
            />
            Also show on the Commit page
          </label>
        )}
        <label className={s.check}>
          <input
            type="checkbox"
            checked={isFocused}
            onChange={(e) => {
              setIsFocused(e.target.checked);
            }}
          />
          Pin to Focus now
        </label>
        <WriteError
          error={error}
          selfId={goal?.id}
          settingDate={!goal || (deadline || null) !== goal.deadline}
          onClamp={
            goal
              ? () => {
                  save(true);
                }
              : undefined
          }
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending || update.isPending}>
            {goal ? 'Save' : 'Create goal'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
