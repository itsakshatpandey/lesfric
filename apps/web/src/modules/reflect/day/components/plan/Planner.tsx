import type { TargetKind, WeekChoice, WeekReview } from '@lesfric/contracts';
import { useQuery } from '@tanstack/react-query';
import { Search, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { matches } from '../../../../../shared/lib/search';
import { hoursText } from '../../domain/format';
import { useInsightsDeps } from '../../hooks/insights-context';
import { inTheWay, initials, picksOf, reducedMotion, requestOf, usePickActions } from './model';
import { PickPanel } from './PickPanel';
import { useTween } from './useTween';
import { WeekGraph } from './WeekGraph';
import { WrittenPlans } from './WrittenPlans';
import s from './plan.module.css';

/** How many regulars are shown. Anyone else is found by searching. */
const SKY = window.innerWidth < 720 ? 14 : 22;

/** The goals of any timer running now. */
function useRunning(today: string): ReadonlySet<string> {
  const { api } = useInsightsDeps();
  const entries = useQuery({
    queryKey: ['insights', 'running', today],
    queryFn: () => api.entries(today, today),
  });
  return new Set(
    (entries.data ?? [])
      .filter((e) => e.end === null)
      .flatMap((e) => e.tasks.flatMap((t) => (t.goalId ? [t.goalId] : []))),
  );
}

/** The people worth a place in the sky, always in the same order: those seen most come first. */
function usePeople(review: WeekReview, focused: string | undefined) {
  return useMemo(() => {
    const wanted = new Set([
      ...picksOf(review).map((t) => t.id),
      ...review.previous.map((p) => p.id),
      ...(focused ? [focused] : []),
    ]);
    const known = review.people
      .filter((p) => p.timesSeen > 0 || p.seen || wanted.has(p.id))
      .sort((a, b) => b.timesSeen - a.timesSeen || a.name.localeCompare(b.name));
    const regulars = new Set(known.slice(0, SKY).map((p) => p.id));
    return known.filter((p) => regulars.has(p.id) || wanted.has(p.id));
  }, [review, focused]);
}

/** The canvas the week is picked on, with search, category filters and the dock of picks. */
export function Planner({
  review,
  today,
  children,
}: {
  review: WeekReview;
  today: string;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<{ id: string; at: number } | null>(null);
  const [swap, setSwap] = useState<WeekChoice | null>(null);
  const [locking, setLocking] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const running = useRunning(today);
  const navigate = useNavigate();
  const { save, remove } = usePickActions(review.week);
  const picks = picksOf(review);
  const open = picks.find((t) => t.id === selected);
  const people = usePeople(review, focus?.id);
  const planned = useTween(review.total.targetMinutes);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
      if (e.key !== '/' || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  function add(kind: TargetKind, id: string, minutes: number | null) {
    const before = review.previous.find((p) => p.id === id);
    save.mutate({ id, target: { kind, minutes, lines: before?.lines ?? [], main: false } });
    setSelected(id);
  }
  /** Picks it, opens it if it is picked already, and drops it if it is open. */
  function toggle(kind: TargetKind, id: string, minutes: number | null) {
    setSwap(null);
    if (!picks.some((t) => t.id === id)) add(kind, id, minutes);
    else if (selected === id) remove.mutate(id);
    else setSelected(id);
  }
  function tapGoal(goal: WeekChoice) {
    if (goal.blockedBy && !picks.some((t) => t.id === goal.id)) setSwap(goal);
    else toggle('goal', goal.id, goal.suggestedMinutes);
  }

  function tapYou() {
    const usual = review.peopleTime.usualMinutes ?? 0;
    if (together) setSelected('people');
    else add('people', 'people', Math.max(60, Math.round(usual / 30) * 30));
  }

  async function doSwap(goal: WeekChoice) {
    const { above, below } = inTheWay(review, goal.id);
    for (const t of [...above, ...below]) await remove.mutateAsync(t.id);
    add('goal', goal.id, goal.suggestedMinutes);
    setSwap(null);
  }

  const wanted = query.trim();
  const found = !wanted
    ? []
    : [
        ...review.goals.filter((g) => matches(query, g.name)).slice(0, 6),
        ...review.people.filter((p) => matches(query, p.name)).slice(0, 5),
      ];
  function choose(id: string) {
    setQuery('');
    search.current?.blur();
    setFocus({ id, at: Date.now() });
    if (picks.some((t) => t.id === id)) {
      setSelected(id);
      return;
    }
    const goal = review.goals.find((g) => g.id === id);
    if (goal) {
      setChosen([]);
      tapGoal(goal);
    } else add('person', id, null);
  }

  const blocking = swap && inTheWay(review, swap.id);
  const { total, usualMinutes, usualShare, previous } = review;
  const goals = useMemo(
    () =>
      chosen.length > 0
        ? review.goals.filter((g) => g.categoryId !== null && chosen.includes(g.categoryId))
        : review.goals,
    [review.goals, chosen],
  );
  const categories = useMemo(
    () => [...review.categories].sort((a, b) => (b.usualMinutes ?? 0) - (a.usualMinutes ?? 0)),
    [review.categories],
  );
  const planning = new Set([...review.written.map((w) => w.categoryId), ...picks.map((t) => t.id)]);
  const together = picks.find((t) => t.kind === 'people');
  const over = usualMinutes !== null && total.targetMinutes > usualMinutes;
  const inset = {
    top: 14,
    right: open && window.innerWidth >= 720 ? 336 : 24,
    bottom: 64,
    left: 24,
  };

  return (
    <section className={s.planner} data-locking={locking || undefined} aria-label="Plan the week">
      <div className={s.top}>
        <div className={s.title}>{children}</div>
        <div className={s.search} data-open={wanted ? true : undefined}>
          <Search size={15} aria-hidden="true" />
          <input
            ref={search}
            aria-label="Search goals and people"
            placeholder="Find a goal or person"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
              if (e.key === 'Enter' && found[0]) choose(found[0].id);
            }}
          />
          <kbd>/</kbd>
          {wanted && (
            <ul>
              {found.length === 0 && <li className={s.quiet}>Nothing found</li>}
              {found.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      choose(f.id);
                    }}
                  >
                    {f.name}
                    <small>{'byDay' in f ? 'goal' : 'person'}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={s.categories} role="group" aria-label="Categories">
          {categories.length > 0 && (
            <button
              type="button"
              aria-pressed={chosen.length === 0}
              onClick={() => {
                setChosen([]);
              }}
            >
              <b>Everything</b>
              <small>all goals</small>
              <i />
            </button>
          )}
          {categories.map((c) => {
            const target = picks.find((t) => t.id === c.id);
            const of = target?.minutes ?? c.usualMinutes ?? 0;
            const done = target?.focusedMinutes ?? c.focusedMinutes;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={chosen.includes(c.id)}
                data-planned={planning.has(c.id) || undefined}
                onClick={() => {
                  setChosen(
                    chosen.includes(c.id) ? chosen.filter((id) => id !== c.id) : [...chosen, c.id],
                  );
                }}
              >
                <b>{c.name}</b>
                <small>
                  {target
                    ? `${hoursText(done)} of ${hoursText(of)}`
                    : of > 0
                      ? `usually ${hoursText(of)}`
                      : done > 0
                        ? `${hoursText(done)} so far`
                        : 'no time yet'}
                </small>
                <i
                  style={
                    {
                      '--share': `${String(Math.min(100, (done / Math.max(1, of)) * 100))}%`,
                    } as CSSProperties
                  }
                />
              </button>
            );
          })}
          <button type="button" data-people onClick={tapYou}>
            <b>With people</b>
            <small>
              {together
                ? `${hoursText(together.focusedMinutes)} of ${hoursText(together.minutes)}`
                : 'set time'}
            </small>
            <i
              style={
                {
                  '--share': `${String(together ? Math.min(100, (together.focusedMinutes / Math.max(1, together.minutes)) * 100) : 0)}%`,
                } as CSSProperties
              }
            />
          </button>
        </div>
      </div>

      <WrittenPlans
        review={review}
        chosen={chosen}
        onHours={(c) => {
          if (picks.some((t) => t.id === c.id)) setSelected(c.id);
          else add('category', c.id, c.suggestedMinutes);
        }}
      />

      <div className={s.canvas}>
        <WeekGraph
          review={review}
          goals={goals}
          people={people}
          selected={selected}
          pending={save.isPending ? save.variables.id : null}
          running={running}
          focus={focus}
          inset={inset}
          whole={locking}
          onGoal={tapGoal}
          onPerson={(p) => {
            toggle('person', p.id, null);
          }}
          onYou={tapYou}
          onHold={(t) => {
            save.mutate({ id: t.id, target: requestOf(t, { main: !t.main }) });
          }}
        />
        {goals.length === 0 && <p className={s.nothing}>No goals here. Add some in Commit.</p>}
        {swap && (
          <p className={s.toast} role="status">
            <span>
              {swap.name} can’t be picked as well
              <small>
                {blocking?.above[0]
                  ? `It is part of ${blocking.above[0].name}, which is picked`
                  : `Already picked below it: ${blocking?.below.map((t) => t.name).join(', ') ?? ''}`}
              </small>
            </span>
            <button type="button" onClick={() => void doSwap(swap)}>
              Pick this instead
            </button>
            <button
              type="button"
              onClick={() => {
                setSwap(null);
              }}
            >
              Keep
            </button>
          </p>
        )}
        {open && (
          <PickPanel
            key={open.id}
            review={review}
            target={open}
            onClose={() => {
              setSelected(null);
            }}
          />
        )}
      </div>

      <div className={s.dock}>
        <ul className={s.picks}>
          {picks.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className={s.pick}
                data-selected={selected === t.id || undefined}
                onClick={() => {
                  setChosen([]);
                  setSelected(t.id);
                  setFocus({ id: t.id, at: Date.now() });
                }}
              >
                {t.kind === 'person' ? (
                  <em>{initials(t.name)}</em>
                ) : (
                  <svg viewBox="-11 -11 22 22" aria-hidden="true">
                    <circle r={8} />
                    <circle
                      r={8}
                      transform="rotate(-90)"
                      pathLength={1}
                      strokeDasharray={`${String(Math.min(1, t.focusedMinutes / Math.max(1, t.minutes)))} 1`}
                      strokeOpacity={t.focusedMinutes > 0 ? 1 : 0}
                    />
                  </svg>
                )}
                {t.main ? '♛ ' : ''}
                {t.name}
                {t.kind !== 'person' && <small>{hoursText(t.minutes)}</small>}
              </button>
            </li>
          ))}
          {previous.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className={s.again}
                title="From last week"
                onClick={() => {
                  add(p.kind, p.id, p.minutes);
                }}
              >
                + {p.name}
                {p.minutes !== null && <small>{hoursText(p.minutes)}</small>}
              </button>
            </li>
          ))}
          {picks.length === 0 && previous.length === 0 && (
            <li className={s.quiet}>Tap a goal or a person to pick them for this week.</li>
          )}
        </ul>
        <div className={s.meter}>
          <small>
            <b>{hoursText(planned)}</b> planned
            {usualMinutes !== null ? `, usual week ${hoursText(usualMinutes)}` : ''}
            {usualShare !== null ? `, you usually reach ${String(usualShare)}%` : ''}
          </small>
          <span data-over={over || undefined}>
            <i
              style={{
                transform: `scaleX(${String(Math.min(1, total.targetMinutes / Math.max(1, usualMinutes ?? total.targetMinutes)))})`,
              }}
            />
          </span>
        </div>
        <button
          type="button"
          className={s.lock}
          disabled={picks.length === 0 || locking}
          onClick={() => {
            setSelected(null);
            setChosen([]);
            setLocking(true);
            window.setTimeout(() => void navigate('/reflect'), reducedMotion() ? 300 : 2100);
          }}
        >
          <Zap size={16} />
          Lock in week
        </button>
      </div>
      {locking && (
        <div className={s.locked} role="status">
          <i />
          <i />
          <b>Week locked in</b>
        </div>
      )}
    </section>
  );
}
