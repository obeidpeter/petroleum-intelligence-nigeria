import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { loadData } from '../../../src/data/load.ts';
import {
  firstSentence,
  paragraphsOf,
  shorten,
  toDescription,
  toTitle,
} from '../../../src/web/lib/text.ts';

test('the first sentence ends at its own full stop', () => {
  for (const [text, first] of [
    ['One. Two.', 'One.'],
    ['Only one.', 'Only one.'],
    ['Without a full stop', 'Without a full stop'],
    [
      'A factor of the U.S. Geological Survey. It is old.',
      'A factor of the U.S. Geological Survey.',
    ],
    ['About 7.33 barrels. More.', 'About 7.33 barrels.'],
    ['Order No. 9 changed it. Then it ended.', 'Order No. 9 changed it.'],
    ['Fuels, e.g. diesel. Others too.', 'Fuels, e.g. diesel.'],
    ['He said “stop.” Then he left.', 'He said “stop.”'],
    ['Is it? Yes.', 'Is it?'],
    ['Written by kb/d. 2026 was a year.', 'Written by kb/d.'],
  ] as const)
    assert.equal(firstSentence(text), first);
});

test('a long text is parted between its sentences, and loses none', async () => {
  assert.deepEqual(paragraphsOf(''), []);
  assert.deepEqual(paragraphsOf('One. Two. Three.', 10), ['One. Two.', 'Three.']);
  assert.deepEqual(paragraphsOf('A sentence that is too long. Two.', 10), [
    'A sentence that is too long.',
    'Two.',
  ]);
  // What points back to a sentence stays with it, or takes it along.
  assert.deepEqual(paragraphsOf('One. Two is next. It is more.', 25), [
    'One.',
    'Two is next. It is more.',
  ]);
  assert.deepEqual(paragraphsOf('One is first. It is a number.', 25), [
    'One is first. It is a number.',
  ]);
  assert.deepEqual(paragraphsOf('One is the first. It is a number that is small.', 25), [
    'One is the first.',
    'It is a number that is small.',
  ]);
  const { routes } = await loadData(join(root, 'data'));
  for (const { costNote, permits } of routes)
    for (const text of [costNote, ...permits.map((permit) => permit.text)]) {
      const paragraphs = paragraphsOf(text);
      assert.equal(paragraphs.join(' '), text);
      for (const paragraph of paragraphs) assert.match(paragraph, /[.?!][”"’)]?$/);
    }
});

test('no definition loses a part of its first sentence', async () => {
  const { glossary } = await loadData(join(root, 'data'));
  for (const { id, definition } of glossary) {
    const first = firstSentence(definition);
    assert.ok(definition.startsWith(first) && first.length > 12, `${id}: ${first}`);
    const rest = definition.slice(first.length);
    assert.match(rest, /^$|^ [\p{Lu}\p{N}“]/u, id);
  }
});

test('a text that is too long ends after a whole word', () => {
  assert.equal(shorten('one two three', 13), 'one two three');
  assert.equal(shorten('one two three', 12), 'one two…');
  assert.equal(shorten('one, two three', 6), 'one…');
  assert.equal(shorten('abcdefghijkl', 6), 'abcde…');
  for (let most = 5; most < 40; most++)
    assert.ok(shorten('Nigerian Midstream and Downstream Petroleum', most).length <= most);
  assert.ok(toDescription('word '.repeat(60)).length <= 160);
});

test('a title gets the longest ending that has room', () => {
  assert.equal(
    toTitle('Barrel', ': meaning and sources', ': meaning'),
    'Barrel: meaning and sources',
  );
  const long = 'Nigerian Midstream and Downstream Petroleum Regulatory';
  assert.equal(toTitle(long, ': meaning and sources', ': meaning'), `${long}: meaning`);
  assert.ok(toTitle(`${long} ${long}`, ': meaning').length <= 65);
});
