import assert from 'node:assert/strict';
import test from 'node:test';
import { readQuestion } from '../../../../src/assistant/normalise/index.ts';
import { allPhrases, phraseList } from '../../../../src/assistant/taggers/phrases.ts';
import { largeContext } from '../../../fixtures/assistant.ts';

const list = phraseList([
  ['fuel|petrol depot', 'depot'],
  ['petrol', 'petrol'],
  ['gas? pipeline', 'pipeline'],
] as const);
const found = (text: string) =>
  allPhrases(list, readQuestion(text, largeContext.lexicon)).map(({ start, end, meaning }) => [
    meaning,
    start,
    end,
  ]);

test('every phrase of a question is found, with its place', () => {
  assert.deepEqual(found('who regulates petrol depot and gas pipeline'), [
    ['depot', 2, 4],
    ['pipeline', 5, 7],
  ]);
  assert.deepEqual(found('petrol, pipeline, petrol'), [
    ['petrol', 0, 1],
    ['pipeline', 1, 2],
    ['petrol', 2, 3],
  ]);
  assert.deepEqual(found('who regulates electricity'), []);
});

test('the longest phrase wins, and a word belongs to one phrase', () => {
  assert.deepEqual(found('petrol depot'), [['depot', 0, 2]]);
  // A comma ends a phrase.
  assert.deepEqual(found('petrol, depot'), [['petrol', 0, 1]]);
});
