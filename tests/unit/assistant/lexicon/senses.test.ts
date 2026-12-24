import assert from 'node:assert/strict';
import test from 'node:test';
import { nameChecker } from '../../../../src/assistant/lexicon/senses.ts';
import { readQuestion } from '../../../../src/assistant/normalise/index.ts';
import { largeContext } from '../../../fixtures/assistant.ts';

/** Whether words of a text count as a name. */
const isName = (text: string, name: string) => {
  const question = readQuestion(text, largeContext.lexicon);
  const words = question.tokens.map((token) => token.surface);
  const [first] = name.split(' ');
  const start = words.indexOf(first ?? '');
  assert.ok(start >= 0, text);
  return nameChecker(question)({ start, end: start + name.split(' ').length });
};

test('a word is no name inside a phrase that means something else', () => {
  for (const [text, word] of [
    ['oil production two months ago', 'ago'],
    ['Mr Okoro runs a station', 'Okoro'],
    ['who makes Dangote cement', 'Dangote'],
    ['bus terminal in Lagos', 'terminal'],
    ['trips on the River Niger', 'Niger'],
  ] as const)
    assert.equal(isName(text, word), false, text);
});

test('a name that is the whole phrase or goes on beyond it stays one', () => {
  for (const [text, name] of [
    ['price of ago', 'ago'],
    ['Where is the MRS Apapa terminal', 'MRS Apapa terminal'],
    ['months, AGO and petrol', 'AGO'],
  ] as const)
    assert.equal(isName(text, name), true, text);
});
