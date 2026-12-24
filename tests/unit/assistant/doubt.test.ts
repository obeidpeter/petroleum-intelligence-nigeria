// A certain reply to a question with an ordinary word that was not understood: it names the word first.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { classOf } from '../../../src/assistant/lexicon/common-words.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies } from '../../fixtures/whole.ts';

test('an ordinary word is named, and the reply is given', () => {
  checkReplies(`
    May 2026 crude oil in full barrels per day => answer: {crude 2026-05 * 1000} | ~Not understood | ~If that changes what you are asking, this is not your answer
    my essay needs the gas Nigeria produced in June 2026 => answer: {gas 2026-06} | ~Not understood | ~my essay needs
    honestly how much gas was flared in the terrible year 2025 => answer: {gas-flared 2025} | ~honestly | ~terrible | ~If these words change
    my boring essay needs oil production for December 2026 => not_covered: no figure for December 2026 | ~Not understood
  `);
});

test('the words stand in front of everything else', () => {
  const { blocks } = trace('May 2026 crude oil in full barrels per day', realContext).response;
  assert.equal(blocks[0]?.label, 'Not understood');
});

test('a word that can change the figure or the rule goes on stopping the reply', () => {
  const questions = [
    // a place, a company, a facility, a product
    'oil production in Texas in June 2026',
    'crude oil production by Shell in June 2026',
    'crude oil from the Bonny terminal in June 2026',
    'kerosene production in June 2026',
    // time, a calculation, a limit
    'crude oil production in June 2026 before noon',
    'median crude oil production in 2026',
    'crude oil production without theft in June 2026',
    'crude oil production except offshore in June 2026',
    // money, theft, reserves, demand, quality, and part of a figure
    'cost of crude oil production in June 2026',
    'how much stolen crude oil was produced in June 2026',
    'proven crude oil production in June 2026',
    'crude oil production needed in June 2026',
    'light crude oil production in June 2026',
    'crude oil production from old wells in June 2026',
    // doubt about the figure, and reasons
    'can I rely on crude oil production of June 2026',
    'why was crude oil production low in June 2026',
    // a word that nobody knows, a capital in the sentence, a number
    'crude oil production of brakatoa in June 2026',
    'crude oil production for Happy in June 2026',
    'crude oil production 37 in June 2026',
    // the country could be meant
    'how much crude oil could we produce in June 2026',
    'how much crude oil do we have in June 2026',
  ];
  for (const question of questions) {
    const { kind, blocks } = trace(question, realContext).response;
    const isPassed = blocks.some(({ label }) => label === 'Not understood');
    assert.ok(!isPassed && kind !== 'answer', `${question}: ${kind}`);
  }
});

test('a word is looked up before what is left of it without its ending', () => {
  assert.equal(classOf('alone'), 'free');
  assert.equal(classOf('stolen'), 'telling');
  assert.equal(classOf('meeting'), classOf('meet'));
  assert.equal(classOf('remarked'), 'free');
  assert.equal(classOf('brakatoa'), undefined);
});
