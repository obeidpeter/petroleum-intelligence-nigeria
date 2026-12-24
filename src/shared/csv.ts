/** Excel reads a file as UTF-8 only when it starts with this mark. Other programs skip it. */
export const byteOrderMark = '\uFEFF';

/**
 * A spreadsheet runs a text that starts with one of these as a formula. "+5" and "-" are left as
 * they are, because they do nothing.
 */
const formula = /^([=@\t\r]|[+-](?![\d.,\s]*%?$))/;

/**
 * Every cell is quoted, so commas, quotes and line breaks in the data are safe. A text that would
 * be a formula gets an apostrophe in front, so that a spreadsheet shows it and does not run it. Some
 * programs show the apostrophe as well.
 */
function cell(value: unknown): string {
  const text = String(value ?? '');
  const isFormula = typeof value === 'string' && formula.test(value);
  return `"${isFormula ? "'" : ''}${text.replaceAll('"', '""')}"`;
}

/** The rows as the text of a CSV file. Empty values become empty cells. */
export const toCsv = (rows: readonly (readonly unknown[])[]): string =>
  byteOrderMark + rows.map((row) => row.map(cell).join(',') + '\r\n').join('');
