import assert from 'node:assert/strict';
import test from 'node:test';
import type { Question, Span, Tagger } from '../../../../src/assistant/contract.ts';
import { readQuestion } from '../../../../src/assistant/normalise/index.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { resolveOverlaps, tag } from '../../../../src/assistant/taggers/resolve.ts';
import { range, spanOf, surfaceOf } from '../../../../src/assistant/taggers/span.ts';
import { largeContext } from '../../../fixtures/assistant.ts';

const question = (text: string): Question => readQuestion(text, largeContext.lexicon);

test('a span knows its words, also when they do not stand together', () => {
  const read = question('How much gas did Nigeria sell locally, in Agust?');
  const span = spanOf(read, 'period', [8, 2, 5, 2], { form: 'latest' }, { confidence: 0.4 });
  assert.deepEqual([span.start, span.end, span.tokens], [2, 9, [2, 5, 8]]);
  assert.equal(span.surface, 'gas sell Agust');
  assert.deepEqual(span.resolvedFrom, [{ written: 'Agust', read: 'August' }]);
  assert.equal(span.confidence, 0.4);
  assert.equal(surfaceOf(read, read.tokens.slice(5, 9)), 'sell locally, in Agust');
  assert.throws(() => spanOf(read, 'period', [], { form: 'latest' }), RangeError);
  assert.throws(() => spanOf(read, 'period', [99], { form: 'latest' }), RangeError);
  assert.equal(surfaceOf(question('whats oil'), question('whats oil').tokens), 'whats oil');
});

const five = question('one two three four five');
const spanAt = (start: number, end: number, type: 'period' | 'operation' = 'period') =>
  type === 'period'
    ? spanOf(five, type, range(start, end), { form: 'latest' })
    : spanOf(five, type, range(start, end), { name: 'mean' });
const tagger = (settle?: Tagger['settle']): Tagger => ({
  tag: () => [],
  ...(settle ? { settle } : {}),
});
const resolve = (...items: [Span, Tagger][]) =>
  resolveOverlaps(
    items.map(([span, own]) => ({ span, tagger: own })),
    five,
    largeContext,
  );

test('of overlapping spans the one with more words stays, and equal ones stay together', () => {
  const [short, long, other] = [spanAt(1, 2), spanAt(0, 3, 'operation'), spanAt(3, 5)];
  assert.deepEqual(resolve([short, tagger()], [long, tagger()], [other, tagger()]), [long, other]);
  const twin = spanAt(1, 2, 'operation');
  assert.deepEqual(resolve([short, tagger()], [twin, tagger()]), [twin, short]);
});

test('a name made of ordinary words never removes another span', () => {
  const name = (start: number, end: number, options: { transparent?: true } = {}) =>
    spanOf(five, 'entity', range(start, end), { kind: 'term', ids: ['x'] }, options);
  const term = name(0, 4, { transparent: true });
  const [month, longer] = [spanAt(1, 2), name(0, 5, { transparent: true })];
  // The glossary term "daily average" leaves the average in place, and is still there itself.
  assert.deepEqual(resolve([term, tagger()], [month, tagger()]), [term, month]);
  assert.deepEqual(resolve([term, tagger()], [spanAt(0, 5), tagger()]).length, 2);
  // Only a longer name removes it.
  assert.deepEqual(resolve([term, tagger()], [longer, tagger()]), [longer]);
  assert.deepEqual(resolve([term, tagger()], [name(0, 5), tagger()]), [name(0, 5)]);
  assert.deepEqual(resolve([name(1, 2), tagger()], [term, tagger()]).length, 2);
});

test('a measure known by a part of its name gives way to every longer name', () => {
  const guess = (start: number, end: number) =>
    spanOf(five, 'measure', range(start, end), { ids: ['crude', 'gas'], partial: true });
  const measure = (start: number, end: number) =>
    spanOf(five, 'measure', range(start, end), { ids: ['crude'] });
  const term = spanOf(
    five,
    'entity',
    range(0, 3),
    { kind: 'term', ids: ['x'] },
    { transparent: true },
  );
  const topic = spanOf(five, 'topic', [1, 3], { ids: ['fuel-prices'] }, { transparent: true });
  // "Production" in "deferred production", and "petrol" in "the price of petrol"
  assert.deepEqual(resolve([guess(1, 2), tagger()], [term, tagger()]), [term]);
  assert.deepEqual(resolve([guess(1, 2), tagger()], [topic, tagger()]), [topic]);
  assert.deepEqual(resolve([measure(1, 2), tagger()], [term, tagger()]).length, 2);
  // As long as the name, or with a word of its own, it stays. It removes nothing itself.
  assert.deepEqual(resolve([guess(0, 3), tagger()], [term, tagger()]).length, 2);
  assert.deepEqual(resolve([guess(2, 5), tagger()], [term, tagger()]).length, 2);
  assert.deepEqual(resolve([guess(0, 3), tagger()], [spanAt(1, 2), tagger()]).length, 2);
  // "Gas plants" are on the map.
  const layer = spanOf(five, 'entity', range(0, 3), { kind: 'layer', ids: ['x'] });
  assert.deepEqual(resolve([guess(0, 3), tagger()], [layer, tagger()]), [layer]);
});

test('a topic goes when the question rules it out or the figures say it all', () => {
  const topic = spanOf(five, 'topic', [0, 3], { ids: ['imports'] }, { transparent: true });
  const measure = (...tokens: number[]) => spanOf(five, 'measure', tokens, { ids: ['crude'] });
  const not = spanOf(five, 'polarity', [2], { negates: [3] });
  assert.deepEqual(resolve([topic, tagger()], [not, tagger()]), [not]);
  // "Petrol supply compared to imports": two figures have both words.
  const [supply, imports] = [measure(0, 1), measure(3)];
  assert.deepEqual(resolve([topic, tagger()], [supply, tagger()]), [supply, topic]);
  assert.deepEqual(resolve([topic, tagger()], [supply, tagger()], [imports, tagger()]), [
    supply,
    imports,
  ]);
});

test('a tagger can decide between its span and a rival', () => {
  const [short, long] = [spanAt(1, 2), spanAt(0, 3, 'operation')];
  assert.deepEqual(resolve([short, tagger(() => 'own')], [long, tagger()]), [short]);
  assert.deepEqual(resolve([short, tagger()], [long, tagger(() => 'rival')]), [short]);
  assert.deepEqual(resolve([short, tagger(() => 'rival')], [long, tagger()]), [long]);
  // They disagree, so the size decides.
  assert.deepEqual(resolve([short, tagger(() => 'own')], [long, tagger(() => 'own')]), [long]);
  assert.deepEqual(resolve([short, tagger(() => undefined)], [long, tagger()]), [long]);
});

test('a span that lost to one that is out itself comes back', () => {
  const [small, middle, big] = [spanAt(0, 1), spanAt(0, 2, 'operation'), spanAt(1, 5)];
  // The big one beats the middle one, which beat the small one.
  assert.deepEqual(resolve([small, tagger()], [middle, tagger()], [big, tagger()]), [small, big]);
});

test('all taggers are asked about the same question', () => {
  const found = tag(
    five,
    [{ tag: () => [spanAt(0, 1)] }, { tag: () => [spanAt(3, 4, 'operation')] }],
    largeContext,
  );
  assert.deepEqual(
    found.map((span) => span.type),
    ['period', 'operation'],
  );
  assert.ok(readAndTag('oil in June', largeContext).spans.length >= 2);
});
