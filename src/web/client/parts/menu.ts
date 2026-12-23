// The menu is a <details> and opens without this. Here it gets what readers expect of a menu: the
// focus moves in, Escape closes it and gives the focus back, and so does a press elsewhere.
export default function startMenu(): void {
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details[data-menu]'))
    addKeys(menu);
}

function addKeys(menu: HTMLDetailsElement) {
  const button = menu.querySelector('summary');
  if (!button) return;

  // A press of Enter or the space bar is a click as well. The browser would open the menu a moment
  // after it, and a key that the reader presses in between would find the focus on the button.
  button.addEventListener('click', (event) => {
    event.preventDefault();
    menu.open = !menu.open;
    // Without preventScroll a phone would jump, although the menu is at the top.
    if (menu.open) menu.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    event.preventDefault();
    menu.open = false;
    button.focus();
  });
  menu.addEventListener('focusout', ({ relatedTarget }) => {
    // Without a target the window has lost the focus, or the press was on text of the menu.
    if (relatedTarget instanceof Node && !menu.contains(relatedTarget)) menu.open = false;
  });
  document.addEventListener('pointerdown', ({ target }) => {
    if (target instanceof Node && !menu.contains(target)) menu.open = false;
  });
  // The Back button can show the page as it was left.
  addEventListener('pagehide', () => (menu.open = false));
}
