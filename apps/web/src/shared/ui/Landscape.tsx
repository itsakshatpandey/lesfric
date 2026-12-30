import { useId, type CSSProperties, type ReactNode } from 'react';
import s from './landscape.module.css';
import { ridges } from './ridges';

export type Place =
  'mountains' | 'sea' | 'village' | 'lake' | 'stars' | 'dawn' | 'day' | 'dusk' | 'night';

const skies: Record<Place, [string, string]> = {
  mountains: ['#dcdee0', '#f8f8f7'],
  sea: ['#d3d5d8', '#f3f3f2'],
  village: ['#1f2023', '#63666b'],
  lake: ['#121315', '#3a3c40'],
  stars: ['#101113', '#393b3f'],
  dawn: ['#c4c7cb', '#f8f7f5'],
  day: ['#e2e4e6', '#fbfbfa'],
  dusk: ['#3d4044', '#a9abad'],
  night: ['#111214', '#36383c'],
};

/** The ones drawn in daylight. In the dark theme they turn to night: the same shapes, far darker. */
const daylight = new Set<Place>(['mountains', 'sea', 'dawn', 'day']);

function atNight(hex: string): string {
  const parts = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.24));
  return `rgb(${parts.join(' ')})`;
}
/** Follows the theme by itself, as `color-scheme` is set on the page. */
const themed = (day: string, night = atNight(day)) => `light-dark(${day}, ${night})`;
/** What stands out against the land: dark by day, moonlit at night. */
const figure = { fill: themed('#1b1c1e', '#d6d6d1') };

const stars = [
  [330, 26, 1.4],
  [455, 106, 1],
  [560, 62, 1.2],
  [655, 128, 0.9],
  [745, 100, 1.4],
  [845, 144, 1],
  [955, 112, 1.6],
  [1040, 128, 1.2],
  [1150, 98, 1.3],
  [615, 142, 1.1],
] as const;
/** For the day page, where the rating is written lower down: none where a phone puts the words. */
const evening = [
  [560, 24, 1.2],
  [655, 128, 0.9],
  [700, 50, 1.4],
  [745, 100, 1.1],
  [790, 26, 1],
  [1150, 98, 1.3],
  [1178, 62, 1],
  [1040, 14, 1.2],
] as const;

function Stars({ at = stars }: { at?: readonly (readonly [number, number, number])[] }) {
  return (
    <>
      {at.map(([x, y, r], i) => (
        <circle
          key={i}
          className={s.star}
          style={{ '--d': `${String((i % 5) * 0.9)}s` } as CSSProperties}
          cx={x}
          cy={y}
          r={r}
          fill="#fff"
        />
      ))}
    </>
  );
}

function Orb({ x, y, r, id }: { x: number; y: number; r: number; id: string }) {
  return (
    <g className={s.orb}>
      <circle cx={x} cy={y} r={r * 5.5} fill={`url(#${id}glow)`} />
      <circle cx={x} cy={y} r={r} fill="#fdfdfb" />
    </g>
  );
}

/** One crest, darkest along its top and dissolving into mist below. */
function Ridge({
  of,
  from,
  to,
  id,
  day = false,
}: {
  of: keyof typeof ridges;
  from: string;
  to: string;
  id: string;
  day?: boolean;
}) {
  const fill = `${id}${of}`;
  return (
    <>
      <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={from} style={day ? { stopColor: themed(from) } : undefined} />
        <stop offset="1" stopColor={to} style={day ? { stopColor: themed(to) } : undefined} />
      </linearGradient>
      <path fill={`url(#${fill})`} d={ridges[of]} />
    </>
  );
}

function House({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(size)})`}>
      <path fill="#17181a" d="M0 18 21 0l21 18v40H0z" />
      <rect className={s.window} x="10" y="25" width="7" height="9" fill="#fdfdfb" />
      <rect className={s.window} x="25" y="25" width="7" height="9" fill="#fdfdfb" />
    </g>
  );
}

function Hills({
  colors,
  id,
  day = false,
}: {
  colors: readonly [string, string, string, string];
  id: string;
  day?: boolean;
}) {
  const [far, mid, near, mist] = colors;
  return (
    <>
      <Ridge id={id} of="farHill" from={far} to={mist} day={day} />
      <Ridge id={id} of="midHill" from={mid} to={mist} day={day} />
      <Ridge id={id} of="nearHill" from={near} to={mid} day={day} />
    </>
  );
}

/**
 * A banner is much wider than the drawing, so its top is cropped away: everything that matters
 * stays in the lower part, and to the right of the words written over it.
 */
function scenery(place: Place, id: string): ReactNode {
  switch (place) {
    case 'mountains':
      return (
        <>
          <Orb id={id} x={905} y={122} r={14} />
          <Ridge id={id} of="farRange" from="#c9cbce" to="#f4f4f3" day />
          <Ridge id={id} of="peak" from="#8f9296" to="#ecebea" day />
          <g className={s.flag}>
            <path
              stroke="#1b1c1e"
              style={{ stroke: figure.fill }}
              strokeWidth="1.2"
              strokeLinecap="round"
              d="M1020 125V104"
            />
            <path fill="#1b1c1e" style={figure} d="M1020.6 104.4l14 4.6-14 4.8z" />
          </g>
          <Ridge id={id} of="nearRange" from="#5f6266" to="#cfd0d1" day />
          <Ridge id={id} of="foothill" from="#303235" to="#6b6e72" day />
        </>
      );
    case 'sea':
      return (
        <>
          <Orb id={id} x={880} y={156} r={27} />
          <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c6c9cc" style={{ stopColor: themed('#c6c9cc') }} />
            <stop offset="1" stopColor="#898d92" style={{ stopColor: themed('#898d92') }} />
          </linearGradient>
          <rect y="160" width="1200" height="80" fill={`url(#${id}water)`} />
          <g className={s.shimmer} stroke="#fff" strokeWidth="1.2" strokeLinecap="round">
            <path strokeOpacity="0.9" d="M855 165h50M862 171h36" />
            <path strokeOpacity="0.65" d="M852 178h34M892 178h16M866 186h34" />
            <path strokeOpacity="0.4" d="M858 195h24M888 195h18M870 206h28" />
          </g>
          <g className={s.boat}>
            <path fill="#1b1c1e" style={figure} d="M1048 116v52h-30q22-22 30-52z" />
            <path
              fill="#4b4e52"
              style={{ fill: themed('#4b4e52', '#8f8f8b') }}
              d="M1052 126v42h23q-15-16-23-42z"
            />
            <path fill="#1b1c1e" style={figure} d="M1010 172h72q-8 11-20 11h-40q-9 0-12-11z" />
          </g>
          {/* The waves fade out before they reach the words. */}
          <linearGradient id={`${id}fade`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0.28" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.6" stopColor="#fff" />
          </linearGradient>
          <mask id={`${id}open`} maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="240">
            <rect width="1200" height="240" fill={`url(#${id}fade)`} />
          </mask>
          <g
            fill="none"
            stroke="#fff"
            strokeWidth="1.2"
            className={s.swell}
            mask={`url(#${id}open)`}
          >
            <path
              className={s.wave}
              d="M-200 200q50-7 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0"
            />
            <path
              className={s.waveSlow}
              d="M-300 222q75-9 150 0t150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0"
            />
          </g>
        </>
      );
    case 'village':
      return (
        <>
          <Stars />
          <Orb id={id} x={1146} y={124} r={14} />
          <Ridge id={id} of="farHill" from="#4a4d51" to="#6d7074" />
          <Ridge id={id} of="midHill" from="#2f3134" to="#4a4d51" />
          <House x={884} y={180} size={0.8} />
          <House x={934} y={166} size={1.02} />
          <House x={996} y={182} size={0.76} />
          <House x={1052} y={172} size={0.94} />
          <Ridge id={id} of="nearHill" from="#17181a" to="#232427" />
        </>
      );
    case 'lake':
      return (
        <>
          <Stars />
          <Orb id={id} x={900} y={126} r={16} />
          <Ridge id={id} of="farRange" from="#35373b" to="#212225" />
          <rect y="182" width="1200" height="58" fill="#1a1b1d" />
          <g className={s.shimmer} stroke="#fdfdfb" strokeWidth="1.1" strokeLinecap="round">
            <path strokeOpacity="0.7" d="M886 187h28M891 193h18" />
            <path strokeOpacity="0.4" d="M883 200h26M894 207h20" />
            <path strokeOpacity="0.2" d="M887 215h30M880 223h22" />
          </g>
          <Ridge id={id} of="foothill" from="#0c0d0e" to="#121315" />
        </>
      );
    case 'stars':
      return (
        <>
          <Stars />
          <path
            stroke="#fff"
            strokeOpacity="0.3"
            strokeWidth="0.8"
            fill="none"
            d="M745 100 845 144 955 112 1040 128 1150 98"
          />
          <Ridge id={id} of="farRange" from="#2c2e31" to="#3d3f43" />
          <Ridge id={id} of="nearRange" from="#1b1c1e" to="#2a2b2e" />
          <Ridge id={id} of="foothill" from="#0e0f10" to="#161719" />
        </>
      );
    case 'dawn':
      return (
        <>
          <Orb id={id} x={1105} y={160} r={24} />
          <g className={s.birds} fill="none" stroke="#54575b" strokeWidth="1.3">
            <path d="M922 128q6-7 12 0 6-7 12 0M952 117q5-6 10 0 5-6 10 0M894 118q4-5 8 0 4-5 8 0" />
          </g>
          <Hills id={id} colors={['#c3c6c9', '#a3a6aa', '#7e8186', '#efeeec']} day />
        </>
      );
    case 'day':
      return (
        <>
          <Orb id={id} x={1105} y={128} r={18} />
          <Hills id={id} colors={['#d6d8da', '#bfc2c5', '#a0a3a7', '#f5f5f4']} day />
        </>
      );
    case 'dusk':
      return (
        <>
          <Stars at={evening} />
          <Orb id={id} x={1105} y={158} r={22} />
          <Hills id={id} colors={['#64676b', '#45484c', '#292b2e', '#85888b']} />
        </>
      );
    case 'night':
      return (
        <>
          <Stars at={evening} />
          <Orb id={id} x={1105} y={124} r={16} />
          <Hills id={id} colors={['#303236', '#232427', '#141517', '#3b3d41']} />
        </>
      );
  }
}

/** A decorative landscape that fills its (positioned) parent. */
export function Landscape({ place }: { place: Place }) {
  const id = useId();
  const [top, bottom] = skies[place];
  const day = daylight.has(place);
  return (
    <svg
      className={s.landscape}
      data-day={day || undefined}
      viewBox="0 0 1200 240"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} style={day ? { stopColor: themed(top) } : undefined} />
          <stop
            offset="1"
            stopColor={bottom}
            style={day ? { stopColor: themed(bottom) } : undefined}
          />
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#fff" className={s.glow} />
          <stop offset="0.45" stopColor="#fff" className={s.halo} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="240" fill={`url(#${id}sky)`} />
      {scenery(place, id)}
    </svg>
  );
}
