import { ChevronLeft, ChevronRight } from 'lucide-react';
import { periodLabel, type Period, type PeriodUnit } from '../lib/period';
import { Pills } from './Pills';
import s from './period-picker.module.css';

const units: readonly PeriodUnit[] = ['week', 'month', 'year', 'all time'];

/** Week, month, year or everything, with arrows to the periods before and after. */
export function PeriodPicker({
  value,
  onChange,
  today,
  custom,
}: {
  value: Period;
  onChange: (value: Period) => void;
  today: string;
  /** Whether dates of the user's own choosing can be picked. */
  custom?: boolean;
}) {
  const steps = value.unit !== 'all time' && value.unit !== 'custom';
  return (
    <div className={s.picker}>
      <Pills
        label="Period"
        small
        options={custom ? [...units, 'custom'] : units}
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
