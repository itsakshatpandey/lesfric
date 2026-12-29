import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Select, TextField } from '../../../../shared/ui/Field';
import ui from '../../../../shared/ui/ui.module.css';
import type { TaskOption } from '../api/chronicle-api';
import { useChronicleDeps } from '../hooks/chronicle-context';
import { useGoalOptions, useOpenTasks } from '../hooks/queries';
import s from './entry-form.module.css';
import { NEW_TASK, NO_TASK, sharesOf, type TaskChoice } from './task-choice';

interface Props {
  value: TaskChoice;
  onChange: (value: TaskChoice) => void;
  /**
   * A chip without a label and without task creation, for the timer bar. It reports the
   * choice once the list closes, since each report there is saved.
   */
  compact?: boolean;
}

/** Picks the tasks for a time entry. Only tasks that aren't completed are offered. */
export function TaskPicker({ value: given, onChange, compact }: Props) {
  // What has been ticked while the compact list is open.
  const [draft, setDraft] = useState<TaskChoice | null>(null);
  const value = draft ?? given;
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

  function choose(picked: TaskChoice) {
    // Multipliers chosen for one set of tasks mean nothing for another.
    const same =
      picked.tasks.map((t) => t.id).join() === value.tasks.map((t) => t.id).join() &&
      !picked.newTask === !value.newTask;
    const next = same ? picked : { ...picked, multipliers: {} };
    if (compact) setDraft(next);
    else onChange(next);
  }

  function toggle(task: TaskOption) {
    const without = value.tasks.filter((t) => t.id !== task.id);
    choose({
      ...value,
      tasks: without.length < value.tasks.length ? without : [...value.tasks, task],
    });
  }

  function close() {
    panel.current?.hidePopover();
    trigger.current?.focus();
  }

  const chosen = new Set(value.tasks.map((t) => t.id));
  const names = [...value.tasks.map((t) => t.name), ...(value.newTask ? ['New task'] : [])];
  function setNew(patch: Partial<NonNullable<TaskChoice['newTask']>>) {
    if (value.newTask) choose({ ...value, newTask: { ...value.newTask, ...patch } });
  }

  const { error } = sharesOf(value);
  // What a blank multiplier stands for while none are typed.
  const equal = String(Math.round(1000 / Math.max(1, names.length)) / 1000);

  const needle = query.trim().toLowerCase();
  // Chosen tasks stay on top, including ones that are no longer open.
  const shown = needle
    ? (tasks.data ?? []).filter(
        (t) => t.name.toLowerCase().includes(needle) || t.goalName.toLowerCase().includes(needle),
      )
    : [...value.tasks, ...(tasks.data ?? []).filter((t) => !chosen.has(t.id))];

  return (
    <>
      <div className={compact ? s.compact : ui.field}>
        <span id={`${id}-label`}>{names.length > 1 ? 'Tasks' : 'Task'}</span>
        <button
          ref={trigger}
          type="button"
          className={`${ui.input ?? ''} ${ui.select ?? ''}`}
          popoverTarget={id}
          aria-haspopup="listbox"
          aria-labelledby={`${id}-label ${id}-value`}
        >
          <span id={`${id}-value`} className={names.length === 0 ? ui.placeholder : s.clip}>
            {names.join(', ') || 'No task'}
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
            if (e.newState === 'open') {
              search.current?.focus();
            } else if (draft) {
              onChange(draft);
              setDraft(null);
            }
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
                if (first) toggle(first);
              }}
            />
          </label>
          <div
            className={s.choices}
            role="listbox"
            aria-label="Open tasks"
            aria-multiselectable="true"
          >
            {!needle && (
              <button
                type="button"
                role="option"
                aria-selected={names.length === 0}
                className={s.choice}
                onClick={() => {
                  choose(NO_TASK);
                  close();
                }}
              >
                <span>No task</span>
                {names.length === 0 && <Check size={16} />}
              </button>
            )}
            {shown.map((t) => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={chosen.has(t.id)}
                className={s.choice}
                onClick={() => {
                  toggle(t);
                }}
              >
                <span>
                  {t.name}
                  <small>{t.goalId ? t.goalName : 'No goal'}</small>
                </span>
                {chosen.has(t.id) && <Check size={16} />}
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
                choose({ ...value, newTask: { name: query.trim(), goalId: null } });
                close();
              }}
            >
              <Plus size={16} />
              {query.trim() ? `Create “${query.trim()}” as a new task` : 'Create a new task'}
            </button>
          )}
        </div>
      </div>
      {!compact && names.length > 1 && (
        <fieldset className={s.newTask}>
          <legend className={s.length}>Multipliers, adding up to 1. Blank is an equal part.</legend>
          {[
            ...value.tasks,
            ...(value.newTask ? [{ id: NEW_TASK, name: value.newTask.name || 'New task' }] : []),
          ].map((t) => (
            <TextField
              key={t.id}
              label={t.name}
              type="number"
              min={0}
              max={1}
              step="any"
              placeholder={equal}
              value={value.multipliers[t.id] ?? ''}
              onChange={(e) => {
                choose({ ...value, multipliers: { ...value.multipliers, [t.id]: e.target.value } });
              }}
            />
          ))}
          {error && (
            <p className={s.problem} role="alert">
              {error}
            </p>
          )}
        </fieldset>
      )}
      {value.newTask && (
        <div className={s.newTask}>
          <TextField
            label="New task"
            required
            autoFocus
            maxLength={200}
            value={value.newTask.name}
            onChange={(e) => {
              setNew({ name: e.target.value });
            }}
          />
          <Select
            label="In goal"
            value={value.newTask.goalId ?? ''}
            onChange={(goalId) => {
              setNew({ goalId: goalId || null });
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
                setNew({ goalId });
              }}
              onClose={() => {
                setNewGoal(null);
              }}
            />
          )}
          <button
            type="button"
            className={s.link}
            onClick={() => {
              choose({ ...value, newTask: null });
            }}
          >
            Don’t create it
          </button>
        </div>
      )}
    </>
  );
}
