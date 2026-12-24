// The rules behind replies about several figures, shares and units, on made-up data in which gas
// ends two months before oil, and in which all figures of one unit have one source. The questions
// of visitors are in ratios.test.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse, Block, Context } from '../../../../src/assistant/contract.ts';
import several from '../../../../src/assistant/intents/several/index.ts';
import share from '../../../../src/assistant/intents/share/index.ts';
import { contextFor, trace } from '../../../../src/assistant/pipeline.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { largeData, realContext, today } from '../../../fixtures/assistant.ts';

const sourceOf = new Map(largeData.series.map(({ unit, source }) => [unit, source]));
const context: Context = contextFor(
  {
    ...largeData,
    balances: realContext.data.balances,
    series: largeData.series.map((series): Entity.Series => {
      const last = series.unit === 'MMSCF' ? '2026-08' : '2026-10';
      return {
        ...series,
        source: sourceOf.get(series.unit) ?? series.source,
        observations: series.observations.filter(({ period }) => period <= last),
      };
    }),
  },
  today,
);
const ask = (question: string, intents: Parameters<typeof trace>[2] = { intents: { several } }) =>
  trace(question, context, intents).response;
const askShare = (question: string) => ask(question, { intents: { share } });
const valueOf = (id: string, month: string) =>
  context.measures.get(id)?.points.get(month)?.value as number;

const blocksOf = <Type extends Block['type']>({ blocks }: AskResponse, type: Type) =>
  blocks.filter((block): block is Extract<Block, { type: Type }> => block.type === type);
const textsOf = (response: AskResponse) =>
  blocksOf(response, 'text')
    .map(({ text }) => text)
    .join(' ');
/** The months and values that stand on their own. */
const stats = (response: AskResponse) =>
  blocksOf(response, 'stat').map(({ period, value }) => [period, value]);
const calculated = (response: AskResponse, label: string) =>
  blocksOf(response, 'calc').find((block) => block.label === label)?.value;

test('figures that end in different months each keep their own', () => {
  const response = ask('latest crude oil production and latest gas production');
  assert.equal(response.kind, 'answer');
  assert.deepEqual(stats(response), [
    ['2026-10', valueOf('crude', '2026-10')],
    ['2026-08', valueOf('gas', '2026-08')],
  ]);
  assert.match(response.title, /\(October 2026\).*\(August 2026\)$/);
  assert.deepEqual(response.query.periods, ['2026-08', '2026-10']);
});

test('a month that only one of them has is said to be missing for the other', () => {
  const response = ask('crude oil production and gas production in October 2026');
  assert.deepEqual(stats(response), [['2026-10', valueOf('crude', '2026-10')]]);
  assert.match(textsOf(response), /no figure for gross gas .*October 2026.*latest month is August/);
  assert.equal(response.coverage?.expected, 2);
  assert.equal(response.coverage?.used, 1);
});

test('figures for no named time are compared in the latest month that both have', () => {
  const response = ask('Are gas exports higher than domestic gas sales?');
  assert.deepEqual(response.query.periods, ['2026-08']);
  const gap = valueOf('gas-exports', '2026-08') - valueOf('domestic', '2026-08');
  assert.match(response.title, gap > 0 ? /^Yes\./ : /^No\./);
  assert.equal(calculated(response, 'Difference')?.toFixed(2), Math.abs(gap).toFixed(2));
});

test('different units stand side by side and are never added or subtracted', () => {
  for (const question of [
    'Add up crude oil production and gas production for August 2026',
    'What is the difference between crude oil and gas production in August 2026?',
  ]) {
    const response = ask(question);
    assert.equal(response.kind, 'not_covered', question);
    assert.deepEqual(stats(response), [
      ['2026-08', valueOf('crude', '2026-08')],
      ['2026-08', valueOf('gas', '2026-08')],
    ]);
    assert.deepEqual(blocksOf(response, 'calc'), []);
    assert.match(textsOf(response), /thousand barrels a day.*million cubic feet a month/);
  }
  const compared = ask('Compare crude oil and gas production in August 2026');
  assert.equal(compared.kind, 'answer');
  assert.deepEqual(blocksOf(compared, 'calc'), []);
});

test('there is a sum only for different parts of one whole', () => {
  const sum = ask('domestic gas sales plus gas exports in June 2026');
  assert.equal(sum.kind, 'answer');
  assert.equal(
    calculated(sum, 'Together')?.toFixed(2),
    (valueOf('domestic', '2026-06') + valueOf('gas-exports', '2026-06')).toFixed(2),
  );
  assert.match(textsOf(sum), /different parts of gas utilised.*not all of it/i);

  const refused: [question: string, why: RegExp][] = [
    ['petrol imports plus diesel imports in June 2026', /separate parts of one total/],
    ['gas exports plus gas utilised in June 2026', /already includes/],
    ['gas exports plus gas production in June 2026', /already includes/],
  ];
  for (const [question, why] of refused) {
    const response = ask(question);
    assert.equal(response.kind, 'not_covered', question);
    assert.deepEqual(blocksOf(response, 'calc'), [], question);
    assert.match(textsOf(response), why, question);
    assert.equal(stats(response).length, 2, question);
  }
});

test('nothing is taken away from a figure that does not contain it', () => {
  const inside = ask('gas production minus gas flared in June 2026');
  assert.equal(
    calculated(inside, 'Difference')?.toFixed(2),
    (valueOf('gas', '2026-06') - valueOf('gas-flared', '2026-06')).toFixed(2),
  );
  const outside = ask('crude oil minus condensate in June 2026');
  assert.equal(outside.kind, 'not_covered');
  assert.deepEqual(stats(outside), [['2026-06', valueOf('crude', '2026-06')]]);
});

test('the highest of several is the highest, and the lowest the lowest', () => {
  const ids = ['petrol-consumption', 'diesel-consumption', 'aviation-fuel-consumption'];
  const inOrder = ids.map((id) => valueOf(id, '2026-06')).sort((a, b) => b - a);
  const names = 'petrol consumption, diesel consumption or aviation fuel consumption';
  for (const [word, wanted] of [
    ['highest', inOrder],
    ['lowest', inOrder.toReversed()],
  ] as const) {
    const response = ask(`Which was ${word} in June 2026, ${names}?`);
    assert.deepEqual(
      stats(response).map(([, value]) => value),
      wanted,
    );
    assert.match(response.title, new RegExp(`^${word} of 3, June 2026`, 'i'));
  }
});

test('the name in the first line answers "which", and the subject stays for "how much"', () => {
  const [high, low] =
    valueOf('gas-exports', '2026-06') > valueOf('domestic', '2026-06')
      ? ['gas exports', 'domestic gas sales']
      : ['domestic gas sales', 'gas exports'];
  const starts = (question: string, name: string) =>
    assert.ok(ask(question).title.toLowerCase().startsWith(name), question);
  starts(`Which was higher in June 2026, ${low} or ${high}?`, high);
  starts(`Which was lower in June 2026, ${high} or ${low}?`, low);
  starts(`Compare ${low} with ${high} in June 2026`, low);
});

test('oil is neither higher nor lower than gas', () => {
  const response = ask('Is crude oil production higher than gas production in June 2026?');
  assert.equal(response.kind, 'not_covered');
  assert.match(response.title, /^No comparison of .*June 2026: the units differ$/);
  assert.equal(stats(response).length, 2);
});

test('words that say something else are no list of figures', () => {
  for (const question of [
    'crude oil production price in June 2026',
    'gas production and gas exports by quarter in 2026',
    'gas production and gas exports in Rivers State in June 2026',
    'forecast crude oil production and gas production for 2027',
    'Why did crude oil production and gas production fall in June 2026?',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a share needs its whole, and one that both publishers count alike', () => {
  const response = askShare('gas exports as a share of gas production in June 2026');
  assert.match(response.title, /^Gas export.* as a share of gross gas.*June 2026: \d+\.\d\d%$/);
  assert.equal(
    calculated(response, 'How it is worked out')?.toFixed(4),
    ((valueOf('gas-exports', '2026-06') / valueOf('gas', '2026-06')) * 100).toFixed(4),
  );
  for (const question of [
    // Nobody can tell of what.
    'crude oil as a percentage in June 2026',
    'crude oil production as a percentage of gas production in June 2026',
    // A percentage of the whole country's output that no source has.
    'share of gas production of Rivers State in June 2026',
  ])
    assert.notEqual(askShare(question).kind, 'answer', question);
});

test('a share over several months is total by total, and not the average of the shares', () => {
  const months = ['2026-04', '2026-05', '2026-06'];
  const total = (id: string) => months.reduce((sum, month) => sum + valueOf(id, month), 0);
  const response = askShare('gas exports as a share of gas production in Q2 2026');
  assert.equal(
    calculated(response, 'How it is worked out')?.toFixed(4),
    ((total('gas-exports') / total('gas')) * 100).toFixed(4),
  );
  assert.equal(blocksOf(response, 'table')[0]?.rows.length, 3);
});

test('two shares are compared with the same figures that each of them has alone', () => {
  const months = ['2026-01', '2026-02', '2026-03'];
  const total = (id: string) => months.reduce((sum, month) => sum + valueOf(id, month), 0);
  const response = ask('Compare the flared share with the domestic share of gas in Q1 2026');
  const [flared, domestic] = ['gas-flared', 'domestic'].map(
    (id) => (total(id) / total('gas')) * 100,
  );
  assert.deepEqual(
    blocksOf(response, 'calc')
      .slice(0, 2)
      .map(({ value }) => value?.toFixed(4)),
    [flared?.toFixed(4), domestic?.toFixed(4)],
  );
  // It is no average of the three months, so the reply does not call it one.
  assert.doesNotMatch(response.title, /average/i);
  assert.match(
    ask('How did the flared share and the domestic share of gas change from Q1 2026 to Q2 2026?')
      .title,
    /^Q1 2026 to Q2 2026: /,
  );
});

test('a figure in another unit stands next to the published one', () => {
  const response = askShare('crude oil production in barrels a day in June 2026');
  const published = valueOf('crude', '2026-06');
  assert.equal(stats(response)[0]?.[1]?.toString(), Math.round(published * 1000).toString());
  assert.equal(calculated(response, 'As published'), published);

  // A volume for an average day depends on the days of the month.
  const daily = askShare('gas production in Bscf per day in June 2026');
  assert.equal(
    Number(stats(daily)[0]?.[1]).toFixed(4),
    (valueOf('gas', '2026-06') / 1000 / 30).toFixed(4),
  );
});

test('a unit without an exact way is refused with the reason and the published figure', () => {
  const reasons: [question: string, why: RegExp][] = [
    ['crude oil production in tonnes in June 2026', /density/],
    ['oil price in naira in June 2026', /exchange rate/],
    ['gas production in barrels in June 2026', /cubic feet/],
    ['gas production in barrels of oil equivalent in June 2026', /heating value/],
  ];
  for (const [question, why] of reasons) {
    const response = askShare(question);
    assert.equal(response.kind, 'not_covered', question);
    assert.match(response.title, /cannot be given in/, question);
    assert.match(textsOf(response), why, question);
    assert.equal(stats(response).length, 1, question);
  }
});
