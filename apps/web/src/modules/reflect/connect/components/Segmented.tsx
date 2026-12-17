import s from './segmented.module.css';

interface Props<T extends string> {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}

/** A few exclusive views in one track, with the black pill sliding between them. */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  const index = options.indexOf(value);
  return (
    <div className={s.track} role="group" aria-label={label}>
      <span
        className={s.slider}
        style={{
          width: `calc((100% - 8px) / ${String(options.length)})`,
          transform: `translateX(${String(index * 100)}%)`,
        }}
      />
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => {
            onChange(option);
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
