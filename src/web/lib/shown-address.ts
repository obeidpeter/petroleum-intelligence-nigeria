// The address says what the page shows, also after the reader has changed a filter or a calculator.
// Whatever changes it does so here: the notices about the old address go, and the Back button finds
// out when the page shows something else than the address that it leads to.

const here = () => location.pathname + location.search;

let shown: string | undefined;

/** Starts to watch the Back and the Forward button. */
export function followHistory(): void {
  shown = here();
  // A link to a place on the page adds a step to the history. When a filter changes after that, the
  // step before it still has the old address, and the browser goes back to it without a new page.
  addEventListener('popstate', () => {
    if (here() !== shown) location.reload();
  });
}

/**
 * Puts an address of this page in the place of the one before, without a step in the history.
 * `names` are the parameters that the reader may have changed.
 */
export function showAddress(address: string, names: readonly string[]): void {
  history.replaceState(history.state, '', address);
  shown = here();
  replaceNotices(names);
}

/** Takes away what AddressNotice says about these parameters, or puts in what a newer page says. */
export function replaceNotices(names: readonly string[], page?: Document): void {
  const about = (root: Document) =>
    [...root.querySelectorAll<HTMLElement>('[data-notices] > [data-notice-about]')].filter(
      ({ dataset }) => names.includes(dataset['noticeAbout'] ?? ''),
    );
  for (const notice of about(document)) notice.remove();
  if (page) document.querySelector('[data-notices]')?.prepend(...about(page));
}
