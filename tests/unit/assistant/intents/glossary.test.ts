import assert from 'node:assert/strict';
import test from 'node:test';
import glossary from '../../../../src/assistant/intents/glossary/index.ts';
import { contextFor, trace } from '../../../../src/assistant/pipeline.ts';
import { realContext } from '../../../fixtures/assistant.ts';

const ask = (question: string) => trace(question, realContext, { intents: { glossary } }).response;
const termOf = (id: string) => realContext.data.glossary.find((term) => term.id === id)!;
/** The text of each block, with its label. */
const read = (question: string) =>
  ask(question).blocks.map((block) => (block.type === 'text' ? [block.label, block.text] : []));

test('a word is explained with the definition of the glossary, its example and its source', () => {
  const term = termOf('shrinkage');
  const { kind, title, query, citations, links } = ask('What does shrinkage mean?');
  assert.deepEqual([kind, title], ['answer', term.term]);
  assert.deepEqual(query, {
    intent: 'glossary',
    operation: 'define',
    measures: [],
    periods: [],
    entities: ['term/shrinkage'],
  });
  assert.deepEqual(read('What does shrinkage mean?')[0], ['Definition', term.definition]);
  assert.deepEqual(
    citations.map(({ id }) => id),
    [...new Set(term.cites.map(({ source }) => source))],
  );
  assert.equal(links[0]?.label, 'See the glossary term "Shrinkage"');
});

test('every term can be asked for by its name', () => {
  for (const { id, term } of realContext.data.glossary) {
    const { kind, query } = ask(`What is ${term}?`);
    assert.equal(kind, 'answer', term);
    assert.ok(query.entities.includes(`term/${id}`), `${term}: ${query.entities.join()}`);
  }
});

test('how a question is put changes nothing', () => {
  for (const question of [
    'define shrinkage',
    'shrinkage',
    'wetin be shrinkage',
    'shrinkage meaning in oil and gas pls',
    'explain shrinkage like I am five',
    'abeg what is the meaning of shrinkage in the petroleum industry',
  ])
    assert.deepEqual(ask(question).query.entities, ['term/shrinkage'], question);
});

test('a name that only holds a known word is not explained by that word', () => {
  const { kind, query, blocks } = ask('what is an overriding royalty interest');
  assert.deepEqual([kind, query.topic], ['not_covered', 'undefined-term']);
  assert.deepEqual(blocks[0], {
    type: 'text',
    label: 'Why',
    text: 'The glossary does not explain "overriding royalty interest".',
  });
});

test('a refusal does not need the subject behind it to be in the data', () => {
  const data = { ...realContext.data, topics: [] };
  const context = contextFor(data, realContext.now);
  const { response } = trace('what is an overriding royalty interest', context, {
    intents: { glossary },
  });
  assert.equal(response.kind, 'not_covered');
  assert.equal(response.query.topic, undefined);
  assert.match(JSON.stringify(response.blocks), /The glossary does not explain/);
});

test('two words are explained side by side, and one entry for both only once', () => {
  assert.deepEqual(ask('difference between a joint venture and a PSC').query.entities, [
    'term/joint-venture',
    'term/production-sharing-contract',
  ]);
  assert.deepEqual(ask('FSO vs FPSO').query.entities, ['term/fpso']);
});

test('a question about a figure, a place or an office is left to others', () => {
  for (const question of [
    'What was gas flaring in June 2026?',
    'how much crude oil did Nigeria produce last year',
    'where is the Bonga FPSO',
    'who regulates cooking gas plants',
    'who is the minister of petroleum',
    'what is the API gravity of Bonny Light',
    'how do I get a licence for a CNG station in Kano',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('only the entry that answers is shown', () => {
  // "Petrol" stands in the question, and the answer speaks of "petroleum".
  assert.deepEqual(ask('Is the price of petrol controlled by government?').query.entities, [
    'term/price-deregulation',
  ]);
});

test('a detail of an entry stands first, and the rest of the entry follows', () => {
  const [first, more] = read('can the flare penalty be deducted from tax');
  assert.deepEqual([first?.[0], more?.[0]], ['Answer', 'More from this entry']);
  assert.match(first?.[1] ?? '', /cannot be recovered as a cost or deducted for tax/);
  // The entry is shown whole, so nothing it says is lost.
  assert.equal(
    `${first?.[1]} ${more?.[1]}`.split(' ').sort().join(' '),
    termOf('flare-penalty').definition.split(' ').sort().join(' '),
  );
});
