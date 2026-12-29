import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './model';

/** Runs a number to its new value instead of jumping there. */
export function useTween(value: number, ms = 700): number {
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const from = last.current;
    if (from === value) return;
    const length = reducedMotion() ? 0 : ms;
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = length === 0 ? 1 : Math.min(1, Math.max(0, (now - began) / length));
      last.current = from + (value - from) * (1 - (1 - t) ** 3);
      setShown(last.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [value, ms]);
  return Math.round(shown);
}
