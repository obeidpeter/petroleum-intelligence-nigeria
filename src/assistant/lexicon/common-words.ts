// Words that are known although no record has them, so that they are not taken for misspelt names.
import { unpack } from '../../shared/packed-words.ts';
import packed from './common-words.gen.ts';

/** Ordinary English words, from common-words.txt. */
export const commonWords: readonly string[] = unpack(packed);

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
