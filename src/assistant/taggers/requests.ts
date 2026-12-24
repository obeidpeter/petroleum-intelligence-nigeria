import type { Token } from '../contract.ts';
import { politeWords } from '../lexicon/words.ts';
import { hasWord } from './span.ts';

/**
 * Whether "share" is a request here and not a part of something: "please share the figures", "can
 * you share", "share with me". "Share of" never is.
 */
export function asksToShare(tokens: readonly Token[], at: number): boolean {
  const [before, word, after] = [tokens[at - 1], tokens[at], tokens[at + 1]];
  if (word?.text !== 'share' || after?.text === 'of') return false;
  if (!before || /[,.;:?!]/.test(word.gap)) return true;
  if (/^(you|to|and|kindly)$/.test(before.text) || politeWords.has(before.text)) return true;
  // "Compare the flared share with the domestic share" asks for no favour.
  if (after?.text === 'with') return !hasWord(tokens.slice(0, at), /^compar/);
  return /^(me|us)$/.test(after?.text ?? '');
}

/**
 * Whether a word such as "share" or "percentage" is about a part of a whole. Not when it is a
 * request, and not when somebody owns it: "Nigeria's share" of a joint venture is another figure.
 */
export const isPartOfWhole = (tokens: readonly Token[], at: number): boolean =>
  !asksToShare(tokens, at) && !tokens[at - 1]?.possessive;

/**
 * Whether the words after "share of" name the whole: "exports as a share of gas utilised", "what
 * share of gas utilised is exported". Elsewhere they can name the part: "the share of gas utilised".
 * `end` is the index after them.
 */
export const isOfWhole = (tokens: readonly Token[], at: number, end: number): boolean => {
  const word = (index: number) => tokens[index]?.text ?? '';
  const isAs = word(at - 1) === 'as' || (word(at - 2) === 'as' && /^(a|the)$/.test(word(at - 1)));
  return word(at + 1) === 'of' && (isAs || /^(is|are|was|were)$/.test(word(end)));
};
