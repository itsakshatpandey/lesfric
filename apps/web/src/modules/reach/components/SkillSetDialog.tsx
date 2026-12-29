import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextField } from '../../../shared/ui/Field';
import { SearchBox } from '../../../shared/ui/SearchBox';
import type { ReachSkills } from '../api/reach-api';
import { states, stateOf } from '../domain/skills';
import { useWrite } from '../hooks/queries';
import s from '../reach.module.css';

export function SkillSetDialog({ skills, onClose }: { skills: ReachSkills; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [own, setOwn] = useState('');
  const all = states(skills);
  const mark = useWrite((api, v: { name: string; level: 'know' | 'learning' | null }) =>
    api.markSkill(v),
  );
  const areas = [...new Set(skills.skills.map((k) => k.area))];
  return (
    <Dialog title="My skill set" onClose={onClose}>
      <div className={s.stack}>
        <p className={s.quiet}>
          Mark as known only what you could answer questions about in an interview: known skills can
          go on a tailored resume.
        </p>
        <SearchBox label="Search skills" value={q} onChange={setQ} />
        {areas.map((area) => {
          const list = skills.skills.filter(
            (k) => k.area === area && k.name.toLowerCase().includes(q.toLowerCase()),
          );
          if (!list.length) return null;
          return (
            <div key={area} className={s.stack}>
              <b>{area}</b>
              {list.map((k) => {
                const state = stateOf(all, k.name);
                return (
                  <div key={k.name} className={s.row}>
                    <span className={s.grow}>{k.name}</span>
                    {state === 'resume' ? (
                      <span className={s.quiet}>✓ from your resume</span>
                    ) : (
                      (['know', 'learning', null] as const).map((level) => {
                        const on =
                          level === 'know'
                            ? state === 'known'
                            : level === 'learning'
                              ? state === 'learning'
                              : state === 'missing';
                        return (
                          <button
                            key={String(level)}
                            type="button"
                            className={s.chip}
                            aria-pressed={on}
                            style={on ? { borderColor: 'var(--ink)', fontWeight: 700 } : undefined}
                            onClick={() => {
                              mark.mutate({ name: k.name, level });
                            }}
                          >
                            {level === 'know' ? 'Know' : level === 'learning' ? 'Learning' : 'No'}
                          </button>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
        <form
          className={s.row}
          onSubmit={(e) => {
            e.preventDefault();
            if (own.trim()) mark.mutate({ name: own.trim(), level: 'know' });
            setOwn('');
          }}
        >
          <div className={s.grow}>
            <TextField
              label="Add another"
              maxLength={60}
              value={own}
              onChange={(e) => {
                setOwn(e.target.value);
              }}
            />
          </div>
          <Button type="submit">Add</Button>
        </form>
        <ErrorNote error={mark.error} />
        <DialogActions>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
}
