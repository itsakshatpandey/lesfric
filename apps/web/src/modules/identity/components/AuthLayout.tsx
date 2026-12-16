import type { ReactNode } from 'react';
import s from './auth.module.css';

const nodes: [number, number, string][] = [
  [260, 40, 'life'],
  [130, 170, 'career'],
  [390, 170, 'health'],
  [55, 300, 'dsa'],
  [205, 300, 'projects'],
  [390, 300, 'run 10k'],
];
const edges: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [1, 4],
  [2, 5],
];
const lit = new Set([0, 1, 4]);

function TreeDrawing() {
  return (
    <svg viewBox="-20 0 540 360" aria-hidden="true">
      {edges.map(([a, b]) => {
        const [x1, y1] = nodes[a] ?? [0, 0];
        const [x2, y2] = nodes[b] ?? [0, 0];
        const mid = (y1 + 44 + y2) / 2;
        return (
          <path
            key={b}
            d={`M${String(x1)},${String(y1 + 44)} C${String(x1)},${String(mid)} ${String(x2)},${String(mid)} ${String(x2)},${String(y2)}`}
            fill="none"
            stroke={lit.has(a) && lit.has(b) ? 'var(--signal)' : 'var(--line-strong)'}
          />
        );
      })}
      {nodes.map(([x, y, name], i) => (
        <g key={name} transform={`translate(${String(x - 62)},${String(y)})`}>
          <rect
            width="124"
            height="44"
            rx="3"
            fill="var(--surface)"
            stroke={lit.has(i) ? 'var(--signal)' : 'var(--line-strong)'}
          />
          <text
            x="62"
            y="27"
            textAnchor="middle"
            fill={lit.has(i) ? 'var(--text)' : 'var(--text-2)'}
            fontFamily="var(--font-mono)"
            fontSize="11.5"
          >
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.page}>
      <main className={s.form}>
        <div className={s.brand}>LESFRIC</div>
        <h1 className={s.title}>{title}</h1>
        {children}
      </main>
      <aside className={s.art}>
        <TreeDrawing />
      </aside>
    </div>
  );
}
