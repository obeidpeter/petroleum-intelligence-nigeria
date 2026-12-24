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

type Timing = Pick<Entity.Event, 'date' | 'endDate' | 'yearly' | 'monthly' | 'deadline' | 'rule'>;

/** "Within 30 days of the end of each quarter", "30 days before the first day of each quarter". */
const eachQuarter = /(\d+) days (of the end|before the first day) of each quarter/;

/** "Within 90 days of the end of each calendar year": the day differs in a leap year. */
const eachYear = /(\d+) days of the (?:end of each calendar|beginning of each) year/;

/**
 * The next dates of an event, from a given day on. A date is left out once its last safe day has
 * passed. An event with a fixed date has one date at most, unless its rule counts the days of every
 * year. Of the events with only a rule, those with a day in each quarter have dates.
 */
export function nextDates(event: Timing, from: string, count = 1): EventDate[] {
  const { date, endDate, yearly, monthly, deadline, rule = '' } = event;
  const toEventDate = (day: string, end?: string): EventDate => ({
    date: day,
    ...(end ? { endDate: end } : {}),
    lastSafeDay: deadline === 'before' ? addDays(end ?? day, -1) : (end ?? day),
  });
  const isAhead = ({ lastSafeDay }: EventDate) => lastSafeDay >= from;

  const [, dayOfYear] = eachYear.exec(rule) ?? [];
  if (dayOfYear)
    return Array.from({ length: count + 1 }, (_, index) =>
      toEventDate(addDays(`${Number(from.slice(0, 4)) + index}-01-01`, Number(dayOfYear) - 1)),
    )
      .filter(isAhead)
      .slice(0, count);
  if (date) return [toEventDate(date, endDate)].filter(isAhead).slice(0, count);
  const [, days, side] = eachQuarter.exec(rule) ?? [];
  if (days)
    return Array.from({ length: 4 * count + 8 }, (_, index) => {
      const quarter = `${addMonths(`${from.slice(0, 4)}-01`, index * 3)}-01`;
      return toEventDate(
        addDays(quarter, side === 'of the end' ? Number(days) - 1 : -Number(days)),
      );
    })
      .filter(isAhead)
      .slice(0, count);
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
