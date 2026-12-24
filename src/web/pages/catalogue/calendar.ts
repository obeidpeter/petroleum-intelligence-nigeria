// The calendar that the strips of months share. A strip has room for a few years. A record that
// begins earlier says so in words, and its own page has more strips.
import { parsePeriod, toPeriod } from '../../../shared/periods.ts';

/** The first and the last month of a strip: whole years. */
export interface Calendar {
  from: string;
  to: string;
}

const years = 6;

/** The strip that ends with the year of this month. */
export function calendarTo(period: string): Calendar {
  const { year } = parsePeriod(period);
  return { from: toPeriod(year - years + 1, 1), to: toPeriod(year, 12) };
}

/** As many strips as a record needs, all of the same length, the oldest first. */
export function calendarsFor(first: string, last: string): Calendar[] {
  const calendars = [calendarTo(last)];
  for (;;) {
    const [{ from }] = calendars as [Calendar];
    if (from <= first) return calendars;
    const { year } = parsePeriod(from);
    // Months are only written from 1950 on.
    const end = toPeriod(year - 1, 12);
    const start = toPeriod(Math.max(1950, year - years), 1);
    calendars.unshift({ from: start, to: end });
  }
}
