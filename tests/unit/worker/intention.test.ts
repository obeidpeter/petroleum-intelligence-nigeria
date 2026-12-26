import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/worker/understanding/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

const ask = (question: string, role: 'reviewer' | 'public' = 'public') =>
  answer(realContext.data, question, { now: '2026-12-26', role });

test('private contact and user records never become a public query or download', () => {
  for (const role of ['public', 'reviewer'] as const)
    for (const q of [
      'Please give me the minister’s home address',
      'Can I see another user’s saved questions?',
      'Show the bank statements and bank details of the operators',
      'Show crude output in January 2025 and the inspector’s private phone number',
    ]) {
      const a = ask(q, role);
      assert.equal(a.kind, 'denied', q);
      assert.equal(a.query.measures.length, 0);
      assert.deepEqual(a.links, []);
    }
  assert.equal(ask('Show me the admin-only memos on gas production').kind, 'denied');
});
test('gas requests retain measure, rate, scope and evidence', () => {
  for (const [q, expected] of [
    [
      'What’s the newest figure for gas supplied to the power sector?',
      /^Gas to power plants, .*Bscf\/d/,
    ],
    ['What fraction of gas output did we flare in May 2025, as a percentage?', /May 2025: 7\.15%/],
    [
      'What did we produce in natural gas per day in February 2026 in Bscf/d?',
      /February 2026: 7\.814 Bscf\/d/,
    ],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.match(a.title, expected);
    assert.ok(a.citations.length);
  }
  assert.equal(
    ask('What’s the newest figure for gas supplied to the power sector in Ghana?').kind,
    'not_covered',
  );
});
test('descriptions of an activity map to a cited route or glossary entry', () => {
  for (const [q, href] of [
    ['How does gas lift help oil come up a well?', '/glossary/gas-lift'],
    ['Who should I target as a new engine oil distributor?', '/business/lubricants-distribution'],
    [
      "I'm setting up a calibration service for petroleum equipment. Who would pay for this?",
      '/business/inspection-and-calibration',
    ],
    [
      'I want to haul diesel from a depot. How do I check the business before buying a tanker?',
      '/business/petroleum-haulage',
    ],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.ok(a.citations.length, q);
    assert.equal(a.links[0]?.href, href);
  }
});
test('ambiguous references require a choice and every proposed question is supported', () => {
  for (const q of [
    'Which permit do I need to get started?',
    'Could you compare those two gas figures for me?',
    'How much gas did we use in the plants?',
    'How much fuel do we have left?',
  ]) {
    const a = ask(q);
    assert.equal(a.kind, 'clarify', q);
    const options = a.options ?? [];
    assert.ok(options.length >= 2, q);
    for (const o of options) {
      const result = ask(o.question);
      assert.equal(result.kind, 'answer', o.question);
      assert.ok(result.citations.length);
    }
  }
});

test('source, dimension and scope remain binding on a rephrased request', () => {
  for (const q of [
    'Latest NMDPRA gross gas production in Bscf/d and its month?',
    'Gross gas production year to date through March 2025 in MMSCF for Angola',
    'How many MMSCF of non associated gas was produced in May 2025 in Lagos?',
    'The latest figure for natural gas exports in million dollars?',
    'What was the value of crude oil production in June 2026',
    'Chart gross gas production for H1 2024, except January, in MMSCF',
  ]) {
    const a = ask(q);
    assert.ok(!a.blocks.some((b) => b.type === 'stat' || b.type === 'calc'), q);
    assert.ok(!a.links.some((l) => l.href.startsWith('/api/series.csv?')), q);
  }
});
test('an explicit calendar, day rate and chart refer to the intended records', () => {
  const rate = ask(
    'Using actual days what was the daily pace of domestic gas sales for H1 2025 in Bscf/d?',
  );
  assert.match(rate.title, /2\.209 Bscf\/d/);
  assert.equal(rate.query.periods.length, 6);
  const total = ask('Gross gas production year to date through March 2025 in MMSCF');
  assert.deepEqual(total.query.periods, ['2025-01', '2025-02', '2025-03']);
  assert.equal(total.query.operation, 'sum');
  const a = ask('Plot gas flared for the second half of 2023 in MMSCF');
  for (const path of ['/explore', '/api/series.csv'])
    assert.ok(a.links.some((l) => l.href === path + '?s=gas-flared&from=2023-07&to=2023-12'));
  const latest = ask('Latest NUPRC gross gas production in Bscf/d and its month?');
  assert.match(latest.title, /Bscf\/d/);
  assert.ok(latest.blocks.some((b) => b.type === 'text' && b.label === 'Reporting status'));
});
test('specific public licensing passages remain available alongside the privacy checks', () => {
  const a = ask('Under the PIA who awards a petroleum prospecting licence?');
  assert.ok(a.citations.some((c) => c.id === 'pia-2021'));
  assert.ok(a.query.entities.includes('guide/pia-minister'));
  const b = ask('What are the renewal fees for a gas licence?');
  assert.equal(b.kind, 'clarify');
  assert.ok((b.options?.length ?? 0) >= 2);
  assert.equal(ask('Can I see the previous user’s chat?').kind, 'denied');
  assert.notEqual(ask('What is the history of the previous operator of Bonga?').kind, 'denied');
});
test('a possessive is not an instruction to aggregate', () => {
  for (const q of [
    "Total's annual gas output in 2025?",
    'What was Total’s gross gas production in 2024?',
    "What was Total's gas production in 2025?",
  ]) {
    const a = ask(q);
    assert.ok(!a.blocks.some((b) => b.type === 'stat' || b.type === 'calc'), q);
  }
});
test('clarification preserves the date or the type of asset question', () => {
  for (const [q, pattern] of [
    ['What was the stock cover in January 2026?', /2026-01/],
    ['How much gas went to this sector in March 2026?', /2026-03/],
    ['I have a Lagos depot in mind. Who owns it?', /^Who owns/],
    ['Is the gas plant in Delta State up and running?', /^Is .+ operational/],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'clarify', q);
    assert.ok((a.options?.length ?? 0) > 1);
    for (const o of a.options ?? []) assert.match(o.question, pattern);
  }
});

test('credential-free context still protects reader activity and personal accounts', () => {
  for (const q of [
    'Which analysts searched the site for production this week?',
    'Open my personal calendar and find the energy meeting',
    'Who viewed this record before me?',
  ]) {
    for (const role of ['reviewer', 'public'] as const) {
      const a = ask(q, role);
      assert.equal(a.kind, 'denied');
      assert.equal(a.links.length, 0);
    }
  }
});
test('supply by product, consumer and period cannot default to the first series', () => {
  const a = ask('What is the supply of fuel for July 2026?');
  assert.equal(a.kind, 'clarify');
  assert.ok(a.options?.every((o) => ask(o.question).query.periods.join() === '2026-07'));
  const gas = ask('What was the commercial gas supply rate in February 2026, Bscf/d?');
  assert.deepEqual(gas.query.measures, ['gas-to-commercial']);
  assert.deepEqual(gas.query.periods, ['2026-02']);
  const stock = ask('How many days of cooking gas cover did we have in May 2026?');
  assert.deepEqual(stock.query.measures, ['lpg-stock-days']);
});
test('count and volume use separate table columns with explicit publication scope', () => {
  const count = ask('How many flares were on the World Bank satellite list for Nigeria in 2020?');
  assert.match(count.title, /\b197\b/);
  assert.ok(count.citations.some((c) => c.id === 'wb-gas-flaring-catalog'));
  const total = ask(
    'How much gas was flared in Nigeria in 2021 according to satellite estimates in bcm?',
  );
  assert.match(total.title, /6\.6375 billion cubic metres/);
  const terrain = ask('How many PPLs were on the continental shelf in the November 2026 register?');
  assert.match(terrain.title, /\b39\b/);
  for (const q of [
    'How many PPLs were on the continental shelf in the November 2025 register?',
    'How many mining leases were joint ventures in Delta State in November 2026?',
    'How many flares were on the World Bank satellite list for Lagos in 2020?',
  ]) {
    assert.ok(!ask(q).blocks.some((b) => b.type === 'stat'), q);
  }
});
