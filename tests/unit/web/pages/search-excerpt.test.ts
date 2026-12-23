import assert from 'node:assert/strict';
import test from 'node:test';
import { beginning, countWanted, sentenceWith } from '../../../../src/web/pages/search/excerpt.ts';

const long = (words: string) => `${'Something else stands here first, '.repeat(9)}${words}.`;

test('a result shows the first sentences that fit, or the start of a long one', () => {
  assert.equal(beginning('One sentence. Another one.'), 'One sentence. Another one.');
  assert.equal(beginning(`One sentence. ${long('and more')}`), 'One sentence.');
  assert.match(beginning(long('and more')), /^Something else .{100,230}…$/);
  assert.equal(beginning(''), '');
});

test('the sentence with the most words is shown', () => {
  const texts = ['Gas is sold. Petrol is sold at a station.', 'A gas station. Nothing.'];
  assert.equal(sentenceWith(texts, ['gas', 'station']), 'A gas station.');
  assert.equal(sentenceWith(texts, ['petrol']), 'Petrol is sold at a station.');
  assert.equal(sentenceWith(texts, ['rig']), undefined);
  assert.equal(sentenceWith([], ['rig']), undefined);
});

test('a long sentence is cut so that the words are in it', () => {
  const cut = sentenceWith([long('and then a refinery of some size')], ['refinery']);
  assert.match(cut ?? '', /^…\S.* refinery of some size\.$/);
  assert.ok((cut ?? '').length <= 242);
});

test('a word counts once, and when it begins like one that was looked for', () => {
  assert.equal(countWanted('Refineries and a refinery', ['refinery']), 1);
  assert.equal(countWanted('Petroleum, by law', ['petrol', 'law', 'rig']), 2);
  assert.equal(countWanted('Independent', ['in']), 0);
});
