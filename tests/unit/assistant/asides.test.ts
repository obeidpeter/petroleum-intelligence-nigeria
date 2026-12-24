// Remarks beside a question: who asks, what the answer is for, how much of a hurry it is.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

const ask = (question: string) => trace(question, realContext).response;
/** A reply without the block that names the remark. */
const content = (question: string) => {
  const { kind, title, query, blocks } = ask(question);
  return { kind, title, query, blocks: blocks.filter(({ label }) => label !== 'Left aside') };
};

/** Questions of every kind, each with its figure or its text. */
const questions = [
  'What was oil production in June 2026?',
  'How much gas was flared in 2025?',
  'Did petrol imports go up between September and October 2026?',
  'Which month of 2026 had the highest crude oil production?',
  'What does LPG mean?',
  'How long is a filling station licence valid?',
  'Which refineries are in Rivers State?',
  'Who regulates filling stations?',
  'Which states have oil terminals?',
];

test('a remark before or after a question changes nothing about the reply', () => {
  const before = [
    'Quick question for my thesis:',
    'My boss wants to know:',
    "Good morning, I'm writing a newsletter.",
    "We're having an argument at work.",
    'My son has homework.',
    'I have an exam tomorrow.',
    "Sorry to bother you, I'm in a hurry.",
  ];
  const after = [
    'My editor is waiting.',
    'I need it by Friday.',
    'Asking for a friend.',
    "I'm writing an essay.",
    "It's urgent.",
  ];
  for (const question of questions) {
    const alone = content(question);
    assert.equal(alone.kind, 'answer', question);
    for (const remark of before) assert.deepEqual(content(`${remark} ${question}`), alone, remark);
    for (const remark of after) assert.deepEqual(content(`${question} ${remark}`), alone, remark);
  }
});

test('what a figure or a meaning is for may stand in the same sentence', () => {
  const behind = [
    'for my newsletter',
    'because my boss asked',
    'so I can finish my essay',
    'to put in a speech',
    'as I am writing an article',
  ];
  for (const question of [questions[0]!, questions[1]!, questions[4]!])
    for (const remark of behind) {
      const whole = question.replace('?', ` ${remark}?`);
      assert.deepEqual(content(whole), content(question), whole);
    }
});

test('the reply names what it left aside, in the words of the visitor', () => {
  checkReplies(`
    How many rigs were active in March 2026? Asking for a friend => answer: {rigs-active 2026-03} | ~was not read as part of the question
    I'm in a hurry. How much gas was flared in 2025? It's for my thesis. => answer: {gas-flared 2025} | ~were not read as part
    could you check diesel supply in June 2026 for our transport union => answer: {diesel-supply 2026-06} | ~for our transport union
  `);
});

test('a sentence in which nothing is known needs no sign of a remark', () => {
  checkReplies(`
    I'm filing in twenty minutes. What was oil production in June 2026? => answer: {combined 2026-06} | ~I'm filing in twenty minutes | ~was not read
    The generator is off again. How much gas was flared in 2025? => answer: {gas-flared 2025} | ~was not read
    How much gas was flared in 2025? We are all so tired of the smell. => answer: {gas-flared 2025} | ~was not read
    What was oil production in June 2026? Is that a surprise? => answer: {combined 2026-06} | ~Not answered here | ~Is that a surprise
    oil production in June 2026. What was it? => answer: {combined 2026-06} | !Not answered here
  `);
});

test('a sentence is not taken apart at its commas, and a question about it is not passed over', () => {
  checkReplies(`
    My delivery app keeps customers' names, phone numbers and addresses. Is there a law on that? => answer: personal data
    NMDPRA refused my application. What can I do? => answer: refused | !Not answered here
  `);
});

test('words that say which figure is meant are never left aside', () => {
  checkReplies(`
    I want the stolen part. How much oil was produced in June 2026? => not_covered
    I want the refined one. How much oil was produced in June 2026? => not_covered
    It has to be without theft. How much oil was produced in June 2026? => not_covered
    We buy from Brakatoa. How much oil was produced in June 2026? => not_covered
    The old wells. How much oil was produced in June 2026? => not_covered
    I need the offshore one. What was oil production in June 2026? => not_covered
    My question is about Rivers State. How much oil was produced in June 2026? => not_covered
    I need it for Bonny. How much oil was produced in June 2026? => not_covered
    What was oil production in June 2026? I mean only the onshore fields. => not_covered
    What was oil production in June 2026? My boss wants it per well. => not_covered
    diesel supply for hospitals in June 2026 => not_covered
    how much gas is used in a school => not_covered
    I live in Rivers. What was oil production in June 2026? => answer: {combined 2026-06} | ~was not read
  `);
});

test('in a question about a rule, "for a report" belongs to the question', () => {
  assert.ok(
    ask('What does a midstream company pay for a late host community report?').blocks.every(
      ({ label }) => label !== 'Left aside',
    ),
  );
});
