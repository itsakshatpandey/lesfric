import { useMutation } from '@tanstack/react-query';
import { useId, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { label as askLabel, stateOf, type SkillState, type States } from '../domain/skills';
import { useWrite } from '../hooks/queries';
import { useReachDeps } from '../hooks/reach-context';
import s from '../reach.module.css';

export const STATE_NAMES: Record<SkillState, string> = {
  resume: 'on your resume',
  known: 'you know it',
  learning: 'learning',
  missing: 'missing',
};

/** A button that opens what can be done with one skill, or with each of several. */
export function SkillMenu({
  names,
  all,
  quote,
  className,
  state,
  children,
}: {
  names: string[];
  all: States;
  quote?: string | undefined;
  className: string | undefined;
  state?: SkillState;
  children: ReactNode;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { createGoal } = useReachDeps();
  const mark = useWrite((api, v: { name: string; level: 'know' | 'learning' | null }) =>
    api.markSkill(v),
  );
  const goal = useMutation({ mutationFn: (name: string) => createGoal(`Learn ${name}`) });
  const close = () => menu.current?.hidePopover();
  return (
    <>
      <button
        type="button"
        className={className}
        data-state={state}
        popoverTarget={id}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const el = menu.current;
          if (!el) return;
          el.style.left = `${String(Math.max(8, Math.min(box.left, window.innerWidth - 312)))}px`;
          const below = window.innerHeight - box.bottom > 320 || box.top < 320;
          el.style.top = below ? `${String(box.bottom + 4)}px` : 'auto';
          el.style.bottom = below ? 'auto' : `${String(window.innerHeight - box.top + 4)}px`;
        }}
      >
        {children}
      </button>
      <div ref={menu} id={id} popover="auto" className={s.menu}>
        {quote && <p>“{quote}”</p>}
        {names.map((name) => {
          const current = stateOf(all, name);
          const act = (level: 'know' | 'learning' | null) => {
            mark.mutate({ name, level });
            close();
          };
          return (
            <div key={name}>
              <p>
                <b>{name}</b> · {STATE_NAMES[current]}
              </p>
              {current !== 'resume' && current !== 'known' && (
                <button
                  type="button"
                  onClick={() => {
                    act('know');
                  }}
                >
                  I know this
                </button>
              )}
              {current !== 'resume' && current !== 'learning' && (
                <button
                  type="button"
                  onClick={() => {
                    act('learning');
                  }}
                >
                  I’m learning this
                </button>
              )}
              {(current === 'known' || current === 'learning') && (
                <button
                  type="button"
                  onClick={() => {
                    act(null);
                  }}
                >
                  Remove mark
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  goal.mutate(name);
                }}
              >
                {goal.isSuccess && goal.variables === name ? 'Goal added' : 'Add as a goal'}
              </button>
              <button
                type="button"
                onClick={() => {
                  close();
                  void navigate(`/reach?skill=${encodeURIComponent(name)}`);
                }}
              >
                Other jobs asking for it
              </button>
            </div>
          );
        })}
        {(mark.error ?? goal.error) && <p role="alert">{(mark.error ?? goal.error)?.message}</p>}
      </div>
    </>
  );
}

export function SkillChip({
  ask,
  all,
  state,
}: {
  ask: { any: string[]; quote?: string | undefined };
  all: States;
  state: SkillState;
}) {
  return (
    <SkillMenu names={ask.any} all={all} quote={ask.quote} className={s.chip} state={state}>
      <span className={s.dot} data-state={state} />
      {askLabel(ask)}
    </SkillMenu>
  );
}
