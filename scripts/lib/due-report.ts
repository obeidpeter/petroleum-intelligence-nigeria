// The output of `npm run due`: a line when nothing is due, and otherwise what to do, first things
// first.
import { formatDate } from '../../src/shared/format.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import { isNothingDue, type Due, type DueFile } from './due.ts';

/** Longer lists are cut here. */
export const mostLines = 10;

/** The first items of a list as lines, and the number of the others. */
export function cutList<Item>(
  items: readonly Item[],
  toLine: (item: Item) => string,
  most = mostLines,
): string[] {
  const rest = items.length - most;
  return [...items.slice(0, most).map(toLine), ...(rest > 0 ? [`and ${rest} more`] : [])];
}

export function formatDue(due: Due): string {
  const { today, next } = due;
  if (isNothingDue(due))
    return [
      `Nothing is due on ${formatDate(today)}.`,
      ...(next ? [`The next figures are expected ${describeNext(next)}.`] : []),
    ].join(' ');

  const sections: string[][] = [];
  const { figures, dates, map, pages, sources } = due;
  if (figures.length)
    sections.push([
      `FIGURES (${figures.length})`,
      ...cutList(figures, (file) => formatFile(file).join('\n')),
    ]);
  const list = <Item extends { file: string }>(
    title: string,
    items: Item[],
    toText: (item: Item) => string,
    advice: string,
  ) => {
    if (!items.length) return;
    const lines = cutList(items, (item) => `${toText(item)}\n            ${item.file}`);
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
  return [`What is due on ${formatDate(today)}`, ...sections.map((lines) => lines.join('\n'))].join(
    '\n\n',
  );
}

/** "by 11 January 2027: December 2026, NUPRC oil production table" */
export const describeNext = ({ title, period, on }: NonNullable<Due['next']>): string =>
  `by ${formatDate(on)}: ${period ? `${formatPeriod(period)}, ` : ''}${title}`;

/** "September 2026, expected by 14 October 2026" */
export function describeWait({ period, on, isLoaded }: DueFile): string {
  if (!period) return `the publisher gives no schedule; look for a newer file since ${on}`;
  if (isLoaded) return `${formatPeriod(period)} is loaded, but not for these tables`;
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
  const { state, title, page, byHand, checkedOn, command, guide, isLoaded } = file;
  return [
    `  ${state.toUpperCase()}  ${title}: ${describeWait(file)}`,
    `    Brings    ${describeMeasures(file)}`,
    `    Page      ${page}`,
    `    Download  ${describeDownload(byHand)}`,
    `    Looked at ${checkedOn}`,
    `    Command   ${command}${command.includes(' -- ') ? '' : ' (lists what can read the file)'}`,
    ...(isLoaded ? ['              with every file that the tables are made from'] : []),
    ...(guide ? [`    Read      ${guide} first`] : []),
  ];
}

export const describeDownload = (byHand: string | undefined): string =>
  byHand
    ? `by a person, in a browser: ${byHand}`
    : 'in a browser or with a script; the site is not on the list of closed places';
