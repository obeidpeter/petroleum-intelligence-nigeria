import assert from 'node:assert/strict';
import test from 'node:test';
import { readerOf } from '../../../../src/assistant/intents/phrases.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { spansOf } from '../../../../src/assistant/taggers/span.ts';
import { realContext } from '../../../fixtures/assistant.ts';

/** A reader of a question about a map record, which stands in the text as A. */
function read(text: string) {
  const question = readAndTag(text, realContext);
  const assets = spansOf(question, 'entity').filter(({ value }) => value.kind === 'asset');
  return readerOf(question, { A: assets });
}
const leftOf = (reader: ReturnType<typeof read>) =>
  reader.left().map(({ surface }) => surface.toLowerCase());

test('a name stands in the text as one letter, so that a phrase can say where it has to be', () => {
  const reader = read('Does Chevron run Escravos Oil Terminal?');
  assert.equal(reader.text, ' does chevron run A ');
  assert.ok(reader.has('run A'));
  assert.ok(!reader.has('A run'));
  // The words of a name are not read for themselves.
  assert.ok(!reader.has('oil'));
});

test('a phrase fits whole words, with "~" for any ending', () => {
  const reader = read('Who operates the Bonga field?');
  assert.ok(reader.has('operat~'));
  assert.ok(!reader.has('operat'));
  assert.ok(reader.has('(run|operat)~ the A'));
  assert.ok(!reader.has('run|operate'));
});

test('only what was taken is understood', () => {
  const reader = read('Who operates the Bonga field and the canteen?');
  assert.deepEqual(leftOf(reader), ['who', 'operates', 'canteen']);
  assert.ok(reader.has('operat~'));
  assert.deepEqual(leftOf(reader), ['who', 'operates', 'canteen']);
  assert.ok(reader.take('who|operat~'));
  assert.deepEqual(leftOf(reader), ['canteen']);
  assert.ok(!reader.take('kitchen'));
  const canteen = reader.question.tokens.find(({ text }) => text === 'canteen');
  reader.add([canteen?.index ?? -1]);
  assert.deepEqual(leftOf(reader), []);
});

test('what was understood is given to the score with the names', () => {
  const reader = read('Who operates the Bonga field?');
  reader.take('operat~');
  const { uses, words } = reader.understood();
  assert.deepEqual(
    uses.map(({ surface }) => surface),
    ['Bonga field'],
  );
  assert.ok(words?.includes(1));
  assert.ok(!words?.includes(0));
});
