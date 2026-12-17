import { useId, type CSSProperties, type ReactNode } from 'react';
import s from './landscape.module.css';

export type Place = 'mountains' | 'sea' | 'village' | 'lake' | 'stars';

const skies: Record<Place, [string, string]> = {
  mountains: ['#e3e6ea', '#f8f8f7'],
  sea: ['#d5d9df', '#f4f4f3'],
  village: ['#868d98', '#d9dadc'],
  lake: ['#17181b', '#3c4047'],
  stars: ['#1c1d21', '#4a4e57'],
};

const stars = [
  [90, 34, 1.8],
  [210, 78, 1.3],
  [330, 26, 2],
  [455, 66, 1.4],
  [560, 22, 1.6],
  [655, 90, 1.3],
  [745, 40, 1.9],
  [845, 104, 1.2],
  [1040, 28, 1.7],
  [1150, 86, 1.4],
  [280, 118, 1.2],
  [615, 128, 1.5],
] as const;

function Stars() {
  return (
    <>
      {stars.map(([x, y, r], i) => (
        <circle
          key={i}
          className={s.star}
          style={{ '--d': `${String((i % 5) * 0.7)}s` } as CSSProperties}
          cx={x}
          cy={y}
          r={r}
          fill="#fff"
        />
      ))}
    </>
  );
}

function Orb({
  x,
  y,
  r,
  glow,
  fill,
}: {
  x: number;
  y: number;
  r: number;
  glow: string;
  fill: string;
}) {
  return (
    <g className={s.orb}>
      <circle cx={x} cy={y} r={r * 3.6} fill={`url(#${glow})`} />
      <circle cx={x} cy={y} r={r} fill={fill} />
    </g>
  );
}

function Clouds({ opacity }: { opacity: number }) {
  return (
    <g fill="#fff" opacity={opacity}>
      <path
        className={s.cloud}
        d="M520 74a24 24 0 0 1 24-19 34 34 0 0 1 63 4 20 20 0 0 1 6 39h-86a12 12 0 0 1-7-24z"
      />
      <path
        className={s.cloudSlow}
        d="M800 40a17 17 0 0 1 17-14 24 24 0 0 1 45 3 14 14 0 0 1 4 28h-61a9 9 0 0 1-5-17z"
      />
    </g>
  );
}

function House({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(size)})`}>
      <path fill="#2c2f35" d="M0 26 30 0l30 26v44H0z" />
      <rect className={s.window} x="14" y="36" width="12" height="13" rx="3" fill="#fff" />
      <rect className={s.window} x="35" y="36" width="12" height="13" rx="3" fill="#fff" />
    </g>
  );
}

function Tree({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <path
      transform={`translate(${String(x)} ${String(y)}) scale(${String(size)})`}
      fill="#3b3f46"
      d="M20 0 38 38H29l17 34H24v16h-8V72H-6l17-34H2z"
    />
  );
}

/**
 * A banner is much wider than the drawing, so its top third is cropped away. `fit` moves and
 * shrinks what matters into the part that stays visible.
 */
function scenery(place: Place, glow: string, fit: boolean): ReactNode {
  switch (place) {
    case 'mountains':
      return (
        <>
          <g transform={fit ? 'translate(384 77) scale(0.68)' : undefined}>
            <Orb x={720} y={70} r={34} glow={glow} fill="#fff" />
            <Clouds opacity={0.95} />
            <path fill="#cfd3d9" d="M520 240 790 70l120 90L1010 40l210 200z" />
            <path fill="#aab0b9" d="M700 240 950 50l300 190z" />
            <path fill="#fff" d="M950 50l-58 44 22-6 16 16 20-18 24 16 18-10z" />
            <g className={s.flag}>
              <path stroke="#2b2b2b" strokeWidth="3" strokeLinecap="round" d="M950 50V8" />
              <path fill="#2b2b2b" d="M952 9l38 12-38 13z" />
            </g>
          </g>
          <path fill="#878e99" d="M0 214c200-52 390-40 600-6s400 20 600-24v56H0z" />
        </>
      );
    case 'sea':
      return (
        <>
          <Orb x={930} y={fit ? 138 : 126} r={fit ? 42 : 52} glow={glow} fill="#fff" />
          <rect y="142" width="1200" height="98" fill="#b9bfc8" />
          <g transform={fit ? 'translate(0 28)' : undefined}>
            <g className={s.boat}>
              <path fill="#2b2b2b" d="M1052 70v74h-52z" />
              <path fill="#4a4e56" d="M1060 92v52h38z" />
              <path fill="#2b2b2b" d="M984 152h126l-18 22h-88z" />
            </g>
          </g>
          <path
            className={s.wave}
            fill="#979eaa"
            d="M-200 180q75-26 150 0t150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0 150 0v60H-200z"
          />
          <path
            className={s.waveSlow}
            fill="#747c89"
            d="M-200 210q100-30 200 0t200 0 200 0 200 0 200 0 200 0 200 0 200 0v30H-200z"
          />
        </>
      );
    case 'village':
      return (
        <>
          <Orb x={700} y={132} r={46} glow={glow} fill="#f6f6f4" />
          <Clouds opacity={0.3} />
          <path fill="#6d747e" d="M0 176c200-60 380-40 560 6s400-70 640-30v88H0z" />
          <Tree x={800} y={92} size={1} />
          <House x={862} y={110} size={1.1} />
          <House x={946} y={88} size={1.4} />
          <House x={1048} y={116} size={1} />
          <Tree x={1122} y={84} size={1.2} />
          <path fill="#3b3f46" d="M0 216c260-42 480-20 700-6s330 0 500-26v56H0z" />
        </>
      );
    case 'lake':
      return (
        <>
          <Stars />
          <Orb
            x={fit ? 800 : 950}
            y={fit ? 111 : 72}
            r={fit ? 25 : 36}
            glow={glow}
            fill="#f1f1ee"
          />
          <path
            fill="#2b2e34"
            d={
              fit
                ? 'M420 160 640 112l160 36 150-32 250 44z'
                : 'M420 160 640 66l160 76 150-60 250 78z'
            }
          />
          <rect y="158" width="1200" height="82" fill="#202227" />
          <g transform={fit ? 'translate(-150 0)' : undefined}>
            <g className={s.shimmer} fill="#f1f1ee">
              <rect x="900" y="176" width="100" height="5" rx="2.5" opacity="0.55" />
              <rect x="922" y="194" width="66" height="5" rx="2.5" opacity="0.38" />
              <rect x="884" y="212" width="124" height="5" rx="2.5" opacity="0.24" />
            </g>
          </g>
          <path fill="#121316" d="M0 220c160-36 300-22 430 20H0z" />
        </>
      );
    case 'stars':
      return (
        <>
          <Stars />
          <g stroke="#fff" strokeOpacity="0.28" fill="none">
            <path d="M745 40 845 104 955 52 1040 28 1150 86" />
          </g>
          <circle className={s.star} cx="955" cy="52" r="3.2" fill="#fff" />
          <path fill="#2e3137" d="M0 190c220-70 420-30 620 6s390-54 580-24v68H0z" />
          <path fill="#1a1b1f" d="M0 222c260-40 500-12 720 0s330-6 480-26v44H0z" />
        </>
      );
  }
}

/** A decorative landscape that fills its (positioned) parent. */
export function Landscape({ place, fit = false }: { place: Place; fit?: boolean }) {
  const id = useId();
  const [top, bottom] = skies[place];
  const dark = place === 'lake' || place === 'stars';
  return (
    <svg
      className={s.landscape}
      data-place={place}
      viewBox="0 0 1200 240"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor="#fff" stopOpacity={dark ? 0.3 : 0.95} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="240" fill={`url(#${id}sky)`} />
      {scenery(place, `${id}glow`, fit)}
    </svg>
  );
}
