// Runs before anything is drawn, so that a page never flashes in the wrong theme. The build makes a
// small file of it, because the security policy allows no script in the page itself.
import { applyTheme } from './theme.ts';

applyTheme();
// The Back button can show a page as it was left, and the theme may have changed since.
addEventListener('pageshow', applyTheme);

// Controls that need a script are shown from now on. See components/island/island.css.
const { dataset } = document.documentElement;
dataset['script'] = '';
addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLScriptElement && target.type === 'module') delete dataset['script'];
  },
  true, // The event of an element that cannot load does not bubble.
);
