// <button data-theme-button> changes between the light and the dark theme. The styles choose the
// word on the button.
import { applyTheme, pickTheme, shownTheme } from '../theme.ts';

export default function startThemeButtons(): void {
  document.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest('[data-theme-button]'))
      pickTheme(shownTheme() === 'dark' ? 'light' : 'dark');
  });
  // Another tab of the site may have picked a theme.
  addEventListener('storage', ({ key }) => {
    if (key === 'theme') applyTheme();
  });
}
