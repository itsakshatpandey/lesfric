import { useState } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { DeleteStrategy, Goal } from '../api/commit-api';
import { plural, summarise } from '../domain/summary';
import { useDeleteGoal, useTree } from '../hooks/queries';
import s from './forms.module.css';

interface Props {
  goal: Pick<Goal, 'id' | 'name'>;
  /**
   * What happens to the sub-goals if they are kept: `promote` makes them top-level,
   * `reparent` moves them up to `parentName`.
   */
  keep: { strategy: 'promote' } | { strategy: 'reparent'; parentName: string };
  onClose: () => void;
  onDeleted?: (() => void) | undefined;
}

export function DeleteGoalDialog({ goal, keep, onClose, onDeleted }: Props) {
  const tree = useTree(goal.id);
  const remove = useDeleteGoal();
  const [strategy, setStrategy] = useState<DeleteStrategy>(keep.strategy);
  const all = tree.data ? summarise(tree.data) : null;
  const children = tree.data?.children.length ?? 0;
  const direct = tree.data?.tasks?.length ?? 0;
  const chosen = children > 0 ? strategy : 'cascade';

  return (
    <Dialog title={`Delete “${goal.name}”`} onClose={onClose}>
      {!all ? (
        <ErrorNote error={tree.error} />
      ) : children > 0 ? (
        <fieldset className={s.choices}>
          <label className={s.choice}>
            <input
              type="radio"
              name="strategy"
              checked={strategy === keep.strategy}
              onChange={() => {
                setStrategy(keep.strategy);
              }}
            />
            <b>
              {keep.strategy === 'promote'
                ? 'Keep the sub-goals as top-level goals'
                : `Keep the sub-goals, move them under ${keep.parentName}`}
            </b>
            <span>
              Deletes this goal and {plural(direct, 'task')} directly on it.{' '}
              {plural(children, 'sub-goal')} and everything inside{' '}
              {children === 1 ? 'it stays' : 'them stays'}.
            </span>
          </label>
          <label className={s.choice}>
            <input
              type="radio"
              name="strategy"
              checked={strategy === 'cascade'}
              onChange={() => {
                setStrategy('cascade');
              }}
            />
            <b>Delete everything</b>
            <span>
              Deletes this goal, all {plural(all.subgoals, 'sub-goal')} below it and{' '}
              {plural(all.tasks, 'task')}.
            </span>
          </label>
        </fieldset>
      ) : (
        <p>
          {direct > 0
            ? `This also deletes its ${plural(direct, 'task')}.`
            : 'It has no sub-goals or tasks.'}{' '}
          This can't be undone.
        </p>
      )}
      <ErrorNote error={remove.error} />
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="danger"
          disabled={!all || remove.isPending}
          onClick={() => {
            remove.mutate(
              { id: goal.id, strategy: chosen },
              {
                onSuccess: () => {
                  onClose();
                  onDeleted?.();
                },
              },
            );
          }}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
