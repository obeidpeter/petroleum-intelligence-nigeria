// When an event of the calendar comes round. A date is written as YYYY-MM-DD and has no time zone.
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

export type Timing = Pick<Entity.Event, 'date' | 'endDate' | 'yearly' | 'monthly' | 'deadline'>;

/** The files for calendar programs, which src/data/publish/calendar/ writes. */
export const calendarFiles = {
  all: '/data/v1/calendar/all.ics',
  ofKind: (kind: Entity.Event['kind']) => `/data/v1/calendar/kinds/${kind}.ics` as const,
  ofEvent: (id: string) => `/data/v1/calendar/${id}.ics` as const,
} as const;

/** False for an event that has only a rule. It has no place in a month and no file. */
export const hasDate = ({ date, yearly, monthly }: Timing): boolean =>
  Boolean(date ?? yearly ?? monthly);

/**
 * The next dates of an event, from a given day on. A date is left out once its last safe day has
 * passed. An event with a fixed date has one date at most, and an event with only a rule has none.
 */
export function nextDates(event: Timing, from: string, count = 1): EventDate[] {
  const { date, endDate, yearly, monthly, deadline } = event;
  const toEventDate = (day: string, end?: string): EventDate => ({
    date: day,
    ...(end ? { endDate: end } : {}),
    lastSafeDay: deadline === 'before' ? addDays(end ?? day, -1) : (end ?? day),
  });
  const isAhead = ({ lastSafeDay }: EventDate) => lastSafeDay >= from;

  if (date) return [toEventDate(date, endDate)].filter(isAhead).slice(0, count);
  const step = yearly ? 12 : 1;
  const day = yearly ? Number(yearly.slice(3)) : monthly?.day;
  if (day === undefined) return [];
  const first = yearly ? `${from.slice(0, 4)}-${yearly.slice(0, 2)}` : from.slice(0, 7);
  // The first of these may be over, so one more than asked for is always enough.
  return Array.from({ length: count + 1 }, (_, index) =>
    toEventDate(dayIn(addMonths(first, index * step), day)),
  )
    .filter(isAhead)
    .slice(0, count);
}

/** A day of a month. A shorter month gives its last day. */
const dayIn = (period: string, day: number) =>
  `${period}-${String(Math.min(day, daysInMonth(period))).padStart(2, '0')}`;

/** So many days after a day, or before it when the number is negative. */
export function addDays(date: string, days: number): string {
  const time = new Date(date);
  time.setUTCDate(time.getUTCDate() + days);
  return time.toISOString().slice(0, 10);
}

/** The days from one day to another: 1 from today to tomorrow, and 0 on the same day. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
