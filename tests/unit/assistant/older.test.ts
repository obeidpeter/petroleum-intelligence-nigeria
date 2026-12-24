// Crude oil before 2024, for which the site has the figures of the Central Bank only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { checkReplies, saidBy } from '../../fixtures/whole.ts';

const ask = (question: string) => trace(question, realContext).response;

test('a question about earlier years gets the older series, and the reply says whose it is', () => {
  for (const question of [
    'crude oil production in 2022',
    'oil production in 2022',
    'crude oil production in March 2023',
    'which year had the lowest crude oil production since 2021',
    'compare crude oil production in 2022 with 2025',
  ]) {
    const { kind, title, interpretation, query } = ask(question);
    assert.deepEqual([kind, query.measures], ['answer', ['crude-cbn']], question);
    assert.match(title, /Central Bank/, question);
    assert.match(interpretation, /NUPRC’s own figures here begin in January 2024/, question);
  }
  checkReplies(`
    lowest crude oil production ever => answer: {min crude-cbn ever} | [min crude-cbn ever]
    crude oil production in 2022 => answer: {crude-cbn 2022}
  `);
});

test('the newer series stays where it has all that is asked for', () => {
  const others: Readonly<Record<string, string>> = {
    'crude oil production in 2024': 'crude',
    'highest crude oil production ever': 'crude',
    'latest crude oil production': 'crude',
    'oil production since 2024': 'combined',
    'oil and condensate production in 2022': 'combined',
    // The sum of both may have passed a limit that crude oil alone did not.
    'how many months in 2023 was oil production above 1.5 million barrels a day': 'combined',
    'crude oil production in 2022 from the NUPRC figures': 'crude',
  };
  for (const [question, id] of Object.entries(others))
    assert.ok(!ask(question).query.measures.includes('crude-cbn'), `${question}: ${id}`);
});

test('an answer first says which months it leaves out', () => {
  const [first] = ask(
    'did crude oil production ever pass 2 million barrels a day since 2010',
  ).blocks;
  assert.deepEqual(first, {
    type: 'text',
    label: 'Not counted',
    text: 'The figures here begin in January 2021, so this says nothing about January 2010 to December 2020.',
  });
  for (const question of ['lowest gas production since 2021', 'crude oil production in 2025'])
    assert.doesNotMatch(saidBy(ask(question)), /Not counted/, question);
});
