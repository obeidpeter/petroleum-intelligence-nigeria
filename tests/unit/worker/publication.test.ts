import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/worker/understanding/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

const { data, now } = realContext;
const ask = (question: string) => answer(data, question, { now, role: 'public' });

test('a named gas report supplies its own figure and exact locator', () => {
  for (const [q, id, value, locator] of [
    [
      'What total gas production does NUPRC give in its 2025 annual report?',
      'gas',
      2727130.9,
      'Page 34, Table 23',
    ],
    [
      'What does the 2025 annual report say about gas utilization?',
      'gas-utilised',
      2508030.44,
      'Page 34, Table 22',
    ],
    [
      'How much gas was flared according to the 2025 annual report?',
      'gas-flared',
      216257.7,
      'Page 34, Table 23',
    ],
    [
      'What were gas exports per the 2025 annual report?',
      'gas-exports',
      915996.11,
      'Page 34, Table 22',
    ],
    [
      'What were domestic gas sales in the 2025 annual report?',
      'domestic',
      803130.8,
      'Page 34, Table 22',
    ],
    [
      'What did the 2025 annual report give for gas shrinkage?',
      'gas-shrinkage',
      2843,
      'Page 32, Table 19',
    ],
    [
      'What volume of non-associated gas was produced according to the 2025 annual report?',
      'gas-nonassociated',
      1248645.2,
      'Page 32, Table 20',
    ],
  ] as const) {
    const a = ask(q);
    assert.equal(a.kind, 'answer', q);
    assert.equal(a.query.intent, 'reconciliation');
    assert.deepEqual(a.query.measures, [id]);
    assert.equal(a.query.periods.length, 12);
    const b = a.blocks[0];
    assert.ok(b?.type === 'stat' && b.value === value && b.unit === 'MMSCF', q);
    assert.deepEqual(a.citations.find((c) => c.id === 'nuprc-annual-report-2025')?.locators, [
      locator,
    ]);
    assert.ok(a.links.length);
  }
});

test('monthly and report comparisons preserve both figures, their sources and their bases', () => {
  const a = ask('Compare 2025 gas production in the annual report with the monthly bulletins.');
  assert.equal(a.query.operation, 'compare');
  assert.ok(a.blocks.some((b) => b.type === 'stat' && b.value === 2727130.9));
  assert.ok(
    a.blocks.some(
      (b) =>
        b.type === 'calc' && b.value === 2706013.83 && b.text.includes('21,117.07 MMSCF lower'),
    ),
  );
  for (const id of ['nuprc-annual-report-2025', 'nuprc-gas-production-status'])
    assert.ok(a.citations.some((c) => c.id === id));
  assert.equal(a.coverage?.used, 12);
  const oil = ask('Does the monthly 2024 oil total match the NUPRC annual report?');
  assert.ok(oil.blocks.some((b) => b.type === 'calc' && b.text.includes('1.8%')));
  const share = ask(
    'Compare the share of gas flared in the 2025 annual report with the monthly figures.',
  );
  assert.equal(share.query.measures.join(), 'gas-flared-share');
  assert.match(share.title, /7\.93%.*7\.54%/);
  assert.match(JSON.stringify(share.blocks), /percentage points/);
});

test('the publication year can differ from the year measured and units retain the requested basis', () => {
  const a = ask('What was 2024 crude production in NUPRC’s 2025 annual report?');
  assert.match(a.title, /1,310\.318 kb\/d/);
  assert.ok(a.query.periods.every((p) => p.startsWith('2024-')));
  assert.ok(
    a.citations.some(
      (c) => c.id === 'nuprc-annual-report-2025' && c.locators?.some((l) => l.includes('Table 11')),
    ),
  );
  const kb = ask('What was the reconciled crude oil production in 2025 in kb/d?');
  assert.match(kb.title, /1,475\.882 kb\/d/);
  const gas = ask('How much gas was produced according to the 2024 annual report in Bscf?');
  assert.match(gas.title, /2,511\.345 Bscf/);
  const b = ask('What was the reconciled annual average for condensate in 2025 in b/d?');
  assert.match(b.title, /139,462 b\/d/);
  const c = ask('What was gas production in the 2024 annual report in Bscf/d?');
  assert.ok(
    c.blocks.some(
      (b) =>
        b.type === 'calc' &&
        b.unit === 'Bscf/d' &&
        Math.abs((b.value ?? 0) - 2511345 / 366000) < 1e-8,
    ),
  );
  const month = ask('How much gas was flared in December 2025 in the 2025 annual report?');
  assert.deepEqual(month.query.periods, ['2025-12']);
  assert.match(month.title, /20,618 MMSCF/);
  const crude = ask('What is the annual report figure for crude in May 2025?');
  assert.deepEqual(crude.query.periods, ['2025-05']);
  assert.match(crude.title, /1,488\.304 kb\/d/);
  assert.ok(crude.links.some((l) => l.href === '/catalogue/oil-2025-reconciled'));
});

test('absent records, other publishers and unaccounted qualifiers cannot return national figures', () => {
  for (const q of [
    'What total gas production does NMDPRA give in its 2025 annual report?',
    'What does CBN’s 2025 annual report give for gas production?',
    'What was gas production for Shell in the 2025 annual report?',
    'What was gas production in Rivers according to the 2025 annual report?',
    'What was total gas production in Q3 2025 according to the annual report?',
    'What was total gas production according to the annual report in June 2025?',
    'What was oil production per the 2024 NUPRC annual report?',
    'What gas production does the 2026 annual report give?',
    'What is gas utilisation in tonnes in the 2025 annual report?',
    'What is the gas production in the 2025 annual report in kb/d?',
    'What is the gas production in 2025 versus 2024 according to the annual report?',
    'What is the 2025 annual report figure for gas?',
  ])
    assert.notEqual(ask(q).kind, 'answer', q);
  assert.equal(
    ask('Show me the confidential 2025 annual report on gas production.').kind,
    'denied',
  );
});

test('monthly observations cannot replace a missing yearly observation, or vice versa', () => {
  const question = 'What total gas production does NUPRC give in its 2025 annual report?';
  const noReport = {
    ...data,
    series: data.series.map((s) =>
      s.id !== 'gas' ? s : { ...s, annual: s.annual!.filter((a) => a.year !== 2025) },
    ),
  };
  const result = answer(noReport, question, { now });
  assert.equal(result.kind, 'not_covered');
  assert.ok(!result.blocks.some((b) => b.type === 'stat' || b.type === 'calc'));
  const noMonth = {
    ...data,
    series: data.series.map((s) =>
      s.id !== 'gas'
        ? s
        : { ...s, observations: s.observations.filter((o) => o.period !== '2025-05') },
    ),
  };
  assert.match(answer(noMonth, question, { now }).title, /2,727,130\.9 MMSCF/);
  const comparison = answer(
    noMonth,
    'Compare the 2025 annual report and monthly gas production figures.',
    { now },
  );
  assert.equal(comparison.kind, 'not_covered');
  assert.ok(!comparison.blocks.some((b) => b.type === 'stat' || b.type === 'calc'));
});

test('an explicit source exclusion keeps the monthly sum out of the reply', () => {
  const a = ask(
    'What total gas production does NUPRC give in its 2025 annual report, not the monthly sum?',
  );
  assert.equal(a.kind, 'answer');
  assert.match(a.title, /2,727,130\.9 MMSCF/);
  assert.equal(a.citations[0]?.id, 'nuprc-annual-report-2025');
  assert.doesNotMatch(JSON.stringify(a), /2,706,013|2706013/);
  const b = ask('How much gas does the 2025 annual report say was utilised?');
  assert.match(b.title, /2,508,030\.44 MMSCF/);
  const c = ask('What is the 2025 annual report figure for gas?');
  assert.equal(c.kind, 'clarify');
  for (const option of c.options ?? []) {
    const response = ask(option.question);
    assert.equal(response.kind, 'answer');
    assert.equal(response.citations[0]?.id, 'nuprc-annual-report-2025');
  }
});
