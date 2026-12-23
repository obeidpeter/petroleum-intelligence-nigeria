// A small first version: it knows the single words that ask for a calculation, and marks the rest
// as unsupported. The full version replaces this file and keeps OperationValue in contract.ts.
import type { OperationValue, Question, Tagger, Token } from '../../contract.ts';
import { operationWords } from '../../lexicon/words.ts';
import { asksToShare } from '../requests.ts';
import { spanOf } from '../span.ts';

const meanings: Record<string, OperationValue> = {
  average: { name: 'mean' },
  mean: { name: 'mean' },
  total: { name: 'sum' },
  sum: { name: 'sum' },
  highest: { name: 'max' },
  maximum: { name: 'max' },
  peak: { name: 'max' },
  // The record production is the highest one. The periods tagger takes "on record".
  record: { name: 'max' },
  lowest: { name: 'min' },
  minimum: { name: 'min' },
  compare: { name: 'compare' },
  versus: { name: 'compare' },
  difference: { name: 'difference' },
  change: { name: 'difference' },
  trend: { name: 'trend' },
  share: { name: 'share' },
};

const operations: Tagger = {
  words: [...operationWords],
  tag: (question) =>
    question.tokens
      .filter((token) => operationWords.has(token.text) && asksToCalculate(question, token))
      .map(({ index, text }) =>
        spanOf(question, 'operation', [index], meanings[text] ?? { name: 'unsupported' }),
      ),
};
export default operations;

/** False for a word with another sense: "please share", "did Nigeria record", "Total's output". */
function asksToCalculate({ tokens }: Question, { index, text, possessive }: Token): boolean {
  if (possessive || asksToShare(tokens, index)) return false;
  const before = tokens.slice(Math.max(0, index - 3), index).map((token) => token.text);
  return !(text === 'record' && before.some((word) => /^(do|does|did|to)$/.test(word)));
}
