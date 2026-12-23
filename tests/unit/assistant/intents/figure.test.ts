import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../../src/assistant/index.ts';
import { questionFor } from '../../../../src/assistant/respond/words.ts';
import { largeContext, largeData, today } from '../../../fixtures/assistant.ts';

const ask = (question: string, now = today) => answer(largeData, question, { now });
const valueOf = (id: string, month: string) =>
  largeContext.measures.get(id)?.points.get(month)?.value;

/** The kind, the measures and the months of a reply. */
const short = (question: string) => {
  const { kind, query } = ask(question);
  return [kind, query.measures.join(), query.periods.join()];
};

test('one month of a measure is an answer with the published figure', () => {
  const response = ask('What was crude oil production in June 2026?');
  assert.equal(response.kind, 'answer');
  assert.deepEqual(response.query, {
    intent: 'series',
    operation: 'point',
    measures: ['crude'],
    periods: ['2026-06'],
    entities: [],
  });
  assert.equal(response.interpretation, 'Crude oil only, June 2026.');
  assert.deepEqual(response.blocks[0], {
    type: 'stat',
    label: 'Crude oil only',
    value: valueOf('crude', '2026-06'),
    unit: 'kb/d',
    period: '2026-06',
    status: 'reported',
  });
  assert.equal(response.coverage?.text, 'June 2026 is published.');
});

test('without a month it is the latest one, and the reply says so', () => {
  for (const question of ['latest gas exports', 'gas exports', 'What are gas exports now?']) {
    const response = ask(question);
    assert.equal(response.query.operation, 'latest', question);
    assert.deepEqual(response.query.periods, ['2026-10'], question);
    assert.match(response.interpretation, /October 2026, the latest published month\.$/);
    assert.match(response.coverage?.text ?? '', /provisional/);
  }
});

test('every measure can be asked about with the question that the assistant offers', () => {
  for (const { measure, latest } of largeContext.measures.values()) {
    assert.deepEqual(short(questionFor(measure)), ['answer', measure.id, latest]);
    assert.deepEqual(short(questionFor(measure, '2026-08')), ['answer', measure.id, '2026-08']);
  }
});

test('a month without a figure is never replaced by another one', () => {
  const response = ask('crude oil production in December 2026');
  assert.equal(response.kind, 'not_covered');
  assert.deepEqual(response.query.periods, ['2026-12']);
  const text = JSON.stringify(response.blocks);
  assert.match(text, /December 2026 is not published yet, because the month has not ended/);
  assert.match(text, /Latest published month","text":"October 2026: /);
  assert.ok(!response.blocks.some((block) => block.type === 'stat'));
  assert.ok(response.citations.length);
  assert.match(JSON.stringify(ask('crude oil in June 2020').blocks), /start in January 2024/);
  assert.match(JSON.stringify(ask('crude oil in June 2027').blocks), /still to come/);
});

test('an unclear measure leads to questions that can be sent as they are', () => {
  for (const question of ['rigs in June', 'cooking gas', 'and in June?', 'production in June']) {
    const { kind, options = [] } = ask(question);
    assert.equal(kind, 'clarify', question);
    assert.ok(options.length >= 2, question);
    for (const option of options)
      assert.equal(ask(option.question).kind, 'answer', option.question);
  }
  assert.match(ask('and in June?').options?.[0]?.question ?? '', /in June 2026\?$/);
});

test('words that fit one name only are not taken for it', () => {
  const response = ask('petrol stock in June');
  assert.equal(response.kind, 'not_covered');
  assert.match(JSON.stringify(response.blocks), /figure for petrol days of stock in June 2026\?/);
});

test('"total" for one month is that month, with the volume when it is a daily rate', () => {
  const oil = ask('total crude oil production in June 2026');
  assert.deepEqual(oil.query.periods, ['2026-06']);
  const volume = Number((((valueOf('crude', '2026-06') ?? 0) * 30) / 1000).toPrecision(12));
  assert.ok(
    oil.blocks.some(
      (block) =>
        block.type === 'calc' && block.unit === 'million barrels' && block.value === volume,
    ),
  );
  assert.equal(ask('total gas exports in June 2026').kind, 'answer');
  assert.notEqual(ask('total gas exports').kind, 'answer');
});

test('the month that is not meant is left out', () => {
  assert.deepEqual(short('crude oil not in May, in June'), ['answer', 'crude', '2026-06']);
  assert.notEqual(ask('crude oil not in May').kind, 'answer');
});

test('"rate", "per day" and "value" are understood only where they fit', () => {
  for (const question of [
    'rate of crude oil production in June',
    'crude oil production per day in June',
    'daily crude oil production in June',
    'value of the crude oil price in June',
  ])
    assert.equal(ask(question).kind, 'answer', question);
  for (const question of ['value of gas exports in June', 'gas exports per day in June'])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a name that is also a glossary term is explained elsewhere, unless a figure is wanted', () => {
  const [term] = largeData.glossary;
  const data = {
    ...largeData,
    glossary: [{ ...(term as NonNullable<typeof term>), term: 'Condensate', aliases: [] }],
  };
  const kind = (question: string) => answer(data, question, { now: today }).kind;
  assert.notEqual(kind('What is condensate?'), 'answer');
  for (const question of ['condensate in June', 'latest condensate figure', 'how much condensate'])
    assert.equal(kind(question), 'answer', question);
});
