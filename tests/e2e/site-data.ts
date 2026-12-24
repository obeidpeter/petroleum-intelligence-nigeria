// The records in data/, for tests that need to know what a page should show. Browser tests work out
// what to expect from here and never with the code they test.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const folder = new URL('../../data/', import.meta.url);

/** One file of data/, such as "site.json". */
export const read = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as T;

/** Every record in a folder of data/, such as "glossary". It may not exist yet. */
export const readAll = <T>(name: string): T[] =>
  existsSync(new URL(name, folder))
    ? readdirSync(new URL(name, folder)).map((file) => read<T>(`${name}/${file}`))
    : [];

/** The day that the pages and the browser show in these tests. */
export const today = read<{ checkedOn: string }>('site.json').checkedOn;
