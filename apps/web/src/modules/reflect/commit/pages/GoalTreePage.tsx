import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { GoalTree } from '../api/commit-api';
import { WriteError } from '../components/DeadlineConflict';
import { DeleteGoalDialog } from '../components/DeleteGoalDialog';
import { GoalFormDialog } from '../components/GoalFormDialog';
import { TreeCanvas } from '../components/TreeCanvas';
import { findNode } from '../domain/summary';
import { useGoal, useTree, useUpdateGoal } from '../hooks/queries';
import s from './tree-page.module.css';

type Open =
  | { kind: 'add'; goal: GoalTree }
  | { kind: 'edit'; goal: GoalTree }
  | { kind: 'delete'; goal: GoalTree }
  | null;

export function GoalTreePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const tree = useTree(id);
  // The root's own parent isn't part of the tree, but deleting the root needs its name.
  const rootGoal = useGoal(id);
  const move = useUpdateGoal();
  const [open, setOpen] = useState<Open>(null);
  const close = () => {
    setOpen(null);
  };

  if (!tree.data) {
    return (
      <div className={s.state}>
        {tree.error ? (
          <>
            <ErrorNote error={tree.error} />
            <p>
              <Link to="/goals">Back to goals</Link>
            </p>
          </>
        ) : null}
      </div>
    );
  }
  const root = tree.data;

  function keepFor(goal: GoalTree) {
    const parentName =
      goal.id === root.id
        ? rootGoal.data?.path?.at(-1)?.name
        : goal.parentGoalId
          ? findNode(root, goal.parentGoalId)?.name
          : undefined;
    return parentName
      ? ({ strategy: 'reparent', parentName } as const)
      : ({ strategy: 'promote' } as const);
  }

  return (
    <div className={s.page}>
      <div className={s.head}>
        <Link className={s.back} to="/goals" aria-label="Back to goals">
          <ArrowLeft size={17} />
        </Link>
        <span className="label">Tree</span>
        <span className={s.title}>{root.name}</span>
      </div>
      <TreeCanvas
        root={root}
        onOpen={(goal) => void navigate(`/goals/${goal.id}`)}
        actions={{
          onAdd: (goal) => {
            setOpen({ kind: 'add', goal });
          },
          onEdit: (goal) => {
            setOpen({ kind: 'edit', goal });
          },
          onDelete: (goal) => {
            setOpen({ kind: 'delete', goal });
          },
          onMove: (goal, parent) => {
            move.mutate({ id: goal.id, patch: { parentGoalId: parent.id } });
          },
        }}
      />
      <div className={`${s.hint ?? ''} label`}>
        Drag a goal onto another to move it · Scroll to zoom
      </div>
      {open?.kind === 'add' && <GoalFormDialog parent={open.goal} onClose={close} />}
      {open?.kind === 'edit' && <GoalFormDialog goal={open.goal} onClose={close} />}
      {open?.kind === 'delete' && (
        <DeleteGoalDialog
          goal={open.goal}
          keep={keepFor(open.goal)}
          onClose={close}
          onDeleted={open.goal.id === root.id ? () => void navigate('/goals') : undefined}
        />
      )}
      {move.error && (
        <Dialog title="Couldn't move that goal" onClose={move.reset}>
          <WriteError
            error={move.error}
            onClamp={() => {
              move.mutate({ ...move.variables, clamp: true });
            }}
          />
          <DialogActions>
            <Button onClick={move.reset}>Leave it where it was</Button>
          </DialogActions>
        </Dialog>
      )}
    </div>
  );
}
