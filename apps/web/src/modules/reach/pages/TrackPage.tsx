import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import { Pills } from '../../../shared/ui/Pills';
import type { ReachJobHead, ReachJobPatch } from '../api/reach-api';
import { ResumeText } from '../components/ResumePanel';
import { Suggestions } from '../components/Suggestions';
import { ROLES, roleType } from '../domain/filters';
import { day, plural } from '../domain/format';
import { applied, due, group, numbers, replyRates, STAGE_NAMES } from '../domain/track';
import { useJob, useJobs, useSettings, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const VIEWS = ['By company', 'By stage'] as const;
const SINCE: Record<string, number> = { '30': 30, '90': 90, '365': 365 };

/** The resume that went out for one role, read when asked for. */
function Sent({ id, same }: { id: string; same: string | null }) {
  const job = useJob(id);
  if (!job.data) return <ErrorNote error={job.error} />;
  if (!job.data.resume) return <span className={s.quiet}>No resume was saved.</span>;
  return (
    <>
      {same && <span className={s.quiet}>{same}</span>}
      <ResumeText resume={job.data.resume} />
    </>
  );
}

function Role({ job, note }: { job: ReachJobHead; note: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.stack}>
      <div className={s.row}>
        <div className={s.grow}>
          <Link className={s.title} to={`/reach/jobs/${job.id}`}>
            {job.title}
          </Link>
          <span className={s.quiet}>
            {job.companyName}
            {job.appliedAt && ` · ${day(job.appliedAt)}`}
          </span>
        </div>
        <span className={s.tag}>{STAGE_NAMES[job.stage]}</span>
        <Button
          variant="ghost"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          Resume sent
        </Button>
      </div>
      {open && <Sent id={job.id} same={note} />}
    </div>
  );
}

export function TrackPage() {
  const jobs = useJobs();
  const settings = useSettings();
  const [view, setView] = useState<(typeof VIEWS)[number]>('By company');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [stage, setStage] = useState('');
  const [since, setSince] = useState('');
  const done = useWrite((api, v: { id: string; patch: ReachJobPatch }) =>
    api.patchJob(v.id, v.patch),
  );
  if (!jobs.data) {
    return jobs.error ? <ErrorNote error={jobs.error} /> : <p className={s.quiet}>Loading…</p>;
  }
  const sent = applied(jobs.data);
  const counts = numbers(jobs.data);
  const after = since ? Date.now() - (SINCE[since] ?? 0) * 86_400_000 : 0;
  const shown = sent.filter(
    (j) =>
      (!company || j.companyName === company) &&
      (!role || roleType(j.title) === role) &&
      (!stage || j.stage === stage) &&
      (!after || Date.parse(j.appliedAt ?? '') >= after),
  );
  const companies = [...new Set(sent.map((j) => j.companyName))].sort();
  const wait = (settings.data?.followUpDays ?? 10) * 86_400_000;
  const any = (label: string) => ({ value: '', label });
  return (
    <>
      <div className={s.numbers}>
        {(
          [
            ['Roles applied to', counts.roles],
            ['Companies', counts.companies],
            ['Replies', counts.replies],
            ['Interviews', counts.interviews],
          ] as const
        ).map(([name, n]) => (
          <div key={name} className={s.card}>
            <span className={s.number}>{n}</span>
            <span className={s.quiet}>{name}</span>
          </div>
        ))}
      </div>
      <Suggestions />
      <ErrorNote error={done.error} />
      {due(jobs.data).length > 0 && (
        <section className={s.card}>
          <h3>Follow up</h3>
          {due(jobs.data).map((job) => (
            <div key={job.id} className={s.row}>
              <Link className={s.grow} to={`/reach/jobs/${job.id}`}>
                {job.title}, {job.companyName}
              </Link>
              <Button
                onClick={() => {
                  const next = new Date(Date.now() + wait).toISOString();
                  done.mutate({ id: job.id, patch: { followUpAt: next } });
                }}
              >
                Done
              </Button>
            </div>
          ))}
        </section>
      )}
      {!sent.length ? (
        <p className={s.quiet}>Nothing yet. Press “I applied” on a job and it shows here.</p>
      ) : (
        <>
          <div className={s.tabs}>
            <Pills label="Group" options={VIEWS} value={view} onChange={setView} />
          </div>
          <div className={s.filters}>
            <Select
              label="Company"
              value={company}
              options={[any('All'), ...companies.map((c) => ({ value: c, label: c }))]}
              onChange={setCompany}
            />
            <Select
              label="Role"
              value={role}
              options={[any('All'), ...ROLES.map((r) => ({ value: r, label: r }))]}
              onChange={setRole}
            />
            <Select
              label="Stage"
              value={stage}
              options={[
                any('All'),
                ...[...new Set(sent.map((j) => j.stage))].map((v) => ({
                  value: v,
                  label: STAGE_NAMES[v],
                })),
              ]}
              onChange={setStage}
            />
            <Select
              label="Applied"
              value={since}
              options={[
                any('Any time'),
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
                { value: '365', label: 'Last year' },
              ]}
              onChange={setSince}
            />
          </div>
          {group(shown, view === 'By company' ? 'company' : 'stage').map(({ name, jobs: list }) => {
            const interviews = list.filter((j) => j.stage === 'interview').length;
            return (
              <section key={name} className={s.card}>
                <h3>
                  {name} · {plural(list.length, 'role')}
                  {view === 'By company' &&
                    interviews > 0 &&
                    `, ${plural(interviews, 'interview')}`}
                </h3>
                {list.map((job) => (
                  <Role key={job.id} job={job} note={null} />
                ))}
              </section>
            );
          })}
        </>
      )}
      {replyRates(jobs.data).map((rate) => (
        <section key={rate.name} className={s.card}>
          <h3>Replies, {rate.name.toLowerCase()}</h3>
          {rate.rows.map((row) => (
            <span key={row.key}>
              {row.key}: {row.replies} of {row.of}
            </span>
          ))}
        </section>
      ))}
    </>
  );
}
