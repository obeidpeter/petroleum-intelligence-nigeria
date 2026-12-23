import assert from 'node:assert/strict';
import test from 'node:test';
import { tagged } from '../../../fixtures/assistant.ts';

test('a negation covers the words up to the next comma', () => {
  const [span] = tagged('oil not in November, in June', 'polarity');
  assert.deepEqual(span?.value.negates, [2, 3]);
  assert.deepEqual(tagged('oil in June', 'polarity'), []);
});

test('an exclusion is found however it is put', () => {
  const read = (text: string) =>
    tagged(text, 'polarity').map(({ surface, value }) => [surface.toLowerCase(), value.negates]);
  const cases: Record<string, unknown> = {
    'all but gas': [['all but', [2]]],
    'oil in all but June 2026': [['all but', [4, 5]]],
    'everything except for gas': [['except for', [3]]],
    'oil rather than gas': [['rather than', [3]]],
    'instead of gas, oil': [['instead of', [2]]],
    'oil apart from June': [['apart from', [3]]],
    'oil excluding June': [['excluding', [2]]],
    // Nothing is left out here, but the question is about more than June.
    'oil not only in June but also in July': [['not only', []]],
    'oil but June': [],
  };
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(read(text), expected, text);
});
