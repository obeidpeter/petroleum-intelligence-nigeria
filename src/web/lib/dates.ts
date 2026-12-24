// Turns events of the calendar into the entries of a DatedList, so that a date looks the same on
// every page that has it.
import { nextDates, type EventDate } from '../../shared/calendar.ts';
import { formatDate } from '../../shared/format.ts';
import { addMonths, periodRange } from '../../shared/periods.ts';
import type { DatedItem } from '../components/dated-list/dated-list.tsx';
import { citedSource } from './cites.ts';
import { dateKinds, renewal } from './labels.ts';
import type { RecordOf, Site } from './site.ts';

type Event = RecordOf<'calendar'>;

/**
 * One event as an entry, on a date from nextDates(). Without a date the entry has the rule in its
 * place, for an event whose day only a rule sets.
 */
export function datedItem(
  site: Site,
  event: Event,
  when: EventDate | undefined,
  today: string,
): DatedItem {
  const { id, title, text, appliesTo, rule, kind, task, certainty, cites } = event;
  const late = stillPossible(event, today);
  return {
    id,
    when: when ?? rule ?? 'No date is set',
    title,
    ...(appliesTo ? { who: appliesTo } : {}),
    note: text,
    ...(late ? { late } : {}),
    ...(when && rule ? { rule } : {}),
    kind: task === 'renew' ? renewal : dateKinds[kind].one,
    // Without a day there is nothing to be sure of.
    ...(when ? { certainty } : {}),
    sources: cites.map((cite) => citedSource(site, cite)),
  };
}

/**
 * A renewal whose day of this year is over, for a licence that has not run out yet. The next day is
 * a year away, and only that one would leave the reader calm until it is too late.
 */
function stillPossible(event: Event, today: string): string | undefined {
  const [, end] = /\bthat end on (\d{1,2} [A-Z][a-z]+)\b/.exec(event.appliesTo ?? '') ?? [];
  if (!event.yearly || !end) return undefined;
  const year = today.slice(0, 4);
  const due = nextDates(event, `${year}-01-01`)[0]?.date;
  const lastDay = new Date(`${end} ${year} UTC`).toISOString().slice(0, 10);
  if (!due || due >= today || today > lastDay) return undefined;
  return `For a licence that ends on ${formatDate(lastDay)} the day was ${formatDate(due)}. Apply now.`;
}

/**
 * The first few of some dates in their order. The next one that comes only once is always among
 * them: what comes round every month would push the end of a licensing round off the list.
 */
export function nextFew<T extends { event: Event }>(times: readonly T[], most: number): T[] {
  const first = times.slice(0, most);
  const once = times.find(({ event }) => event.date);
  return !once || first.includes(once) ? first : [...first.slice(0, -1), once];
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
      nextDates(event, from, event.yearly ? years : months)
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
    .map(({ id, event, when }) => ({ ...datedItem(site, event, when, span.from), id }));

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The day before the same day of the next year, so that a yearly event has one entry. */
const aYearAfter = (date: string) => {
  const day = new Date(`${addMonths(date.slice(0, 7), 12)}-01T00:00:00Z`);
  day.setUTCDate(Number(date.slice(8)) - 1);
  return day.toISOString().slice(0, 10);
};
