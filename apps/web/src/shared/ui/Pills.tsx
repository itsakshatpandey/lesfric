import { useLayoutEffect, useRef, useState } from 'react';
import s from './ui.module.css';

interface Props<T extends string> {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  counts?: Partial<Record<T, number>>;
  small?: boolean;
  label: string;
}

/** Exclusive choices as pills. A black pill slides across to whichever one is picked. */
export function Pills<T extends string>({
  options,
  value,
  onChange,
  counts,
  small,
  label,
}: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const [slider, setSlider] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (el) setSlider({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    // The labels' font may arrive after the first paint and change the widths.
    void document.fonts.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [value, counts]);

  return (
    <div
      ref={ref}
      className={s.pills}
      role="group"
      aria-label={label}
      data-small={small || undefined}
    >
      {slider && <span className={s.slider} style={slider} />}
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={s.pill}
          aria-pressed={option === value}
          data-count={counts ? true : undefined}
          onClick={() => {
            onChange(option);
          }}
        >
          {counts && <span className={s.count}>{counts[option] ?? 0}</span>}
          {option}
        </button>
      ))}
    </div>
  );
}
