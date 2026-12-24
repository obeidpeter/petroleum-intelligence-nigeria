// For intents that have to read words that no tagger takes, such as "who runs", "offshore" or
// "under construction". A reader looks for them as phrases, in their order and next to the names
// that were recognised, and keeps account of what was understood.
import { account, type LeftOver } from '../account/index.ts';
import type { Score, Span, TaggedQuestion } from '../contract.ts';
import { smallWords } from '../lexicon/words.ts';

/** In a phrase, "~" is any ending of a word, and a bracket only groups. */
const expressions = new Map<string, RegExp>();
function expression(phrase: string): RegExp {
  let known = expressions.get(phrase);
  if (!known) {
    const source = phrase.replaceAll('(', '(?:').replaceAll('~', '\\w*');
    expressions.set(phrase, (known = new RegExp(`(?<= )(?:${source})(?= )`, 'g')));
  }
  return known;
}

/** With the small words, these stand in every kind of question and change no reply. */
const plainPhrase =
  'give|want|know|tell|see|show|find|describe|list~|still|yet|already|even|e|am|una|don|other|else';

export type Reader = ReturnType<typeof readerOf>;

/**
 * Each name stands in the text as the capital letter that it is given under, so that a phrase can
 * say where a name has to be, and no word inside a name is read for itself: "does Chevron run
 * Escravos terminal" is "does chevron run A".
 */
export function readerOf(
  question: TaggedQuestion,
  names: Readonly<Record<string, readonly Span[]>>,
) {
  const signs = new Map<number, string>();
  for (const [sign, spans] of Object.entries(names))
    for (const { tokens } of spans)
      tokens.forEach((token, place) => signs.set(token, place ? '' : sign));
  let text = ' ';
  /** The token of each character. */
  const owners = [-1];
  for (const { index, text: own } of question.tokens) {
    const word = signs.get(index) ?? own;
    if (word) text += `${word} `;
    while (owners.length < text.length) owners.push(index);
  }
  const words = new Set<number>();
  const add = (tokens: readonly number[]) => tokens.forEach((token) => words.add(token));
  const understood = (): Pick<Score, 'uses' | 'words'> => ({
    uses: Object.values(names).flat(),
    words: [...words],
  });
  /** Takes every place where a phrase stands, and says whether there is one. */
  function take(phrase: string): boolean {
    const found = [...text.matchAll(expression(phrase))];
    for (const { index, 0: match } of found) add(owners.slice(index, index + match.length));
    return found.length > 0;
  }
  take(plainPhrase);
  add(question.tokens.flatMap(({ index, text: word }) => (smallWords.has(word) ? index : [])));
  return {
    question,
    /** The question with a space around each word. */
    text,
    take,
    /** Whether a phrase stands somewhere, understood or not. */
    has: (phrase: string): boolean => text.search(expression(phrase)) >= 0,
    /** Takes these words, given by their place in the question. */
    add,
    /** What nobody has understood yet. */
    left: (): readonly LeftOver[] => account(question, understood()).blocking,
    /** What was understood, for the score. */
    understood,
  };
}
