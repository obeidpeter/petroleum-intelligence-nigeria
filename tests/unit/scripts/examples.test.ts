import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readExamples, readPhrases } from '../../../scripts/lib/examples.ts';
import { examples, leadIns, tails } from '../../../src/worker/understanding/examples.gen.ts';
import { config } from '../../../src/worker/understanding/weights.ts';

const corpus = new URL('../../../scripts/understanding/corpus.txt', import.meta.url);
const trainer = new URL('../../../scripts/understanding/train.py', import.meta.url);

test('the worker has every example that the language model was trained on', async () => {
  const read = readExamples(await readFile(corpus, 'utf8'));
  assert.deepEqual(
    Object.fromEntries(Object.entries(read).map(([label, own]) => [label, own.join('|')])),
    examples,
  );
  // Every request that the model can propose has examples. Nothing is done about "reject".
  assert.deepEqual(
    Object.keys(examples).sort(),
    config.labels.filter((label) => label !== 'reject').sort(),
  );
  for (const own of Object.values(read))
    assert.ok(own.length >= 8 && own.every((form) => /^[a-z0-9]+(?: [a-z0-9]+)*$/.test(form)));
  // Both lines of a request are read, the second one too.
  assert.ok(read.point?.includes('how much was metric in period'));
  assert.ok(read.point?.includes('how large was metric in period'));
  assert.throws(() => readExamples('how much was metric in period'), /has no request type/);
});

test('the starts and ends of a question are those of the training script', async () => {
  const python = await readFile(trainer, 'utf8');
  assert.equal(leadIns, readPhrases(python, 'prefixes').join('|'));
  assert.equal(tails, readPhrases(python, 'suffixes').join('|'));
  // The script repeats the empty start so that most examples have none. It is no phrase.
  assert.ok(!leadIns.split('|').includes('') && !tails.split('|').includes(''));
  assert.ok(leadIns.split('|').includes('i need to know'));
  assert.ok(tails.split('|').includes('in the records'));
  assert.deepEqual(readPhrases("names = ['', 'a b', 'a b', 'c']\n", 'names'), ['a b', 'c']);
  assert.throws(() => readPhrases(python, 'endings'), /"endings" was not found/);
});
