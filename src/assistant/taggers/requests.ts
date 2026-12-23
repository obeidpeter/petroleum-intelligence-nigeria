import type { Token } from '../contract.ts';
import { politeWords } from '../lexicon/words.ts';

/**
 * Whether "share" is a request here and not a part of something: "please share the figures", "can
 * you share", "share with me". "Share of" never is.
 */
export function asksToShare(tokens: readonly Token[], at: number): boolean {
  const [before, word, after] = [tokens[at - 1], tokens[at], tokens[at + 1]];
  if (word?.text !== 'share' || after?.text === 'of') return false;
  if (!before || /[,.;:?!]/.test(word.gap)) return true;
  if (/^(you|to|and|kindly)$/.test(before.text) || politeWords.has(before.text)) return true;
  if (after?.text === 'with') return true;
  return /^(me|us)$/.test(after?.text ?? '');
}

/**
 * Whether a word such as "share" or "percentage" is about a part of a whole. Not when it is a
 * request, and not when somebody owns it: "Nigeria's share" of a joint venture is another figure.
 */
export const isPartOfWhole = (tokens: readonly Token[], at: number): boolean =>
  !asksToShare(tokens, at) && !tokens[at - 1]?.possessive;
