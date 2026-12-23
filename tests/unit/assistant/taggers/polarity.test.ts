import assert from 'node:assert/strict';
import test from 'node:test';
import { tagged } from '../../../fixtures/assistant.ts';

test('a negation covers the words up to the next comma', () => {
  const [span] = tagged('oil not in November, in June', 'polarity');
  assert.deepEqual(span?.value.negates, [2, 3]);
  assert.deepEqual(tagged('oil in June', 'polarity'), []);
});
