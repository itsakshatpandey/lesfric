import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import type { ReachJobHead } from '../api/reach-api';
import { PLACE, payText, SOURCES } from '../domain/filters';
import { ago } from '../domain/format';
import { gaps, label, type States } from '../domain/skills';
import s from '../reach.module.css';

export const SKIP_REASONS = [
  'Too senior',
  'Wrong role',
  'Place',
  'Pay',
  'Not this company',
] as const;

export function skillLine(job: ReachJobHead, all: States, ready: boolean): string {
  if (!ready) return 'Add your resume to see gaps';
  const found = gaps(job, all);
  if (!found) return 'No skills named in the posting';
  const names = found.missing.map(label);
  if (names.length) {
    const more = names.length > 3 ? `, +${String(names.length - 3)}` : '';
    return `Missing ${String(names.length)}: ${names.slice(0, 3).join(', ')}${more}`;
  }
  return found.required ? 'Has everything it asks for' : 'No skills are required by name';
}

export function JobCard({
  job,
  all,
  ready,
  onShortlist,
  onSkip,
}: {
  job: ReachJobHead;
  all: States;
  ready: boolean;
  onShortlist: () => void;
  onSkip: (reason: string) => void;
}) {
  const [skipping, setSkipping] = useState(false);
  return (
    <li className={s.card}>
      <div className={s.row}>
        <div className={s.grow}>
          <Link className={s.title} to={`/reach/jobs/${job.id}`}>
            {job.title}
          </Link>
          <span className={s.quiet}>
            {job.companyName} · {job.location || 'Place not given'} ·{' '}
            {job.postedAt ? 'posted' : 'seen'} {ago(job.postedAt ?? job.firstSeenAt)}
          </span>
        </div>
        {job.fit && (
          <span className={s.tag} data-strong={job.fit.level === 'strong' || undefined}>
            {job.fit.level} fit
          </span>
        )}
      </div>
      <span>{job.reasons.join(' · ')}</span>
      <span className={s.quiet}>{skillLine(job, all, ready)}</span>
      {job.yc && (
        <span className={s.quiet}>
          YC {job.yc.batch} · {job.yc.oneLiner}
        </span>
      )}
      <div className={s.row}>
        <span className={s.quiet}>
          {payText(job)} · {PLACE[job.place]} ·{' '}
          {job.origin === 'adzuna' ? (
            <a href="https://www.adzuna.in" target="_blank" rel="noreferrer">
              Jobs by Adzuna
            </a>
          ) : (
            `via ${SOURCES[job.origin]}`
          )}
          {job.verdict === 'maybe' && ' · maybe'}
          {job.hasResume && ' · resume ready'}
          {job.closedAt && ' · posting closed'}
        </span>
        <span className={s.grow} />
        {job.stage === 'shortlisted' ? (
          <span className={s.tag} data-strong>
            Shortlisted
          </span>
        ) : (
          <Button onClick={onShortlist}>Shortlist</Button>
        )}
        <Button
          variant="ghost"
          aria-expanded={skipping}
          onClick={() => {
            setSkipping(!skipping);
          }}
        >
          Skip
        </Button>
      </div>
      {skipping && (
        <div className={s.chips}>
          {SKIP_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              className={s.chip}
              onClick={() => {
                onSkip(reason);
              }}
            >
              {reason}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
