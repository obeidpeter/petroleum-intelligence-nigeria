// The output of `npm run due`: a line when nothing is due, and otherwise what to do, first things
// first.
import { formatDate } from '../../src/shared/format.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import { isNothingDue, type Due, type DueFile } from './due.ts';

/** Longer lists are cut here. */
export const mostLines = 10;

/** Prints the whole lists. */
export const allDue = 'npm run due -- --all';

/** The first items of a list as lines, and the number of the others. */
export function cutList<Item>(
  items: readonly Item[],
  toLine: (item: Item) => string,
  { most = mostLines, command }: { most?: number; command?: string } = {},
): string[] {
  const rest = items.length - most;
  const how = command ? `; ${command} lists them` : '';
  return [...items.slice(0, most).map(toLine), ...(rest > 0 ? [`and ${rest} more${how}`] : [])];
}

export function formatDue(due: Due, { all = false }: { all?: boolean } = {}): string {
  const { today, next, figures, waiting, dates, map, pages, sources } = due;
  if (isNothingDue(due))
    return [
      `Nothing is due on ${formatDate(today)}.`,
      ...(next ? [describeNext(next)] : []),
      ...(waiting.length
        ? [`Not there yet when somebody last looked: ${waiting.map(nameFile).join(', ')}.`]
        : []),
    ].join(' ');

  const sections: string[][] = [];
  const cut = { command: allDue, ...(all && { most: Infinity }) };
  if (figures.length)
    sections.push([
      `FIGURES (${figures.length})`,
      ...cutList(figures, (file) => formatFile(file).join('\n'), cut),
    ]);
  const list = <Item extends { file: string }>(
    title: string,
    items: Item[],
    toText: (item: Item) => string,
    advice: string,
  ) => {
    if (!items.length) return;
    const lines = cutList(items, (item) => `${toText(item)}\n            ${item.file}`, cut);
    sections.push([`${title} (${items.length})`, advice, ...lines.map((line) => `  ${line}`)]);
  };

  list(
    'DATES THAT HAVE PASSED',
    dates.filter(({ state }) => state === 'passed'),
    ({ date, title, url }) => `${date}  ${title}\n            ${url}`,
    'Enter the next date, or delete the file when there is none.',
  );
  list(
    'DATES THAT ARE NEAR AND NOT CONFIRMED',
    dates.filter(({ state }) => state === 'unconfirmed'),
    ({ date, title, url }) => `${date}  ${title}\n            ${url}`,
    'Look whether the date is announced. Correct it, or set "certainty" to "confirmed", and set reviewedOn.',
  );
  list(
    'MAP RECORDS TO REVIEW',
    map,
    ({ reviewBy, name, state }) =>
      `${reviewBy}  ${name}${state === 'overdue' ? ' (past its date)' : ''}`,
    'Check the position, the status and the sources. Then set lastVerified and reviewBy.',
  );
  list(
    'TEXTS AND FEES REVIEWED MORE THAN SIX MONTHS AGO',
    pages,
    ({ reviewedOn, kind, title }) => `${reviewedOn}  ${title} (${kind})`,
    'Compare the text with its sources. Then set reviewedOn, or retrievedOn for a fee table.',
  );
  list(
    'SOURCES CHECKED MORE THAN SIX MONTHS AGO, THE MOST USED ONES FIRST',
    sources,
    ({ checkedOn, title, uses, url, byHand }) =>
      `${checkedOn}  ${title}\n            ${uses} ${uses === 1 ? 'record uses' : 'records use'} it. ${url}${byHand ? ' (closed to automated tools)' : ''}`,
    'Open each one, compare the title, the period, the gaps and the terms, and set checkedOn.',
  );
  // Nobody has to do anything about these, so they come last.
  if (waiting.length)
    sections.push([
      `WAITING FOR THE PUBLISHER (${waiting.length})`,
      'Somebody looked and they were not there yet. They come back two weeks after that day.',
      ...cutList(waiting, (file) => `  ${file.lookedOn}  ${nameFile(file)}`, cut),
    ]);
  return [`What is due on ${formatDate(today)}`, ...sections.map((lines) => lines.join('\n'))].join(
    '\n\n',
  );
}

/** "The next figures are expected by 13 January 2027: December 2026, NUPRC oil production table." */
const describeNext = ({ title, period, on, hasNoDay }: NonNullable<Due['next']>): string =>
  `${hasNoDay || !period ? 'Look for the next figures from' : 'The next figures are expected by'} ${formatDate(on)}: ${period ? `${formatPeriod(period)}, ` : ''}${title}.`;

/** "NMDPRA fact sheet, December 2026" */
export const nameFile = ({ title, period }: Pick<DueFile, 'title' | 'period'>): string =>
  period ? `${title}, ${formatPeriod(period)}` : title;

/** "September 2026, expected by 14 October 2026" */
export function describeWait({ period, on, hasNoDay, isLoaded }: DueFile): string {
  if (!period) return `the publisher gives no schedule; look for a newer file since ${on}`;
  if (isLoaded) return `${formatPeriod(period)} is loaded, but not for these tables`;
  if (hasNoDay)
    return `${formatPeriod(period)}, which has no fixed day; worth a look since ${formatDate(on)}`;
  return `${formatPeriod(period)}, expected by ${formatDate(on)}`;
}

/** "Gross gas, Domestic sales and 7 more" */
export function describeMeasures({ measures }: DueFile, most = 3): string {
  const names = measures.map(({ kind, name }) => (kind === 'table' ? `${name} (table)` : name));
  const rest = names.length - most;
  // One more name is as short as "and 1 more".
  if (rest < 2) return names.join(', ');
  return `${names.slice(0, most).join(', ')} and ${rest} more`;
}

function formatFile(file: DueFile): string[] {
  const { state, title, page, byHand, lookedOn, command, guide, isLoaded } = file;
  return [
    `  ${state.toUpperCase()}  ${title}: ${describeWait(file)}`,
    `    Brings    ${describeMeasures(file)}`,
    ...(isLoaded
      ? ['    Download  nothing; load the files again, those of all years together']
      : [
          `    Page      ${page}`,
          `    Download  ${describeDownload(byHand)}`,
          `    Looked    ${lookedOn}. ${describeNoFile(file)}`,
        ]),
    ...(command
      ? [`    Command   ${command}${command.includes(' -- ') ? '' : ' (lists what can read it)'}`]
      : []),
    ...(guide
      ? [
          `    Read      ${guide} first. It says ${command ? 'which files the command takes; the names here are examples' : 'how to load the file'}`,
        ]
      : []),
  ];
}

/** What to do when the publisher has no newer file, so that the line does not stay for ever. */
export function describeNoFile({ file, period, measures }: DueFile): string {
  const onlyTables = measures.every(({ kind }) => kind === 'table');
  return [
    `Not there yet: set "checkedOn" in ${file}, and this waits ${period ? 'two weeks' : 'six months'}.`,
    ...(onlyTables ? ['No more to come: add "ended": true there.'] : []),
  ].join(' ');
}

export const describeDownload = (byHand: string | undefined): string =>
  byHand
    ? `only by a person, in a browser: ${byHand}`
    : 'in a browser or with a script; the site is not on the list of closed places';
