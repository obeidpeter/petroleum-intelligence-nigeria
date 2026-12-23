// The theme follows the system until the reader picks one. The pick is kept in the browser and
// nowhere else. applyTheme() runs before the first paint, so that a page never flashes in the wrong
// theme.

export type Theme = 'light' | 'dark';

const key = 'theme';
const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

/** What the reader has picked, or null. */
function pickedTheme(): Theme | null {
  try {
    const kept = localStorage.getItem(key);
    return isTheme(kept) ? kept : null;
  } catch {
    return null; // The browser keeps nothing for this site.
  }
}

/** Shows the page in the theme that the reader has picked, or leaves it to the system. */
export function applyTheme(): void {
  show(pickedTheme());
}

/** The theme that is on the screen now. */
export function shownTheme(): Theme {
  const { theme } = document.documentElement.dataset;
  if (isTheme(theme)) return theme;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Shows a theme and keeps the choice for the next page. */
export function pickTheme(theme: Theme): void {
  show(theme);
  try {
    localStorage.setItem(key, theme);
  } catch {
    // It still holds for this page.
  }
}

function show(theme: Theme | null) {
  const { dataset } = document.documentElement;
  if (theme) dataset['theme'] = theme;
  else delete dataset['theme'];
}
