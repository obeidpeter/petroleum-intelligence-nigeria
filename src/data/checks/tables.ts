// Fee tables, and the national snapshots that are not a series of months.
import type { Table } from '../schema.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

type Column = Table['columns'][number];
type Cell = Table['rows'][number][number];

export function checkTables({ tables, fees, releases }: Parsed, report: Report) {
  for (const table of fees)
    checkUnique(
      table.rows.map((row) => row.id),
      (index, id) => report(fileOf('fees', table), `rows[${index}].id`, `"${id}" is used twice`),
    );

  for (const table of tables) {
    const tell = (field: string, message: string) =>
      report(fileOf('tables', table), field, message);
    const release = releases.find(({ id }) => id === table.release);
    if (release && release.source !== table.source)
      tell('release', `"${release.id}" is a file of "${release.source}", not of "${table.source}"`);
    const day = table.asOf?.slice(0, 7) ?? '';
    const { from, to } = table.covers ?? { from: day, to: day };
    if (release && (from < release.covers.from || to > release.covers.to))
      tell(
        table.covers ? 'covers' : 'asOf',
        `is outside the months that "${release.id}" covers (${release.covers.from} to ${release.covers.to})`,
      );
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
