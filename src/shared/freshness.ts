// Whether the figures of a series are as new as they can be. The answer depends on today's date, so
// it is worked out when it is shown and never stored.
import { addMonths, daysInMonth } from './periods.ts';

/** A publisher that is this many days behind its usual delay is late. */
const patience = 14;

export interface Expected {
  /** The first month without a figure, after the last one that has one. */
  period: string;
  /** The day by which its figure usually appears. */
  on: string;
}

export interface Freshness {
  /**
   * up-to-date: the next month is not expected yet. due: it can appear any day. late: it should
   * have appeared.
   */
  state: 'up-to-date' | 'due' | 'late';
  next: Expected;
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

/** The month after the latest one, and the day by which the publisher usually has it out. */
export function nextExpected(latest: string, lagDays: number): Expected {
  const period = addMonths(latest, 1);
  return { period, on: addDays(`${period}-${daysInMonth(period)}`, lagDays) };
}

/** Today is a date (YYYY-MM-DD). */
export function freshnessOf(latest: string, lagDays: number, today: string): Freshness {
  const next = nextExpected(latest, lagDays);
  if (today < next.on) return { state: 'up-to-date', next };
  return { state: today <= addDays(next.on, patience) ? 'due' : 'late', next };
}

/** The day this many days later, or earlier for a negative number. */
export function addDays(date: string, count: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
}
