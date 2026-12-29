import type { FeelingResponse, FeelingTypeResponse } from '@lesfric/contracts';
import { useMemo, useState, type CSSProperties } from 'react';
import { dayNames } from '../../domain/review';
import { initials } from './model';
import s from './feelings.module.css';

const COL = 154;
const WIDTH = COL * 7;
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
    const middle = (b.day + 0.5) * COL;
    const free = [0, 44, -44, 22, -22, 62, -62].flatMap((dx) =>
      [0, 24, -24].map((dy) => ({ x: middle + dx, y: b.y + dy })),
    );
    const clear = (at: { x: number; y: number }) =>
      placed.every((p) => Math.hypot(p.x - at.x, p.y - at.y) > p.r + b.r + 9);
    placed.push({ ...b, ...(free.find(clear) ?? { x: middle, y: b.y }) });
  }
  return placed;
}

const n = String;
const across = (a: { x: number; y: number }, b: { x: number; y: number }, bow = 0) => {
  const mid = n((a.x + b.x) / 2);
  return `M${n(a.x)} ${n(a.y)}C${mid} ${n(a.y + bow)} ${mid} ${n(b.y + bow)} ${n(b.x)} ${n(b.y)}`;
};

/**
 * The week's feelings: good ones float and heavy ones sink. A thread joins the same feeling from
 * day to day, and lines run down to the people it was about.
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
    .map((p, i, all) => ({ ...p, x: ((i + 0.5) * WIDTH) / all.length, y: PEOPLE_Y }));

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
    return [{ x: (day + 0.5) * COL, y: MIDDLE - mean * TONE }];
  });
  const line = mood
    .slice(1)
    .map((p, i) => across(mood[i] as { x: number; y: number }, p))
    .join('');

  const lit = (typeId: string, personIds: readonly string[]) =>
    over === null || over === typeId || personIds.includes(over);
  const enter = (id: string) => () => {
    setOver(id);
  };
  const leave = () => {
    setOver(null);
  };
  const chosen = bubbles.find((b) => b.key === open);
  const named = bubbles.length <= 26;

  return (
    <section className={s.card} aria-label="Feelings">
      <header>
        <h3>Feelings</h3>
        <span>
          {feelings.length} logged. Point at one to follow it, or tap it to read what you wrote.
        </span>
      </header>
      <div className={s.scroll}>
        <svg
          viewBox={`0 0 ${n(WIDTH)} ${n(about.length > 0 ? HEIGHT : PEOPLE_Y - 40)}`}
          role="group"
          aria-label="Feelings by day and tone"
        >
          {dayNames.map((name, i) => (
            <g key={name} className={s.column}>
              {i > 0 && <line x1={i * COL} x2={i * COL} y1={36} y2={MIDDLE + 4 * TONE + 26} />}
              <text x={(i + 0.5) * COL} y={20}>
                {name}
              </text>
            </g>
          ))}
          <line className={s.level} x1={0} x2={WIDTH} y1={MIDDLE} y2={MIDDLE} />
          <text className={s.side} x={6} y={52}>
            lighter
          </text>
          <text className={s.side} x={6} y={MIDDLE + 4 * TONE + 22}>
            heavier
          </text>
          {line && <path className={s.moodGlow} d={line} />}
          {line && <path className={s.mood} d={line} pathLength={1} />}
          {bubbles.flatMap((b) =>
            about
              .filter((p) => b.personIds.includes(p.id))
              .map((p) => (
                <path
                  key={`${b.key}-${p.id}`}
                  className={s.tie}
                  style={{ stroke: b.type.color }}
                  data-lit={(over !== null && (over === p.id || over === b.type.id)) || undefined}
                  data-dim={(over !== null && over !== p.id && over !== b.type.id) || undefined}
                  d={`M${n(b.x)} ${n(b.y + b.r)}C${n(b.x)} ${n((b.y + p.y) / 2 + 30)} ${n(p.x)} ${n((b.y + p.y) / 2 + 30)} ${n(p.x)} ${n(p.y - 18)}`}
                />
              )),
          )}
          {threads.map((t) => (
            <path
              key={t.key}
              className={s.thread}
              style={{ stroke: t.color }}
              data-lit={over === t.typeId || undefined}
              data-dim={(over !== null && over !== t.typeId) || undefined}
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
                <text className={s.name} y={b.r + 14} data-quiet={!named || undefined}>
                  {b.type.name}
                </text>
              </g>
            </g>
          ))}
          {about.map((p) => (
            <g key={p.id} transform={`translate(${n(p.x)} ${n(p.y)})`}>
              <g
                className={s.person}
                data-dim={
                  (over !== null &&
                    over !== p.id &&
                    !bubbles.some((b) => b.type.id === over && b.personIds.includes(p.id))) ||
                  undefined
                }
                role="img"
                aria-label={p.name}
                onPointerEnter={enter(p.id)}
                onPointerLeave={leave}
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
