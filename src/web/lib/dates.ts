// Turns events of the calendar into the entries of a DatedList, so that a date looks the same on
// every page that has it.
import { nextDates, type EventDate } from '../../shared/calendar.ts';
import { addMonths, periodRange } from '../../shared/periods.ts';
import type { DatedItem } from '../components/dated-list/dated-list.tsx';
import { citedSource } from './cites.ts';
import { dateKinds } from './labels.ts';
import type { RecordOf, Site } from './site.ts';

type Event = RecordOf<'calendar'>;

/**
 * One event as an entry, on a date from nextDates(). Without a date the entry has the rule in its
 * place, for an event whose day only a rule sets.
 */
export function datedItem(site: Site, event: Event, when?: EventDate): DatedItem {
  const { id, title, text, appliesTo, rule, kind, certainty, cites } = event;
  return {
    id,
    when: when ?? rule ?? 'No date is set',
    title,
    ...(appliesTo ? { who: appliesTo } : {}),
    note: text,
    ...(when && rule ? { rule } : {}),
    kind: dateKinds[kind].one,
    // Without a day there is nothing to be sure of.
    ...(when ? { certainty } : {}),
    sources: cites.map((cite) => citedSource(site, cite)),
  };
}

interface Span {
  /** The first day, usually today. */
  from: string;
  /** The last day. A year after the first one when left out. */
  to?: string;
  /** How many entries there is room for. */
  most?: number;
}

/** One time of an event. */
export interface EventTime {
  /** The id of the event for its first time, so that links find it. Later ones have the day too. */
  id: string;
  event: Event;
  when: EventDate;
  /** True for every time but the first. */
  isLater: boolean;
}

/** Every time of these events from one day to another, the next one first. */
export function timesOf(
  events: readonly Event[],
  { from, to = aYearAfter(from) }: Omit<Span, 'most'>,
): EventTime[] {
  const months = periodRange(from.slice(0, 7), to.slice(0, 7)).length;
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1;
  return events
    .flatMap((event) =>
      nextDates(event, from, event.monthly ? months : years)
        .filter(({ date }) => date <= to)
        .map((when, index) => ({
          ...{ event, when, isLater: index > 0 },
          id: index > 0 ? `${event.id}-${when.date}` : event.id,
        })),
    )
    .sort((a, b) => compare(a.when.date, b.when.date) || compare(a.event.id, b.event.id));
}

/**
 * Every date of these events from one day to another as the entries of a list. An event that comes
 * round has an entry for each time.
 */
export const datedItems = (
  site: Site,
  events: readonly Event[],
  { most = Infinity, ...span }: Span,
): DatedItem[] =>
  timesOf(events, span)
    .slice(0, most)
    .map(({ id, event, when }) => ({ ...datedItem(site, event, when), id }));

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The day before the same day of the next year, so that a yearly event has one entry. */
const aYearAfter = (date: string) => {
  const day = new Date(`${addMonths(date.slice(0, 7), 12)}-01T00:00:00Z`);
  day.setUTCDate(Number(date.slice(8)) - 1);
  return day.toISOString().slice(0, 10);
};
