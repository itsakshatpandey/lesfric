import { useId, type CSSProperties } from 'react';
import s from './scene.module.css';

export type Sky = 'dawn' | 'day' | 'dusk' | 'night';

export function skyAt(minutes: number): Sky {
  if (minutes < 300 || minutes >= 1230) return 'night';
  if (minutes < 600) return 'dawn';
  if (minutes < 1020) return 'day';
  return 'dusk';
}

const palettes = {
  dawn: {
    sky: ['#dfe2e7', '#f7f7f6'],
    orb: '#ffffff',
    hills: ['#cfd3d9', '#aeb4bd', '#8a919b'],
    cx: 880,
    cy: 200,
  },
  day: {
    sky: ['#e9ebee', '#fbfbfb'],
    orb: '#ffffff',
    hills: ['#d9dce1', '#bcc1c9', '#9ba2ac'],
    cx: 930,
    cy: 82,
  },
  dusk: {
    sky: ['#9da3ad', '#e4e4e4'],
    orb: '#f8f8f6',
    hills: ['#858b95', '#5e646d', '#41464e'],
    cx: 960,
    cy: 186,
  },
  night: {
    sky: ['#191a1d', '#3b3e45'],
    orb: '#f1f1ee',
    hills: ['#303339', '#23252a', '#17181b'],
    cx: 940,
    cy: 90,
  },
} as const;

const stars = [
  [80, 50, 2],
  [190, 110, 1.5],
  [300, 38, 2.2],
  [420, 92, 1.4],
  [530, 30, 1.8],
  [640, 120, 1.5],
  [720, 58, 2.1],
  [820, 150, 1.3],
  [1040, 46, 1.9],
  [1130, 130, 1.5],
  [250, 170, 1.3],
  [590, 185, 1.6],
] as const;

const rays = [-84, -63, -42, -21, 0, 21, 42, 63, 84];

/** The sun half over the hills, with rays fanning out and a few birds up early. */
function Sunrise({ glow }: { glow: string }) {
  const x = 1010;
  const y = 292;
  return (
    <g className={s.sunrise}>
      <circle cx={x} cy={y} r="300" fill={`url(#${glow})`} />
      <g className={s.rays} stroke="#fff" strokeWidth="5" strokeLinecap="round">
        {rays.map((angle) => (
          <line
            key={angle}
            x1={x}
            y1={y - 88}
            x2={x}
            y2={y - (angle % 42 === 0 ? 122 : 108)}
            transform={`rotate(${String(angle)} ${String(x)} ${String(y)})`}
          />
        ))}
      </g>
      <circle cx={x} cy={y} r="74" fill="#fff" />
      <g
        className={s.birds}
        fill="none"
        stroke="#5d646f"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M790 222q10-11 20 0 10-11 20 0" />
        <path d="M842 204q8-9 16 0 8-9 16 0" />
        <path d="M742 204q7-8 14 0 7-8 14 0" />
      </g>
    </g>
  );
}

/** A landscape that fills its parent, drawn for one part of the day. Purely decorative. */
export function Scene({ sky, strip = false }: { sky: Sky; strip?: boolean }) {
  const id = useId();
  // A strip is a short, wide banner: low hills, and a smaller sun or moon that still fits.
  const p = strip
    ? { ...palettes[sky], cx: 1060, cy: { dawn: 272, day: 222, dusk: 268, night: 226 }[sky] }
    : palettes[sky];
  const size = strip ? 0.62 : 1;
  const night = sky === 'night';
  const sunrise = strip && sky === 'dawn';
  return (
    <svg
      className={s.scene}
      data-sky={sky}
      viewBox={strip ? '0 176 1200 144' : '0 0 1200 320'}
      preserveAspectRatio={strip ? 'xMaxYMax slice' : 'xMidYMax slice'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sunrise ? '#b7bdc8' : p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor={p.orb} stopOpacity={night ? 0.35 : 0.95} />
          <stop offset="1" stopColor={p.orb} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="320" fill={`url(#${id}sky)`} />
      {(night || sky === 'dusk') &&
        stars.map(([x, y, r], i) => (
          <circle
            key={i}
            className={s.star}
            style={{ '--d': `${String((i % 5) * 0.7)}s` } as CSSProperties}
            cx={x}
            cy={strip ? 176 + y * 0.6 : y}
            r={r}
            fill="#fff"
          />
        ))}
      {sunrise && <Sunrise glow={`${id}glow`} />}
      <g className={s.orb} display={sunrise ? 'none' : undefined}>
        <circle cx={p.cx} cy={p.cy} r={190 * size} fill={`url(#${id}glow)`} />
        <circle cx={p.cx} cy={p.cy} r={(night ? 42 : 54) * size} fill={p.orb} />
        {night && !strip && (
          <g fill="#d9d9d4">
            <circle cx={p.cx - 14} cy={p.cy - 8} r="9" />
            <circle cx={p.cx + 16} cy={p.cy + 14} r="6" />
          </g>
        )}
      </g>
      {!night && !strip && (
        <g fill="#fff" opacity={sky === 'dusk' ? 0.35 : 0.9}>
          <path
            className={s.cloud}
            d="M180 110a34 34 0 0 1 33-28 48 48 0 0 1 90 6 28 28 0 0 1 8 55H190a17 17 0 0 1-10-33z"
          />
          <path
            className={s.cloudSlow}
            d="M610 70a25 25 0 0 1 25-20 36 36 0 0 1 67 5 21 21 0 0 1 6 41h-91a13 13 0 0 1-7-26z"
          />
        </g>
      )}
      <g transform={strip ? 'translate(0 176) scale(1 0.45)' : undefined}>
        <path
          fill={p.hills[0]}
          d="M0 218C120 160 220 150 340 196s210 40 330-18 240-70 360-16 130 40 170 18V320H0z"
        />
        <path fill={p.hills[1]} d="M0 262c150-58 270-50 400-6s250 26 380-22 290-34 420 16v70H0z" />
        <path fill={p.hills[2]} d="M0 296c190-40 350-28 520-2s410 22 680-22v48H0z" />
      </g>
    </svg>
  );
}
