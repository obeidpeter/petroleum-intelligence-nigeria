// A small first version: "not in November" takes the words after "not" out of the question. An
// answer that does not use the span is stopped, so nothing that was left out can be lost.
import type { Question, Tagger } from '../../contract.ts';
import { range, spanOf } from '../span.ts';

/** With the words that have to stand before or after the first one. */
const negations: Record<string, { before?: RegExp; after?: string }[]> = {
  not: [{}],
  excluding: [{}],
  exclude: [{}],
  except: [{ after: 'for' }, {}],
  without: [{}],
  minus: [{}],
  // "All but June", "nothing but gas".
  but: [{ before: /^(all|any|every|everything|everyone|anything|nothing|none)$/ }],
  other: [{ after: 'than' }],
  rather: [{ after: 'than' }],
  apart: [{ after: 'from' }],
  aside: [{ after: 'from' }],
  instead: [{ after: 'of' }],
};

const polarity: Tagger = {
  words: Object.keys(negations),
  tag: (question) =>
    question.tokens.flatMap(({ index, text }) => {
      const word = (at: number) => question.tokens[at]?.text ?? '';
      const fitting = (Object.hasOwn(negations, text) ? (negations[text] ?? []) : []).find(
        ({ before, after }) =>
          (!before || before.test(word(index - 1))) && (!after || word(index + 1) === after),
      );
      if (!fitting) return [];
      // "Not only in June but also in July" leaves nothing out.
      if (text === 'not' && /^(only|just)$/.test(word(index + 1)))
        return spanOf(question, 'polarity', [index, index + 1], { negates: [] });
      const own = [
        ...(fitting.before ? [index - 1] : []),
        index,
        ...(fitting.after ? [index + 1] : []),
      ];
      return spanOf(question, 'polarity', own, {
        negates: reach(question, own.at(-1) as number),
      });
    }),
};
export default polarity;

/** Up to the next comma, "but" or "and". */
function reach({ tokens }: Question, at: number): number[] {
  const end = tokens.findIndex(
    ({ index, gap, text }) =>
      index > at && ((index > at + 1 && gap) || text === 'but' || text === 'and'),
  );
  return range(at + 1, end < 0 ? tokens.length : end);
}
