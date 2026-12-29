import type { WeekChoice, WeekPerson, WeekReview, WeekTarget } from '@lesfric/contracts';
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { hoursText } from '../../domain/format';
import {
  bolt,
  chargedLinks,
  layoutForest,
  layoutOrbit,
  NODE_H,
  NODE_W,
  type Placed,
  type Star,
} from './layout';
import { inTheWay, initials, overdue, picksOf } from './model';
import { Stage, type Inset } from './Stage';
import s from './plan.module.css';

interface Props {
  review: WeekReview;
  /** Only the trees of these goals are drawn. */
  goals: readonly WeekChoice[];
  people: readonly WeekPerson[];
  /** Looking back: nothing is locked, and people are only marked as seen or missed. */
  past?: boolean;
  selected: string | null;
  /** Something being picked right now. */
  pending?: string | null;
  /** Goals whose timer is running. */
  running?: ReadonlySet<string>;
  focus?: { id: string; at: number } | null;
  inset: Inset;
  whole?: boolean;
  onGoal: (goal: WeekChoice) => void;
  onPerson: (person: WeekPerson) => void;
  /** You, in the middle, were tapped. */
  onYou?: () => void;
  /** A picked goal was held down. */
  onHold?: (target: WeekTarget) => void;
}

const none: ReadonlySet<string> = new Set();
const n = String;
const short = (name: string, max: number) =>
  name.length > max ? `${name.slice(0, max - 1)}…` : name;
const span = (days: number) => (days < 14 ? `${n(days)}d` : `${n(Math.round(days / 7))}w`);
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = n((y1 + y2) / 2);
  return `M${n(x1)} ${n(y1)}C${n(x1)} ${mid} ${n(x2)} ${mid} ${n(x2)} ${n(y2)}`;
};
const later = (i: number) => ({ '--i': i }) as CSSProperties;

/** The right edge of the done part of a pick, as a wave taller than the node. */
function wave(x: number, y: number) {
  let d = `M${n(x - NODE_W - 20)} ${n(y - 26)}L${n(x)} ${n(y - 26)}`;
  for (let i = 0; i < 5; i++) d += 'q7 6.5 0 13t0 13';
  return `${d}L${n(x - NODE_W - 20)} ${n(y + 104)}Z`;
}

/** A name on one line, or on two if it is long. */
function twoLines(name: string): string[] {
  if (name.length <= 21) return [name];
  const words = name.split(' ');
  let first = words.shift() ?? '';
  while (words[0] && `${first} ${words[0]}`.length <= 21) first += ` ${words.shift() ?? ''}`;
  return [short(first, 21), ...(words.length > 0 ? [short(words.join(' '), 21)] : [])];
}

function GoalNode({
  node,
  pick,
  state,
  sub,
  dim,
  flags,
  order,
  onEnter,
  onLeave,
  onTap,
  onHold,
}: {
  node: Placed;
  pick: WeekTarget | undefined;
  state: string;
  sub: string;
  dim: boolean;
  flags: { selected: boolean; shaking: boolean; ghost: boolean; running: boolean };
  order: number;
  onEnter: () => void;
  onLeave: () => void;
  onTap: () => void;
  onHold?: ((target: WeekTarget) => void) | undefined;
}) {
  const hold = useRef<{ timer: number; held: boolean; x: number; y: number } | null>(null);
  const { goal } = node;
  const share = pick ? Math.min(1, pick.focusedMinutes / Math.max(1, pick.minutes)) : 0;
  const x = -NODE_W / 2;
  const y = -NODE_H / 2;
  const shape = { x, y, width: NODE_W, height: NODE_H, rx: 17 };
  const clip = `clip-${goal.id}`;
  const lines = twoLines(goal.name);
  const drop = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  return (
    <g transform={`translate(${n(node.x)} ${n(node.y)})`}>
      <g
        data-node
        data-state={state}
        data-root={node.path.length === 1 || undefined}
        data-dim={dim || undefined}
        data-selected={flags.selected || undefined}
        data-shaking={flags.shaking || undefined}
        data-ghost={flags.ghost || undefined}
        data-running={flags.running || undefined}
        className={s.node}
        style={later(order)}
        role="button"
        tabIndex={0}
        aria-pressed={pick !== undefined}
        aria-label={`${goal.name}${sub ? `, ${sub}` : ''}`}
        onPointerEnter={onEnter}
        onFocus={onEnter}
        onBlur={onLeave}
        onPointerDown={(e) => {
          hold.current = {
            held: false,
            x: e.clientX,
            y: e.clientY,
            timer: window.setTimeout(() => {
              if (!pick || !onHold || !hold.current) return;
              hold.current.held = true;
              onHold(pick);
            }, 550),
          };
        }}
        onPointerUp={(e) => {
          const press = hold.current;
          drop();
          if (!press || press.held) return;
          if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) onTap();
        }}
        onPointerLeave={() => {
          drop();
          onLeave();
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onTap();
        }}
      >
        <title>{goal.name}</title>
        {state === 'picked' && (
          <>
            <rect
              className={s.halo}
              x={x - 7}
              y={y - 7}
              width={NODE_W + 14}
              height={NODE_H + 14}
              rx={24}
            />
            <rect className={s.burst} {...shape} />
          </>
        )}
        <rect className={s.body} {...shape} />
        {pick && share > 0 && (
          <>
            <clipPath id={clip}>
              <rect {...shape} />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              <g
                className={s.fill}
                style={{ transform: `translateX(${n(NODE_W * share - NODE_W)}px)` }}
              >
                {share >= 1 ? (
                  <rect {...shape} rx={0} />
                ) : (
                  <path className={s.wave} d={wave(NODE_W / 2, y)} />
                )}
              </g>
            </g>
          </>
        )}
        <rect className={s.edge} {...shape} />
        {pick && pick.focusedMinutes > pick.minutes && (
          <rect
            className={s.over}
            x={x - 5}
            y={y - 5}
            width={NODE_W + 10}
            height={NODE_H + 10}
            rx={22}
          />
        )}
        {lines.map((line, i) => (
          <text key={line} y={(sub ? -2 : 4.5) + (lines.length > 1 ? i * 15 - (sub ? 9 : 7.5) : 0)}>
            {i === 0 && pick?.main ? '♛ ' : ''}
            {line}
          </text>
        ))}
        {sub && (
          <text className={s.sub} y={lines.length > 1 ? 20 : 15}>
            {sub}
          </text>
        )}
      </g>
    </g>
  );
}

function PersonNode({
  star,
  state,
  note,
  flags,
  order,
  onEnter,
  onLeave,
  onTap,
}: {
  star: Star;
  state: string;
  note: string;
  flags: { dim: boolean; selected: boolean; faded: boolean; ghost: boolean };
  order: number;
  onEnter: () => void;
  onLeave: () => void;
  onTap: () => void;
}) {
  const { person } = star;
  return (
    <g transform={`translate(${n(star.x)} ${n(star.y)})`}>
      <g
        data-node
        data-state={state}
        data-dim={flags.dim || undefined}
        data-selected={flags.selected || undefined}
        data-faded={flags.faded || undefined}
        data-ghost={flags.ghost || undefined}
        className={`${s.node ?? ''} ${s.person ?? ''}`}
        style={later(order)}
        role="button"
        tabIndex={0}
        aria-pressed={state === 'picked' || state === 'seen'}
        aria-label={`${person.name}${person.seen ? ', seen' : ''}${note ? `, ${note}` : ''}`}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
        onFocus={onEnter}
        onBlur={onLeave}
        onClick={onTap}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onTap();
        }}
      >
        <title>{person.name}</title>
        {(state === 'picked' || state === 'seen') && (
          <>
            <circle className={s.halo} r={30} />
            <circle className={s.burst} r={23} />
          </>
        )}
        <circle className={s.body} r={23} />
        <circle className={s.edge} r={23} />
        <text y={4.5}>{initials(person.name)}</text>
        <text className={s.sub} y={39}>
          {short(person.name, 14)}
        </text>
        {note && (
          <text className={s.sub} y={52}>
            {note}
          </text>
        )}
      </g>
    </g>
  );
}

/** You, with a ring that fills as time with people is spent. */
function You({
  target,
  selected,
  dim,
  onTap,
}: {
  target: WeekTarget | undefined;
  selected: boolean;
  dim: boolean;
  onTap?: (() => void) | undefined;
}) {
  const share = target ? Math.min(1, target.focusedMinutes / Math.max(1, target.minutes)) : 0;
  const about = target ? `${hoursText(target.focusedMinutes)} of ${hoursText(target.minutes)}` : '';
  return (
    <g
      data-node
      data-dim={dim || undefined}
      data-selected={selected || undefined}
      className={`${s.node ?? ''} ${s.you ?? ''}`}
      {...(onTap && {
        role: 'button',
        tabIndex: 0,
        onClick: onTap,
        onKeyDown: (e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          onTap();
        },
      })}
      aria-label={about ? `You, ${about} with people` : 'You: set time with people'}
    >
      <circle className={s.ripple} r={33} />
      <circle className={s.sun} r={33} />
      {target && (
        <>
          <circle className={s.quota} r={41} />
          <circle
            className={s.spent}
            r={41}
            transform="rotate(-90)"
            pathLength={1}
            strokeDasharray={`${n(share)} 1`}
            strokeOpacity={share > 0 ? 1 : 0}
          />
        </>
      )}
      <text y={target ? 0 : 5}>You</text>
      {target && (
        <text className={s.sub} y={13}>
          {hoursText(target.focusedMinutes)}
        </text>
      )}
    </g>
  );
}

/**
 * The week in one picture: you among your people, and the goal trees side by side below. A pick
 * is violet and fills with cyan as it gets done; what nobody planned is outlined in amber.
 * Pointing at anything lights up what it belongs with.
 */
export function WeekGraph({
  review,
  goals,
  people,
  past = false,
  selected,
  pending = null,
  running = none,
  focus,
  inset,
  whole = false,
  onGoal,
  onPerson,
  onYou,
  onHold,
}: Props) {
  const { nodes, trees, width, height } = useMemo(() => layoutForest(goals), [goals]);
  const byId = useMemo(() => new Map(nodes.map((x) => [x.goal.id, x])), [nodes]);
  const { stars: sky, rings } = useMemo(
    () => layoutOrbit(people, new Set(nodes.map((x) => x.goal.id))),
    [people, nodes],
  );
  // You and the people around you hang over whichever tree is being looked at.
  const [stop, setStop] = useState<string | null>(null);
  const over = trees.find((t) => t.root.id === stop);
  const reach = rings.at(-1) ?? { rx: 0, ry: 0 };
  const you = { x: over ? over.x + over.width / 2 : width / 2, y: -reach.ry - 94 };
  /** Time on each goal that is really on the ones below it. */
  const below = new Map<string, number>();
  for (const { goal } of nodes) {
    if (!goal.parentId) continue;
    below.set(goal.parentId, (below.get(goal.parentId) ?? 0) + goal.focusedMinutes);
  }
  const picks = picksOf(review);
  const picked = new Map(picks.map((t) => [t.id, t]));
  const ghosts = new Set(past ? [] : review.previous.map((p) => p.id));
  const charged = chargedLinks(nodes, new Set(picked.keys()));
  const flowing = new Set(nodes.filter((x) => running.has(x.goal.id)).flatMap((x) => x.path));
  const [shaking, setShaking] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);

  // What belongs with the thing pointed at.
  const lit = useMemo(() => {
    if (!pointed) return null;
    const out = new Set([pointed]);
    const goalIds = byId.has(pointed)
      ? [pointed]
      : (sky.find((x) => x.person.id === pointed)?.person.goalIds ?? []);
    for (const x of nodes) {
      if (goalIds.some((id) => x.path.includes(id))) for (const id of x.path) out.add(id);
    }
    if (byId.has(pointed)) {
      for (const { person } of sky) {
        if (person.goalIds.some((id) => out.has(id) && byId.get(id)?.path.includes(pointed))) {
          out.add(person.id);
        }
      }
    }
    return out;
  }, [pointed, byId, sky, nodes]);
  const dim = (id: string) => lit !== null && !lit.has(id);

  const spot = focus ? byId.get(focus.id) : undefined;
  // Everyone is already around the tree in view, so a person needs no trip.
  const home = focus && !spot ? focus.at : undefined;
  const point = useMemo(
    () => (spot && focus ? { x: spot.x, y: spot.y, at: focus.at } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focus?.at, spot?.x, spot?.y],
  );

  const top = sky.length > 0 ? you.y - reach.ry - 34 : -34;
  const half = sky.length > 0 ? reach.rx + 62 : 0;
  const left = Math.min(-14, width / 2 - half);
  const bounds = {
    x: left,
    y: top,
    width: Math.max(width + 14, width / 2 + half) - left,
    height: height + 26 - top,
  };
  const stops = trees.map((t) => {
    const wide = Math.max(t.width + 48, half * 2);
    return {
      id: t.root.id,
      name: t.root.name,
      box: { x: t.x + t.width / 2 - wide / 2, y: top, width: wide, height: height + 26 - top },
    };
  });
  const main = picks.find((t) => byId.has(t.id));

  const enter = (id: string) => () => {
    setPointed(id);
  };
  const leave = () => {
    setPointed(null);
  };
  function tap(goal: WeekChoice) {
    if (!past && goal.blockedBy && !picked.has(goal.id)) {
      setShaking(goal.id);
      window.setTimeout(() => {
        setShaking(null);
      }, 450);
    }
    onGoal(goal);
  }

  return (
    <Stage
      bounds={bounds}
      stops={stops}
      start={main ? byId.get(main.id)?.path[0] : undefined}
      focus={point}
      inset={inset}
      whole={whole}
      home={home}
      onStop={setStop}
      label="Goals and people"
    >
      {trees.map((t) => {
        const own = t.root.categoryId ? picked.get(t.root.categoryId) : undefined;
        if (!own) return null;
        const done = Math.min(1, own.focusedMinutes / Math.max(1, own.minutes));
        const box = { x: t.x - 16, y: -16, width: t.width + 32, height: t.height + 32, rx: 30 };
        return (
          <g key={t.root.id} className={s.ring}>
            <rect {...box} />
            <rect
              className={s.ringDone}
              {...box}
              pathLength={1}
              strokeDasharray={`${n(done)} 1`}
              strokeOpacity={done > 0 ? 1 : 0}
            />
            <text x={t.x + 12} y={-26}>
              {own.name} · {hoursText(own.focusedMinutes)} of {hoursText(own.minutes)}
            </text>
          </g>
        );
      })}

      {sky.flatMap(({ person, x, y }) =>
        person.goalIds.flatMap((id) => {
          const goal = byId.get(id);
          if (!goal || !person.seen) return [];
          // A line to a tree out of view only shows when pointed at.
          const near = stop === null || goal.path[0] === stop;
          if (!near && !(lit?.has(person.id) && lit.has(id))) return [];
          return (
            <path
              // Drawn afresh once you have moved to another tree.
              key={`${person.id}-${id}-${n(you.x)}`}
              className={s.tie}
              d={curve(you.x + x, you.y + y + 24, goal.x, goal.y - NODE_H / 2)}
              data-lit={(lit?.has(person.id) && lit.has(id)) || undefined}
              data-dim={dim(person.id) || dim(id) || undefined}
            />
          );
        }),
      )}

      {nodes.map((x, i) => {
        const parent = x.path.length > 1 ? byId.get(x.path.at(-2) as string) : undefined;
        if (!parent) return null;
        const ends = [parent.x, parent.y + NODE_H / 2, x.x, x.y - NODE_H / 2] as const;
        const d = curve(...ends);
        return (
          <g key={x.goal.id} className={s.wire} data-dim={dim(x.goal.id) || undefined}>
            <path
              d={d}
              className={s.link}
              pathLength={1}
              style={later(x.path.length)}
              data-lit={lit?.has(x.goal.id) || undefined}
            />
            {charged.has(x.goal.id) && (
              <>
                <path d={d} className={s.glow} />
                <path d={d} className={s.live} />
                <path d={d} className={s.spark} pathLength={100} />
                <path d={bolt(...ends, i + 1)} className={s.bolt} style={later(i % 5)} />
                <path d={bolt(...ends, i + 9)} className={s.bolt} style={later((i % 5) + 0.12)} />
              </>
            )}
            {flowing.has(x.goal.id) && <path d={d} className={s.flow} pathLength={100} />}
          </g>
        );
      })}

      {nodes.map((x) => {
        const { goal } = x;
        const pick = picked.get(goal.id);
        const covered = goal.categoryId ? picked.has(goal.categoryId) : false;
        // Only on the goal it was spent on, not again on every goal above. Under two minutes is
        // what rounding leaves.
        const own = goal.focusedMinutes - (below.get(goal.id) ?? 0);
        const off = !pick && !covered && !goal.blockedBy && own >= 2;
        const locked = !past && goal.blockedBy !== null;
        const state =
          pick || pending === goal.id ? 'picked' : off ? 'off' : locked ? 'locked' : 'idle';
        const block = locked && !pick ? inTheWay(review, goal.id) : null;
        const sub = pick
          ? `${hoursText(pick.focusedMinutes)} of ${hoursText(pick.minutes)}`
          : block
            ? block.above[0]
              ? `in ${short(block.above[0].name, 20)}`
              : `${n(block.below.length)} picked below`
            : goal.focusedMinutes > 0
              ? `${hoursText(goal.focusedMinutes)}${off ? ' unplanned' : ''}`
              : '';
        return (
          <GoalNode
            key={goal.id}
            node={x}
            pick={pick}
            state={state}
            sub={sub}
            dim={dim(goal.id)}
            order={x.path.length}
            flags={{
              selected: selected === goal.id,
              shaking: shaking === goal.id,
              ghost: !pick && ghosts.has(goal.id),
              running: running.has(goal.id),
            }}
            onEnter={enter(goal.id)}
            onLeave={leave}
            onTap={() => {
              tap(goal);
            }}
            onHold={onHold}
          />
        );
      })}

      {sky.length > 0 && (
        <g className={s.orbit} style={{ transform: `translate(${n(you.x)}px, ${n(you.y)}px)` }}>
          {rings.map((ring) => (
            <ellipse key={ring.rx} className={s.path} rx={ring.rx} ry={ring.ry} />
          ))}
          {sky.map(({ person, x, y }) => {
            const pick = picked.has(person.id) || pending === person.id;
            if (!pick && !person.seen) return null;
            return (
              <g
                key={person.id}
                className={s.bond}
                data-state={person.seen ? (pick ? 'seen' : 'off') : 'picked'}
                data-dim={dim(person.id) || undefined}
              >
                <line x2={x} y2={y} />
                {pick && <line className={s.beat} x2={x} y2={y} pathLength={100} />}
              </g>
            );
          })}
          <You
            target={picked.get('people')}
            selected={selected === 'people'}
            dim={lit !== null && !sky.some((x) => lit.has(x.person.id))}
            onTap={onYou}
          />
          {sky.map((star, i) => {
            const { person } = star;
            const pick = picked.has(person.id) || pending === person.id;
            const late = !past && !person.seen && overdue(person);
            return (
              <PersonNode
                key={person.id}
                star={star}
                state={person.seen ? (pick ? 'seen' : 'off') : pick ? 'picked' : 'idle'}
                note={
                  late
                    ? `${span(person.daysSince ?? 0)}, usually ${span(person.usualGapDays ?? 0)}`
                    : ''
                }
                flags={{
                  dim: dim(person.id),
                  selected: selected === person.id,
                  faded: late && !pick,
                  ghost: !pick && ghosts.has(person.id),
                }}
                order={i % 9}
                onEnter={enter(person.id)}
                onLeave={leave}
                onTap={() => {
                  onPerson(person);
                }}
              />
            );
          })}
        </g>
      )}
    </Stage>
  );
}
