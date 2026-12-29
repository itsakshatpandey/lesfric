import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { hoursText } from '../../domain/format';
import s from './plan.module.css';

const R = 62;
const STEP = 30;
/** One turn of the dial. Longer targets go round again. */
const TURN = 20 * 60;

/** Hours in half-hour steps: drag round the ring, or use the buttons and arrow keys. */
export function Dial({ minutes, onSet }: { minutes: number; onSet: (minutes: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const turning = useRef<{ angle: number; value: number } | null>(null);
  // What was set stays up until it comes back saved.
  useEffect(() => {
    setDraft(null);
  }, [minutes]);
  const value = draft ?? minutes;
  const limit = (m: number) => Math.min(10_080, Math.max(STEP, Math.round(m / STEP) * STEP));
  const angleOf = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2);
  };
  const lap = value % TURN || TURN;
  const end = (lap / TURN) * Math.PI * 2 - Math.PI / 2;
  const set = (m: number) => {
    const to = limit(m);
    setDraft(to === minutes ? null : to);
    if (to !== minutes) onSet(to);
  };

  return (
    <div className={s.dial}>
      <button
        type="button"
        aria-label="Half an hour less"
        onClick={() => {
          set(value - STEP);
        }}
      >
        −
      </button>
      <svg
        viewBox="-80 -80 160 160"
        role="slider"
        tabIndex={0}
        aria-label="Time this week"
        aria-valuemin={STEP}
        aria-valuemax={10_080}
        aria-valuenow={value}
        aria-valuetext={hoursText(value)}
        onKeyDown={(e) => {
          const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
          if (!by) return;
          e.preventDefault();
          set(value + by * STEP);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          turning.current = { angle: angleOf(e), value };
        }}
        onPointerMove={(e) => {
          const t = turning.current;
          if (!t) return;
          const angle = angleOf(e);
          let turned = angle - t.angle;
          if (turned > Math.PI) turned -= Math.PI * 2;
          if (turned < -Math.PI) turned += Math.PI * 2;
          t.angle = angle;
          t.value = Math.min(10_080, Math.max(STEP, t.value + (turned / (Math.PI * 2)) * TURN));
          setDraft(limit(t.value));
        }}
        onPointerUp={() => {
          const t = turning.current;
          turning.current = null;
          if (t) set(t.value);
        }}
      >
        <circle r={R} className={s.dialTrack} />
        <circle
          r={R}
          className={s.dialFill}
          transform="rotate(-90)"
          pathLength={1}
          strokeDasharray={`${String(lap / TURN)} 1`}
        />
        <circle cx={Math.cos(end) * R} cy={Math.sin(end) * R} r={11} className={s.knob} />
        <text y={7}>{hoursText(value)}</text>
      </svg>
      <button
        type="button"
        aria-label="Half an hour more"
        onClick={() => {
          set(value + STEP);
        }}
      >
        +
      </button>
    </div>
  );
}
