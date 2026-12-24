import assert from 'node:assert/strict';
import test from 'node:test';
import figureIntent from '../../../../src/assistant/intents/figure/index.ts';
import { contextFor, trace } from '../../../../src/assistant/pipeline.ts';
import { questionFor } from '../../../../src/assistant/respond/words.ts';
import { largeContext, largeData, realContext, today } from '../../../fixtures/assistant.ts';

/**
 * Asks this intent alone. What the whole assistant says about a question depends on every other
 * module, and is checked by the golden questions.
 */
const ask = (question: string, context = largeContext) =>
  trace(question, context, { intents: { figure: figureIntent } }).response;
const valueOf = (id: string, month: string) =>
  largeContext.measures.get(id)?.points.get(month)?.value;

/** The kind, the measures and the months of a reply. */
const short = (question: string, context = largeContext) => {
  const { kind, query } = ask(question, context);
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
    digits: 2,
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
  for (const context of [largeContext, realContext])
    for (const { measure, latest } of context.measures.values()) {
      const read = (month?: string) => short(questionFor(measure, month), context);
      assert.deepEqual(read(), ['answer', measure.id, latest]);
      assert.deepEqual(read(latest), ['answer', measure.id, latest]);
    }
});

test('a month without a figure is never replaced by another one', () => {
  const response = ask('crude oil production in December 2026');
  assert.equal(response.kind, 'not_covered');
  assert.deepEqual(response.query.periods, ['2026-12']);
  assert.equal(
    response.coverage?.text,
    'December 2026 is not published yet, because the month has not ended.',
  );
  const text = JSON.stringify(response.blocks);
  assert.match(text, /Latest published month","text":"October 2026: /);
  assert.ok(!response.blocks.some((block) => block.type === 'stat'));
  assert.ok(response.citations.length);
  assert.match(ask('crude oil in June 2020').coverage?.text ?? '', /start in January 2021/);
  assert.match(ask('crude oil in June 2027').coverage?.text ?? '', /still to come/);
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
  for (const question of [
    'crude oil not in May',
    'crude oil excluding June 2026',
    'all but crude oil in June 2026',
    'excluding crude oil, June 2026',
    'crude oil in all but June 2026',
    'crude oil not only in June but also in July',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('"rate", "per day" and "value" are understood only where they fit', () => {
  for (const question of [
    'rate of crude oil production in June',
    'crude oil production per day in June',
    'daily crude oil production in June',
    'value of the crude oil price in June',
    'What value was crude oil production in June?',
    'the latest value for crude oil production',
  ])
    assert.equal(ask(question).kind, 'answer', question);
  for (const question of [
    // The value of an amount is money.
    'value of gas exports in June',
    'What was the value of crude oil production in June?',
    'gas exports per day in June',
    // This may ask what a barrel costs.
    'What is the crude oil rate?',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('"how many" is answered only with something that is counted', () => {
  assert.equal(ask('How many active rigs were there in June?').kind, 'answer');
  for (const question of [
    'How many crude oil production in June?',
    'How many people work on active rigs in June?',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a word about how final a figure is has to be true of it', () => {
  // In this data, the last three months are provisional.
  for (const question of [
    'provisional crude oil production in October',
    'official published crude oil production figure for June',
    'What was the reported figure for crude oil production in June?',
    'final crude oil production in June',
    // The status is part of every answer, so it answers these.
    'Is the crude oil production figure for October provisional?',
    'Is crude oil production for June final?',
  ])
    assert.equal(ask(question).kind, 'answer', question);
  for (const question of [
    'final crude oil production in October',
    'provisional crude oil production in June',
    'revised crude oil production in June',
    'unpublished crude oil production in June',
    'Which crude oil production figures are revised?',
    'What crude oil production figures are unpublished?',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a question what something is gets no figure, unless a word asks for one', () => {
  for (const question of ['What is condensate?', 'what is crude oil', 'What is gas flaring?'])
    assert.notEqual(ask(question).kind, 'answer', question);
  for (const question of [
    'condensate in June',
    'What is condensate production?',
    'latest condensate figure',
    'how much condensate',
  ])
    assert.equal(ask(question).kind, 'answer', question);
});

test('what a product costs, and what is left of it, is no question about production', () => {
  for (const question of [
    'How much is crude oil?',
    'How much is Nigerian crude oil?',
    "How much is Nigeria's oil?",
    'How much is Naija crude?',
    'how much be gas',
    'How much is it for crude oil?',
    'How much was Nigerian crude in June 2026?',
    'Quote me crude oil for June 2026',
    'How much oil is there in Nigeria?',
    'How much oil does Nigeria have?',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
  for (const question of ['How much is crude oil production?', 'How much oil is produced?'])
    assert.equal(ask(question).kind, 'answer', question);
});

test('names of glossary terms never take a word away from a figure', () => {
  const terms = ['Reported figure', 'Daily average', 'Barrels a day', 'Month on month', 'June'];
  const context = contextFor(
    {
      ...largeData,
      glossary: terms.map((term, index) => ({
        ...(largeData.glossary[index] as (typeof largeData.glossary)[0]),
        term,
        aliases: [],
      })),
    },
    today,
  );
  const { kind, query } = ask(
    'What was the reported figure for crude oil production in June 2026',
    context,
  );
  assert.deepEqual([kind, query.periods], ['answer', ['2026-06']]);
  // An average is still an average.
  assert.notEqual(ask('daily average crude oil production in June', context).kind, 'answer');
});
