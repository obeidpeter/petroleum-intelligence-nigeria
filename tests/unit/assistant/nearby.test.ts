// The last thing that a refusal offers: the pages on which the words of the question stand.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nearby } from '../../../src/assistant/account/nearby.ts';
import { readAndTag, trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';

const label = 'Pages here with words of your question';
/** What a refusal would offer, whether or not the question has an answer: the page and its text. */
const pagesFor = (question: string) => {
  const list = nearby(readAndTag(question, realContext), realContext);
  if (list?.type !== 'list') return [];
  assert.equal(list.label, label);
  return list.items.map((item) => JSON.stringify(item));
};
const hasList = (question: string) =>
  trace(question, realContext).response.blocks.some((block) => block.label === label);

test('the first page of the list is the one that has the answer', () => {
  const pages: Readonly<Record<string, string>> = {
    'Does condensate count when they check Nigeria against its OPEC quota?': 'opec-quota',
    'Do satellites see the same amount of gas flaring in Nigeria as what the government reports?':
      'flaring-satellite',
    'I hear say gas don reach Abuja with the new pipeline. When e go reach Kaduna and Kano?': 'akk',
    'Our petrol tanker developed a fault on the Lokoja road. Is it OK to pump the fuel into another truck right there?':
      'petroleum-haulage',
  };
  for (const [question, page] of Object.entries(pages)) {
    const found = pagesFor(question);
    assert.ok(found.length > 0 && found.length <= 3, question);
    assert.ok(found[0]?.includes(page), `${question}\n${found.join('\n')}`);
  }
});

test('beside a question for a figure, no sentence with a number is shown', () => {
  for (const question of [
    'How much of the country’s crude passes through just the five biggest export terminals?',
    'how much naira do people pay per kg of gas for one cylinder with the category D licence',
    'how much do two bids cost in registration fees for the blocks of the round',
  ])
    for (const page of pagesFor(question)) assert.doesNotMatch(page, /"text":"[^"]*: [^"]*\d/);
});

test('no list without words in common, and for another country', () => {
  for (const question of [
    'What do you think of the president?',
    'How many barrels does Ghana produce with its refinery and pipelines?',
    '%%%%% ???? ####',
  ])
    assert.deepEqual(pagesFor(question), [], question);
});

test('a refusal has the list, and an answer has none', () => {
  assert.ok(hasList('Which refineries will the rehabilitation partnership repair?'));
  for (const question of ['gas flared in 2025', 'what is bunkering', 'fees for a filling station'])
    assert.ok(!hasList(question), question);
});
