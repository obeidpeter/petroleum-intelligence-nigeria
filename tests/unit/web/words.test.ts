import assert from 'node:assert/strict';
import test from 'node:test';
import { isWanted, markWords, simplify, tellingWords } from '../../../src/web/lib/words.ts';

test('words are read without capitals, accents, signs and the "s" of a plural', () => {
  for (const [text, simple] of [
    ['  Port-Harcourt, Refineries! ', 'port harcourt refinery'],
    ['Òkìtìpupa', 'okitipupa'],
    ['NUPRC’s gas', 'nuprc gas'],
    ['Licences and LNG', 'licence and lng'],
    ['Loss, basis, status', 'loss basis status'],
    ['₦5,000', '5 000'],
    ['?!', ''],
  ] as const)
    assert.equal(simplify(text), simple);
});

test('small words are left out, unless there are no others', () => {
  assert.deepEqual(tellingWords(['what', 'is', 'gas']), ['gas']);
  assert.deepEqual(tellingWords(['gas', 'gas']), ['gas']);
  assert.deepEqual(tellingWords(['what', 'is']), ['what', 'is']);
});

test('a word is wanted when it begins like one that was looked for', () => {
  assert.ok(isWanted('Licences', ['licence']));
  assert.ok(isWanted('Petroleum', ['petrol']));
  assert.ok(!isWanted('independent', ['in']));
  assert.ok(!isWanted('gas', ['oil']));
});

test('a text in pieces is still the same text', () => {
  const text = 'Gas, and “gasoline”: 12% of all gas-fired plants’ fuel.';
  const pieces = markWords(text, ['gas', 'plant']);
  assert.equal(pieces.map((piece) => piece.text).join(''), text);
  assert.deepEqual(
    pieces.flatMap((piece) => (piece.wanted ? [piece.text] : [])),
    ['Gas', 'gasoline', 'gas', 'plants’'],
  );
  assert.deepEqual(markWords(text, []), [{ text, wanted: false }]);
  assert.deepEqual(markWords('', ['gas']), []);
});
