// The worker works out freshness, next dates and days left for the day of the request. The Back
// button can show a page as it was left, without asking the worker, so after midnight it would show
// yesterday's. Then the page is loaded again.
import { dateInLagos } from '../../../shared/today.ts';

export default function refreshKeptPages(): void {
  addEventListener('pageshow', ({ persisted }) => {
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const isKept = persisted || visit?.type === 'back_forward';
    const written = document.documentElement.dataset['today'] ?? '';
    // Loading again is another type of visit, so this cannot go round in circles, whatever the
    // clock of the reader says.
    if (isKept && dateInLagos(new Date()) > written) location.reload();
  });
}
