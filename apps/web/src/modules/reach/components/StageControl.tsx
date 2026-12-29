import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextArea } from '../../../shared/ui/Field';
import type { ReachJob, ReachJobPatch } from '../api/reach-api';
import { day } from '../domain/format';
import { STAGE_NAMES } from '../domain/track';
import { useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const STAGES = Object.keys(STAGE_NAMES) as ReachJob['stage'][];

export function StageControl({ job }: { job: ReachJob }) {
  const [note, setNote] = useState(job.note);
  const save = useWrite((api, patch: ReachJobPatch) => api.patchJob(job.id, patch));
  return (
    <section className={s.card}>
      <h3>Where it stands</h3>
      <Select
        label="Stage"
        value={job.stage}
        options={STAGES.map((value) => ({ value, label: STAGE_NAMES[value] }))}
        onChange={(stage) => {
          save.mutate({ stage });
        }}
      />
      {job.appliedAt && <span className={s.quiet}>Applied {day(job.appliedAt)}</span>}
      {job.followUpAt && <span className={s.quiet}>Follow up {day(job.followUpAt)}</span>}
      <TextArea
        label="Note"
        rows={2}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {note !== job.note && (
        <Button
          disabled={save.isPending}
          onClick={() => {
            save.mutate({ note });
          }}
        >
          Save note
        </Button>
      )}
      <ErrorNote error={save.error} />
    </section>
  );
}
