import { format, resolveConfig } from 'prettier';

/** A record as the text of a data file, laid out the way `npm run format` leaves it. */
export async function toJsonFile(record: object, path: string): Promise<string> {
  // The line break after the first bracket keeps one field per line at the top level. Deeper
  // objects start on one line, so an observation takes one line unless it is long.
  const text = JSON.stringify(record).replace(/^[{[]/, '$&\n');
  return format(text, { ...(await resolveConfig(path)), filepath: path });
}
