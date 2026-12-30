import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import { Pills } from '../../../shared/ui/Pills';
import { SkillArea } from '../components/SkillArea';
import { SkillMenu } from '../components/SkillChip';
import { SkillSetDialog } from '../components/SkillSetDialog';
import { inWhere, ROLES, roleType, WHERE } from '../domain/filters';
import { plural } from '../domain/format';
import { demand, isGap, learnNext, stateOf, states } from '../domain/skills';
import { useJobs, useSkills } from '../hooks/queries';
import s from '../reach.module.css';

export function SkillsPage() {
  const jobs = useJobs();
  const skills = useSkills();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const where = WHERE.find((w) => w === params.get('where')) ?? 'For you';
  const role = params.get('role') ?? '';
  const all = useMemo(() => states(skills.data), [skills.data]);
  const found = useMemo(
    () =>
      demand(
        (jobs.data ?? []).filter((j) => inWhere(j, where) && (!role || roleType(j.title) === role)),
        all,
      ),
    [jobs.data, all, where, role],
  );
  if (!skills.data || !jobs.data) {
    const error = skills.error ?? jobs.error;
    return error ? <ErrorNote error={error} /> : <p className={s.quiet}>Loading…</p>;
  }
  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };
  const list = skills.data.skills;
  const byName = new Map(list.map((k) => [k.name, k]));
  // Skills of the user's own, and those only a comparison found.
  const others = [...found.skills.keys()]
    .filter((n) => !byName.has(n))
    .map((name) => ({ name, area: 'Other', after: null }));
  const every = [...list, ...others];
  const wanted = (name: string) => found.skills.has(name) || stateOf(all, name) !== 'missing';
  const visible = more ? every : every.filter((k) => wanted(k.name));
  const most = Math.max(0, ...[...found.skills.values()].map((d) => d.asked));
  const next = learnNext(found.skills);
  return (
    <>
      <div className={s.tabs}>
        <Pills
          label="Where"
          options={WHERE}
          value={where}
          onChange={(v) => {
            set('where', v === 'For you' ? '' : v);
          }}
        />
      </div>
      <div className={s.row}>
        <Select
          label="Role"
          value={role}
          options={[
            { value: '', label: 'Any role' },
            ...ROLES.map((r) => ({ value: r, label: r })),
          ]}
          onChange={(v) => {
            set('role', v);
          }}
        />
        <span className={s.grow} />
        <Button
          onClick={() => {
            setEditing(true);
          }}
        >
          My skill set
        </Button>
      </div>
      <p className={s.quiet}>
        From {plural(found.total, 'suitable job')} of the last 90 days.
        {found.total < 20 && ' That is few, so this is a rough hint.'}
      </p>
      {next.length > 0 && (
        <section className={s.card}>
          <h3>Learn next</h3>
          {next.map((d) => {
            const after = byName.get(d.name)?.after;
            return (
              <SkillMenu key={d.name} names={[d.name]} all={all} className={s.node}>
                <span className={s.dot} data-state={stateOf(all, d.name)} />
                <span>
                  <b>{d.name}</b>: missing in {d.missing} of {found.total} jobs
                  {d.plus > 0 && `, nice to have in ${String(d.plus)} more`}
                  {after && isGap(stateOf(all, after)) && ` · builds on ${after}`}
                  {d.onlyGap >= 2 && ` · the only gap in ${String(d.onlyGap)} jobs`}
                </span>
              </SkillMenu>
            );
          })}
        </section>
      )}
      <div className={s.row}>
        <span className={s.quiet}>Circle size is demand.</span>
        {(
          [
            ['resume', 'on your resume'],
            ['known', 'you know it'],
            ['learning', 'learning'],
            ['missing', 'missing'],
          ] as const
        ).map(([state, name]) => (
          <span key={state} className={s.row}>
            <span className={s.dot} data-state={state} /> <span className={s.quiet}>{name}</span>
          </span>
        ))}
      </div>
      <div className={s.areas}>
        {[...new Set(visible.map((k) => k.area))].map((area) => (
          <SkillArea
            key={area}
            area={area}
            skills={visible.filter((k) => k.area === area)}
            demand={found.skills}
            total={found.total}
            most={most}
            all={all}
          />
        ))}
      </div>
      {every.length > visible.length && (
        <Button
          variant="ghost"
          onClick={() => {
            setMore(true);
          }}
        >
          Show {every.length - every.filter((k) => wanted(k.name)).length} more
        </Button>
      )}
      {editing && (
        <SkillSetDialog
          skills={skills.data}
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
