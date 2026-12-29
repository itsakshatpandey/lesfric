import { ChevronLeft, ChevronRight } from 'lucide-react';
import { periodLabel, RECENT, type Period, type PeriodUnit } from '../lib/period';
import { Pills } from './Pills';
import s from './period-picker.module.css';

const units: readonly PeriodUnit[] = ['week', 'month', 'year', 'all time'];

/** Week, month, year or everything, with arrows to the periods before and after. */
export function PeriodPicker({
  value,
  onChange,
  today,
  custom,
  recent,
}: {
  value: Period;
  onChange: (value: Period) => void;
  today: string;
  /** Whether dates of the user's own choosing can be picked. */
  custom?: boolean;
  /** Whether to offer everything but what was imported. */
  recent?: boolean;
}) {
  const steps = value.unit === 'week' || value.unit === 'month' || value.unit === 'year';
  const options = [...(recent ? [RECENT] : []), ...units, ...(custom ? ['custom'] : [])] as const;
  return (
    <div className={s.picker}>
      <Pills
        label="Period"
        small
        options={options as readonly PeriodUnit[]}
        value={value.unit}
        onChange={(unit) => {
          onChange({ unit, offset: 0 });
        }}
      />
      <div className={s.step}>
        {steps && (
          <button
            type="button"
            aria-label={`Previous ${value.unit}`}
            onClick={() => {
              onChange({ ...value, offset: value.offset - 1 });
            }}
          >
            <ChevronLeft size={17} />
          </button>
        )}
        <span aria-live="polite">{periodLabel(value, today)}</span>
        {steps && (
          <button
            type="button"
            aria-label={`Next ${value.unit}`}
            disabled={value.offset >= 0}
            onClick={() => {
              onChange({ ...value, offset: value.offset + 1 });
            }}
          >
            <ChevronRight size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
