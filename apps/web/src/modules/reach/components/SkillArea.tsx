import type { ReachSkills } from '../api/reach-api';
import type { Demand, States } from '../domain/skills';
import { stateOf } from '../domain/skills';
import s from '../reach.module.css';
import { SkillMenu, STATE_NAMES } from './SkillChip';

type Skill = ReachSkills['skills'][number];

/** One area of the tree: what builds on what, the most asked first. */
export function SkillArea({
  area,
  skills,
  demand,
  total,
  most,
  all,
}: {
  area: string;
  skills: Skill[];
  demand: Map<string, Demand>;
  total: number;
  most: number;
  all: States;
}) {
  const inArea = new Set(skills.map((k) => k.name));
  const asked = (name: string) => demand.get(name)?.asked ?? 0;
  const sorted = [...skills].sort((a, b) => asked(b.name) - asked(a.name));
  const have = skills.filter((k) => ['resume', 'known'].includes(stateOf(all, k.name))).length;
  const branch = (parent: string | null) => {
    const children = sorted.filter((k) =>
      parent === null ? !k.after || !inArea.has(k.after) : k.after === parent,
    );
    if (!children.length) return null;
    return (
      <ul className={parent === null ? s.tree : undefined}>
        {children.map((k) => {
          const state = stateOf(all, k.name);
          const count = asked(k.name);
          const share = total ? Math.round((count / total) * 100) : 0;
          // Area, not width, follows the demand.
          const size = 10 + 16 * Math.sqrt(most ? count / most : 0);
          return (
            <li key={k.name}>
              <SkillMenu names={[k.name]} all={all} className={s.node}>
                <span
                  className={s.dot}
                  data-state={state}
                  style={{ '--d': `${String(Math.round(size))}px` } as React.CSSProperties}
                  aria-hidden="true"
                />
                <span>
                  {k.name}
                  {k.after && !inArea.has(k.after) && (
                    <span className={s.quiet}> · builds on {k.after}</span>
                  )}
                  <span className={s.count}>
                    {' '}
                    · {count} of {total} jobs
                  </span>
                  <span className={s.srOnly}>, {STATE_NAMES[state]}</span>
                </span>
                <span className={s.share}>{share}%</span>
              </SkillMenu>
              {branch(k.name)}
            </li>
          );
        })}
      </ul>
    );
  };
  return (
    <section className={s.card}>
      <h3>
        {area} · {have} of {skills.length}
      </h3>
      {branch(null)}
    </section>
  );
}
