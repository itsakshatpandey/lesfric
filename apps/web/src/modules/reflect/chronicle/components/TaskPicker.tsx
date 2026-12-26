import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Select, TextField } from '../../../../shared/ui/Field';
import ui from '../../../../shared/ui/ui.module.css';
import type { TaskOption } from '../api/chronicle-api';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useGoalOptions, useOpenTasks } from '../hooks/queries';
import s from './entry-form.module.css';

/** What the entry should be linked to: nothing, an existing task, or a task to create. */
export type TaskChoice =
  | { kind: 'none' }
  | {
      kind: 'task';
      id: string;
      name: string;
      goalId: string | null;
      goalName: string;
      categoryId: string | null;
    }
  | { kind: 'new'; name: string; goalId: string | null };

interface Props {
  value: TaskChoice;
  onChange: (value: TaskChoice) => void;
  /** A chip without a label and without task creation, for the timer bar. */
  compact?: boolean;
}

/** Field by field: the task from the API has a `kind` of its own. */
function choiceOf(task: TaskOption): TaskChoice {
  return {
    kind: 'task',
    id: task.id,
    name: task.name,
    goalId: task.goalId,
    goalName: task.goalName,
    categoryId: task.categoryId,
  };
}

/** Whether the entry chooses its own category: a task under a goal, or with one, brings it. */
export function takesCategory(choice: TaskChoice): boolean {
  if (choice.kind === 'task') return choice.goalId === null && !choice.categoryId;
  return choice.kind === 'none' || choice.goalId === null;
}

/** Picks the task for a time entry. Only tasks that aren't completed are offered. */
export function TaskPicker({ value, onChange, compact }: Props) {
  const id = useId();
  const tasks = useOpenTasks();
  const goals = useGoalOptions();
  const { NewGoal } = useChronicleDeps();
  const [newGoal, setNewGoal] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  function place() {
    const box = trigger.current?.getBoundingClientRect();
    const el = panel.current;
    if (!box || !el) return;
    const below = window.innerHeight - box.bottom - 14;
    const up = below < 280 && box.top > below;
    const height = Math.min(340, up ? box.top - 14 : below);
    const width = Math.min(Math.max(box.width, 280), window.innerWidth - 16);
    el.style.width = `${String(width)}px`;
    el.style.left = `${String(Math.min(box.left, window.innerWidth - width - 8))}px`;
    el.style.maxHeight = `${String(height)}px`;
    el.style.top = up ? 'auto' : `${String(box.bottom + 6)}px`;
    el.style.bottom = up ? `${String(window.innerHeight - box.top + 6)}px` : 'auto';
  }

  function choose(next: TaskChoice) {
    onChange(next);
    panel.current?.hidePopover();
    trigger.current?.focus();
  }

  const needle = query.trim().toLowerCase();
  const shown = (tasks.data ?? []).filter(
    (t) =>
      !needle || t.name.toLowerCase().includes(needle) || t.goalName.toLowerCase().includes(needle),
  );

  return (
    <>
      <div className={compact ? s.compact : ui.field}>
        <span id={`${id}-label`}>Task</span>
        <button
          ref={trigger}
          type="button"
          className={`${ui.input ?? ''} ${ui.select ?? ''}`}
          popoverTarget={id}
          aria-haspopup="listbox"
          aria-labelledby={`${id}-label ${id}-value`}
        >
          <span id={`${id}-value`} className={value.kind === 'none' ? ui.placeholder : s.clip}>
            {value.kind === 'none' && 'No task'}
            {value.kind === 'task' && value.name}
            {value.kind === 'new' && 'New task'}
          </span>
          <ChevronDown size={17} />
        </button>
        <div
          ref={panel}
          id={id}
          popover="auto"
          className={s.picker}
          onBeforeToggle={(e) => {
            if (e.newState !== 'open') return;
            setQuery('');
            place();
          }}
          onToggle={(e) => {
            if (e.newState === 'open') search.current?.focus();
          }}
        >
          <label className={s.search}>
            <Search size={16} />
            <input
              ref={search}
              value={query}
              placeholder="Search open tasks"
              aria-label="Search open tasks"
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                // Enter picks the first match instead of submitting the entry form.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const [first] = shown;
                if (first) choose(choiceOf(first));
              }}
            />
          </label>
          <div className={s.choices} role="listbox" aria-label="Open tasks">
            {!needle && (
              <button
                type="button"
                role="option"
                aria-selected={value.kind === 'none'}
                className={s.choice}
                onClick={() => {
                  choose({ kind: 'none' });
                }}
              >
                <span>No task</span>
                {value.kind === 'none' && <Check size={16} />}
              </button>
            )}
            {shown.map((t) => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={value.kind === 'task' && value.id === t.id}
                className={s.choice}
                onClick={() => {
                  choose(choiceOf(t));
                }}
              >
                <span>
                  {t.name}
                  <small>{t.goalId ? t.goalName : 'No goal'}</small>
                </span>
                {value.kind === 'task' && value.id === t.id && <Check size={16} />}
              </button>
            ))}
            {tasks.data && shown.length === 0 && needle && (
              <p className={s.none}>No open task matches.</p>
            )}
          </div>
          {!compact && (
            <button
              type="button"
              className={s.create}
              onClick={() => {
                choose({ kind: 'new', name: query.trim(), goalId: null });
              }}
            >
              <Plus size={16} />
              {query.trim() ? `Create “${query.trim()}” as a new task` : 'Create a new task'}
            </button>
          )}
        </div>
      </div>
      {value.kind === 'new' && (
        <div className={s.newTask}>
          <TextField
            label="New task"
            required
            autoFocus
            maxLength={200}
            value={value.name}
            onChange={(e) => {
              onChange({ ...value, name: e.target.value });
            }}
          />
          <Select
            label="In goal"
            value={value.goalId ?? ''}
            onChange={(goalId) => {
              onChange({ ...value, goalId: goalId || null });
            }}
            searchable
            options={[
              { value: '', label: 'No goal' },
              ...(goals.data ?? []).map((g) => ({ value: g.id, label: g.name })),
            ]}
            {...(NewGoal && {
              create: { label: 'New goal', onCreate: setNewGoal },
            })}
          />
          {NewGoal && newGoal !== null && (
            <NewGoal
              initialName={newGoal}
              onSaved={(goalId) => {
                onChange({ ...value, goalId });
              }}
              onClose={() => {
                setNewGoal(null);
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
