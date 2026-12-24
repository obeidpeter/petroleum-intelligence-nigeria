import assert from 'node:assert/strict';
import test from 'node:test';
import { anchorsOf, mayMatch } from '../../../src/assistant/lexicon/anchors.ts';

test('the words that a pattern needs are read from it', () => {
  const cases: [string, readonly string[] | undefined][] = [
    ['gas (imports|exports)( abroad)?', ['imports', 'exports']],
    ['months? (of|in)?', ['month']],
    ['fines?|penalt\\w*', ['fine', 'penalt']],
    // One of the ways has no word, or the only word may be missing.
    ['petrol|\\d+', undefined],
    ['(petrol)?', undefined],
    ['(?:petrol ){0,2}', undefined],
    // What must not stand there is not needed, and what stands around it is.
    ['(?!diesel)petrol', ['petrol']],
    ['(?<=\\b(?:drop|fall)\\b.*)by how (?:much|many)$', ['drop', 'fall']],
    // Letters that are no word: a class, a sign and the name of a group.
    ['[abc]+', undefined],
    ['\\bin\\b', ['in']],
    ['(?<name>\\d+)', undefined],
  ];
  for (const [source, words] of cases) assert.deepEqual(anchorsOf(source), words, source);
});

// That no question is lost shows in everyday.test.ts and known.test.ts: their patterns all pass here.
test('a text without any of the words is not searched', () => {
  assert.equal(mayMatch(/gas (?:imports|exports)/, 'gas exports in june'), true);
  assert.equal(mayMatch(/gas (?:imports|exports)/, 'gas sales in june'), false);
  assert.equal(mayMatch(/\d+/, 'gas sales in june'), true);
});
