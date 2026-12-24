// When an event of the calendar comes round. A date is written as YYYY-MM-DD and has no time zone.
import { addDays } from './freshness.ts';
import { addMonths, daysInMonth } from './periods.ts';
import type { Entity } from './types.ts';

export interface EventDate {
  /** The day that the rule names. */
  date: string;
  /** The last day of an event that takes several. */
  endDate?: string;
  /** The last day on which it is not too late: the day before when the rule says "before". */
  lastSafeDay: string;
}

export type Timing = Pick<
  Entity.Event,
  'date' | 'endDate' | 'yearly' | 'quarterly' | 'monthly' | 'deadline'
>;

/** The files for calendar programs, which src/data/publish/calendar/ writes. */
export const calendarFiles = {
  all: '/data/v1/calendar/all.ics',
  ofKind: (kind: Entity.Event['kind']) => `/data/v1/calendar/kinds/${kind}.ics` as const,
  ofEvent: (id: string) => `/data/v1/calendar/${id}.ics` as const,
} as const;

/** False for an event that has only a rule. It has no place in a month and no file. */
export const hasDate = ({ date, yearly, quarterly, monthly }: Timing): boolean =>
  Boolean(date ?? yearly ?? quarterly ?? monthly);

/**
 * The next dates of an event, from a given day on. A date is left out once its last safe day has
 * passed. An event with a fixed date has one date at most, and an event with only a rule has none.
 */
export function nextDates(event: Timing, from: string, count = 1): EventDate[] {
  const { date, endDate, deadline } = event;
  const toEventDate = (day: string, end?: string): EventDate => ({
    date: day,
    ...(end ? { endDate: end } : {}),
    lastSafeDay: deadline === 'before' ? addDays(end ?? day, -1) : (end ?? day),
  });
  const isAhead = ({ lastSafeDay }: EventDate) => lastSafeDay >= from;

  if (date) return [toEventDate(date, endDate)].filter(isAhead).slice(0, count);
  if (!hasDate(event)) return [];
  // The first of these may be over, so one more than asked for is always enough.
  return Array.from({ length: count + 1 }, (_, index) => toEventDate(dayOf(event, from, index)))
    .filter(isAhead)
    .slice(0, count);
}

/** The day of an event in the year, the quarter or the month of a date, or in a later one. */
function dayOf({ yearly, quarterly, monthly }: Timing, date: string, later: number): string {
  const january = `${date.slice(0, 4)}-01`;
  if (typeof yearly === 'string') {
    const month = addMonths(january, 12 * later + Number(yearly.slice(0, 2)) - 1);
    return dayIn(month, Number(yearly.slice(3)));
  }
  if (yearly) return addDays(`${addMonths(january, 12 * later)}-01`, yearly.day - 1);
  if (quarterly) {
    const { day } = quarterly;
    const past = (Number(date.slice(5, 7)) - 1) % 3;
    const month = addMonths(date.slice(0, 7), 3 * later - past);
    // A negative number counts back from the first day of the next quarter.
    return day > 0 ? dayIn(month, day) : addDays(`${addMonths(month, 3)}-01`, day);
  }
  return dayIn(addMonths(date.slice(0, 7), later), monthly?.day ?? 1);
}

/** A day of a month. A shorter month gives its last day. */
const dayIn = (period: string, day: number) =>
  `${period}-${String(Math.min(day, daysInMonth(period))).padStart(2, '0')}`;
