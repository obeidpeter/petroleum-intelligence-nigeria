// Finds fees by their words and their amounts. The search of the whole site looks for names. Here a
// reader often has an amount in hand, from a letter or an invoice, and "N250,000", "₦250 000" and
// "250000" all have to find it.
import { closest } from '../../lib/spelling.ts';
import { simplify, tellingWords } from '../../lib/words.ts';

/** Every row has one of these, so they say nothing about which one is meant. */
const ofEveryFee = new Set(
  simplify('fee charge cost price pay amount much naira dollar official').split(' '),
);

const isNumber = (word: string) => /^\d+$/.test(word);

/** The words of a text in small letters, and each amount as one number without its currency. */
export const toWords = (text: string): string[] =>
  simplify(
    text
      .replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1')
      .replace(/(?:₦|\bNGN|\bUSD|\bUS\$|\$|\bN)\s*(?=\d)/gi, ' '),
  ).split(' ');

interface Item {
  /** What the row itself says. */
  words: ReadonlySet<string>;
  /** The names of the businesses that pay it. */
  payers: readonly string[];
}

export interface Matches<Of> {
  found: readonly Of[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs?: string;
}

/**
 * The items that have all the words that somebody typed, in their own order. The name of a business
 * finds everything that it pays. A part of such a name counts only when no fee has the words:
 * "calibration" is a fee, and also what some companies do.
 */
export function matching<Of extends Item>(items: readonly Of[], typed: string): Matches<Of> {
  const written = toWords(typed).filter(Boolean);
  const wanted = tellingWords(written.filter((word) => !ofEveryFee.has(word)));
  if (!wanted.length) return { found: written.length ? items : [] };
  const found = withAll(items, wanted);
  if (found.length) return { found };

  const known = new Set(
    items.flatMap(({ words, payers }) => [...words, ...payers.flatMap(toWords)]),
  );
  const corrected = wanted.map((word) =>
    isNumber(word) || hasWord(known, word) ? word : (closest(word, known) ?? word),
  );
  const readAs = corrected.join(' ');
  if (readAs === wanted.join(' ')) return { found };
  const again = withAll(items, corrected);
  return again.length ? { found: again, readAs } : { found };
}

function withAll<Of extends Item>(items: readonly Of[], wanted: readonly string[]): Of[] {
  const isPayer = (name: string) => tellingWords(toWords(name)).join(' ') === wanted.join(' ');
  const own = withWords(items, wanted, ({ words }) => words);
  const all = items.filter((item) => own.includes(item) || item.payers.some(isPayer));
  return all.length
    ? all
    : withWords(
        items,
        wanted,
        ({ words, payers }) => new Set([...words, ...payers.flatMap(toWords)]),
      );
}

/** ₦100,000 is not ₦1,000,000: a number counts as typed, and as a beginning only if none has it. */
function withWords<Of extends Item>(
  items: readonly Of[],
  wanted: readonly string[],
  wordsOf: (item: Of) => ReadonlySet<string>,
): Of[] {
  const exact = items.filter((item) => wanted.every((word) => hasWord(wordsOf(item), word)));
  return exact.length || !wanted.some(isNumber)
    ? exact
    : items.filter((item) => wanted.every((word) => hasBeginning(wordsOf(item), word)));
}

/** True for the word itself, and for a longer one that begins like it. */
const hasWord = (words: ReadonlySet<string>, word: string) =>
  words.has(word) || (!isNumber(word) && word.length > 2 && hasBeginning(words, word));

function hasBeginning(words: ReadonlySet<string>, beginning: string): boolean {
  for (const word of words) if (word.startsWith(beginning)) return true;
  return false;
}
