// Other ways to write the names in data/. A record does not have to list them: they follow from
// the name by the same rule for every record.
import { splitName } from './names.ts';

/** "PPL 2A139" is also "2A139", "block 2A139" and "PPL2A139", and "PPL 303-DO" is "PPL 303". */
export function blockForms(name: string): string[] {
  const [, prefix = '', number = '', suffix = ''] = /^(\p{Lu}+) (\w+)(-\w+)?$/u.exec(name) ?? [];
  if (!number) return [];
  const numbers = suffix ? [number + suffix, number] : [number];
  return [
    ...numbers.flatMap((item) => [`${prefix} ${item}`, `${prefix}${item}`, `block ${item}`]),
    // Without a letter it is only a number.
    ...numbers.filter((item) => /\p{L}/u.test(item)),
  ].filter((form) => form !== name);
}

/** The last words of the name of a company, which people leave out. */
const legalForm = /\s+(company|group|limited|ltd|plc|pte)$/i;

/**
 * The name of a body without "Limited", "of Nigeria", "Nigerian" or the country after a comma. The
 * id counts as a name when the name has it as a word, starts with it or has its letters as
 * initials: "seplat", "cac".
 */
export function bodyForms(id: string, name: string): string[] {
  const forms = new Set<string>();
  const add = (text: string) => {
    if (text !== name && splitName(text).length > 1) forms.add(text);
  };
  let short = name.replace(/\s*\([^()]*\)/g, '').replace(/,.*$/, '');
  add(short);
  while (legalForm.test(short)) add((short = short.replace(legalForm, '')));
  add(short.replace(/\s+(of )?Nigeria$/, ''));
  add(short.replace(/^(Nigerian?|National|Federal)\s+/, ''));

  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const joined = id.replaceAll('-', '');
  const initials = (list: readonly string[]) => list.map(([first = '']) => first).join('');
  const isShort = [
    ...words,
    words.join('').slice(0, joined.length),
    initials(words),
    initials(words.filter((word) => !/^(of|and|the)$/.test(word))),
  ].some((form) => form.toLowerCase() === joined);
  return isShort ? [...forms, id] : [...forms];
}

const numerals = new Map(
  [
    'i one',
    'ii two',
    'iii three',
    'iv four',
    'v five',
    'vi six',
    'vii seven',
    'viii eight',
  ].flatMap((words, index) => words.split(' ').map((word) => [word, String(index + 1)] as const)),
);

/** "Geregu II", "Geregu two" and "Geregu 2" are one name. */
export const asDigit = (word: string): string => numerals.get(word) ?? word;
