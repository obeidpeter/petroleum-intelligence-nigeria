// A small first version: it knows the single words that ask for a calculation, and marks the rest
// as unsupported. The full version replaces this file and keeps OperationValue in contract.ts.
import type { OperationValue, Tagger } from '../../contract.ts';
import { operationWords } from '../../lexicon/words.ts';
import { spanOf } from '../span.ts';

const meanings: Record<string, OperationValue> = {
  average: { name: 'mean' },
  mean: { name: 'mean' },
  total: { name: 'sum' },
  sum: { name: 'sum' },
  highest: { name: 'max' },
  maximum: { name: 'max' },
  peak: { name: 'max' },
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
      .filter(({ text }) => operationWords.has(text))
      .map(({ index, text }) =>
        spanOf(question, 'operation', [index], meanings[text] ?? { name: 'unsupported' }),
      ),
};
export default operations;
