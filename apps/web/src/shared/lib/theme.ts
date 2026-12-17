export type Theme = 'light' | 'dark';

const KEY = 'lesfric.theme';
const system = () => window.matchMedia('(prefers-color-scheme: dark)');

function chosen(): Theme | null {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : null;
}

export function currentTheme(): Theme {
  return chosen() ?? (system().matches ? 'dark' : 'light');
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  apply(theme);
}

/** Call once, before the first render. Follows the system until the user picks a theme. */
export function initTheme() {
  apply(currentTheme());
  system().addEventListener('change', () => {
    if (!chosen()) apply(currentTheme());
  });
}
