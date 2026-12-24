import { calendarFiles, hasDate, nextDates, type EventDate } from '../../../shared/calendar.ts';
import { datedItem, nextFew, timesOf } from '../../lib/dates.ts';
import { entriesOf } from '../../lib/entries.ts';
import { dateKinds } from '../../lib/labels.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageModule, PageRequest } from '../../lib/page.ts';
import { readQuery } from '../../lib/query.ts';
import type { RecordOf, Site } from '../../lib/site.ts';
import { linkTerms } from '../../lib/term-links.ts';
import { toTitle } from '../../lib/text.ts';
import { CalendarPage, type CalendarProps, type Entry, type Month } from './calendar.tsx';
import { filters, kinds } from './parameters.ts';

type Event = RecordOf<'calendar'>;

/** How many dates stand in the short list at the top. */
const nextOnes = 6;

const oftenNames = { monthly: 'Every month', quarterly: 'Every quarter' } as const;

function load({ site, query, today, fileSize }: PageRequest): CalendarProps {
  const { values, notices } = readQuery(query, filters);
  const { kind } = values;
  const events = site.calendar.filter((event) => !kind || event.kind === kind);

  const times = timesOf(events, { from: today })
    .map((time) => ({ ...time, day: dayOf(time.when, today) }))
    // By the last day in time, which is earlier than the date when the rule says "before".
    .sort((a, b) => compare(a.day, b.day));
  const first = times.filter(({ isLater }) => !isLater);

  // What the year ahead does not show: a day after it, no day at all, or one that is over.
  const shown = new Set(first.map(({ event }) => event.id));
  const others = events.filter(({ id }) => !shown.has(id));
  const isAhead = (event: Event) => nextDates(event, today).length > 0;
  const later = others.filter(isAhead);
  const rules = others.filter((event) => !hasDate(event));
  const passed = others
    .filter((event) => hasDate(event) && !isAhead(event))
    .sort((a, b) => compare(b.date ?? '', a.date ?? ''));

  const toEntry = entryMaker(
    site,
    [...first.map(({ event }) => event), ...[later, rules, passed].flat()],
    today,
  );
  const months = new Map<string, Month>();
  for (const { event, when, isLater, day } of times) {
    const period = day.slice(0, 7);
    const month = months.get(period) ?? { period, entries: [], again: [] };
    if (!isLater) month.entries.push(toEntry(event, when));
    else {
      const last = month.again.at(-1);
      const line = last?.day === day ? last : { day, events: [] };
      line.events.push({ id: event.id, title: event.title });
      if (line !== last) month.again.push(line);
    }
    months.set(period, month);
  }
  return {
    ...{ kind, notices, today },
    total: site.calendar.length,
    found: events.length,
    next: nextFew(times, nextOnes).map(({ id, event, when }) => ({
      ...toEntry(event, when),
      ...{ id, first: event.id, important: event.date !== undefined },
    })),
    months: [...months.values()],
    often: (['monthly', 'quarterly'] as const).flatMap((often) => {
      const own = first.filter(({ event }) => event[often]);
      return own.length
        ? [
            {
              term: oftenNames[often],
              events: own.map(({ event: { id, title } }) => ({ id, title })),
            },
          ]
        : [];
    }),
    later: later.map((event) => toEntry(event, nextDates(event, today)[0])),
    rules: rules.map((event) => toEntry(event)),
    passed: passed.map((event) => toEntry(event, nextDates(event, '')[0])),
    files: filesOf(site, fileSize),
    // The event with the oldest review decides how old the calendar is.
    reviewedOn: site.calendar.map(({ reviewedOn }) => reviewedOn).reduce(earlier),
  };
}

/** Everything in one file, and a file for each kind, which some readers do not want at all. */
const filesOf = (site: Site, sizeOf: PageRequest['fileSize']): CalendarProps['files'] => [
  { name: 'All dates', href: calendarFiles.all, bytes: sizeOf(calendarFiles.all) },
  ...kinds
    .filter((kind) => site.calendar.some((event) => event.kind === kind && hasDate(event)))
    .map((kind) => ({ name: dateKinds[kind].all, href: calendarFiles.ofKind(kind) }))
    .map((file) => ({ ...file, bytes: sizeOf(file.href) })),
];

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** The day that decides where an entry stands. One of several days that has begun stands at today. */
const dayOf = ({ date, endDate, lastSafeDay }: EventDate, today: string) =>
  endDate ? (date > today ? date : today) : lastSafeDay;

/**
 * Entries with what only this page shows: links in the text, the rule in the guide, the file. The
 * events stand in the order of the page, because a term has its link where it is used first.
 */
function entryMaker(site: Site, inOrder: readonly Event[], today: string) {
  const texts = linkTerms(
    site,
    inOrder.map(({ text }) => text),
  );
  const textOf = new Map(inOrder.map(({ id }, index) => [id, texts[index]]));
  return (event: Event, when?: EventDate): Entry => {
    const topics = (event.guide ?? []).map((id) => site.get('guide', id));
    const tables = new Set((event.fees ?? []).map(({ table }) => `fees/${table}`));
    return {
      ...datedItem(site, event, when, today),
      note: undefined,
      title: event.title,
      text: textOf.get(event.id) ?? [],
      links: [
        ...topics.map(({ id, title }) => ({ to: `guide/${id}`, label: `Guide: ${title}` })),
        ...[...tables].map((to) => ({ to, label: linkLabel(site, to) })),
      ],
      ...(when && when.lastSafeDay >= today
        ? { file: { href: calendarFiles.ofEvent(event.id), label: 'Add to your calendar' } }
        : {}),
    };
  };
}

export default {
  id: 'calendar',
  paths: ['/calendar'],
  nav: { order: 60, place: 'menu' },
  load,
  head: ({ kind, found, total }) => ({
    title: toTitle(
      kind
        ? `Calendar: ${dateKinds[kind].all.toLowerCase()}`
        : 'Calendar of dates in Nigerian oil and gas',
    ),
    description: kind
      ? `${found} of ${total} dates of the calendar, with the days left, who has to act and the document that sets each day.`
      : 'What has to be filed or paid next in Nigerian oil and gas, with the days left, who has to act, the document that sets each day, and files for your calendar.',
  }),
  component: CalendarPage,
  addresses: () => ['/calendar'],
  examples: () => kinds.map((kind) => `/calendar?kind=${kind}`),
  search: (site) => entriesOf(site, 'calendar'),
} satisfies PageModule<CalendarProps>;
