import { oncePer } from '../../shared/once.ts';
import type { Lexicon, Token } from '../contract.ts';
import { applySynonyms, startsSynonym } from '../normalise/synonyms.ts';
import { tokenise } from '../normalise/tokenise.ts';
import { namesQuantity } from './roots.ts';
import { figureWords, linkingWords, smallWords } from './words.ts';

type Word = Pick<Token, 'text' | 'surface'>;

const between = /,? |-|\//;
const plain = /^(?:[A-Za-z]+\d*|\d+)(?:(?:,? |-|\/)(?:[A-Za-z]+\d*|\d+))*$/;

/**
 * The words of a name in data/, read like those of a question. There are thousands of them, and
 * most are plain words and numbers with nothing to replace, so those take a short cut.
 */
export function readName(name: string): Word[] {
  if (plain.test(name)) {
    const surfaces = name.split(between);
    const words = name.toLowerCase().split(between);
    if (!words.some(startsSynonym))
      return words.map((text, index) => ({ text, surface: surfaces[index] as string }));
  }
  return applySynonyms(tokenise(name));
}

/** The same without the way they were written. */
export const wordsOf = (name: string): string[] => readName(name).map(({ text }) => text);

/** "Production" and "stock", but not "figure". */
const isKey = (word = '') => namesQuantity(word) && !figureWords.has(word);

/**
 * The words in the names of measures that speak of a figure wherever they stand: what is measured,
 * "production", and what it is measured of, "crude" and "petrol". A name of one word, such as
 * "liquids", counts too. The others only tell two figures apart. "Gas to industry" does not make
 * "industry" a word for a figure, nor does "rigs at work" make one of "work".
 */
export const measureWords = oncePer(
  (lexicon: Lexicon): ReadonlySet<string> =>
    new Set(
      lexicon
        .entries('measure')
        .flatMap(({ words }) =>
          words.filter((word, at) => words.length === 1 || isKey(word) || isKey(words[at + 1])),
        )
        .filter((word) => !smallWords.has(word) && !linkingWords.has(word)),
    ),
);
