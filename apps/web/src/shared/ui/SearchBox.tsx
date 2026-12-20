import { Search, X } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import s from './search-box.module.css';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function SearchBox({ label, value, onChange, onKeyDown, ...rest }: Props) {
  return (
    <div className={s.search}>
      <Search size={15} aria-hidden="true" />
      <input
        type="text"
        inputMode="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          // Searching must not send the form the box sits in.
          if (e.key === 'Enter') e.preventDefault();
          // The first Escape empties the box, and only the next one closes what's around it.
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            e.stopPropagation();
            onChange('');
          }
        }}
        {...rest}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange('');
          }}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
