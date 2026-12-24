// Whether the figures of a series are as new as they can be. The answer depends on today's date, so
// it is worked out when it is shown and never stored.
import { formatDate } from './format.ts';
import { addMonths, daysInMonth, formatPeriod } from './periods.ts';

/** A publisher that is this many days behind its usual delay is later than usual. */
const patience = 14;

/** How long after the end of a month its figure comes. */
export type Cadence =
  /** The figure usually appears within so many days. */
  | { lagDays: number }
  /** The publisher gives no fixed day. After so many days it is worth a look. */
  | { lookAfterDays: number };

export interface Expected {
  /** The first month without a figure, after the last one that has one. */
  period: string;
  /** The day by which its figure usually appears. Without a fixed day, the day for a look. */
  on: string;
}

export interface Freshness {
  /**
   * up-to-date: the next month is not expected yet. due: it can appear any day. late: it usually
   * appears earlier, which nobody can say of a publisher without a fixed day.
   */
  state: 'up-to-date' | 'due' | 'late';
  next: Expected;
  /** The publisher gives no fixed day, so no reader is told one. */
  hasNoDay?: true;
}

/** The last month that has a figure. */
export function latestPeriod(
  observations: readonly { period: string; value: number | null }[],
): string | undefined {
  // The oldest supported browsers have no findLast().
  for (let index = observations.length - 1; index >= 0; index--) {
    const row = observations[index];
    if (row && row.value !== null) return row.period;
  }
  return undefined;
}

export const hasFixedDay = (cadence: Cadence): cadence is { lagDays: number } =>
  'lagDays' in cadence;

/** The days until the usual day, or until the day for a look. */
export const daysOf = (cadence: Cadence): number =>
  hasFixedDay(cadence) ? cadence.lagDays : cadence.lookAfterDays;

/** For a figure that needs all of these: the longest delay, and no fixed day if one has none. */
export function slowest(cadences: readonly Cadence[]): Cadence {
  const days = Math.max(...cadences.map(daysOf));
  return cadences.every(hasFixedDay) ? { lagDays: days } : { lookAfterDays: days };
}

/** The month after the latest one, and the day so many days after its end. */
export function nextExpected(latest: string, days: number): Expected {
  const period = addMonths(latest, 1);
  return { period, on: addDays(`${period}-${daysInMonth(period)}`, days) };
}

/** Today is a date (YYYY-MM-DD). */
export function freshnessOf(latest: string, cadence: Cadence, today: string): Freshness {
  const next = nextExpected(latest, daysOf(cadence));
  const isDue = today >= next.on;
  if (!hasFixedDay(cadence)) return { state: isDue ? 'due' : 'up-to-date', next, hasNoDay: true };
  if (!isDue) return { state: 'up-to-date', next };
  return { state: today <= addDays(next.on, patience) ? 'due' : 'late', next };
}

/**
 * When the next month comes: "September 2026 is expected by 14 October 2026", "September 2026 is
 * expected any day: it usually appears by 14 October 2026", "September 2026 is later than usual: it
 * was expected by 14 October 2026" or, without a fixed day, "September 2026 is not out yet, and the
 * publisher gives no fixed day for it".
 */
export function describeNext({ state, next, hasNoDay }: Freshness): string {
  const [month, day] = [formatPeriod(next.period), formatDate(next.on)];
  if (hasNoDay) return `${month} is not out yet, and the publisher gives no fixed day for it`;
  switch (state) {
    case 'up-to-date':
      return `${month} is expected by ${day}`;
    case 'due':
      return `${month} is expected any day: it usually appears by ${day}`;
    case 'late':
      return `${month} is later than usual: it was expected by ${day}`;
  }
}

/** The same after the newest month: "August 2026 is the newest month with a figure. September …". */
export const describeFreshness = (latest: string, freshness: Freshness): string =>
  `${formatPeriod(latest)} is the newest month with a figure. ${describeNext(freshness)}.`;

/** The day this many days later, or earlier for a negative number. */
export function addDays(date: string, count: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
}
