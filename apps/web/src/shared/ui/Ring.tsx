import { useEffect, useState } from 'react';
import { useCountUp } from '../lib/use-count-up';
import s from './ui.module.css';

interface Props {
  /** 0 to 1 */
  value: number;
  size?: number;
  stroke?: number;
  track?: string;
  color?: string;
  textColor?: string;
}

/** A progress ring that fills up from empty, with its percentage counting up alongside. */
export function Ring({
  value,
  size = 170,
  stroke = 16,
  track = 'rgb(255 255 255 / 0.1)',
  color = 'var(--signal)',
  textColor = 'currentColor',
}: Props) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setShown(value);
    });
    return () => {
      cancelAnimationFrame(id);
    };
  }, [value]);
  const percent = useCountUp(Math.round(value * 100));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <div
      className={s.ring}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${String(Math.round(value * 100))}% done`}
    >
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} />
        <circle
          className={s.ringValue}
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - shown)}
          style={{ opacity: value > 0 ? 1 : 0 }}
        />
      </svg>
      <span className={s.ringLabel} style={{ fontSize: size * 0.2, color: textColor }}>
        {percent}
        <small>%</small>
      </span>
    </div>
  );
}
