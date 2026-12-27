import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../shared/ui/Field';
import type { Rule, RuleInput } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { useApps, useChoices, useRules, useWrite } from '../hooks/queries';
import { length } from '../domain/duration';
import s from './collect.module.css';

const kinds = [
  { value: 'activity', label: 'Counts as its own activity' },
  { value: 'helper', label: 'Joins what is around it' },
  { value: 'ignore', label: 'Never counted' },
] as const;

interface Row {
  match: RuleInput['match'];
  name: string;
  minutes: number | null;
  rule: Rule | undefined;
}

function Editor({ row, onDone }: { row: Row; onDone: () => void }) {
  const { api } = useCollectDeps();
  const choices = useChoices();
  const [kind, setKind] = useState<RuleInput['kind']>(row.rule?.kind ?? 'activity');
  const [label, setLabel] = useState(row.rule?.label ?? '');
  const [categoryId, setCategoryId] = useState(row.rule?.categoryId ?? '');
  const [taskId, setTaskId] = useState(row.rule?.taskId ?? '');
  const [minMinutes, setMinMinutes] = useState(String(row.rule?.minMinutes ?? ''));
  const [shortId, setShortId] = useState(row.rule?.shortCategoryId ?? '');
  const [auto, setAuto] = useState(row.rule?.auto ?? false);
  const save = useWrite(async () => {
    await api.saveRule({
      match: row.match,
      kind,
      label: label.trim() || null,
      categoryId: categoryId || null,
      taskId: taskId || null,
      minMinutes: minMinutes ? Number(minMinutes) : null,
      shortCategoryId: minMinutes ? shortId || null : null,
      auto: kind === 'activity' && auto,
    });
    onDone();
  });
  const remove = useWrite(async () => {
    if (row.rule) await api.deleteRule(row.rule.id);
    onDone();
  });

  return (
    <div className={s.form}>
      <Select label="Kind" value={kind} options={kinds} onChange={setKind} />
      {kind === 'activity' && (
        <>
          <TextField
            label="Title for its entries (optional)"
            value={label}
            maxLength={100}
            onChange={(e) => {
              setLabel(e.target.value);
            }}
          />
          <Select label="Task" value={taskId} options={choices.tasks} onChange={setTaskId} />
          {!taskId && (
            <Select
              label="Category"
              value={categoryId}
              options={choices.categories}
              onChange={setCategoryId}
            />
          )}
          <TextField
            label="Only after this many minutes in one go (optional)"
            type="number"
            min={1}
            max={240}
            value={minMinutes}
            onChange={(e) => {
              setMinMinutes(e.target.value);
            }}
          />
          {minMinutes && (
            <Select
              label="Category when shorter"
              value={shortId}
              options={choices.categories}
              onChange={setShortId}
            />
          )}
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                setAuto(e.target.checked);
              }}
            />{' '}
            Approve by itself when nothing else claims the time
          </label>
        </>
      )}
      <ErrorNote error={save.error ?? remove.error ?? choices.error} />
      <div className={s.actions}>
        <Button
          variant="primary"
          disabled={save.isPending}
          onClick={() => {
            save.mutate(undefined);
          }}
        >
          Save
        </Button>
        {row.rule && (
          <Button
            variant="danger"
            onClick={() => {
              remove.mutate(undefined);
            }}
          >
            Remove rule
          </Button>
        )}
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** What was used lately, longest first, and what each thing counts as. */
export function Mapping() {
  const apps = useApps();
  const rules = useRules();
  const choices = useChoices();
  const [open, setOpen] = useState<string | null>(null);
  const key = (m: { by: string; value: string }) => `${m.by}:${m.value}`;
  const byKey = new Map((rules.data ?? []).map((r) => [key(r.match), r]));
  const used = new Set((apps.data ?? []).map(key));
  const rows: Row[] = [
    ...(apps.data ?? []).map((a) => ({
      match: { by: a.by, value: a.value },
      name: a.label,
      minutes: a.minutes,
      rule: byKey.get(key(a)),
    })),
    ...(rules.data ?? [])
      .filter((r) => !used.has(key(r.match)))
      .map((r) => ({ match: r.match, name: r.label ?? r.match.value, minutes: null, rule: r })),
  ];

  const summary = (rule: Rule | undefined) => {
    if (!rule) return 'Not mapped';
    if (rule.kind !== 'activity') return kinds.find((k) => k.value === rule.kind)?.label;
    const name =
      choices.tasks.find((t) => t.value === rule.taskId && t.value)?.label ??
      choices.categories.find((c) => c.value === (rule.categoryId ?? ''))?.label;
    return rule.minMinutes ? `${name ?? ''} from ${String(rule.minMinutes)} min` : name;
  };

  return (
    <>
      <p className={s.note}>
        The last 14 days. A project rule matches what is open in VS Code; a site rule covers its
        subdomains too.
      </p>
      <ErrorNote error={apps.error ?? rules.error} />
      <ul className={s.apps}>
        {rows.map((row) => {
          const id = key(row.match);
          return (
            <li key={id} className={s.card}>
              <button
                type="button"
                className={s.app}
                aria-expanded={open === id}
                onClick={() => {
                  setOpen(open === id ? null : id);
                }}
              >
                <span className={s.avatar}>{row.name.slice(0, 1).toUpperCase()}</span>
                <span>
                  <b>{row.name}</b>
                  <small>
                    {row.match.by === 'detail' ? 'project' : row.match.by} {row.match.value}
                  </small>
                </span>
                <span>
                  {summary(row.rule)}
                  {row.minutes !== null && <small>{length(row.minutes * 60_000)}</small>}
                </span>
              </button>
              {open === id && (
                <Editor
                  row={row}
                  onDone={() => {
                    setOpen(null);
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
