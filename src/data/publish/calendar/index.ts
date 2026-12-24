// The dates of the calendar for calendar programs: calendar/all.ics, one file for each kind and one
// for each event. An event that has only a rule has no day to stand on, so it is left out.
import { calendarFiles, hasDate, nextDates, type EventDate } from '../../../shared/calendar.ts';
import { formatDate, formatLocator } from '../../../shared/format.ts';
import type { Entity, SiteData } from '../../../shared/types.ts';
import { publishedAt, type Publication } from '../publication.ts';
import { toCalendar, type CalendarEntry } from './icalendar.ts';

type Event = Entity.Event;

const pathOf = (file: string) => file.slice(publishedAt.length);
const name = 'Nigerian oil and gas dates';

export default ((data) => {
  const events = data.calendar
    .filter(hasDate)
    .map((event) => ({ event, entries: entriesOf(data, event) }));
  const kinds = [...new Set(events.map(({ event }) => event.kind))];
  const ofAll = (chosen: typeof events) => chosen.flatMap(({ entries }) => entries);
  return {
    [pathOf(calendarFiles.all)]: toCalendar(name, ofAll(events)),
    ...Object.fromEntries(
      kinds.map((kind) => [
        pathOf(calendarFiles.ofKind(kind)),
        toCalendar(
          `${name}: ${kindNames[kind]}`,
          ofAll(events.filter(({ event }) => event.kind === kind)),
        ),
      ]),
    ),
    ...Object.fromEntries(
      events.map(({ event, entries }) => [
        pathOf(calendarFiles.ofEvent(event.id)),
        toCalendar(event.title, entries),
      ]),
    ),
  };
}) satisfies Publication;

const kindNames: Record<Event['kind'], string> = {
  filing: 'reports and returns',
  levy: 'levies and funds',
  licensing: 'licensing round',
  publication: 'publications and decisions',
};

/** One entry for most events. It stands on the last day that is in time. */
function entriesOf(data: SiteData, event: Event): CalendarEntry[] {
  const { id, title, certainty, reviewedOn } = event;
  const confirmed = certainty === 'confirmed';
  const about = {
    stamp: reviewedOn,
    title: confirmed ? title : `${title} (expected)`,
    text: describe(data, event),
    confirmed,
  };
  if (event.date)
    return nextDates(event, '').map(({ date, endDate, lastSafeDay }) => ({
      uid: uidOf(id),
      ...about,
      from: endDate ? date : lastSafeDay,
      to: lastSafeDay,
    }));

  // A series starts on its first day after the review, so the file changes only with the record.
  const ahead = nextDates(event, reviewedOn, 13);
  return rulesOf(event).map(({ rule, name = '', fits = () => true }) => {
    const first = ahead.find(fits);
    if (!first) throw new RangeError(`${id}: no day of a year fits "${rule}"`);
    return {
      uid: uidOf(id + name),
      ...about,
      from: first.lastSafeDay,
      to: first.lastSafeDay,
      rule,
    };
  });
}

const uidOf = (name: string) => `${name}@petroleum-intelligence-nigeria`;

interface Rule {
  rule: string;
  /** For an event that needs several rules. */
  name?: string;
  /** Which days of the event the rule is for. */
  fits?: (when: EventDate) => boolean;
}

const isInFebruary = ({ lastSafeDay }: EventDate) => lastSafeDay.slice(5, 7) === '02';
const endOfFebruary = 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1';

/**
 * How the last day in time comes round. Where a plain day of the month is enough, the rule has
 * nothing else, because some programs know only the plain rules.
 */
function rulesOf({ yearly, quarterly, monthly, deadline }: Event): Rule[] {
  const isBefore = deadline === 'before';
  if (typeof yearly === 'object') {
    // 1 January has no day before it in its year, and -1 is the last day of a year.
    const day = isBefore ? yearly.day - 1 || -1 : yearly.day;
    return [{ rule: `FREQ=YEARLY;BYYEARDAY=${day}` }];
  }
  // One for each quarter, because its day is not the same day of the month in all four.
  if (quarterly)
    return [1, 2, 3, 4].map((quarter) => ({
      rule: 'FREQ=YEARLY',
      name: `-quarter-${quarter}`,
      fits: ({ date }) => Math.ceil(Number(date.slice(5, 7)) / 3) === quarter,
    }));
  if (yearly === '02-29')
    return [{ rule: isBefore ? 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-2' : endOfFebruary }];
  if (yearly) return [{ rule: isBefore && yearly === '03-01' ? endOfFebruary : 'FREQ=YEARLY' }];

  const day = monthly?.day ?? 1;
  if (day === (isBefore ? 1 : 31)) return [{ rule: 'FREQ=MONTHLY;BYMONTHDAY=-1' }];
  if (day <= 28) return [{ rule: `FREQ=MONTHLY;BYMONTHDAY=${isBefore ? day - 1 : day}` }];
  // February has no 30th, and a rule leaves out the months that do not have its day.
  if (day === 30 && !isBefore)
    return [
      { rule: 'FREQ=MONTHLY;BYMONTHDAY=30', fits: (when) => !isInFebruary(when) },
      { rule: endOfFebruary, name: '-february', fits: isInFebruary },
    ];
  // The last of these days that the month has, or the one before it.
  const days = [27, 28, 29, 30, 31].filter((item) => item <= day);
  return [{ rule: `FREQ=MONTHLY;BYMONTHDAY=${days.join(',')};BYSETPOS=${isBefore ? -2 : -1}` }];
}

/** What the reader needs when the entry comes up, far away from this site. */
function describe(data: SiteData, event: Event): string {
  const { text, appliesTo, rule, deadline, certainty, cites, reviewedOn } = event;
  const facts = [
    appliesTo && `For: ${appliesTo}`,
    rule && `How the day is set: ${rule}`,
    deadline === 'before' &&
      'The document says "before" a day. This entry stands on the day before it, the last one in time.',
    certainty === 'expected' &&
      'This day is expected. It can still change, or the document leaves a doubt.',
  ];
  const sources = cites.map(({ source, locator }) => {
    const { shortLabel, url } = data.sources.find(({ id }) => id === source) ?? {};
    return `${shortLabel}${locator ? `, ${formatLocator(locator)}` : ''}: ${url}`;
  });
  return [
    text,
    facts.filter(Boolean).join('\n'),
    `Sources:\n${sources.join('\n')}`,
    `General information, not legal advice. Checked on ${formatDate(reviewedOn)}. Rules and dates change, so check the source before you rely on the day.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
