// Words that are known although no record has them, so that they are not taken for misspelt names.
import { unpack } from '../../shared/packed-words.ts';
import { free, other, telling } from './common-words.gen.ts';
import { basesOf } from './roots.ts';

const lists = Object.entries({ free, telling, other }).map(
  ([name, packed]) => [name as WordClass, new Set(unpack(packed))] as const,
);

/** The lists of common-words.txt, which says what each of them is for. */
export type WordClass = 'free' | 'telling' | 'other';

/** Ordinary English words. */
export const commonWords: readonly string[] = lists.flatMap(([, words]) => [...words]);

/** Which list has the word, or the word without its ending. "Meeting" is looked up before "meet". */
export const classOf = (word: string): WordClass | undefined =>
  basesOf(word)
    .map((base) => lists.find(([, words]) => words.has(base))?.[0])
    .find(Boolean);

/**
 * First names that are close to a month or to another word this site knows. "Thanks Jane, what is
 * oil production?" is not about June.
 */
export const firstNames: readonly string[] =
  'agnes augusta augustin augustine augustus daisy gail jane janet janice joan jude judy jules julia julian julie juliet julius juno marc marcel marcia marcus marcy maria marie mario martha marty mary maya nora paul shane shania stella sylvia'.split(
    ' ',
  );

/**
 * Companies that visitors ask about and that need no record here. Without this list, "Oando" would
 * be read as the state "Ondo". Countries are in places.ts, and peoples are here.
 */
export const otherNames: readonly string[] = `
addax agip aiteo amni aradel azule belemaoil chevron conocophillips conoil eland eni equinor eroton
exxon exxonmobil famfa heirs indorama lekoil midwestern mobil nembe newcross nigerien nigeriens
nigerois oando petrobras presco renaissance sahara savannah seplat shell sinopec sterling
totalenergies waltersmith
`
  .trim()
  .split(/\s+/);
