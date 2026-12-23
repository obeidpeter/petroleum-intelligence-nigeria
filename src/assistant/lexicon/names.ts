import type { Token } from '../contract.ts';
import { applySynonyms } from '../normalise/synonyms.ts';
import { tokenise } from '../normalise/tokenise.ts';

/** The words of a name in data/, in the form that the words of a question have. */
export const wordsOf = (name: string): string[] =>
  applySynonyms(tokenise(name)).map((token: Token) => token.text);
