// Runs before anything is drawn, so that a page never flashes in the wrong theme. The build makes a
// small file of it, because the security policy allows no script in the page itself.
import { applyTheme } from './theme.ts';

applyTheme();
// The Back button can show a page as it was left, and the theme may have changed since.
addEventListener('pageshow', applyTheme);

// Controls that need a script are shown from now on. See components/island/island.css.
const { dataset } = document.documentElement;
dataset['script'] = '';
// Without the main script they would do nothing, and the forms would have no buttons. It may not
// arrive, or it may stop with an error. It has had its turn when the page is complete, and on a slow
// line the reader does not wait for longer than this. When it runs after all, it puts the mark back.
const patience = 5000;
const checkMain = () => {
  if (dataset['script'] !== 'runs') delete dataset['script'];
};
addEventListener('DOMContentLoaded', checkMain);
setTimeout(checkMain, patience);
addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLScriptElement && target.type === 'module') checkMain();
  },
  true, // The event of an element that cannot load does not bubble.
);
