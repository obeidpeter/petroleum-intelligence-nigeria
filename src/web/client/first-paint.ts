// Runs before anything is drawn, so that a page never flashes in the wrong theme. The build makes a
// small file of it, because the security policy allows no script in the page itself.
const root = document.documentElement;

/** "light" or "dark" when the reader has picked one. The theme button writes it. */
function readTheme(): string | null {
  try {
    return localStorage.getItem('theme');
  } catch {
    return null; // The browser keeps nothing for this site.
  }
}

function applyTheme() {
  const theme = readTheme();
  if (theme === 'light' || theme === 'dark') root.dataset['theme'] = theme;
  else delete root.dataset['theme'];
}

applyTheme();
// The Back button can show a page as it was left, and the theme may have changed since.
addEventListener('pageshow', applyTheme);

// Controls that need a script are shown from now on. See components/island/island.css.
root.dataset['script'] = '';
addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLScriptElement && target.type === 'module')
      delete root.dataset['script'];
  },
  true, // The event of an element that cannot load does not bubble.
);
