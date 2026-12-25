import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/assistant/index.ts';
import { realContext as ctx } from '../../fixtures/assistant.ts';

const ask = (question: string) => answer(ctx.data, question, { now: ctx.now });

function answered(question: string, ...ids: string[]) {
  const result = ask(question);
  assert.equal(result.kind, 'answer', question);
  assert.deepEqual(result.query.measures, ids, question);
  assert.ok(result.citations.length);
  assert.ok(!result.blocks.some((b) => b.label === 'Not answered here'));
  return result;
}

test('a daily rate stays daily and a whole month is summed over its own days', () => {
  const rate = answered(
    'What was the total LPG supply rate in July 2026 in tonnes per day?',
    'lpg-supply',
  );
  assert.match(rate.title, /5,300 tonnes a day/);
  const volume = answered(
    'How many million litres of diesel were consumed in the whole of May 2026?',
    'diesel-consumption',
  );
  assert.equal(volume.query.operation, 'sum');
  assert.match(volume.title, /496\.0+ million litres/);
  const leap = answered(
    'Show the average daily gross gas production in Bscf/d for February 2024.',
    'gas',
  );
  assert.match(leap.title, /6\.636 Bscf\/d/);
});

test('a calculated component is identified before unit conversion', () => {
  const a = answered(
    'How many barrels per day of condensate did Nigeria produce in September 2026?',
    'condensate',
  );
  assert.match(a.title, /187,240 barrels a day/);
  assert.ok(
    a.blocks.some(
      (b) => b.type === 'calc' && b.label === 'Calculated before conversion' && b.value === 187.24,
    ),
  );
  assert.ok(!a.blocks.some((b) => b.label === 'As published'));
});

test('the day-weighted gas rate is distinguished from the monthly average volume', () => {
  const a = answered(
    'Give Nigeria’s average daily gross gas production across the first six months of 2026.',
    'gas',
  );
  assert.match(a.title, /7\.988 Bscf\/d/);
  assert.ok(
    a.blocks.some(
      (b) => b.type === 'calc' && b.value === 240972.5 && b.text.includes('average monthly volume'),
    ),
  );
  assert.ok(!a.blocks.some((b) => b.label === 'Not understood'));
});

test('a quantity or a gas destination shared between clauses applies to both', () => {
  const inputs = answered(
    'Please compare AGO with PMS imports in June 2026.',
    'diesel-imports',
    'petrol-imports',
  );
  assert.deepEqual(
    inputs.blocks.filter((b) => b.type === 'stat').map((b) => b.value),
    [0, 18.1],
  );
  const gas = answered(
    'How much gas went to industry and how much went to power in August 2026?',
    'gas-to-industry',
    'gas-to-power',
  );
  assert.deepEqual(
    gas.blocks.filter((b) => b.type === 'stat').map((b) => b.value),
    [0.59, 0.537],
  );
  assert.match(
    answered(
      'How much gas was supplied to industry in MMSCF per day in September 2026?',
      'gas-to-industry',
    ).title,
    /536 MMSCF\/d/,
  );
});

test('national stocks, refinery receipts and shares remain distinct', () => {
  assert.match(
    answered(
      'How many days of petrol stock did Nigeria have in September 2026?',
      'petrol-stock-days',
    ).title,
    /23\.9 days/,
  );
  assert.match(
    answered(
      'How much crude oil was delivered to Nigerian refineries daily in May 2026?',
      'crude-to-refineries',
    ).title,
    /0\.578 million barrels a day/,
  );
  assert.match(
    answered(
      'What percentage of the rig count was moving in February 2026?',
      'rigs-moving',
      'rigs-total',
    ).title,
    /23\.61%/,
  );
});

test('an explicit request for published months follows the series coverage', () => {
  const q = answered('Compare the last three published months for gross gas production.', 'gas');
  assert.deepEqual(q.query.periods, ctx.measures.get('gas')!.months.slice(-3));
});

test('the first publication, the revision and changes between months have separate meanings', () => {
  const a = answered(
    'What was the revised daily diesel consumption for July 2026, and what was the original figure?',
    'diesel-consumption',
  );
  assert.match(a.title, /16\.8 million litres a day/);
  assert.match(JSON.stringify(a.blocks), /First published as 14\.7 million litres a day/);
  const b = ask('Why did petrol consumption for July 2026 change?');
  assert.match(JSON.stringify(b.blocks), /internal reconciliation/);
  assert.match(JSON.stringify(b.blocks), /do not establish what caused/);
});

test('the annual and monthly tables retain both citations and both national rates', () => {
  const a = answered(
    'For May 2025, what was the reconciled crude oil production rate in the NUPRC annual report versus its monthly table?',
    'crude',
  );
  assert.match(a.title, /1,452\.94 kb\/d.*1,488\.30 kb\/d/);
  for (const id of ['nuprc-oil-2025', 'nuprc-annual-report-2025'])
    assert.ok(a.citations.some((c) => c.id === id));
});

test('rewording cannot drop a geographical filter, a missing revision or a restricted request', () => {
  for (const q of [
    'How much crude oil was supplied to Nigerian refineries daily in September 2026 in Lagos?',
    'How much gas went to industry in Ghana in October 2026?',
    'What was the revised daily petrol consumption for August 2026 and the original figure?',
    'How many days of LPG stock did we have in November 2026, according to confidential ministry files?',
  ])
    assert.notEqual(ask(q).kind, 'answer', q);
});

test('crude rates require a production qualifier and no request for a price', () => {
  assert.match(
    answered('What was the crude oil rate excluding condensate in September 2026?', 'crude').title,
    /1,529\.79 kb\/d/,
  );
  for (const q of [
    'What was the crude rate in January 2024?',
    'What was the crude rate without condensates in dollars per barrel in January 2024?',
    'What was the crude rate excluding condensate in Naira in November 2026?',
  ])
    assert.notEqual(ask(q).kind, 'answer', q);
});

test('a single reported rig count is valid even when the user says total number', () => {
  assert.match(
    answered('Total number of moving rigs in March 2026?', 'rigs-moving').title,
    /12 rigs/,
  );
  assert.notEqual(ask('Total number of active rigs in Q1 2026?').kind, 'answer');
});

test('redundant daily wording keeps the requested gas unit and cannot infer individual days', () => {
  assert.match(
    answered('Daily domestic gas sales in Bscf/d for February 2024', 'domestic').title,
    /1\.511 Bscf\/d/,
  );
  assert.match(
    answered('What was daily gas flaring in Bscf/d in June 2026?', 'gas-flared').title,
    /0\.5545 Bscf\/d/,
  );
  assert.notEqual(
    ask('What was daily gross gas production in Bscf/d on 9 March 2025?').kind,
    'answer',
  );
});

test('the requested price publisher and unit have to agree with the citation', () => {
  const price = answered(
    'What price did the Central Bank of Nigeria publish per barrel of Bonny Light for April 2025?',
    'price-crude',
  );
  assert.match(price.title, /69\.07 a barrel/);
  assert.ok(price.citations.some((c) => c.id === 'cbn-crude-oil-price'));
  assert.notEqual(
    ask('What price did the CBN publish per barrel of Bonny Light for April 2025 in naira?').kind,
    'answer',
  );
});

test('rig categories can be distinguished in either order without assuming a count', () => {
  const reply = answered('Is a rig on standby the same as a stacked rig?');
  assert.match(JSON.stringify(reply.blocks), /storage/);
  assert.match(reply.title, /separately/);
  for (const id of ['osha-oil-gas-glossary', 'nuprc-rig-disposition'])
    assert.ok(reply.citations.some((c) => c.id === id));
});

test('a request for a future price receives the forecast coverage limit', () => {
  const reply = ask('What will the Bonny Light price be in February 2028?');
  assert.equal(reply.kind, 'not_covered');
  assert.equal(reply.query.topic, 'forecasts');
  assert.match(JSON.stringify(reply.blocks), /no forecast/i);
  assert.ok(!reply.blocks.some((b) => b.type === 'stat' || b.type === 'calc'));
});

test('reconciled annual rates use the annual report, with the monthly series identified separately', () => {
  const crude = answered(
    'What was the reconciled annual average of crude oil alone in 2025?',
    'crude',
  );
  assert.match(crude.title, /1,475\.882 kb\/d/);
  assert.ok(crude.citations.some((c) => c.id === 'nuprc-annual-report-2025'));
  assert.ok(crude.links.some((link) => link.href === '/catalogue/oil-2025-reconciled'));
  assert.match(JSON.stringify(crude.blocks), /monthly table.*1,453\.17 kb\/d/i);
  assert.match(
    answered('Reconciled annual average for oil and condensate, 2025', 'combined').title,
    /1,615\.344 kb\/d/,
  );
  assert.match(
    answered('What was the reconciled annual average for condensate in 2025 in b/d?', 'condensate')
      .title,
    /139,462 b\/d/,
  );
  assert.match(
    answered('What was the reconciled annual average for crude oil in 2024?', 'crude').title,
    /1,310\.318 kb\/d/,
  );
});

test('reconciled annual rates never substitute another scope, period, unit or publisher', () => {
  for (const scope of ['in Rivers', 'in tonnes', 'according to OPEC', 'for February', 'in Ghana']) {
    const q = 'What was the reconciled annual average for crude oil ' + scope + ' in 2025?';
    assert.notEqual(ask(q).kind, 'answer', q);
  }
});

test('stock cover changes use signed days, with national scope and the requested dates', () => {
  const a = answered(
    'By how many days did petrol stock cover fall from February to March 2026?',
    'petrol-stock-days',
  );
  assert.deepEqual(a.query.periods, ['2026-02', '2026-03']);
  assert.ok(a.blocks.some((b) => b.type === 'calc' && b.unit === 'days' && b.value === -9.6));
  assert.notEqual(
    ask(
      'By how many days did cooking gas stock cover fall in Rivers from September to October 2026?',
    ).kind,
    'answer',
  );
});

test('recorded imports can be zero or positive, with no invented data for absent periods', () => {
  for (const [month, amount] of [
    ['May', 0],
    ['July', 7.9],
  ] as const) {
    const a = answered('Were any diesel imports recorded in ' + month + ' 2026?', 'diesel-imports');
    assert.ok(
      a.blocks.some((b) => b.type === 'stat' && b.value === amount && b.status === 'reported'),
    );
  }
  for (const qualifier of ['in June 2027', 'in June 2026 in Lagos', 'from Ghana in June 2026'])
    assert.notEqual(ask('Were any diesel imports recorded ' + qualifier + '?').kind, 'answer');
});
