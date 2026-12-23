import { oncePer } from '../../shared/once.ts';
import type { Lexicon, Token } from '../contract.ts';
import { applySynonyms, startsSynonym } from '../normalise/synonyms.ts';
import { tokenise } from '../normalise/tokenise.ts';
import { linkingWords, smallWords } from './words.ts';

type Word = Pick<Token, 'text' | 'surface'>;

/**
 * The words of a name in data/, read like those of a question. There are thousands of them, and
 * most are plain words with nothing to replace, so those take a short cut.
 */
export function readName(name: string): Word[] {
  if (/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(name)) {
    const surfaces = name.split(' ');
    const words = name.toLowerCase().split(' ');
    if (!words.some(startsSynonym))
      return words.map((text, index) => ({ text, surface: surfaces[index] as string }));
  }
  return applySynonyms(tokenise(name));
}

/** The same without the way they were written. */
export const wordsOf = (name: string): string[] => readName(name).map(({ text }) => text);

/** The words in the names of measures, except the small ones: "crude", "production", "rigs". */
export const measureWords = oncePer(
  (lexicon: Lexicon): ReadonlySet<string> =>
    new Set(
      lexicon
        .entries('measure')
        .flatMap(({ words }) => words)
        .filter((word) => !smallWords.has(word) && !linkingWords.has(word)),
    ),
);
