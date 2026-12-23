// The worker works out freshness, next dates and days left for the day of the request. The Back
// button can show a page as it was left, without asking the worker, and a tab can stay open for
// days. After midnight both would show yesterday's. Then the page is loaded again.
import { dateInLagos } from '../../../shared/today.ts';
import { hasTyped } from '../typed.ts';

export default function refreshKeptPages(): void {
  const written = document.documentElement.dataset['today'] ?? '';
  // The clock of the reader can be a day ahead. Then only a day that begins from now on counts.
  const opened = dateInLagos(new Date());

  addEventListener('pageshow', ({ persisted }) => {
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const isKept = persisted || visit?.type === 'back_forward';
    // Loading again is another type of visit, so this cannot go round in circles, whatever the
    // clock of the reader says.
    if (isKept && dateInLagos(new Date()) > written) location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    const today = dateInLagos(new Date());
    if (document.visibilityState !== 'visible' || today <= opened || today <= written) return;
    // What the reader has typed would be lost, so the reader decides.
    const offer = document.querySelector<HTMLElement>('[data-new-day]');
    if (offer && hasTyped(document)) offer.hidden = false;
    else location.reload();
  });
  document.querySelector('[data-load-again]')?.addEventListener('click', () => location.reload());
}
