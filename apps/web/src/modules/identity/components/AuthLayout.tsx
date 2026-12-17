import type { CSSProperties, ReactNode } from 'react';
import { Landscape } from '../../../shared/ui/Landscape';
import s from './auth.module.css';

const nodes: [number, number, string][] = [
  [260, 30, 'life'],
  [130, 170, 'career'],
  [390, 170, 'health'],
  [55, 310, 'dsa'],
  [205, 310, 'projects'],
  [390, 310, 'run 10k'],
];
const edges: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
  [2, 5],
];
const lit = new Set([0, 1, 4]);
const W = 132;
const H = 52;

/** A small goal tree: one path from the root lit up. */
function TreeDrawing() {
  return (
    <svg viewBox="-30 0 560 380" aria-hidden="true">
      <defs>
        <filter id="lift" x="-20%" y="-30%" width="140%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#141419" floodOpacity="0.14" />
        </filter>
      </defs>
      {edges.map(([a, b], i) => {
        const [x1, y1] = nodes[a] ?? [0, 0];
        const [x2, y2] = nodes[b] ?? [0, 0];
        const mid = (y1 + H + y2) / 2;
        const on = lit.has(a) && lit.has(b);
        return (
          <path
            key={b}
            className={s.edge}
            style={{ '--i': i } as CSSProperties}
            d={`M${String(x1)},${String(y1 + H)} C${String(x1)},${String(mid)} ${String(x2)},${String(mid)} ${String(x2)},${String(y2)}`}
            fill="none"
            stroke={on ? '#2b2b2b' : 'rgb(22 22 22 / 0.18)'}
            strokeWidth={on ? 2.2 : 1.6}
          />
        );
      })}
      {nodes.map(([x, y, name], i) => (
        <g key={name} transform={`translate(${String(x - W / 2)},${String(y)})`}>
          <g className={s.node} style={{ '--i': i } as CSSProperties}>
            <rect
              width={W}
              height={H}
              rx="26"
              fill={i === 0 ? '#2b2b2b' : '#fff'}
              filter="url(#lift)"
            />
            {lit.has(i) && i !== 0 && <circle cx="24" cy={H / 2} r="5" fill="#2b2b2b" />}
            <text
              x={lit.has(i) && i !== 0 ? 38 : W / 2}
              y={H / 2 + 5}
              textAnchor={lit.has(i) && i !== 0 ? 'start' : 'middle'}
              fill={i === 0 ? '#fff' : lit.has(i) ? '#2b2b2b' : '#69646d'}
              fontFamily="var(--font-ui)"
              fontWeight="600"
              fontSize="14"
            >
              {name}
            </text>
          </g>
        </g>
      ))}
    </svg>
  );
}

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.page}>
      <main className={s.form}>
        <div className={s.brand}>
          lesfric
          <i />
        </div>
        <h1 className={s.title}>{title}</h1>
        {children}
      </main>
      <aside className={s.art}>
        <div className={s.land}>
          <Landscape place="mountains" />
        </div>
        <TreeDrawing />
      </aside>
    </div>
  );
}
