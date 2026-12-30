import { Bookmark, Clock, GraduationCap, MapPin, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import type { ReachJobHead } from '../api/reach-api';
import { experienceText, payShort, placeText, verdictOf } from '../domain/filters';
import { ago } from '../domain/format';
import { gaps, label, type States } from '../domain/skills';
import s from '../reach.module.css';
import { Monogram } from './Monogram';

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
  onSave,
  onSkip,
}: {
  job: ReachJobHead;
  all: States;
  ready: boolean;
  onSave: () => void;
  onSkip: (reason: string) => void;
}) {
  const [skipping, setSkipping] = useState(false);
  const verdict = verdictOf(job);
  const saved = job.stage === 'shortlisted';
  const pay = payShort(job);
  return (
    <li className={s.job}>
      <Monogram name={job.companyName} />
      <div className={s.about}>
        <span className={s.company}>
          {job.companyName}
          {job.top && <span className={s.top}>Top company</span>}
          {job.yc && <span>YC {job.yc.batch}</span>}
        </span>
        <Link className={s.title} to={`/reach/jobs/${job.id}`}>
          {job.title}
        </Link>
        <ul className={s.facts}>
          <li>
            <MapPin size={14} /> {placeText(job)}
          </li>
          <li>
            <GraduationCap size={15} /> {experienceText(job)}
          </li>
          {pay && (
            <li>
              <Wallet size={14} /> {pay}
            </li>
          )}
          <li>
            <Clock size={14} /> {job.postedAt ? 'Posted' : 'First seen'}{' '}
            {ago(job.postedAt ?? job.firstSeenAt)}
          </li>
        </ul>
        <span className={s.quiet}>
          {job.verdict === 'out' ? job.reasons.join(' · ') : skillLine(job, all, ready)}
          {job.hasResume && ' · Resume ready'}
          {job.closedAt && ' · Posting closed'}
          {job.origin === 'adzuna' && (
            <>
              {' · '}
              <a href="https://www.adzuna.in" target="_blank" rel="noreferrer">
                Jobs by Adzuna
              </a>
            </>
          )}
        </span>
      </div>
      <div className={s.side}>
        <span className={s.verdict} data-tone={verdict.tone}>
          {verdict.text}
        </span>
        <div className={s.acts}>
          <Button
            icon
            variant="ghost"
            aria-label={saved ? `Saved: ${job.title}` : `Save ${job.title}`}
            title={saved ? 'Saved. Press to take it off' : 'Save'}
            aria-pressed={saved}
            onClick={onSave}
          >
            <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />
          </Button>
          <Button
            icon
            variant="ghost"
            aria-label={`Not for me: ${job.title}`}
            title="Not for me"
            aria-expanded={skipping}
            onClick={() => {
              setSkipping(!skipping);
            }}
          >
            <X size={18} />
          </Button>
        </div>
      </div>
      {skipping && (
        <div className={s.why}>
          <span className={s.quiet}>Why not?</span>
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
