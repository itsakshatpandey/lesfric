import type { FeelingResponse, FeelingTypeResponse } from '@lesfric/contracts';
import { useMemo, useState, type CSSProperties } from 'react';
import { dayNames } from '../../domain/review';
import { initials } from './model';
import s from './feelings.module.css';

const COL = 154;
/** Room on the left for what the heights mean. */
const LEFT = 74;
const WIDTH = LEFT + COL * 7;
const TONE = 36;
const MIDDLE = 4 * TONE + 62;
const PEOPLE_Y = MIDDLE + 4 * TONE + 92;
const HEIGHT = PEOPLE_Y + 52;

interface Bubble {
  key: string;
  type: FeelingTypeResponse;
  /** 0 on Monday. */
  day: number;
  felt: FeelingResponse[];
  personIds: string[];
  x: number;
  y: number;
  r: number;
}

/** A bubble for each feeling on each day, as high as its tone, moved aside where two would touch. */
function layoutBubbles(
  feelings: readonly FeelingResponse[],
  types: ReadonlyMap<string, FeelingTypeResponse>,
  dayOf: (iso: string) => number,
): Bubble[] {
  const groups = new Map<string, Bubble>();
  for (const f of feelings) {
    const type = types.get(f.feelingTypeId);
    const day = dayOf(f.at);
    if (!type || day < 0 || day > 6) continue;
    const key = `${String(day)}-${type.id}`;
    const b = groups.get(key) ?? {
      key,
      type,
      day,
      felt: [],
      personIds: [],
      x: 0,
      y: MIDDLE - type.tone * TONE,
      r: 0,
    };
    b.felt.push(f);
    b.personIds = [...new Set([...b.personIds, ...f.personIds])];
    b.r = 13 + Math.min(4, b.felt.length - 1) * 4;
    groups.set(key, b);
  }
  const placed: Bubble[] = [];
  for (const b of [...groups.values()].sort((a, z) => z.r - a.r)) {
    const middle = LEFT + (b.day + 0.5) * COL;
    const free = [0, 44, -44].flatMap((dx) =>
      [0, 48, -48, 96, -96].map((dy) => ({ x: middle + dx, y: b.y + dy })),
    );
    const clear = (at: { x: number; y: number }) =>
      // Far enough aside, or far enough up or down for the words under each to be read.
      placed.every((p) => Math.abs(p.x - at.x) > 80 || Math.abs(p.y - at.y) > p.r + b.r + 34);
    placed.push({ ...b, ...(free.find(clear) ?? { x: middle, y: b.y }) });
  }
  return placed;
}

const n = String;
const across = (a: { x: number; y: number }, b: { x: number; y: number }, bow = 0) => {
  const mid = n((a.x + b.x) / 2);
  return `M${n(a.x)} ${n(a.y)}C${mid} ${n(a.y + bow)} ${mid} ${n(b.y + bow)} ${n(b.x)} ${n(b.y)}`;
};

/** Who a bubble's feelings were tagged with, short enough to sit under it. */
const withWhom = (ids: readonly string[], people: ReadonlyMap<string, string>) => {
  const names = ids.flatMap((id) => people.get(id) ?? []);
  if (names.length === 0) return '';
  const more = names.length > 2 ? ` +${String(names.length - 2)}` : '';
  return `with ${names.slice(0, 2).map(initials).join(', ')}${more}`;
};

/**
 * The week's feelings: the higher a circle, the better it felt. Lines are drawn only for what is
 * being followed: one feeling from day to day, or one person to what was tagged with them.
 */
export function FeelingGraph({
  feelings,
  types,
  people,
  dayOf,
}: {
  /** Already limited to the week. */
  feelings: readonly FeelingResponse[];
  types: readonly FeelingTypeResponse[];
  people: ReadonlyMap<string, string>;
  /** 0 on the week's Monday. */
  dayOf: (iso: string) => number;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const bubbles = useMemo(
    () => layoutBubbles(feelings, new Map(types.map((t) => [t.id, t])), dayOf),
    [feelings, types, dayOf],
  );
  if (bubbles.length === 0) return null;

  const counts = new Map<string, number>();
  for (const b of bubbles) for (const id of b.personIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const about = [...counts]
    .filter(([id]) => people.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id]) => ({
      id,
      name: people.get(id) as string,
      // Under the days they were felt about, before being spread out.
      want: Math.min(...bubbles.filter((b) => b.personIds.includes(id)).map((b) => b.x)),
    }))
    .sort((a, b) => a.want - b.want)
    .map((p, i, all) => ({ ...p, x: LEFT + ((i + 0.5) * COL * 7) / all.length, y: PEOPLE_Y }));

  // Feelings of the same tone would share one straight line, so each bows its own way.
  const kinds = [...new Set(bubbles.map((b) => b.type.id))];
  const threads = bubbles.flatMap((b) => {
    const next = bubbles
      .filter((x) => x.type.id === b.type.id && x.day > b.day)
      .sort((x, y) => x.day - y.day)[0];
    return next
      ? [
          {
            key: b.key,
            typeId: b.type.id,
            color: b.type.color,
            d: across(b, next, [-26, 20, -12, 32][kinds.indexOf(b.type.id) % 4]),
          },
        ]
      : [];
  });
  const mood = dayNames.flatMap((_, day) => {
    const tones = bubbles
      .filter((b) => b.day === day)
      .flatMap((b) => b.felt.map(() => b.type.tone));
    if (tones.length === 0) return [];
    const mean = tones.reduce((a, t) => a + t, 0) / tones.length;
    return [{ day, mean, x: LEFT + (day + 0.5) * COL, y: MIDDLE - mean * TONE }];
  });
  const ranked = [...mood].sort((a, b) => b.mean - a.mean);
  const best = ranked[0];
  const worst = ranked.at(-1);
  const line = mood
    .slice(1)
    .map((p, i) => across(mood[i] as { x: number; y: number }, p))
    .join('');

  const followed = over ?? pinned;
  const lit = (typeId: string, personIds: readonly string[]) =>
    followed === null || followed === typeId || personIds.includes(followed);
  const enter = (id: string) => () => {
    setOver(id);
  };
  const leave = () => {
    setOver(null);
  };
  const chosen = bubbles.find((b) => b.key === open);
  // What was tagged with the person being looked at, feeling by feeling.
  const theirs = followed === null ? [] : bubbles.filter((b) => b.personIds.includes(followed));
  const tagged = theirs
    .filter(() => followed !== null && people.has(followed))
    .sort((a, b) => a.day - b.day)
    .map((b) => `${b.type.name} (${dayNames[b.day] ?? ''})`);

  return (
    <section className={s.card} aria-label="Feelings">
      <header>
        <h3>Feelings</h3>
        <span>{feelings.length} logged. Tap a circle to read it, or a person to see theirs.</span>
      </header>
      <p className={s.how}>
        Each circle is a feeling on a day: the higher, the better you felt, and the bigger, the more
        often. The white line is each day’s average.
        {best && worst && best.day !== worst.day && (
          <b>
            Best day {dayNames[best.day]}, hardest {dayNames[worst.day]}.
          </b>
        )}
      </p>
      <div className={s.scroll}>
        <svg
          viewBox={`0 0 ${n(WIDTH)} ${n(about.length > 0 ? HEIGHT : PEOPLE_Y - 30)}`}
          role="group"
          aria-label="Feelings by day and tone"
        >
          {dayNames.map((name, i) => (
            <g key={name} className={s.column}>
              <line x1={LEFT + i * COL} x2={LEFT + i * COL} y1={36} y2={MIDDLE + 4 * TONE + 26} />
              <text x={LEFT + (i + 0.5) * COL} y={20}>
                {name}
              </text>
            </g>
          ))}
          <line className={s.level} x1={0} x2={WIDTH} y1={MIDDLE} y2={MIDDLE} />
          <text className={s.side} x={6} y={MIDDLE - 3 * TONE}>
            felt good
          </text>
          <text className={s.side} x={6} y={MIDDLE + 4}>
            neutral
          </text>
          <text className={s.side} x={6} y={MIDDLE + 3 * TONE}>
            felt bad
          </text>
          {line && <path className={s.moodGlow} d={line} />}
          {line && <path className={s.mood} d={line} pathLength={1} />}
          {mood.map((p) => (
            <circle key={p.day} className={s.dot} cx={p.x} cy={p.y} r={3.5} />
          ))}
          {bubbles.flatMap((b) =>
            about
              .filter((p) => b.personIds.includes(p.id))
              .filter((p) => followed === p.id || followed === b.type.id)
              .map((p) => (
                <path
                  key={`${b.key}-${p.id}`}
                  className={s.tie}
                  style={{ stroke: b.type.color }}
                  data-lit
                  d={`M${n(b.x)} ${n(b.y + b.r)}C${n(b.x)} ${n((b.y + p.y) / 2 + 30)} ${n(p.x)} ${n((b.y + p.y) / 2 + 30)} ${n(p.x)} ${n(p.y - 18)}`}
                />
              )),
          )}
          {threads
            .filter((t) => t.typeId === followed)
            .map((t) => (
              <path
                key={t.key}
                className={s.thread}
                style={{ stroke: t.color }}
                data-lit
                pathLength={1}
                d={t.d}
              />
            ))}
          {bubbles.map((b, i) => (
            <g key={b.key} transform={`translate(${n(b.x)} ${n(b.y)})`}>
              <g
                className={s.bubble}
                style={{ '--i': i % 12, '--tone': b.type.color } as CSSProperties}
                data-dim={!lit(b.type.id, b.personIds) || undefined}
                data-open={b.key === open || undefined}
                role="button"
                tabIndex={0}
                aria-pressed={b.key === open}
                aria-label={`${b.type.name}, ${dayNames[b.day] ?? ''}, ${n(b.felt.length)} times`}
                onPointerEnter={enter(b.type.id)}
                onPointerLeave={leave}
                onFocus={enter(b.type.id)}
                onBlur={leave}
                onClick={() => {
                  setOpen(b.key === open ? null : b.key);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  setOpen(b.key === open ? null : b.key);
                }}
              >
                <circle className={s.aura} r={b.r + 7} />
                <circle className={s.core} r={b.r} />
                {b.felt.length > 1 && <text y={4}>{b.felt.length}</text>}
                <text className={s.name} y={b.r + 14}>
                  {b.type.name}
                </text>
                <text className={s.who} y={b.r + 27}>
                  {withWhom(b.personIds, people)}
                </text>
              </g>
            </g>
          ))}
          {about.map((p) => (
            <g key={p.id} transform={`translate(${n(p.x)} ${n(p.y)})`}>
              <g
                className={s.person}
                data-dim={
                  (followed !== null &&
                    followed !== p.id &&
                    !bubbles.some((b) => b.type.id === followed && b.personIds.includes(p.id))) ||
                  undefined
                }
                data-pinned={pinned === p.id || undefined}
                role="button"
                tabIndex={0}
                aria-pressed={pinned === p.id}
                aria-label={p.name}
                onPointerEnter={enter(p.id)}
                onPointerLeave={leave}
                onClick={() => {
                  setPinned(pinned === p.id ? null : p.id);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  setPinned(pinned === p.id ? null : p.id);
                }}
              >
                <circle r={18} />
                <text y={4}>{initials(p.name)}</text>
                <text className={s.name} y={34}>
                  {p.name.length > 13 ? `${p.name.slice(0, 12)}…` : p.name}
                </text>
              </g>
            </g>
          ))}
        </svg>
      </div>
      {followed !== null && tagged.length > 0 && (
        <p className={s.how} role="status">
          <b>Tagged with {people.get(followed)}:</b> {tagged.join(', ')}
        </p>
      )}
      {chosen && (
        <div key={chosen.key} className={s.detail}>
          <b>
            <i style={{ background: chosen.type.color }} />
            {chosen.type.name}, {dayNames[chosen.day]}
          </b>
          <ul>
            {chosen.felt.map((f) => {
              const names = f.personIds.flatMap((id) => people.get(id) ?? []);
              return (
                <li key={f.id}>
                  {f.note ?? 'No note'}
                  {names.length > 0 && <small>about {names.join(', ')}</small>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
