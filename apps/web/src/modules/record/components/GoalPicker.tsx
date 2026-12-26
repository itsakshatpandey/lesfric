import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { matches } from '../../../shared/lib/search';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { SearchBox } from '../../../shared/ui/SearchBox';
import { useRecordDeps } from '../hooks/record-context';
import s from '../record.module.css';

/** The goals a note is about: the linked ones as chips, and a dialog to search, add or make one. */
export function GoalPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { goals, createGoal } = useRecordDeps();
  const client = useQueryClient();
  const all = useQuery({ queryKey: ['record', 'goal-options'], queryFn: goals });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const create = useMutation({
    mutationFn: createGoal,
    onSuccess: async (made) => {
      await client.invalidateQueries({ queryKey: ['record', 'goal-options'] });
      onChange([...value, made.id]);
      setQuery('');
    },
  });
  const byId = new Map((all.data ?? []).map((g) => [g.id, g]));
  const linked = value.filter((id) => byId.has(id));
  const shown = (all.data ?? []).filter((g) => matches(query.trim(), g.name));
  const typed = query.trim();
  const exact = (all.data ?? []).some((g) => g.name.toLowerCase() === typed.toLowerCase());

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };
  return (
    <div className={s.goalPicker}>
      <span className={s.quiet}>Goals:</span>
      {linked.map((id) => (
        <button
          key={id}
          type="button"
          className={s.goalChip}
          title="Unlink this goal"
          onClick={() => {
            toggle(id);
          }}
        >
          {byId.get(id)?.name} ×
        </button>
      ))}
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        {linked.length === 0 ? 'Link to goals' : '+ Goal'}
      </Button>
      {open && (
        <Dialog
          title="Goals this note is about"
          onClose={() => {
            setOpen(false);
            setQuery('');
          }}
        >
          <SearchBox label="Search goals, or type a new one" value={query} onChange={setQuery} />
          <ErrorNote error={all.error ?? create.error} />
          <ul className={s.goalChoices}>
            {shown.map((g) => {
              const on = value.includes(g.id);
              const parent = g.parentGoalId ? byId.get(g.parentGoalId)?.name : null;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={s.goalChoice}
                    onClick={() => {
                      toggle(g.id);
                    }}
                  >
                    <span className={s.goalTick}>{on && <Check size={14} />}</span>
                    <span>
                      {g.name}
                      {parent && <small className={s.quiet}> · in {parent}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && !typed && <li className={s.quiet}>No goals yet.</li>}
            {typed && !exact && (
              <li>
                <button
                  type="button"
                  className={s.goalChoice}
                  disabled={create.isPending}
                  onClick={() => {
                    create.mutate(typed);
                  }}
                >
                  <span className={s.goalTick}>
                    <Plus size={14} />
                  </span>
                  <span>Create goal “{typed}”</span>
                </button>
              </li>
            )}
          </ul>
          <DialogActions>
            <Button
              variant="primary"
              onClick={() => {
                setOpen(false);
                setQuery('');
              }}
            >
              Done
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </div>
  );
}
