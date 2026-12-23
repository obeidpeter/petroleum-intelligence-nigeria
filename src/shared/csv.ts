/** Every cell is quoted, so commas, quotes and line breaks in the data are safe. */
const cell = (value: unknown) => '"' + String(value ?? '').replaceAll('"', '""') + '"';

/** The rows as CSV text. Empty values become empty cells. */
export const toCsv = (rows: readonly (readonly unknown[])[]): string =>
  rows.map((row) => row.map(cell).join(',') + '\r\n').join('');
