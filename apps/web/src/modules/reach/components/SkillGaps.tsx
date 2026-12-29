import type { ReachJob } from '../api/reach-api';
import { askState, asksOf, type Ask, type States } from '../domain/skills';
import s from '../reach.module.css';
import { SkillChip } from './SkillChip';

export function SkillGaps({ job, all, ready }: { job: ReachJob; all: States; ready: boolean }) {
  const asks = asksOf(job);
  if (!asks?.length) {
    return (
      <section className={s.card}>
        <h3>Skills</h3>
        <span className={s.quiet}>
          {job.description ? 'No skills named in the posting' : 'No skills to compare yet'}
        </span>
      </section>
    );
  }
  const must = asks.filter((a) => a.need === 'must');
  const of = (state: string) => must.filter((a) => askState(all, a) === state);
  const groups: [string, Ask[], string?][] = [
    ['Missing', of('missing')],
    ['Learning', of('learning')],
    [
      'You know these, but they aren’t on your resume',
      of('known'),
      'Reach adds them to the Skills line when it makes a resume for this job',
    ],
    ['On your resume', of('resume')],
    ['Nice to have', asks.filter((a) => a.need === 'plus')],
    ['Also mentioned', asks.filter((a) => a.need === 'named')],
  ];
  return (
    <section className={s.card}>
      <h3>Skills</h3>
      {!ready && <span className={s.quiet}>Add your resume to see gaps</span>}
      {groups
        .filter(([, list]) => list.length)
        .map(([title, list, note]) => (
          <div key={title} className={s.stack}>
            <span className={s.quiet}>{title}</span>
            <div className={s.chips}>
              {list.map((ask) => (
                <SkillChip key={ask.any.join()} ask={ask} all={all} state={askState(all, ask)} />
              ))}
            </div>
            {note && <span className={`${s.quiet ?? ''} ${s.small ?? ''}`}>{note}</span>}
          </div>
        ))}
    </section>
  );
}
