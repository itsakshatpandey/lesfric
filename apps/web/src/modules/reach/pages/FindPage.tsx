import { Sparkles } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { LoadMore } from '../../../shared/ui/LoadMore';
import type { ReachJobHead, ReachJobPatch } from '../api/reach-api';
import { CompareDialog } from '../components/CompareDialog';
import { FilterBar } from '../components/FilterBar';
import { JobCard } from '../components/JobCard';
import { byAge, byBest, byNewest, passes, readFilters, WHERE } from '../domain/filters';
import { plural } from '../domain/format';
import { asksOf, states } from '../domain/skills';
import { useJobs, useReachState, useSettings, useSkills, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const PAGE = 40;

export function FindPage() {
  const jobs = useJobs();
  const skills = useSkills();
  const state = useReachState();
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const [comparing, setComparing] = useState(false);
  const [skipped, setSkipped] = useState<{ job: ReachJobHead; reason: string } | null>(null);
  const change = useWrite((api, v: { id: string; patch: ReachJobPatch }) =>
    api.patchJob(v.id, v.patch),
  );
  const company = useWrite((api, id: string) => api.patchCompany(id, { enabled: false }));

  const all = useMemo(() => states(skills.data), [skills.data]);
  const filters = useMemo(() => {
    const read = readFilters(params);
    // The settings say whether unknown pay is worth showing at all.
    return { ...read, hideUnknownPay: read.hideUnknownPay || settings.data?.unknownPay === false };
  }, [params, settings.data]);

  const { list, counts, names } = useMemo(() => {
    const every = jobs.data ?? [];
    const found = every.filter((j) => passes(j, filters, all));
    const counted = Object.fromEntries(
      WHERE.map((where) => [
        where,
        every.filter((j) => passes(j, { ...filters, where }, all)).length,
      ]),
    );
    const asked = new Set(every.flatMap((j) => (asksOf(j) ?? []).flatMap((a) => a.any)));
    return {
      list: found.sort(
        (filters.sort === 'best' ? byBest : byNewest)(settings.data?.minSalaryLakh ?? 20),
      ),
      counts: counted,
      names: [...asked].sort(),
    };
  }, [jobs.data, filters, all, settings.data]);

  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
    setShown(PAGE);
  };
  const more = useCallback(() => {
    setShown((n) => n + PAGE);
  }, []);
  const ready = state.data?.profileReady ?? false;
  const waiting = state.data?.ai.waiting ?? 0;
  const visible = list.slice(0, shown);
  const groups =
    filters.sort !== 'best'
      ? byAge(visible)
      : visible.length
        ? [{ name: 'Best match first', jobs: visible }]
        : [];

  return (
    <>
      <FilterBar filters={filters} counts={counts} skills={names} set={set} />
      <ErrorNote error={jobs.error ?? skills.error ?? change.error ?? company.error} />
      {skipped && (
        <div className={s.card} role="status">
          <div className={s.row}>
            <span className={s.grow}>
              Removed {skipped.job.title} at {skipped.job.companyName}
            </span>
            {skipped.reason === 'Not this company' && skipped.job.companyId && (
              <Button
                onClick={() => {
                  company.mutate(skipped.job.companyId ?? '');
                  setSkipped(null);
                }}
              >
                Stop checking {skipped.job.companyName}
              </Button>
            )}
            <Button
              onClick={() => {
                change.mutate({ id: skipped.job.id, patch: { stage: skipped.job.stage } });
                setSkipped(null);
              }}
            >
              Undo
            </Button>
          </div>
        </div>
      )}
      {jobs.isPending && <p className={s.quiet}>Loading jobs…</p>}
      {state.data && !ready && (
        <div className={s.nudge}>
          <Sparkles size={18} />
          <span className={s.grow}>
            Add your resume, and each job shows which of its skills you have.
          </span>
          <Link className={s.link} to="/reach/resume">
            Add your resume
          </Link>
        </div>
      )}
      {ready && waiting > 0 && (
        <div className={s.nudge}>
          <Sparkles size={18} />
          <span className={s.grow}>
            {plural(waiting, 'job')} not compared with your resume yet. One copy and paste with
            ChatGPT does up to 20.
          </span>
          <Button
            onClick={() => {
              setComparing(true);
            }}
          >
            Compare
          </Button>
        </div>
      )}
      {comparing && (
        <CompareDialog
          onClose={() => {
            setComparing(false);
          }}
        />
      )}
      {jobs.data && !list.length && (
        <p className={s.empty}>
          {!jobs.data.length
            ? 'No jobs yet. Press Check now; the first look at every company takes a few hours.'
            : filters.where === 'Saved'
              ? 'Nothing saved yet. Press the bookmark on a job to keep it here.'
              : 'Nothing matches. Try another tab, or fewer filters.'}
        </p>
      )}
      {groups.map((group) => (
        <section key={group.name} className={s.group}>
          <h2>{group.name}</h2>
          <ul className={s.list}>
            {group.jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                all={all}
                ready={ready}
                onSave={() => {
                  const stage = job.stage === 'shortlisted' ? 'new' : 'shortlisted';
                  change.mutate({ id: job.id, patch: { stage } });
                }}
                onSkip={(reason) => {
                  change.mutate({ id: job.id, patch: { stage: 'skipped', skipReason: reason } });
                  setSkipped({ job, reason });
                }}
              />
            ))}
          </ul>
        </section>
      ))}
      {shown < list.length && <LoadMore onMore={more} />}
    </>
  );
}
