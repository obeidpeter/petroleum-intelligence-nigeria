import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readWords } from '../../../scripts/lib/words.ts';
import { commonWords } from '../../../src/assistant/lexicon/common-words.ts';
import { pack, unpack } from '../../../src/shared/packed-words.ts';

const file = new URL('../../../src/assistant/lexicon/common-words.txt', import.meta.url);

test('a packed list has the same words', () => {
  assert.equal(pack(['absent', 'able', 'absence', 'able']), ' 0able2sence5t');
  assert.deepEqual(unpack(' 0able2sence5t'), ['able', 'absence', 'absent']);
  // Pairs that come often have a sign of their own, and so have pairs with such a sign.
  const nations = ['donation', 'elation', 'foundation', 'nation', 'relation', 'station'];
  assert.match(pack(nations), /^\S+ [\dA-Za-z]+$/);
  assert.deepEqual(unpack(pack(nations)), nations);
  // More than nine shared letters, and a word that starts with the whole word before it.
  const words = ['able', 'ablest', 'transformation', 'transformations', 'zone'];
  assert.deepEqual(unpack(pack(words)), words);
  assert.deepEqual(unpack(''), []);
});

test('the assistant has every ordinary word of the lists', async () => {
  const lists = readWords(await readFile(file, 'utf8'));
  assert.deepEqual(Object.keys(lists), ['free', 'telling', 'other']);
  for (const [name, words] of Object.entries(lists)) {
    assert.deepEqual(words, [...new Set(words)].sort(), `"${name}" is in order, without repeats`);
    assert.ok(words.length > 300 && words.every((word) => /^[a-z]+$/.test(word)));
  }
  assert.deepEqual([...commonWords], Object.values(lists).flat());
});
