import { useState } from 'react';
import type { TimePoint, TimeSlice } from '../api/time-stats';
import s from './charts.module.css';

const hours = (minutes: number) =>
  minutes < 60 ? `${String(minutes)}m` : `${String(Math.round(minutes / 6) / 10)}h`;

export function ChartEmpty({ children }: { children: string }) {
  return <div className={s.empty}>{children}</div>;
}

const W = 300;
const H = 120;
const TOP = 22;
const BOTTOM = 18;

/** Time spent per bucket. One series, so no legend. */
export function LineChart({ points }: { points: TimePoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.minutes));
  const x = (i: number) => (points.length < 2 ? W / 2 : (i / (points.length - 1)) * W);
  const y = (v: number) => H - BOTTOM - (v / max) * (H - BOTTOM - TOP);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${String(x(i))},${String(y(p.minutes))}`);
  const hot = active === null ? undefined : points[active];
  return (
    <div className={s.line}>
      <svg
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        role="img"
        aria-label={`Time spent: ${points.map((p) => `${p.label} ${hours(p.minutes)}`).join(', ')}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - box.left) / box.width) * (points.length - 1));
          setActive(Math.min(points.length - 1, Math.max(0, i)));
        }}
        onPointerLeave={() => {
          setActive(null);
        }}
      >
        <rect width={W} height={H} fill="transparent" />
        <line x1="0" x2={W} y1={H - BOTTOM} y2={H - BOTTOM} stroke="var(--line-strong)" />
        <line x1="0" x2={W} y1={TOP} y2={TOP} stroke="var(--line)" />
        <path
          d={d.join(' ')}
          fill="none"
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {active !== null && hot && (
          <>
            <line
              x1={x(active)}
              x2={x(active)}
              y1={TOP}
              y2={H - BOTTOM}
              stroke="var(--line-strong)"
            />
            <circle
              cx={x(active)}
              cy={y(hot.minutes)}
              r="4"
              fill="var(--surface)"
              stroke="var(--ink)"
              strokeWidth="2"
            />
          </>
        )}
        <text className={s.axis} x="0" y={H - 4}>
          {points[0]?.label}
        </text>
        <text className={s.axis} x={W} y={H - 4} textAnchor="end">
          {points.at(-1)?.label}
        </text>
      </svg>
      {active !== null && hot && (
        <div
          className={s.tip}
          style={{ left: `clamp(50px, ${String((x(active) / W) * 100)}%, calc(100% - 50px))` }}
        >
          {hot.label} · {hours(hot.minutes)}
        </div>
      )}
    </div>
  );
}

// Validated for colour-vision deficiency and contrast on the app's background.
const COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
const OTHER = '#6c7167';

function arc(from: number, to: number): string {
  const point = (t: number, r: number) =>
    `${String(58 + r * Math.sin(t * 2 * Math.PI))},${String(58 - r * Math.cos(t * 2 * Math.PI))}`;
  const end = Math.min(to, from + 0.9999);
  const large = end - from > 0.5 ? 1 : 0;
  return `M${point(from, 56)} A56,56 0 ${String(large)} 1 ${point(end, 56)} L${point(end, 38)} A38,38 0 ${String(large)} 0 ${point(from, 38)} Z`;
}

/** Share of time per sub-goal and task. Anything past the fifth slice is folded into "Other". */
export function DonutChart({ slices }: { slices: TimeSlice[] }) {
  const [active, setActive] = useState<string | null>(null);
  const sorted = [...slices].filter((x) => x.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const shown = sorted.slice(0, COLORS.length).map((x, i) => ({ ...x, color: COLORS[i] ?? OTHER }));
  const rest = sorted.slice(COLORS.length).reduce((sum, x) => sum + x.minutes, 0);
  if (rest > 0) shown.push({ name: 'Other', minutes: rest, color: OTHER });
  const total = shown.reduce((sum, x) => sum + x.minutes, 0);
  if (total === 0) return <ChartEmpty>No time logged in this period.</ChartEmpty>;

  const starts = shown.map((_, i) => shown.slice(0, i).reduce((sum, x) => sum + x.minutes, 0));
  return (
    <div className={s.donut}>
      <svg viewBox="0 0 116 116" role="img" aria-label="Share of time spent">
        {shown.map((slice, i) => (
          <path
            key={slice.name}
            d={arc((starts[i] ?? 0) / total, ((starts[i] ?? 0) + slice.minutes) / total)}
            fill={slice.color}
            opacity={active && active !== slice.name ? 0.35 : 1}
            onPointerEnter={() => {
              setActive(slice.name);
            }}
            onPointerLeave={() => {
              setActive(null);
            }}
          />
        ))}
        <text className={s.total} x="58" y="63" textAnchor="middle">
          {hours(shown.find((x) => x.name === active)?.minutes ?? total)}
        </text>
      </svg>
      <ul className={s.legend}>
        {shown.map((slice) => (
          <li
            key={slice.name}
            data-dim={(active && active !== slice.name) || undefined}
            onPointerEnter={() => {
              setActive(slice.name);
            }}
            onPointerLeave={() => {
              setActive(null);
            }}
          >
            <i style={{ background: slice.color }} />
            <span title={slice.name}>{slice.name}</span>
            <b>{hours(slice.minutes)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
