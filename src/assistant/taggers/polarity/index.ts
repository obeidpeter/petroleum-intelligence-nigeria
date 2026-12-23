// A small first version: "not in November" takes the word after "not" out of the question.
import type { Question, Tagger } from '../../contract.ts';
import { range, spanOf } from '../span.ts';

const negations = new Set(['not', 'excluding', 'except', 'without']);

const polarity: Tagger = {
  words: [...negations],
  tag: (question) =>
    question.tokens.flatMap(({ index, text }) => {
      if (!negations.has(text)) return [];
      const negates = reach(question, index);
      return spanOf(question, 'polarity', [index], { negates });
    }),
};
export default polarity;

/** Up to the next comma, "but" or "and". */
function reach({ tokens }: Question, at: number): number[] {
  const end = tokens.findIndex(
    ({ index, gap, text }) => index > at && (gap || text === 'but' || text === 'and'),
  );
  return range(at + 1, end < 0 ? tokens.length : end);
}
