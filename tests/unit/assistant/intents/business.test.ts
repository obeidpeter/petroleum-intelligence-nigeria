import assert from 'node:assert/strict';
import test from 'node:test';
import {
  limitIn,
  allowances,
  conceptOf,
  conceptsIn,
  inText,
  listOn,
  namedIn,
  ownAdvice,
  permitsFrom,
  quantitiesIn,
  sentencesIn,
  textCites,
  textOn,
  wordsLike,
} from '../../../../src/assistant/intents/business.ts';
import { readAndTag, trace } from '../../../../src/assistant/pipeline.ts';
import { realContext } from '../../../fixtures/assistant.ts';
import {
  askBusiness,
  businessIntents,
  problemsWith,
  routeOf,
  routesIn,
} from '../../../fixtures/business-answers.ts';
import * as fixture from '../../../fixtures/business.ts';

const { nearMisses, ...groups } = fixture;
const read = (question: string) => readAndTag(question, realContext);

for (const [group, questions] of Object.entries(groups))
  test(`every question about ${group} has its answer`, () => {
    assert.ok(questions.length >= 30, `${questions.length} questions`);
    assert.deepEqual(
      questions.flatMap((question) => problemsWith(question, askBusiness(question.ask))),
      [],
    );
  });

test('a question that only looks like one about a route gets no reply about a route', () => {
  const answered = nearMisses.filter((question) => {
    const { kind, query } = askBusiness(question);
    return kind === 'answer' && query.intent === 'route';
  });
  assert.deepEqual(answered, []);
});

test('every answer has a source, a page to check and no amount without its unit', () => {
  for (const { ask } of Object.values(groups).flat()) {
    const { blocks, citations, links, title } = askBusiness(ask);
    assert.ok(blocks.length && citations.length && links.length, ask);
    assert.ok(title.length <= 230, `${title.length} characters: ${title}`);
    for (const block of blocks)
      if (block.type === 'table')
        for (const [index, { kind, unit }] of block.columns.entries()) {
          const isAmount = block.rows.some((row) => typeof row[index] === 'number');
          assert.equal(isAmount, kind === 'number', ask);
          assert.equal(isAmount, unit === 'naira' || unit === 'US$', ask);
        }
  }
});

test('a question takes a few milliseconds', () => {
  const questions = Object.values(groups).flat();
  const run = () => {
    const start = performance.now();
    for (const { ask } of questions) trace(ask, realContext, { intents: businessIntents });
    return (performance.now() - start) / questions.length;
  };
  run();
  const time = Math.min(run(), run());
  assert.ok(time < 5, `${time.toFixed(2)} ms`);
});

test('the route follows from the words that say the most about it', () => {
  const routes = (question: string) => routesIn(askBusiness(question)).join();
  const permit = (name: string) => `Which permits does ${name} need?`;
  assert.equal(routes(permit('a gas shop')), 'lpg-distribution');
  assert.equal(routes(permit('an LPG plant')), 'lpg-refilling-plant');
  assert.equal(routes(permit('a tanker company')), 'petroleum-haulage');
  // The work counts more than the place, and the product.
  assert.equal(routes(permit('software for LPG distributors')), 'gas-logistics-software');
  assert.equal(
    routes(permit('calibration of filling station tanks')),
    'inspection-and-calibration',
  );
});

test('a body that gives none of these permits is not passed over', () => {
  const { interpretation } = askBusiness(
    'How do I get a filling station licence from the host community trust?',
  );
  assert.match(interpretation, /Not used: "host community trust"/);
  for (const question of ['Is it NNPC that gives out licences?', 'What became of the DPR licence?'])
    assert.notEqual(askBusiness(question).kind, 'answer', question);
});

test('words with the same meaning are one concept, and others are not', () => {
  const same = (...words: string[]) => new Set(words.map(conceptOf)).size === 1;
  assert.ok(same('penalty', 'penalties', 'fined', 'fine', 'offence'));
  assert.ok(same('construct', 'constructing', 'construction', 'build', 'installing'));
  assert.ok(same('licence', 'permits', 'approvals', 'authorised'));
  assert.ok(same('transfer', 'transferable'));
  assert.ok(!same('product', 'production'));
  assert.ok(!same('establish', 'operate'));
  assert.ok(!same('calibrate', 'certificate'));
});

test('a text says "product" for fuel, but not for a lubricant', () => {
  const fuel = conceptOf('petrol');
  assert.ok(conceptsIn('Never move product between trucks').has(fuel));
  assert.ok(!conceptsIn('Products without a mark, for lubricants').has(fuel));
  assert.ok(!conceptsIn('SON marks and product registration').has(fuel));
  assert.ok(conceptsIn('up to 60,000 litres').has('in litres'));
});

test('amounts are read with their unit and scale', () => {
  const quantities = (question: string) =>
    quantitiesIn(read(question)).map(({ value, unit, isMore }) => [value, unit, isMore]);
  assert.deepEqual(quantities('I have 5 million naira'), [[5e6, 'naira', false]]);
  assert.deepEqual(quantities('more than 500 kg of gas'), [[500, 'kilograms', true]]);
  assert.deepEqual(quantities('a tank of 60,000 litres'), [[60_000, 'litres', false]]);
});

test('an amount is held against a limit in the same unit only', () => {
  const text = 'An outlet may store up to 500 kilograms.';
  const compared = (value: number, isMore = false, unit = 'kilograms') =>
    limitIn({ value, unit, isMore }, text).text;
  assert.equal(compared(300), '300 kilograms is within the limit of 500 kilograms.');
  assert.equal(compared(500), '500 kilograms is within the limit of 500 kilograms.');
  assert.equal(compared(500, true), 'More than 500 kilograms is above the limit of 500 kilograms.');
  assert.match(compared(60, false, 'litres'), /^60 litres: the text gives no limit in litres/);

  // "Less than" and "more than" say who a duty is for, and are no limit to stay within.
  const duty = 'Required for an outlet with less than 270,000 litres of storage.';
  const held = (value: number) => limitIn({ value, unit: 'litres', isMore: false }, duty).text;
  assert.equal(held(50_000), '50,000 litres is less than the 270,000 litres in this text.');
  assert.equal(held(270_000), '270,000 litres is exactly the 270,000 litres in this text.');
  assert.equal(held(310_000), '310,000 litres is more than the 270,000 litres in this text.');
});

test('a pattern finds whole words, and the ones around a name', () => {
  assert.deepEqual(wordsLike(read('the cost of a costly licence'), 'costs?|licen[cs]e'), [1, 5]);
  assert.deepEqual(wordsLike(read('fees'), 'fee'), []);
});

test('the documents that a sentence names are its sources', () => {
  const route = routeOf('filling-station');
  const sources = (text: string) => namedIn(route, text).map(({ source }) => source);
  assert.deepEqual(sources('The Environmental Regulations ask for it.'), [
    'nmdpra-environmental-regulations-2023',
  ]);
  assert.deepEqual(sources('Keep a list of the tanks.'), []);
  // Then the reply says so, and names those of the route.
  assert.ok(textCites(route, 'Keep a list of the tanks.').length);
  assert.match(JSON.stringify(ownAdvice(route, 'Keep a list of the tanks.')), /own guidance/);
  assert.match(JSON.stringify(ownAdvice(route, 'NMDPRA asks for a list.')), /names no document/);
  assert.deepEqual(ownAdvice(route, 'The Environmental Regulations ask for it.'), []);
  // A document that the route does not list is never named.
  for (const item of realContext.data.routes)
    for (const { text } of [...item.permits, ...item.steps])
      for (const { source } of namedIn(item, text)) assert.ok(item.sources.includes(source));
});

test('permits are told apart by the regulator that gives them', () => {
  const { permits } = routeOf('upstream-service-company');
  const from = permitsFrom(permits, ['NUPRC']);
  assert.ok(from.length && from.length < permits.length);
  assert.ok(from.every(({ authority }) => authority.includes('NUPRC')));
  assert.equal(permitsFrom(permits, []).length, permits.length);
});

test('texts are cut into sentences, and titles fit into one', () => {
  assert.deepEqual(sentencesIn('The fee is ₦5,500. Ask first. “No” is an answer.'), [
    'The fee is ₦5,500.',
    'Ask first.',
    '“No” is an answer.',
  ]);
  assert.equal(inText('Licence to operate (LTO)'), 'licence to operate (LTO)');
  assert.equal(inText('LPG Category D licence'), 'LPG Category D licence');
  assert.equal(
    inText('Nigerian Content Equipment Certificate'),
    'Nigerian Content Equipment Certificate',
  );
});

test('empty blocks are left out', () => {
  assert.deepEqual([...textOn('Note', ''), ...listOn('Notes', []), ...allowances([])], []);
  const [table] = allowances([['To start', { low: 1, high: 2 }]]);
  assert.ok(table?.type === 'table');
  assert.deepEqual(table.rows, [['To start', 1, 2]]);
  assert.match(table.label, /not quotes/);
});
