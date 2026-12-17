import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { currentTheme, setTheme } from '../lib/theme';
import { Button } from './Button';

export function ThemeToggle() {
  const [theme, set] = useState(currentTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} mode`;
  return (
    <Button
      icon
      aria-label={label}
      title={label}
      onClick={() => {
        setTheme(next);
        set(next);
      }}
    >
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </Button>
  );
}
