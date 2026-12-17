import { daysBetween, shortDate } from '../../../../shared/lib/dates';
import { toneLabel } from '../domain/feelings';
import s from './mood-chart.module.css';

const W = 600;
const H = 180;
const PAD = 12;

/** Average tone per day, from Bad to Great. Days with no feelings break the line. */
export function MoodChart({
  points,
  from,
  to,
}: {
  points: readonly { day: string; average: number; count: number }[];
  from: string;
  to: string;
}) {
  const span = Math.max(1, daysBetween(from, to));
  const x = (day: string) => PAD + (daysBetween(from, day) / span) * (W - 2 * PAD);
  const y = (tone: number) => PAD + ((2 - tone) / 4) * (H - 2 * PAD);

  const runs: (typeof points)[number][][] = [];
  for (const point of points) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    if (run && last && daysBetween(last.day, point.day) === 1) run.push(point);
    else runs.push([point]);
  }
  const radius = span > 90 ? 3 : 4.5;

  return (
    <figure className={s.chart}>
      <div className={s.scale} aria-hidden="true">
        <span>Great</span>
        <span>Neutral</span>
        <span>Bad</span>
      </div>
      <svg viewBox={`0 0 ${String(W)} ${String(H)}`} role="img" aria-label="Average mood per day">
        {[2, 0, -2].map((tone) => (
          <line key={tone} className={s.grid} x1={0} x2={W} y1={y(tone)} y2={y(tone)} />
        ))}
        {runs
          .filter((run) => run.length > 1)
          .map((run) => (
            <polyline
              key={run[0]?.day}
              className={s.line}
              points={run.map((p) => `${String(x(p.day))},${String(y(p.average))}`).join(' ')}
            />
          ))}
        {points.map((p) => (
          <circle key={p.day} className={s.dot} cx={x(p.day)} cy={y(p.average)} r={radius}>
            <title>{`${shortDate(p.day, to)}: ${toneLabel(p.average)} (${String(p.count)} ${p.count === 1 ? 'feeling' : 'feelings'})`}</title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}
