import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { guidance } from '../../../src/assistant/intents/guidance/index.ts';
import { budget } from '../../../src/assistant/intents/guidance/costs.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';

const data = siteData(await loadData(fileURLToPath(new URL('../../../data', import.meta.url))));
const ctx = (q: string) => ({ data, q: q.toLowerCase(), now: data.site.checkedOn });
const ask = (q: string) => {
  const response = guidance(ctx(q));
  assert.ok(response, q);
  return response;
};

test('A budget must name a currency and resolve to a single naira amount', () => {
  for (const [q, expected] of [
    ['i have ₦4.25m', 4250000],
    ['5 million naira should cover this?', 5000000],
    ['can i start with ngn 7,300,000?', 7300000],
    ['what can n900k buy?', 900000],
    ['in 2026, can i start for ₦1.1bn?', 1100000000],
    ['5 million', undefined],
    ['$2m', undefined],
    ['₦5m to ₦8m', undefined],
    ['₦4,5', undefined],
  ] as const)
    assert.equal(budget(q), expected, q);
});

test('A delivery app for LPG distributors is priced as software, including its cash buffer', () => {
  const response = ask('Can I build a logistics app for LPG distributors for ₦4m?');
  const software = data.routes.find((route) => route.id === 'gas-logistics-software')!;
  assert.equal(response.links[0]?.href, '#founders/' + software.id);
  assert.ok(!response.query.entities.includes('lpg-distribution'));
  const table = response.blocks.find((b) => b.type === 'table');
  assert.deepEqual(
    table?.rows.find((row) => row[0] === 'Combined'),
    [
      'Combined',
      software.startup!.low + software.workingCapital!.low,
      software.startup!.high + software.workingCapital!.high,
    ],
  );
  assert.match(JSON.stringify(response.blocks), /illustrative/i);
});

test('The cheapest route follows the data when itemised budgets change', () => {
  const updated = structuredClone(data);
  const route = updated.routes.find((r) => r.id === 'lpg-distribution')!;
  route.startup = { low: 1500, high: 1900 };
  const answer = guidance({ ...ctx('What is the lowest capital business route?'), data: updated });
  assert.equal(answer?.query.operation, 'min');
  assert.equal(answer.query.entities[0], route.id);
  assert.match(JSON.stringify(answer.blocks[0]), /LPG distribution/);
});

test('No service fee, local price or storage limit is substituted for a missing fact', () => {
  for (const q of [
    'How much is an LPG retail licence?',
    'What is the NCDMB amount for JQS?',
    'How does Lagos compare with Rivers for LPG distribution costs?',
    'How many cylinders may I keep at an LPG outlet?',
  ]) {
    const response = ask(q);
    assert.equal(response.kind, 'not_covered', q);
    assert.ok(
      response.blocks.every((block) => block.type === 'text'),
      q,
    );
    assert.ok(!response.citations.some((s) => s.id === 'nmdpra-fees'), q);
  }
});

test('Permit follow-ups name actual activities and point to activity-specific records', () => {
  const result = ask('Please help me apply for an NMDPRA permit.');
  assert.equal(result.kind, 'clarify');
  assert.ok(result.options && result.options.length >= 2);
  for (const opt of result.options) {
    const follow = ask(opt.question);
    assert.equal(follow.kind, 'answer', opt.question);
    assert.ok(
      follow.citations.some((c) =>
        ['lpg-plant', 'lpg-category-d', 'nmdpra-service'].includes(c.id),
      ),
    );
  }
});

test('Separate a company, sector oversight and publication remit', () => {
  const role = ask('Who oversees exploration?');
  assert.deepEqual(role.query.entities, ['nuprc']);
  assert.ok(role.citations.some((c) => c.id === 'nuprc'));
  const company = ask('NNPC and NMDPRA differ how?');
  assert.equal(company.query.operation, 'compare');
  assert.match(JSON.stringify(company.blocks), /company/);
  assert.match(JSON.stringify(ask('What is the NEITI remit?').blocks), /audit/i);
});

test('A missing glossary term is not silently replaced with a different fuel', () => {
  assert.equal(ask('What is the difference between LPG and CNG?').kind, 'not_covered');
  const response = ask('How are LNG and LPG different?');
  assert.equal(response.query.intent, 'glossary');
  assert.deepEqual(response.query.entities, ['lpg-lng']);
});

test('Production, market and asset questions pass through to the appropriate handler', () => {
  for (const q of [
    'What is condensate output?',
    'What is the latest oil output according to NUPRC?',
    'Where is the OB3 pipeline route?',
    'Can you predict my profit from an LPG shop?',
    'What is the market price of cooking gas?',
    'How many MMSCF of gas did Nigeria produce in June?',
  ])
    assert.equal(guidance(ctx(q)), undefined, q);
});
