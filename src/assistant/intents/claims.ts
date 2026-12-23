// Words that an answer about a figure takes into account although no tagger or no calculation needs
// them. For Score.uses and Score.words.
import type { SeriesView, Span, TaggedQuestion } from '../contract.ts';
import { isActivity } from '../lexicon/roots.ts';
import { spansOf } from '../taggers/span.ts';

/** "How many" right before something that is counted: "how many active rigs". */
export const countWords = (
  question: TaggedQuestion,
  uses: readonly Span[],
  { measure }: SeriesView,
): Span[] =>
  ['count', 'days'].includes(measure.quantity)
    ? spansOf(question, 'question').filter(
        (span) =>
          span.value.word === 'how-many' &&
          uses.some((used) => used.type === 'measure' && used.start === span.end),
      )
    : [];

/** Words that say what the figure is anyway: "per day" and "rate" for a daily rate. */
export function unitWords(
  { tokens }: TaggedQuestion,
  measure: Span<'measure'>,
  { measure: { quantity } }: SeriesView,
): number[] {
  const word = (index: number) => tokens[index]?.text ?? '';
  // "The crude oil rate" may be a price. "The rate of crude oil production" is not.
  const isRate = measure.tokens.some((index) => isActivity(word(index)));
  return tokens.flatMap(({ index, text }) => {
    if (text === 'value') {
      // "The value of gas exports" would be money. "What value" and "the latest value" are not.
      const isAmount = quantity === 'rate' || quantity === 'volume';
      const isFigure = /^(what|latest|exact)$/.test(word(index - 1)) && word(index + 1) !== 'of';
      return !isAmount || isFigure ? [index] : [];
    }
    if (quantity !== 'rate') return [];
    if (text === 'daily') return [index];
    if (text === 'rate') return isRate || word(index - 1) === 'daily' ? [index] : [];
    return text === 'day' && /^(per|a|each|every)$/.test(word(index - 1)) ? [index - 1, index] : [];
  });
}
