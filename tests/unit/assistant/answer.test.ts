import assert from 'node:assert/strict';
import test from 'node:test';
import type { SiteData } from '../../../src/shared/types.ts';
import type { AskResponse } from '../../../src/assistant/contract.ts';
import { answer } from '../../../src/assistant/index.ts';
import { contextFor, trace } from '../../../src/assistant/pipeline.ts';
import { largeContext, largeData, today } from '../../fixtures/assistant.ts';

const ask = (question: string) => answer(largeData, question, { now: today });
const text = (response: AskResponse) => JSON.stringify(response);

/**
 * Each of these has one more dimension than a figure of the site: a company, a place, a unit, a
 * year, a reason. A figure would be an answer to another question.
 */
const dimensions = `
by Shell | for Chevron | from the Abadara field | in Rivers | in the Niger Delta | offshore
onshore | in Ghana | by contract | per well | per person | in dollars | in tonnes | in 2025
last year | since January | this week | on 5 June | every Monday | before the war | next year
at night | from joint ventures | of Bonny Light | lost to theft | sold to China | below target
excluding Shell | minus royalties | above 2 million | twice | ranked | forecast | median
according to OPEC | without permits | near Lagos | under Abacha | via Forcados | versus Angola
compared with demand | and refining | why | who | in Q3 | in the first half | mid-June
`
  .split(/[|\n]/)
  .map((item) => item.trim())
  .filter(Boolean);

test('a question with a dimension that nobody understood is never answered', () => {
  assert.ok(dimensions.length > 40);
  for (const dimension of dimensions)
    for (const question of [
      `What was crude oil production ${dimension} in June 2026?`,
      `crude oil production in June 2026 ${dimension}`,
      `${dimension} crude oil production in June 2026`,
    ]) {
      const response = ask(question);
      assert.notEqual(response.kind, 'answer', question);
      assert.ok(!response.blocks.some((block) => block.type === 'stat'), question);
    }
});

test('a refusal names the words that stood in the way', () => {
  const response = ask('What was crude oil production by Shell in June 2026?');
  assert.equal(response.kind, 'not_covered');
  assert.match(response.interpretation, /"by Shell"/);
  assert.match(text(response), /national figures by month for crude oil only/);
  assert.deepEqual(response.query.measures, ['crude']);
});

test('a question about something else says so, and an empty one gets help', () => {
  const other = ask('Best jollof recipe');
  assert.equal(other.kind, 'not_covered');
  assert.match(other.interpretation, /"Best jollof recipe"/);
  for (const question of ['', '   ', '?!', '🙂', 'please can you tell me'])
    assert.equal(ask(question).kind, 'help', question);
});

test('a word that could be two others leads to a choice between complete questions', () => {
  const data: SiteData = {
    ...largeData,
    assets: ['Kolanda', 'Kolando'].map((name, index) => ({
      ...(largeData.assets[index] as (typeof largeData.assets)[0]),
      id: `kolan-${index}`,
      name,
      aliases: [],
    })),
  };
  const response = answer(data, 'Where is Koland?', { now: today });
  assert.equal(response.kind, 'clarify');
  assert.deepEqual(
    response.options?.map((option) => option.question),
    ['Where is Kolanda?', 'Where is Kolando?'],
  );
});

test('the same question always gets the same answer, and the data stays as it is', () => {
  const before = JSON.stringify(largeData);
  const questions = ['crude oil in June', 'rigs', 'oil by Shell', 'hello'];
  const first = questions.map((question) => text(ask(question)));
  assert.deepEqual(
    questions.map((question) => text(ask(question))),
    first,
  );
  assert.equal(JSON.stringify(largeData), before);
});

test('the day of the question decides what a month means', () => {
  const at = (now: string) => answer(largeData, 'crude oil in August', { now }).query.periods;
  assert.deepEqual(at('2026-12-23'), ['2026-08']);
  assert.deepEqual(at('2026-07-31'), ['2025-08']);
  assert.equal(contextFor(largeData, today), largeContext);
});

test('a mistake in the assistant is thrown, or reported when somebody listens', () => {
  const broken = { ...largeData, series: null } as unknown as SiteData;
  assert.throws(() => answer(broken, 'crude oil', { now: today }), TypeError);
  const errors: unknown[] = [];
  const response = answer(broken, 'crude oil', {
    now: today,
    onError: (error) => errors.push(error),
  });
  assert.equal(errors.length, 1);
  assert.equal(response.kind, 'not_covered');
  assert.ok(!text(response).includes('TypeError'));
});

test('a trace shows how a question was read', () => {
  const { question, candidates, verdict } = trace('crude oil in Agust', largeContext);
  assert.deepEqual(
    question.spans.map((span) => span.type),
    ['measure', 'period'],
  );
  assert.equal(candidates[0]?.name, 'figure');
  assert.equal(verdict.stopped, undefined);
});

/** The longest question that the worker accepts. */
const limit = 420;
const fill = (piece: string) => piece.repeat(Math.ceil(limit / piece.length)).slice(0, limit);

test('questions are read fast, whatever they hold', () => {
  const ordinary = [
    'What was crude oil production in June 2026?',
    'how much petrol did Nigeria import in the month of June 2026 by ship',
    'share of gas flared in May 2026',
    'Where is the Abadara field and who runs it?',
  ];
  const hostile = [
    ...[
      'a',
      'oil ',
      'gas production ',
      'June 2026 ',
      '1,',
      '1.',
      "'s",
      'a.',
      '-',
      'and ',
      '\u0301',
    ],
    ...['qzxw ', 'prodction ', 'crude and condensate ', 'share of gas ', 'e\u0301\u0302', '🙂'],
  ].map(fill);
  const time = (question: string) => {
    const start = performance.now();
    ask(question);
    return performance.now() - start;
  };
  const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
  for (const question of [...ordinary, ...hostile]) ask(question);
  // Generous, because the machine may be busy. docs/assistant.md has measured times.
  for (const question of ordinary)
    assert.ok(median(Array.from({ length: 15 }, () => time(question))) < 5, question);
  for (const question of hostile)
    assert.ok(median(Array.from({ length: 5 }, () => time(question))) < 50, question.slice(0, 20));
});
