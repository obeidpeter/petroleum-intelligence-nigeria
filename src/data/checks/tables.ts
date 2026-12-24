// Fee tables, and the national snapshots that are not a series of months.
import { isPeriod, periodRange } from '../../shared/periods.ts';
import type { Table } from '../schema.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

type Column = Table['columns'][number];
type Cell = Table['rows'][number][number];

/** The months that the name of a row stands for: a month such as 2025-01, or a year. */
function monthsNamedBy(name: Cell | undefined, type: Column['type'] | undefined) {
  if (type === 'year') return { from: `${name}-01`, to: `${name}-12` };
  return typeof name === 'string' && isPeriod(name) ? { from: name, to: name } : undefined;
}

export function checkTables({ tables, fees, releases, sources }: Parsed, report: Report) {
  const publisherOf = (source: string) => sources.find(({ id }) => id === source)?.publisherId;
  for (const table of fees)
    checkUnique(
      table.rows.map((row) => row.id),
      (index, id) => report(fileOf('fees', table), `rows[${index}].id`, `"${id}" is used twice`),
    );

  for (const table of tables) {
    const tell = (field: string, message: string) =>
      report(fileOf('tables', table), field, message);
    const { rowReleases } = table;
    if (rowReleases && rowReleases.length !== table.rows.length)
      tell('rowReleases', `names ${rowReleases.length} releases for ${table.rows.length} rows`);
    if (rowReleases && !rowReleases.includes(table.release))
      tell('rowReleases', `does not name "${table.release}", the release of the table`);
    // An unknown release has been reported already.
    const names = [...new Set([table.release, ...(rowReleases ?? [])])];
    const own = names.flatMap((name) => releases.find(({ id }) => id === name) ?? []);
    for (const { id, source } of own) {
      // Files of other years can have a source record of their own.
      const isAllowed =
        source === table.source ||
        (id !== table.release && publisherOf(source) === publisherOf(table.source));
      if (!isAllowed)
        tell(
          id === table.release ? 'release' : 'rowReleases',
          `"${id}" is a file of "${source}", not of "${table.source}"`,
        );
    }
    const day = table.asOf?.slice(0, 7) ?? '';
    const { from, to } = table.covers ?? { from: day, to: day };
    const isCovered = (month: string) =>
      own.some(({ covers }) => covers.from <= month && month <= covers.to);
    if (
      own.length === names.length &&
      !(isPeriod(from) ? periodRange(from, to) : [from]).every(isCovered)
    )
      tell(
        table.covers ? 'covers' : 'asOf',
        `is outside the months that ${own.map(({ id, covers }) => `"${id}" covers (${covers.from} to ${covers.to})`).join(' and ')}`,
      );
    table.rows.forEach(([name], index) => {
      const covers = own.find(({ id }) => id === rowReleases?.[index])?.covers;
      const months = monthsNamedBy(name, table.columns[0]?.type);
      if (covers && months && (months.to < covers.from || covers.to < months.from))
        tell(`rowReleases[${index}]`, `"${rowReleases?.[index]}" does not cover ${name}`);
    });
    table.columns.forEach(({ series, releases: files }, index) => {
      if (series !== undefined && !table.rows.every(([name]) => isPeriod(String(name))))
        tell(`columns[${index}].series`, 'needs rows that are named by months, such as 2025-01');
      if (!files) return;
      const field = `columns[${index}].releases`;
      if (index === 0)
        tell(field, 'belongs to a column with figures, not to the names of the rows');
      if (series !== undefined || rowReleases)
        tell(field, `says the same as ${series === undefined ? 'rowReleases' : 'series'}`);
      if (files.length === 1 && files[0] === table.release)
        tell(field, 'names only the release of the table; leave it out');
      checkUnique(files, (at, id) => tell(`${field}[${at}]`, `"${id}" is named twice`));
      files.forEach((id, at) => {
        const covers = releases.find((release) => release.id === id)?.covers;
        if (covers && (from < covers.from || covers.to < to))
          tell(`${field}[${at}]`, `"${id}" covers ${covers.from} to ${covers.to} only`);
      });
    });
    checkUnique(
      table.columns.map((column) => column.id),
      (index, id) => tell(`columns[${index}].id`, `"${id}" is used twice`),
    );
    table.rows.forEach((row, index) => {
      if (row.length !== table.columns.length)
        tell(`rows[${index}]`, `has ${row.length} cells for ${table.columns.length} columns`);
      table.columns.forEach((column, at) => {
        const cell = row[at];
        if (cell === undefined) return;
        const problem = cell === null ? at === 0 && 'names no row' : wrongCell(cell, column);
        if (problem) tell(`rows[${index}][${at}]`, problem);
      });
    });
    for (const message of wrongLastRow(table)) tell('lastRow', message);
    checkUnique(
      table.rows.map(([name]) => name),
      (index, name) => {
        if (name != null) tell(`rows[${index}][0]`, `"${name}" already names a row`);
      },
    );
  }
}

/** What is wrong with a cell for its column, or undefined. */
function wrongCell(cell: NonNullable<Cell>, { id, type }: Column): string | undefined {
  const shown = JSON.stringify(cell);
  if (type === 'text')
    return typeof cell === 'string' ? undefined : `${shown} is not a text, as "${id}" asks`;
  if (typeof cell !== 'number') return `${shown} is not a number, as "${id}" asks`;
  if (type === 'share' && (cell < 0 || cell > 100))
    return `${shown} is not a percentage from 0 to 100, as "${id}" asks`;
  if (type === 'year' && !(Number.isInteger(cell) && cell >= 1900 && cell <= 2100))
    return `${shown} is not a year, as "${id}" asks`;
  return undefined;
}

/** A total adds up in every column of numbers. A year lies between its lowest and its highest month. */
function wrongLastRow({ rows, columns, lastRow }: Table): string[] {
  const above = rows.slice(0, -1);
  if (lastRow === undefined) return [];
  if (above.length < 2) return [`needs two rows above the ${lastRow}`];
  return columns.flatMap(({ id, type }, at) => {
    const last = rows.at(-1)?.[at];
    const values = above.flatMap((row) => (typeof row[at] === 'number' ? [row[at]] : []));
    if (type !== 'number' || typeof last !== 'number' || !values.length) return [];
    const total = values.reduce((sum, value) => sum + value, 0);
    if (lastRow === 'total')
      return Math.abs(total - last) < 0.01 * values.length
        ? []
        : [`the rows of "${id}" add up to ${total}, and the last one says ${last}`];
    return Math.min(...values) <= last && last <= Math.max(...values)
      ? []
      : [`the figure ${last} of "${id}" for the year is not between the rows above it`];
  });
}
