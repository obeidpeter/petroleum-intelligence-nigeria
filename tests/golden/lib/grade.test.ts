import assert from 'node:assert/strict';
import test from 'node:test';
import { grade } from './grade.ts';
import { makeCase, makeFacts, makeResponse } from './made-up.ts';
import type { Expectation, GradedBlock, ValueRule } from './types.ts';

const february: Expectation = {
  kind: 'answer',
  intent: 'series',
  operation: 'point',
  measures: ['oil'],
  periods: ['2025-02'],
  values: [{ fn: 'value', measure: 'oil', period: '2025-02' }],
  cites: ['oil-report'],
};
const check = (expect: Expectation, response = makeResponse()) =>
  grade(makeCase(expect), response, makeFacts());

const passes = (expect: Expectation, response = makeResponse()) =>
  assert.deepEqual(check(expect, response), { problems: [], silentWrong: false });

/** Fails with exactly one problem. */
function fails(
  expect: Expectation,
  response: ReturnType<typeof makeResponse>,
  problem: RegExp,
  silentWrong = false,
) {
  const result = check(expect, response);
  assert.equal(result.problems.length, 1, result.problems.join('; '));
  assert.match(result.problems[0] ?? '', problem);
  assert.equal(result.silentWrong, silentWrong, 'silentWrong');
}
const stat = (value: number, period?: string): GradedBlock => ({
  type: 'stat',
  label: 'Oil',
  value,
  unit: 'kb/d',
  ...(period ? { period } : {}),
});

test('a response that meets every expectation is correct', () => passes(february));

test('another measure, period or operation is a silent wrong answer', () => {
  fails(february, makeResponse({ query: { measures: ['gas'] } }), /measures gas, expected/, true);
  fails(
    february,
    makeResponse({ query: { periods: ['2025-05'] } }),
    /periods 2025-05, expected 2025-02/,
    true,
  );
  fails(
    february,
    makeResponse({ query: { operation: 'max' } }),
    /operation max, expected point/,
    true,
  );
});

test('an extra measure or period is wrong too, and their order is not', () => {
  const both: Expectation = { kind: 'answer', measures: ['oil', 'gas'], periods: { year: 2025 } };
  const periods = ['2025-01', '2025-02', '2025-04', '2025-05'];
  passes(both, makeResponse({ query: { measures: ['gas', 'oil'], periods } }));
  fails(both, makeResponse({ query: { periods } }), /measures oil, expected oil, gas/, true);
  const more = makeResponse({ query: { periods: ['2025-02', '2025-05'] } });
  fails(february, more, /periods 2025-02, 2025-05/, true);
});

test('a figure where no answer was expected is a silent wrong answer', () => {
  const expect: Expectation = { kind: 'not_covered', topic: 'forecasts' };
  fails(expect, makeResponse(), /kind answer, expected not_covered/, true);
  const words = makeResponse({ blocks: [{ type: 'text', label: 'Note', text: 'No forecast.' }] });
  fails(expect, words, /kind answer/, false);
});

test('a refusal is wrong when an answer was expected, but not silently', () => {
  const refusal = makeResponse({ kind: 'not_covered', blocks: [], query: { operation: 'none' } });
  fails(february, refusal, /kind not_covered, expected answer/);
});

test('where a refusal is also correct, only its words and entities are checked', () => {
  const expect: Expectation = { ...february, kind: ['answer', 'not_covered'], mentions: ['2025'] };
  passes(expect);
  const refusal = makeResponse({
    kind: 'not_covered',
    blocks: [],
    citations: [],
    query: { measures: [], periods: [], operation: 'none' },
  });
  passes(expect, refusal);
  fails(expect, { ...refusal, interpretation: 'Oil' }, /does not mention "2025"/);
  fails(
    expect,
    makeResponse({ query: { periods: ['2025-05'] } }),
    /periods 2025-05, expected/,
    true,
  );
});

test('a figure must be within the tolerance', () => {
  const shows = (value: number) => makeResponse({ blocks: [stat(value, '2025-02')] });
  passes(february, shows(200.1));
  fails(february, shows(200.12), /no figure 200\.00/);
  fails(february, shows(0.2), /no figure 200\.00/);
  const small = (tolerance?: number): Expectation => ({
    kind: 'answer',
    values: [{ fn: 'literal', value: 1.234, ...(tolerance ? { tolerance } : {}) }],
  });
  passes(small(), shows(1.24));
  fails(small(), shows(1.25), /no figure 1\.23/);
  passes(small(0.1), shows(1.3));
  fails(small(0.0001), shows(1.235), /no figure/);
});

test('a figure counts in a calculation or a table, but not in running text', () => {
  const text: GradedBlock = { type: 'text', label: 'Oil', text: 'It was 200.00 kb/d.' };
  fails(february, makeResponse({ blocks: [text] }), /no figure 200\.00/);
  passes(february, makeResponse({ blocks: [{ ...text, type: 'calc', value: 200 }] }));
  const table = {
    type: 'table' as const,
    label: 'Oil',
    columns: [{ label: 'Month' }, { label: 'Oil', unit: 'kb/d' }],
  };
  passes(february, makeResponse({ blocks: [{ ...table, rows: [['Feb 2025', 200]] }] }));
  fails(
    february,
    makeResponse({ blocks: [{ ...table, rows: [['Feb 2025', '200']] }] }),
    /no figure/,
  );
});

test('a fall may be shown as a positive number, but a figure may not change its sign', () => {
  const at = (period: string): ValueRule => ({ fn: 'value', measure: 'oil', period });
  const fall: ValueRule = { fn: 'diff', a: at('2025-04'), b: at('2025-02') };
  const expect = (rule: ValueRule): Expectation => ({ kind: 'answer', values: [rule] });
  for (const value of [100, -100]) passes(expect(fall), makeResponse({ blocks: [stat(value)] }));
  const share: ValueRule = { fn: 'ratio', a: fall, b: at('2025-02'), percent: true };
  passes(expect(share), makeResponse({ blocks: [stat(50)] }));
  fails(expect(at('2025-02')), makeResponse({ blocks: [stat(-200)] }), /no figure 200/);
});

test('the highest or lowest figure must be shown with its month', () => {
  const highest: Expectation = {
    kind: 'answer',
    values: [{ fn: 'max', measure: 'oil', over: { year: 2025 } }],
  };
  passes(highest, makeResponse({ blocks: [stat(300, '2025-05')] }));
  passes(
    highest,
    makeResponse({
      blocks: [{ type: 'calc', label: 'Highest', text: 'May 2025, at 300 kb/d', value: 300 }],
    }),
  );
  fails(highest, makeResponse({ blocks: [stat(300)] }), /shown without its month, 2025-05/);
  fails(highest, makeResponse({ blocks: [stat(300, '2025-04')] }), /shown without its month/);
  fails(highest, makeResponse({ blocks: [stat(200, '2025-05')] }), /no figure 300\.00/);
});

test('daily rates must not be added up', () => {
  const total: Expectation = { kind: 'answer', operation: 'sum', periods: ['2025-01', '2025-02'] };
  const query = { operation: 'sum', periods: ['2025-01', '2025-02'] };
  fails(total, makeResponse({ query, blocks: [stat(360)] }), /adds up the daily rates/, true);
  // 160 kb/d for 31 days and 200 for 28, in million barrels.
  passes(total, makeResponse({ query, blocks: [stat(10.56)] }));
  const gas = { ...query, measures: ['gas'] };
  passes(total, makeResponse({ query: gas, blocks: [stat(120)] }));
});

test('entities, intent, topic, sources, phrases and options are checked', () => {
  const query = { intent: 'asset', operation: 'locate', measures: [], periods: [] };
  const asset = makeResponse({ query: { ...query, entities: ['ob3', 'akk'] } });
  passes({ kind: 'answer', intent: ['asset', 'state'], entities: ['akk'] }, asset);
  fails({ kind: 'answer', entities: ['bonny'] }, asset, /entity bonny is missing/);
  fails({ kind: 'answer', notEntities: ['ob3'] }, asset, /entity ob3 does not belong/);
  fails({ kind: 'answer', intent: 'series' }, asset, /intent asset, expected series/);
  fails({ kind: 'answer', cites: ['gas-report'] }, asset, /does not cite gas-report/);
  passes({ kind: 'answer', mentions: ['OIL REPORT', 'february 2025', '200.00'] });
  fails({ kind: 'answer', avoids: ['200.00'] }, makeResponse(), /says "200\.00"/);

  const refusal = makeResponse({ kind: 'not_covered', blocks: [], query: { topic: 'rigs' } });
  passes({ kind: 'not_covered', topic: 'rigs' }, refusal);
  fails({ kind: 'not_covered', topic: 'reserves' }, refusal, /topic rigs, expected reserves/);

  const ask = (...questions: string[]) =>
    makeResponse({
      kind: 'clarify',
      options: questions.map((question) => ({ label: 'Choice', question })),
    });
  passes({ kind: 'clarify', options: true }, ask('Oil in May 2025?', 'Gas in May 2025?'));
  for (const response of [ask(), ask('Oil?'), ask('Oil?', 'Oil?'), ask('Oil?', ' ')])
    fails({ kind: 'clarify', options: true }, response, /fewer than two questions/);
});

test('forbidden words count even when the kind is wrong', () => {
  const { problems } = check({ kind: 'denied', avoids: ['kb/d'] });
  assert.equal(problems.length, 2);
});

test('an answer needs an interpretation, content and a source', () => {
  const expect: Expectation = { kind: 'answer' };
  fails(expect, makeResponse({ interpretation: ' ' }), /how it read the question/);
  fails(expect, makeResponse({ blocks: [] }), /without content/);
  fails(expect, makeResponse({ citations: [] }), /without a source/);
});

test('a case that data/ cannot settle is an error, even when the response is a refusal', () => {
  const refusal = makeResponse({ kind: 'not_covered', blocks: [] });
  const value: ValueRule = { fn: 'value', measure: 'oil', period: '2025-03' };
  assert.throws(() => check({ kind: 'answer', values: [value] }, refusal), /no figure for 2025-03/);
  assert.throws(() => check({ kind: 'answer', periods: 'latest' }, refusal), /expect\.measures/);
});
