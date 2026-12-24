import assert from 'node:assert/strict';
import test from 'node:test';
import { readAmount } from '../../../src/web/lib/amounts.ts';

test('an amount is read as people write it, and nothing is guessed', () => {
  for (const [text, amount] of [
    ['1716.74', 1716.74],
    ['1,716.74', 1716.74],
    [' 12,000,000 ', 12e6],
    ['0', 0],
    ['007', 7],
    ['1000000000000', 1e12],
  ] as const)
    assert.equal(readAmount(text), amount, text);
  for (const text of [
    '',
    '1716,74',
    '1,71',
    '-1',
    '1e9',
    '1 000',
    '.',
    '5.',
    'many',
    '1000000000001',
  ])
    assert.equal(readAmount(text), undefined, text);
});
