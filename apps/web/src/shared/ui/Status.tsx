import s from './ui.module.css';

export function Status({ value }: { value: string }) {
  return (
    <span className={s.status}>
      <span className={s.dot} data-status={value} />
      {value.replace('_', ' ')}
    </span>
  );
}
