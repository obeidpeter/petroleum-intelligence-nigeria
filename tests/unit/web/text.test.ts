import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { loadData } from '../../../src/data/load.ts';
import { firstSentence, shorten, toDescription, toTitle } from '../../../src/web/lib/text.ts';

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
