// What needs a person, worked out from data/ and the date alone. docs/operations.md explains it.
import { findReferences } from '../../src/data/checks/references.ts';
import type { Data } from '../../src/data/schema.ts';
import { nextDates } from '../../src/shared/calendar.ts';
import {
  addDays,
  daysOf,
  freshnessOf,
  latestPeriod,
  type Cadence,
  type Freshness,
} from '../../src/shared/freshness.ts';
import { addMonths, daysInMonth } from '../../src/shared/periods.ts';
import type { Entity } from '../../src/shared/types.ts';
import { commandIn, guidePath } from './guides.ts';
import { documentType, listPageOf, whyByHand } from './publisher-files.ts';
import { isKeptOut, type KeepOut } from './visitor.ts';

/** Text and sources are looked at again after this many months. */
const reviewMonths = 6;
/** A map record is listed this many days before its review date. */
const reviewNotice = 30;
/** An expected date should be confirmed this many days before it. */
const confirmDays = 60;
/** After somebody has looked for a file that was not there, it is a task again after this many days. */
const lookAgain = 14;

export interface Due {
  today: string;
  /** What to load, the longest overdue first. */
  figures: DueFile[];
  /** Expected too, but somebody has just looked, and the publisher did not have them yet. */
  waiting: DueFile[];
  /** The next figures that will be expected. */
  next?: Pick<DueFile, 'title' | 'period' | 'on' | 'hasNoDay'>;
  dates: DueDate[];
  map: DueAsset[];
  pages: DuePage[];
  /** The most used ones first. */
  sources: DueSource[];
}

/** The next file of a publisher, and all that it brings. */
export interface DueFile {
  /** The extractor that reads it, or the source when no file was loaded yet. */
  id: string;
  title: string;
  state: 'due' | 'late';
  /** The month that is expected. Absent when the publisher has no schedule at all. */
  period?: string;
  /** The day by which it usually appears, or the day to look for a newer file. */
  on: string;
  /** The publisher gives no fixed day, so nothing says that the file is behind. */
  hasNoDay?: true;
  measures: Measure[];
  /** The page to download it from. */
  page: string;
  /** The record of the source, which holds the day of the last look. */
  file: string;
  /** When somebody last looked for the file, or loaded one. */
  lookedOn: string;
  /** Why only a person may download it. Absent when a script may do so too. */
  byHand?: string;
  /** The newer file is there already, but these tables were not made from it. */
  isLoaded?: true;
  /**
   * With placeholders for the names of the files, the address and the day. Without the name of an
   * extractor while no file was loaded, and then it lists them. Absent when only the guide can say.
   */
  command?: string;
  /** A page in docs/refresh/ about this file. */
  guide?: string;
}

export interface Measure {
  kind: 'series' | 'table';
  id: string;
  name: string;
  /** The last month with a figure. */
  latest: string;
}

export interface DueDate {
  id: string;
  title: string;
  /** passed: it has no next date. unconfirmed: it is near and only expected. */
  state: 'passed' | 'unconfirmed';
  date: string;
  file: string;
  /** Where to look for the date. */
  url: string;
}

export interface DueAsset {
  id: string;
  name: string;
  state: 'overdue' | 'soon';
  reviewBy: string;
  file: string;
}

export interface DuePage {
  kind: 'route' | 'guide section' | 'event' | 'fee table';
  id: string;
  title: string;
  reviewedOn: string;
  file: string;
}

export interface DueSource {
  id: string;
  title: string;
  checkedOn: string;
  /** The number of records that name it. */
  uses: number;
  url: string;
  /** The site is closed to automated tools, so the link check does not open it. */
  byHand: boolean;
  file: string;
}

export interface DueOptions {
  /** YYYY-MM-DD */
  today: string;
  keepOut: KeepOut[];
  /** The page in docs/refresh/ about the extractor, when there is one. */
  readGuide: (extractor: string) => string | undefined;
}

export function findDue(data: Data, options: DueOptions): Due {
  const { today, keepOut } = options;
  const files = listFiles(data, today);
  const isDue = (file: ExpectedFile) => file.state !== 'up-to-date';
  const due = files
    .filter(isDue)
    .sort((a, b) => compare(b.state, a.state) || compare(a.on, b.on))
    .map((file) => describeFile(file, options));
  const isWaiting = ({ isLoaded, lookedOn, on }: DueFile) =>
    !isLoaded && lookedOn >= on && today < addDays(lookedOn, lookAgain);
  const [next] = files.filter((file) => !isDue(file)).sort((a, b) => compare(a.on, b.on));
  return {
    today,
    figures: due.filter((file) => !isWaiting(file)),
    waiting: due.filter(isWaiting),
    ...(next && {
      next: {
        title: next.source.shortLabel,
        ...(next.period && { period: next.period }),
        on: next.on,
        ...(next.hasNoDay && { hasNoDay: next.hasNoDay }),
      },
    }),
    dates: findDates(data, today),
    map: findAssets(data, today),
    pages: findPages(data, today),
    sources: findSources(data, today, keepOut),
  };
}

/** Nothing needs a person. What waits for a publisher does not. */
export const isNothingDue = ({ figures, dates, map, pages, sources }: Due): boolean =>
  [figures, dates, map, pages, sources].every((list) => !list.length);

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// ---------- Figures ----------

interface ExpectedFile {
  source: Entity.Source;
  /** The file that the newest figures are from. Absent before the first load. */
  release: Entity.Release | undefined;
  state: Freshness['state'];
  period?: string;
  on: string;
  hasNoDay?: true;
  measures: Measure[];
  isLoaded?: true;
}

interface Member extends Measure {
  release: Entity.Release | undefined;
  source: Entity.Source;
}

/**
 * Every file that is expected to come again. The series that an extractor reads for one source come
 * from one file. When a file has been loaded and leaves out the newest month of a series, only the next file can bring
 * it, so the series with the newest month decide when that one is expected.
 */
function listFiles(data: Data, today: string): ExpectedFile[] {
  const releases = new Map(data.releases.map((release) => [release.id, release]));
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const originOf = (releaseId: string | undefined, sourceId: string) => {
    const release = releaseId === undefined ? undefined : releases.get(releaseId);
    return { release, source: sources.get(release?.source ?? sourceId) as Entity.Source };
  };

  const groups = new Map<string, (Member & { cadence: Cadence })[]>();
  for (const { id, shortName, source, observations, cadence } of data.series) {
    const latest = latestPeriod(observations);
    if (latest === undefined) continue;
    const origin = originOf(observations.find(({ period }) => period === latest)?.release, source);
    const key = keyOf(origin);
    const member = { kind: 'series' as const, id, name: shortName, latest, cadence, ...origin };
    groups.set(key, [...(groups.get(key) ?? []), member]);
  }
  const tables = data.tables
    .map((table): Member & { table: Entity.Table } => ({
      kind: 'table',
      id: table.id,
      name: table.shortTitle,
      latest: (table.asOf ?? table.covers?.to ?? '').slice(0, 7),
      table,
      ...originOf(table.release, table.source),
    }))
    .filter(({ source }) => !source.ended);

  const files: ExpectedFile[] = [];
  const placed = new Set<string>();
  for (const members of groups.values()) {
    const newest = members
      .map(({ latest }) => latest)
      .sort()
      .at(-1) as string;
    const leaders = members
      .filter(({ latest }) => latest === newest)
      .sort((a, b) => daysOf(a.cadence) - daysOf(b.cadence));
    const [lead] = leaders;
    if (!lead) continue;
    const { release, source } = lead;
    const expect = (latest: string) => toExpected(freshnessOf(latest, lead.cadence, today));
    const own = tables.filter((table) => table.release && keyOf(table) === keyOf(lead));
    for (const { id } of own) placed.add(id);
    const next = expect(newest);
    const behind = own.filter(({ latest }) => latest < newest);
    const [oldest] = behind.map(({ latest }) => latest).sort();
    if (next.state === 'up-to-date' && oldest !== undefined)
      files.push({ source, release, ...expect(oldest), measures: behind, isLoaded: true });
    files.push({ source, release, ...next, measures: [...members, ...own] });
  }

  const others = new Map<string, typeof tables>();
  for (const table of tables.filter(({ id }) => !placed.has(id))) {
    const key = keyOf(table);
    others.set(key, [...(others.get(key) ?? []), table]);
  }
  for (const members of others.values()) {
    const lead = members.toSorted((a, b) => compare(b.latest, a.latest))[0];
    if (lead) files.push({ ...lead, ...expectTable(lead, today), measures: members });
  }
  return files;
}

const keyOf = ({ release, source }: Pick<Member, 'release' | 'source'>): string =>
  `${release?.extractor ?? ''} ${source.id}`;

const toExpected = ({ state, next, hasNoDay }: Freshness) => ({
  state,
  ...next,
  ...(hasNoDay && { hasNoDay }),
});

/**
 * When the next version of a table can be expected. A table has no delay of its own, so the last
 * one counts: the days from the end of its month until the file is known to have been out. When
 * the publisher has no schedule, it is worth a look half a year after the last one.
 */
function expectTable(
  { latest, release, source, table }: Member & { table: Entity.Table },
  today: string,
): Pick<ExpectedFile, 'state' | 'period' | 'on'> {
  const months = monthsBetweenIssues(source.frequency ?? '');
  if (months === undefined) {
    const lookedOn = [table.checkedOn, source.checkedOn].sort().at(-1) as string;
    const on = addMonthsToDay(lookedOn, reviewMonths);
    return { state: today < on ? 'up-to-date' : 'due', on };
  }
  const end = `${latest}-${daysInMonth(latest)}`;
  const [wasOut = end] = [release?.publisherDate, source.publishedOn, release?.retrievedOn]
    .filter((day): day is string => day !== undefined && day >= end)
    .sort();
  const lagDays = (Date.parse(wasOut) - Date.parse(end)) / (24 * 60 * 60 * 1000);
  return toExpected(freshnessOf(addMonths(latest, months - 1), { lagDays }, today));
}

/** From the words of the source: "Monthly, around the 11th" is 1. */
function monthsBetweenIssues(frequency: string): number | undefined {
  if (/\bmonth/i.test(frequency)) return 1;
  if (/\bquarter/i.test(frequency)) return 3;
  return /\b(year|annual)/i.test(frequency) ? 12 : undefined;
}

function describeFile(file: ExpectedFile, { keepOut, readGuide }: DueOptions): DueFile {
  const { source, release, state, period, on, hasNoDay, measures, isLoaded } = file;
  const extractor = release?.extractor;
  const byHand = whyByHand(release, source, keepOut);
  const guide = extractor && readGuide(extractor);
  const command = release ? commandFor(release, guide, isLoaded) : 'npm run ingest';
  return {
    id: extractor ?? source.id,
    title: source.shortLabel,
    state: state === 'late' ? 'late' : 'due',
    ...(period && { period }),
    on,
    ...(hasNoDay && { hasNoDay }),
    measures: measures
      .filter(({ latest }) => !period || latest < period)
      .map(({ kind, id, name, latest }) => ({ kind, id, name, latest })),
    page: listPageOf(source),
    file: `data/sources/${source.id}.json`,
    lookedOn: [source.checkedOn, release?.retrievedOn ?? ''].sort().at(-1) as string,
    ...(byHand && { byHand }),
    ...(isLoaded && { isLoaded }),
    ...(command && { command }),
    ...(extractor && guide && { guide: guidePath(extractor) }),
  };
}

const types: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/json': '.json',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

/**
 * What to type once the files are there. The guide knows which ones belong together, and its command
 * is an example with an address and a day of its own.
 */
function commandFor(
  { extractor, fileUrl, mediaType }: Entity.Release,
  guide: string | undefined,
  isLoaded = false,
): string | undefined {
  const type = documentType(fileUrl);
  // An address without the name of a file always gives the newest one.
  const address = type ? '<address of the new file>' : fileUrl;
  const file = `~/Downloads/new-file${type ?? types[mediaType] ?? '.csv'}`;
  const command =
    guide === undefined
      ? `npm run ingest -- ${extractor} ${file} --url x --retrieved x`
      : commandIn(guide, extractor);
  const setOption = (text: string, name: string, value: string) =>
    text.replace(new RegExp(` --${name} (<[^>]*>|"[^"]*"|\\S+)`, 'g'), () =>
      // A file that was loaded before is known by its content.
      isLoaded ? '' : ` --${name} "${value}"`,
    );
  return (
    command && setOption(setOption(command, 'url', address), 'retrieved', '<day of the download>')
  );
}

// ---------- Dates and reviews ----------

/** The same day some months later, or the last day of a shorter month. */
function addMonthsToDay(date: string, count: number): string {
  const period = addMonths(date.slice(0, 7), count);
  const day = Math.min(Number(date.slice(8)), daysInMonth(period));
  return `${period}-${String(day).padStart(2, '0')}`;
}

function findDates(data: Data, today: string): DueDate[] {
  const urls = new Map(data.sources.map(({ id, url }) => [id, url]));
  const horizon = addDays(today, confirmDays);
  /** The licensing rounds that still have a date ahead. */
  const rounds = new Set(
    data.calendar.filter((event) => nextDates(event, today).length).map(({ round }) => round),
  );
  return data.calendar
    .flatMap((event): DueDate[] => {
      const { id, title, date, endDate, yearly, round, certainty, cites, reviewedOn } = event;
      const own = {
        id,
        title,
        file: `data/calendar/${id}.json`,
        url: urls.get(cites[0]?.source ?? '') ?? '',
      };
      const [next] = nextDates(event, today);
      // The timetable of a round is whole until the round is over, and then all of it is due.
      const isKept = round !== undefined && rounds.has(round);
      if (!next) return date && !isKept ? [{ ...own, state: 'passed', date: endDate ?? date }] : [];
      // Once an event of several days has begun, its last day is the one to confirm.
      const day = next.date < today ? (next.endDate ?? next.date) : next.date;
      const isNear = certainty === 'expected' && day <= horizon;
      // A day that comes round every year is confirmed once for each time, by reviewing the event.
      // One that comes every quarter or month is reviewed with the other events.
      const isSettled = yearly ? reviewedOn >= addDays(day, -confirmDays) : !date;
      return isNear && !isSettled ? [{ ...own, state: 'unconfirmed', date: day }] : [];
    })
    .sort((a, b) => compare(a.state, b.state) || compare(a.date, b.date));
}

const findAssets = (data: Data, today: string): DueAsset[] =>
  data.assets
    .filter(({ reviewBy }) => reviewBy <= addDays(today, reviewNotice))
    .sort((a, b) => compare(a.reviewBy, b.reviewBy) || compare(a.id, b.id))
    .map(({ id, name, reviewBy }) => ({
      id,
      name,
      state: reviewBy < today ? 'overdue' : 'soon',
      reviewBy,
      file: `data/assets/${id}.json`,
    }));

function findPages(data: Data, today: string): DuePage[] {
  const limit = addMonthsToDay(today, -reviewMonths);
  const page = (kind: DuePage['kind'], folder: string) => (record: { id: string }) => ({
    kind,
    id: record.id,
    file: `data/${folder}/${record.id}.json`,
  });
  return [
    ...data.routes.map((item) => ({
      ...page('route', 'routes')(item),
      title: item.name,
      reviewedOn: item.reviewedOn,
    })),
    ...data.fees.map((item) => ({
      ...page('fee table', 'fees')(item),
      title: item.title,
      reviewedOn: item.retrievedOn,
    })),
    ...data.calendar.map((item) => ({
      ...page('event', 'calendar')(item),
      title: item.title,
      reviewedOn: item.reviewedOn,
    })),
    ...data.guide.map((item) => ({
      ...page('guide section', 'guide')(item),
      title: item.title,
      reviewedOn: item.reviewedOn,
    })),
  ]
    .filter(({ reviewedOn }) => reviewedOn < limit)
    .sort((a, b) => compare(a.reviewedOn, b.reviewedOn));
}

function findSources(data: Data, today: string, keepOut: KeepOut[]): DueSource[] {
  const limit = addMonthsToDay(today, -reviewMonths);
  const users = new Map<string, Set<string>>();
  for (const { kind, id, file } of findReferences(data).records)
    if (kind === 'sources') users.set(id, (users.get(id) ?? new Set()).add(file));
  return data.sources
    .filter(({ checkedOn }) => checkedOn < limit)
    .map(({ id, title, checkedOn, url }) => ({
      id,
      title,
      checkedOn,
      uses: users.get(id)?.size ?? 0,
      url,
      byHand: isKeptOut(new URL(url), keepOut),
      file: `data/sources/${id}.json`,
    }))
    .sort((a, b) => b.uses - a.uses || compare(a.checkedOn, b.checkedOn) || compare(a.id, b.id));
}
