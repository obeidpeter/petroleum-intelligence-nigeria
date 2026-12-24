// What a refusal still offers: the texts that come closest to a question about rules.
import assert from 'node:assert/strict';
import test from 'node:test';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext } from '../../fixtures/assistant.ts';

const ask = (question: string) => trace(question, realContext).response;
const isClosest = ({ title }: { title: string }) => title.startsWith('No direct answer, but ');

/** Each question has a word that the assistant does not know, and a text of the site is near it. */
const near: Readonly<Record<string, RegExp>> = {
  'When must gas purchase orders reach NUPRC?': /1 February/,
  'Has any licence from the 2025 round been granted?': /has not confirmed whether any licence/,
  'How many bidders may one technical partner back?': /no more than two applicants/,
  'Can the government still declare new marginal fields?': /No new marginal fields/,
  'Is it true that a licence to establish allows me to start building?': /does not allow building/,
  'What does a late host community report cost an upstream company?': /US\$250,000/,
};

test('a refusal shows the closest text, with its source and its page', () => {
  for (const [question, text] of Object.entries(near)) {
    const { kind, title, interpretation, blocks, citations, links, query } = ask(question);
    assert.equal(kind, 'not_covered', question);
    assert.match(title, /^No direct answer, but (one text comes|two texts come) close$/, question);
    assert.match(interpretation, /may be about something else\.$/, question);
    assert.match(JSON.stringify(blocks), text, question);
    assert.ok(citations.length && links.length > 1, question);
    assert.deepEqual([query.intent, query.measures, query.entities], ['none', [], []], question);
  }
});

test('a question about figures gets no text, because its figure would pass for the answer', () => {
  for (const question of [
    'crude output per well in June 2026',
    'offshore oil production in June 2026',
    'petrol imports from Belgium in 2025',
    'gas used but not sold, June 2026',
    'why did crude oil production collapse in November 2026?',
    'when was petrol supply lowest in 2026 and what were petrol imports then?',
    'how many trucks of petrol per day in nigeria',
  ])
    assert.ok(!isClosest(ask(question)), question);
});

test('no fee of another case, and no reason not to start, is shown as the closest text', () => {
  for (const question of [
    'When must I renew the licence of my 60,000 litre station?',
    'My station will store 270,000 litres. Which environmental document do I need?',
    'Will the supplier show me the SON certificates?',
    'Which fleets want CNG?',
    'Is my client willing to sign a data processing agreement?',
  ]) {
    const { blocks } = ask(question);
    for (const { label } of blocks) assert.doesNotMatch(label, /Reasons not to start|₦/, question);
    assert.doesNotMatch(JSON.stringify(blocks), /₦110,000|₦80,000|cannot show/, question);
  }
});

test('words that many texts have are no sign', () => {
  for (const question of [
    'from january to december',
    'why light no dey',
    'highest',
    'not in March',
    'What is the best phone?',
  ])
    assert.ok(!isClosest(ask(question)), question);
});
