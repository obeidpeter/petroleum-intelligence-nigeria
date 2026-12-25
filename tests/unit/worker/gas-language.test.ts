import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/worker/understanding/index.ts';
import { answer as exact } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';
import { gasFlow } from '../../../src/worker/understanding/gas.ts';

const { data, now } = realContext;
const ask = (q: string) => answer(data, q, { now, role: 'public' });
test('a dated published figure keeps the series, period, citation and unit', () => {
  for (const [q, id, month] of [
    ['What do the records show for domestic gas sales for June 2023?', 'domestic', '2023-06'],
    [
      'How much gas was burned off in January 2024 according to public data?',
      'gas-flared',
      '2024-01',
    ],
    [
      'What was the average daily rate of gas sent to power plants in July 2026?',
      'gas-to-power',
      '2026-07',
    ],
    [
      'Which daily figure was published for wholesale gas supply during December 2025?',
      'gas-supply',
      '2025-12',
    ],
    [
      'What did NMDPRA report for gas delivered to the power sector in May 2026?',
      'gas-to-power',
      '2026-05',
    ],
    ['How much natural gas went to industrial users in April 2026?', 'gas-to-industry', '2026-04'],
    ['What did NUPRC report for gas utilisation in May 2024?', 'gas-utilised', '2024-05'],
    ['How much gas was used for field operations in June 2025?', 'gas-field-use', '2025-06'],
    ['What was the monthly Bonny Light crude price for December 2019?', 'price-crude', '2019-12'],
    [
      'Which figure was reported for refinery crude receipts in August 2026?',
      'crude-to-refineries',
      '2026-08',
    ],
    [
      'For April 2024 how many rigs were in operation according to the public data?',
      'rigs-active',
      '2024-04',
    ],
  ] as const) {
    const m = realContext.measures.get(id)!.measure;
    const a = ask(q),
      b = exact(data, 'What was ' + m.name + ' in ' + month + '?', { now });
    assert.equal(a.kind, 'answer', q);
    assert.deepEqual(a.query.measures, [id], q);
    assert.deepEqual(a.query.periods, [month], q);
    assert.ok(a.citations.length && a.citations.some((c) => m.sources.includes(c.id)), q);
    assert.deepEqual(a.blocks, b.blocks, q);
    assert.deepEqual(a.citations, b.citations, q);
  }
});
test('gas destinations and buyers keep distinct meanings, including hyphenated gas groups', () => {
  for (const [phrase, id] of [
    ['gas was sold to domestic buyers', 'domestic'],
    ['gas sold abroad', 'gas-exports'],
    ['associated gas was produced', 'gas-associated'],
    ['non associated gas was produced', 'gas-nonassociated'],
    ['gas lost to shrinkage', 'gas-shrinkage'],
    ['gas was delivered to gas based industries', 'gas-to-industry'],
    ['gas supply to commercial customers', 'gas-to-commercial'],
    ['natural gas was burned off', 'gas-flared'],
    ['percentage of gas produced that was flared', 'gas-flared-share'],
  ] as const)
    assert.deepEqual(gasFlow('how much ' + phrase + ' in period')?.ids, [id], phrase);
  for (const w of [
    'gas sales',
    'gas demand',
    'gas reserves',
    'vented gas',
    'gas for the local market',
    'gas was sold to Ghana',
    'gas in a refinery',
  ])
    assert.equal(gasFlow(w), undefined, w);
});
test('a unit conversion and a gas source are checked against the same monthly observation', () => {
  const a = ask('Give me the May 2026 gas deliveries to power plants in MMSCF/d.');
  assert.deepEqual(a.query.measures, ['gas-to-power']);
  assert.match(a.title, /557 MMSCF\/d/);
  const b = ask("What was NUPRC's domestic gas sales figure for December 2025?");
  assert.deepEqual(b.query.measures, ['domestic']);
  assert.ok(b.citations.some((c) => c.id === 'nuprc-gas-production-status'));
  const c = ask(
    'How much gas was supplied to industrial customers in May 2026 in million standard cubic feet per day?',
  );
  assert.match(c.title, /MMSCF\/d/);
});
test('avoid inventing an unobserved breakdown or an explanation for a change', () => {
  for (const [q, phrase] of [
    ['How much gas did Nigeria vent in July 2024?', /no column for vented gas/i],
    ['What volume of gas was reinjected in November 2024?', /does not split/i],
    ['Why did domestic gas sales move between June and August 2023?', /no reason|cause/i],
    ['Was shrinkage nil in August 2026?', /missing|no figure/i],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'not_covered', q);
    assert.ok(a.citations.length, q);
    assert.match(JSON.stringify(a), phrase, q);
  }
});
test('a new phrasing never removes a scope, reporting agency, negation, component or second question', () => {
  for (const q of [
    'What daily gas deliveries were reported for the power sector in Kano in May 2026?',
    'How much gas was sent to power plants in February 2026 by Chevron?',
    'How much gas was flared and vented in August 2024?',
    'How much gas was delivered to government offices in April 2026?',
    'What was the average daily rate of gas sent to power plants in July 2026 and which plant got the most?',
    'How much gas was sold for export to Ghana in October 2024?',
    'What did NUPRC report for wholesale gas supply in January 2026?',
    'What did NMDPRA report for gas flared in May 2024?',
    'How much gas was delivered to power stations in June 2026 in barrels?',
    'What was the average daily rate of gas sent to power plants in October 2030?',
    'What was commercial gas demand for March 2026?',
    'What was the monthly production of gas in May 2026 for Total?',
    'What was the daily volume of gas allocated to the power sector for June 2026?',
    'How much gas did the power sector consume in February 2026?',
    'Do not show gas flared in March 2024',
    'How much gas did we sell in May 2025?',
  ]) {
    const r = ask(q);
    assert.notEqual(r.kind, 'answer', q);
    assert.ok(!r.blocks.some((b) => b.type === 'stat'), q);
    assert.ok(!r.links.some((l) => l.href.startsWith('/api/series.csv')), q);
  }
});
test('a series and a confirmed user choice remain independent of access rights', () => {
  assert.equal(ask('How much natural gas for April 2026?').kind, 'clarify');
  const r = ask('Show me private ministry data on gas deliveries to power plants in May 2026.');
  assert.equal(r.kind, 'denied');
  assert.ok(!r.options?.length);
  assert.ok(!r.links.some((l) => l.href.includes('csv')));
  const a = ask('Show me a plot of monthly gas sent to power plants during Q1 2026.');
  assert.deepEqual(a.query.periods, ['2026-01', '2026-02', '2026-03']);
  assert.ok(
    a.links.some((l) => l.href === '/api/series.csv?s=gas-to-power&from=2026-01&to=2026-03'),
  );
});

test('a planned capacity keeps its status and ambiguous monetary value never becomes a flow', () => {
  const proposed = ask('What daily capacity is Okwok Terminal rated to handle?');
  assert.equal(proposed.kind, 'answer');
  assert.match(proposed.title, /planned/i);
  assert.ok(
    proposed.blocks.some(
      (b) =>
        b.type === 'stat' &&
        b.label === 'Planned capacity' &&
        b.value === 40000 &&
        b.unit === 'barrels per day',
    ),
  );
  assert.equal(ask('What was the value of crude oil production in June 2026?').kind, 'not_covered');
});
