import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../lib/cx';
import s from './ui.module.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  icon?: boolean;
}

export function Button({ variant = 'default', icon, className, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      className={cx(s.button, variant !== 'default' && s[variant], icon && s.icon, className)}
      {...rest}
    />
  );
}
