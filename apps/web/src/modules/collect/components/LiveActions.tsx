import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextField } from '../../../shared/ui/Field';
import type { Live } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { useChoices, useWrite } from '../hooks/queries';
import { LiveTimes } from './LiveTimes';
import s from './collect.module.css';

/** Says what the running timer really is, or ends it. */
export function LiveActions({ live }: { live: Live }) {
  const { api } = useCollectDeps();
  const choices = useChoices();
  const [open, setOpen] = useState(false);
  const [times, setTimes] = useState(false);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [taskId, setTaskId] = useState('');
  const task = choices.tasks.find((t) => t.value === taskId && t.value)?.label;
  const category = choices.categories.find((c) => c.value === categoryId && c.value)?.label;
  const named = title.trim() || task || category;

  const save = useWrite(async () => {
    if (!named) return;
    await api.setActivity({
      device: live.deviceId,
      start: live.ownStart,
      title: named,
      categoryId: taskId ? null : categoryId || null,
      taskId: taskId || null,
      // What was in front when this was said is the activity itself. Said again, it stays so.
      labels: live.activityId ? [] : live.match ? [live.label] : [],
    });
    setOpen(false);
  });
  const stop = useWrite(() => api.stop(live.deviceId));
  const reset = useWrite(async () => {
    if (live.activityId) await api.deleteActivity(live.activityId);
    setOpen(false);
  });

  return (
    <>
      <div className={s.actions}>
        <Button
          onClick={() => {
            setTitle(live.title ?? '');
            setCategoryId(live.categoryId ?? '');
            setTaskId(live.taskId ?? '');
            setOpen(!open);
          }}
        >
          {open ? 'Close' : 'Edit activity'}
        </Button>
        <Button
          aria-expanded={times}
          onClick={() => {
            setTimes(!times);
          }}
        >
          Times
        </Button>
        <Button
          disabled={stop.isPending}
          onClick={() => {
            stop.mutate(undefined);
          }}
        >
          Stop
        </Button>
      </div>
      {times && <LiveTimes key={live.start} live={live} />}
      {open && (
        <div className={`${s.form ?? ''} ${s.onHero ?? ''}`}>
          <TextField
            label="What you are doing"
            value={title}
            maxLength={300}
            placeholder="Watching lecture"
            onChange={(e) => {
              setTitle(e.target.value);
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
          <p>Everything until this timer ends is counted as this.</p>
          <div className={s.actions}>
            <Button
              variant="primary"
              disabled={save.isPending || !named}
              onClick={() => {
                save.mutate(undefined);
              }}
            >
              Save
            </Button>
            {live.activityId && (
              <Button
                onClick={() => {
                  reset.mutate(undefined);
                }}
              >
                Back to automatic
              </Button>
            )}
          </div>
        </div>
      )}
      <ErrorNote error={save.error ?? stop.error ?? reset.error ?? choices.error} />
    </>
  );
}
