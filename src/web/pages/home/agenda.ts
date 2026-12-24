// What comes next and what is new on the site.
import type { DatedItem } from '../../components/dated-list/dated-list.tsx';
import { datedItems } from '../../lib/dates.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { Site } from '../../lib/site.ts';

/** How many entries each list has. */
const [mostDates, mostChanges] = [5, 3];

/** An entry whose title is plain text. The page makes a link of it. */
export type Entry = DatedItem & { title: string };

/** The next dates of the calendar. An event that comes round has one entry, for its next time. */
export function datesAhead(site: Site, today: string): Entry[] {
  const events = new Map(site.calendar.map((event) => [event.id, event]));
  return datedItems(site, site.calendar, { from: today })
    .flatMap((item) => {
      // Later times of an event have an id of their own.
      const event = events.get(item.id);
      return event ? [{ item, event, day: lastDay(item.when, today) }] : [];
    })
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .slice(0, mostDates)
    .map(({ item, event }) => ({
      ...{ id: item.id, when: item.when, title: event.title, sources: item.sources },
      ...(item.who ? { who: item.who } : {}),
      ...(item.certainty ? { certainty: item.certainty } : {}),
    }));
}

/**
 * The last day in time, which is earlier than the date when a rule says "before". The calendar has
 * the same order. An event of several days that has begun stands at today.
 */
function lastDay(when: Entry['when'], today: string): string {
  if (typeof when === 'string') return '';
  const { date, endDate, lastSafeDay } = when;
  if (!endDate) return lastSafeDay;
  return date > today ? date : today;
}

/** The newest changes, each with the first page that it is about. Their own page has the texts. */
export const newestChanges = (site: Site): Entry[] =>
  site.changes.slice(0, mostChanges).map(({ id, date, title, links = [] }) => ({
    ...{ id, when: date, title, sources: [] },
    links: links.slice(0, 1).map((to) => ({ to, label: linkLabel(site, to) })),
  }));
