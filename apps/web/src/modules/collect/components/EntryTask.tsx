import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import { useCollectDeps } from '../hooks/collect-context';
import { useChoices, useWrite } from '../hooks/queries';

/** Puts an entry that is already logged on a task. */
export function EntryTask({ date, entryId }: { date: string; entryId: string }) {
  const { api } = useCollectDeps();
  const choices = useChoices();
  const current = useQuery({
    queryKey: ['collect', 'entry-task', date, entryId],
    queryFn: () => api.entryTask(date, entryId),
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const link = useWrite((taskId: string | null) => api.linkTask(entryId, taskId));
  const before = current.data ?? '';
  const value = chosen ?? before;
  // A finished task is no longer among the open ones.
  const options = choices.tasks.some((t) => t.value === value)
    ? choices.tasks
    : [...choices.tasks, { value, label: 'Its current task' }];
  return (
    <>
      {current.data !== undefined && (
        <Select label="Task" searchable value={value} options={options} onChange={setChosen} />
      )}
      {value !== before && (
        <Button
          variant="primary"
          disabled={link.isPending}
          onClick={() => {
            link.mutate(value || null);
          }}
        >
          Save task
        </Button>
      )}
      <ErrorNote error={current.error ?? link.error ?? choices.error} />
    </>
  );
}
