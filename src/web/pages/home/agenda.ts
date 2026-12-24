// What comes next and what is new on the site.
import type { EventDate } from '../../../shared/calendar.ts';
import type { DatedItem } from '../../components/dated-list/dated-list.tsx';
import { datedItem, nextFew, timesOf } from '../../lib/dates.ts';
import type { Site } from '../../lib/site.ts';

/** How many entries each list has. */
const [mostDates, mostChanges] = [5, 3];

/** An entry whose title is plain text. The page makes a link of it. */
export type Entry = DatedItem & { title: string };

/** The next dates of the calendar. An event that comes round has one entry, for its next time. */
export function datesAhead(site: Site, today: string): Entry[] {
  const times = timesOf(site.calendar, { from: today })
    .filter(({ isLater }) => !isLater)
    .map((time) => ({ ...time, day: lastDay(time.when, today) }))
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return nextFew(times, mostDates).map(({ event, when }) => {
    const { id, who, certainty, sources } = datedItem(site, event, when, today);
    return {
      ...{ id, when, title: event.title, sources },
      ...(who ? { who } : {}),
      ...(certainty ? { certainty } : {}),
      ...(event.date ? { important: true } : {}),
    };
  });
}

/**
 * The last day in time, which is earlier than the date when a rule says "before". The calendar has
 * the same order. An event of several days that has begun stands at today.
 */
function lastDay({ date, endDate, lastSafeDay }: EventDate, today: string): string {
  if (!endDate) return lastSafeDay;
  return date > today ? date : today;
}

/** The newest changes. Their own page has the texts, and links to what is new. */
export const newestChanges = (site: Site): Entry[] =>
  site.changes
    .slice(0, mostChanges)
    .map(({ id, date, title }) => ({ id, when: date, title, sources: [] }));
