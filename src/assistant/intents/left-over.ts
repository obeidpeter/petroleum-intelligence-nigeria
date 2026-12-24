// For the intents that know what a question means from its words: whether anything is left that would
// make it another question. known/ and worked/ use it.
import type { Context, Span, TaggedQuestion, Token } from '../contract.ts';
import { smallWords } from '../lexicon/words.ts';
import { wordsLike } from './business.ts';
import { saysSomething } from './text-words.ts';

/** Words that change nothing about which rule or fee is asked for. */
const plain =
  'my|our|new|old|own|winners?|blocks?|pays?|paid|villagers?|nigeria|nmdpra|nuprc|ncdmb|legal(ly)?|law|act|pia|allowed|possible|rules?|regulator|holder|owner|in all|altogether|exactly|currently|under|2026|round|licensing|bidding|bid|petroleum( products?)?|oil|gas';

/**
 * The words that were not read, which are one or two at most. Undefined when they ask for more: an
 * unknown word, or a year, a state, a company or another number that `texts` does not speak of.
 */
export function leftOver(
  q: TaggedQuestion,
  ctx: Context,
  words: readonly number[],
  texts: string,
): Token[] | undefined {
  // A name or a month that the text speaks of is no other question.
  const told = q.spans.filter(({ surface }) => texts.includes(surface));
  const read = new Set([...words, ...wordsLike(q, plain), ...told.flatMap(({ tokens }) => tokens)]);
  const left = q.tokens.filter(
    (token) => !read.has(token.index) && !smallWords.has(token.text) && saysSomething(token),
  );
  const isOther = ({ type, tokens: own, value }: Span): boolean => {
    if (own.some((at) => read.has(at))) return false;
    if (type === 'period')
      return 'form' in value && value.form !== 'unread' && value.form !== 'latest';
    return (
      type === 'place' ||
      type === 'unit' ||
      (type === 'entity' && 'kind' in value && /^(asset|body|block)$/.test(String(value.kind)))
    );
  };
  const asksMore =
    left.length > 2 ||
    left.some(
      ({ text, number, candidates }) =>
        number !== undefined || candidates || !ctx.lexicon.isKnown(text),
    ) ||
    q.spans.some((span) => !span.optional && isOther(span));
  return asksMore ? undefined : left;
}
