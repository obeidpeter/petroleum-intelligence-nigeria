// Finds fees by their words and their amounts. The search of the whole site looks for names. Here a
// reader often has an amount in hand, from a letter or an invoice, and "N250,000", "₦250 000" and
// "250000" all have to find it.
import { toWords } from '../../lib/fees.ts';
import { closest } from '../../lib/spelling.ts';
import { simplify, tellingWords } from '../../lib/words.ts';

/** Every row has one of these, so they say nothing about which one is meant. */
const ofEveryFee = new Set(
  simplify('fee charge cost price pay amount much naira dollar official').split(' '),
);
/** "Tanker licence" is what people call the haulage of fuel, and "tanker" means it too. */
const ofEveryBusiness = new Set(
  simplify('licence license permit business company shop').split(' '),
);

const isNumber = (word: string) => /^\d+$/.test(word);

export interface Payer {
  /** The name of the business on this site. */
  name: string;
  /** What else people call it: "petrol station". */
  others: readonly string[];
}

interface Item {
  /** What the row itself says. */
  words: ReadonlySet<string>;
  /** The businesses that pay it. */
  payers: readonly Payer[];
  /** What people call the row in everyday speech: "company registration". */
  others: readonly string[];
}

export interface Matches<Of> {
  found: readonly Of[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs?: string;
  /** The businesses whose fees these are, when the words are another name for them. */
  meant?: readonly string[];
}

/**
 * The items that have all the words that somebody typed, in their own order. The name of a business
 * finds everything that it pays, and so does each other name of it. A part of such a name counts
 * only when no fee has the words: "calibration" is a fee, and also what some companies do.
 */
export function matching<Of extends Item>(items: readonly Of[], typed: string): Matches<Of> {
  const written = toWords(typed).filter(Boolean);
  const wanted = tellingWords(written.filter((word) => !ofEveryFee.has(word)));
  if (!wanted.length) return { found: written.length ? items : [] };
  const matches = withAll(items, wanted);
  if (matches.found.length) return matches;

  const known = new Set(items.flatMap((item) => [...item.words, ...wordsOfNames(item)]));
  const corrected = wanted.map((word) =>
    isNumber(word) || hasWord(known, word) ? word : (closest(word, known) ?? word),
  );
  const readAs = corrected.join(' ');
  if (readAs === wanted.join(' ')) return matches;
  const again = withAll(items, corrected);
  return again.found.length ? { ...again, readAs } : matches;
}

const wordsOfNames = ({ payers, others }: Item) =>
  [...payers.flatMap(({ name, others: more }) => [name, ...more]), ...others].flatMap(toWords);

const telling = (words: readonly string[]) => tellingWords(words).join(' ');
const withoutBusiness = (words: readonly string[]) =>
  telling(words.filter((word) => !ofEveryBusiness.has(word)));

function withAll<Of extends Item>(items: readonly Of[], wanted: readonly string[]): Matches<Of> {
  const phrase = telling(wanted);
  const isPhrase = (name: string) => telling(toWords(name)) === phrase;
  const own = withWords(items, wanted, ({ words }) => words);
  const named = byName(items, isPhrase, own);
  if (named.found.length) return named;

  const short = withoutBusiness(wanted);
  const nearly = byName(items, (name) => short !== '' && withoutBusiness(toWords(name)) === short);
  if (nearly.found.length) return nearly;
  return {
    found: withWords(items, wanted, (item) => new Set([...item.words, ...wordsOfNames(item)])),
  };
}

/** What a business with this name pays, and the rows with this name, beside those found already. */
function byName<Of extends Item>(
  items: readonly Of[],
  isName: (name: string) => boolean,
  own: readonly Of[] = [],
): Matches<Of> {
  const meant = new Set<string>();
  const found = items.filter((item) => {
    const isPaid = item.payers.filter(({ name, others }) => {
      if (isName(name)) return true;
      if (!others.some(isName)) return false;
      meant.add(name);
      return true;
    });
    return isPaid.length > 0 || own.includes(item) || item.others.some(isName);
  });
  return { found, ...(meant.size ? { meant: [...meant] } : {}) };
}

/** ₦100,000 is not ₦1,000,000: a number counts as typed, and as a beginning only if none has it. */
function withWords<Of extends Item>(
  items: readonly Of[],
  wanted: readonly string[],
  wordsOf: (item: Of) => ReadonlySet<string>,
): Of[] {
  const all = items.map((item) => ({ item, words: wordsOf(item) }));
  const exact = all.filter(({ words }) => wanted.every((word) => hasWord(words, word)));
  const found =
    exact.length || !wanted.some(isNumber)
      ? exact
      : all.filter(({ words }) => wanted.every((word) => hasBeginning(words, word)));
  return found.map(({ item }) => item);
}

/** True for the word itself, and for a longer one that begins like it. */
const hasWord = (words: ReadonlySet<string>, word: string) =>
  words.has(word) || (!isNumber(word) && word.length > 2 && hasBeginning(words, word));

function hasBeginning(words: ReadonlySet<string>, beginning: string): boolean {
  for (const word of words) if (word.startsWith(beginning)) return true;
  return false;
}
