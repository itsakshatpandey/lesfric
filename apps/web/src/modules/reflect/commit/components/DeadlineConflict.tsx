import { ApiError } from '../../../../shared/http/client';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import s from './forms.module.css';

interface Conflict {
  type: 'goal' | 'task';
  id: string;
  name: string;
  deadline: string;
}

function conflictsOf(error: unknown): Conflict[] | null {
  if (!(error instanceof ApiError) || error.code !== 'DEADLINE_CONFLICT') return null;
  return (error.details as { conflicts: Conflict[] }).conflicts;
}

interface Props {
  error: unknown;
  /** The item being edited. A conflict with its own new date can't be solved by clamping. */
  selfId?: string | undefined;
  /** Retries the same change with clamping. */
  onClamp?: (() => void) | undefined;
  /** Whether the date being submitted was typed in by the user. */
  settingDate?: boolean | undefined;
}

/** Shows any error; for deadline conflicts it lists what is in the way and offers the fix. */
export function WriteError({ error, selfId, onClamp, settingDate }: Props) {
  const conflicts = conflictsOf(error);
  if (!conflicts) return <ErrorNote error={error} />;
  const self = conflicts.find((c) => c.id === selfId);
  if (settingDate && self) {
    return (
      <div className={s.conflict} role="alert">
        That date is later than the deadline of the goal above it. Pick an earlier date, or move the
        parent's deadline first.
      </div>
    );
  }
  return (
    <div className={s.conflict} role="alert">
      {conflicts.length === 1 ? 'This is due' : 'These are due'} later than the new deadline allows:
      <ul>
        {conflicts.map((c) => (
          <li key={c.id}>
            <span>{c.name}</span>
            <span className="mono">
              {c.type} · {c.deadline}
            </span>
          </li>
        ))}
      </ul>
      {onClamp && (
        <Button onClick={onClamp}>Pull {conflicts.length === 1 ? 'it' : 'them'} in and save</Button>
      )}
    </div>
  );
}
