import type { Lexicon, Question, Token } from '../contract.ts';
import { applySynonyms } from './synonyms.ts';
import { tokenise } from './tokenise.ts';

/** Reads the words of a question: splits it, corrects misspelt words and replaces synonyms. */
export function readQuestion(original: string, lexicon: Lexicon): Question {
  const tokens = applySynonyms(tokenise(original).map((token) => correct(token, lexicon)));
  return { original, tokens };
}

/** A word that is close to one other word is read as that. Close to several, it stays as it is. */
function correct(token: Token, lexicon: Lexicon): Token {
  if (token.number !== undefined || lexicon.isKnown(token.text)) return token;
  const candidates = lexicon.closest(token.text);
  const [read] = candidates;
  if (read === undefined) return token;
  if (candidates.length > 1) return { ...token, candidates: candidates.map(lexicon.display) };
  return {
    ...token,
    text: read,
    corrected: { written: token.surface, read: lexicon.display(read) },
  };
}
