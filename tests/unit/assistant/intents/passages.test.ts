import assert from 'node:assert/strict';
import test from 'node:test';
import {
  asksInstitution,
  asksMeaning,
  passagesFor,
} from '../../../../src/assistant/intents/passages.ts';
import { askedTime } from '../../../../src/assistant/intents/dates.ts';
import {
  isAsking,
  saysSomething,
  splitWords,
  stemOf,
} from '../../../../src/assistant/intents/text-words.ts';
import { asksForFigure } from '../../../../src/assistant/intents/reply.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { realContext, today } from '../../../fixtures/assistant.ts';

const read = (question: string) => readAndTag(question, realContext);
const best = (question: string) => passagesFor(read(question), realContext)[0]!;

test('a question for a figure is told from one about a rule, a day, a reason or a meaning', () => {
  for (const question of [
    'crude oil production in June 2026 for the royalty return',
    'oil production 2026 mmscf',
    'how much gas is flared by NNPC',
    'highest gas production by operator',
    'condensate production in marginal fields',
  ])
    assert.equal(asksForFigure(read(question)), true, question);
  for (const question of [
    'when is the royalty on crude oil production in June 2026 due',
    'what is the royalty rate for onshore oil now',
    'why does the crude oil production of November 2025 differ from the reconciled one',
    'what does crude oil production mean in the 2026 report',
    'how much crude oil must a producer supply to local refineries',
    'is the annual gas flaring report late in 2027',
  ])
    assert.equal(asksForFigure(read(question)), false, question);
});

test('the forms of a word are compared by their stem', () => {
  for (const [one, other] of [
    ['convert', 'conversion'],
    ['vandalised', 'vandalism'],
    ['licence', 'licences'],
    ['apply', 'application'],
    ['company', 'companies'],
  ] as const)
    assert.equal(stemOf(one), stemOf(other), `${one}, ${other}`);
  assert.notEqual(stemOf('product'), stemOf('production'));
  assert.deepEqual(splitWords('The Act’s 3.5% levy, Order No. 9'), [
    'the',
    'act',
    '3.5',
    'percent',
    'levy',
    'order',
    '9',
  ]);
});

test('words that only ask are told from those that name the subject', () => {
  const says = (text: string) => saysSomething({ text });
  assert.deepEqual(['how', 'the', 'when', 'please'].map(says), [false, false, false, false]);
  assert.deepEqual(['royalty', 'not', 'without'].map(says), [true, true, true]);
  // A list has no volumes, so these are not passed over there.
  assert.deepEqual(['how', 'many', 'much', 'volume'].map(isAsking), [true, true, false, false]);
});

test('a sentence without the number or the date that was asked for is marked as open', () => {
  assert.equal(best('how long does an exploration licence last').isOpen, false);
  assert.equal(best('how much is a mining lease').isOpen, true);
  assert.equal(best('when is NNPC result due').isOpen, true);
  // "It shows no rent amount" does answer the question for the rent.
  const { isOpen, text } = best('how much is the rent for a block');
  assert.equal(isOpen, false);
  assert.match(text, /no rent amount/);
});

test('a sentence that needs the one before it is shown with it', () => {
  const { text } = best('who chairs the council of the gas infrastructure fund');
  assert.match(text, /^A Governing Council supervises the fund .* The Minister chairs it\.$/);
});

test('words that no text has are named', () => {
  const question = read('can a moratorium be granted for a mining lease');
  const { missing } = passagesFor(question, realContext)[0]!;
  assert.deepEqual(
    missing.map((index) => question.tokens[index]?.text),
    ['moratorium'],
  );
});

test('the meaning of a word and the duties of an office are recognised', () => {
  assert.equal(asksMeaning(read('explain farm-out')), true);
  assert.equal(asksMeaning(read('how long does a farm-out last')), false);
  assert.equal(asksInstitution(read('what does NUPRC do'), realContext), true);
  assert.equal(asksInstitution(read('what is a farm-out'), realContext), false);
});

test('a day or a month in a question lies ahead', () => {
  const time = (question: string, now = today) => {
    const { from, to } = askedTime(read(question), now) ?? {};
    return [from, to];
  };
  assert.deepEqual(time('what is due in january'), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(time('what is due in february 2028'), ['2028-02-01', '2028-02-29']);
  assert.deepEqual(time('what is due next month'), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(time('can I pay on 22 January'), ['2027-01-22', '2027-01-22']);
  assert.deepEqual(time('can I send it on the 15th'), ['2027-01-15', '2027-01-15']);
  assert.deepEqual(time('can I send it on the 28th'), ['2026-12-28', '2026-12-28']);
  assert.deepEqual(time('can I send it on 31 February'), [undefined, undefined]);
  assert.deepEqual(time('when is it due'), [undefined, undefined]);
});
