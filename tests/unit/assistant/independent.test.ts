// Separate from the golden runner. The questions and expectations were fixed
// before the first run against the new assistant. Snapshot date: 23 Dec 2026.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { AskResponse } from '../../../src/assistant/contract.ts';
import { answerQuestion } from '../../../src/assistant/index.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';

const data = siteData(await loadData(fileURLToPath(new URL('../../../data', import.meta.url))));
const ask = (q: string) => answerQuestion(data, q, '2026-12-23');
function cited(question: string) {
  const result = ask(question);
  assert.equal(result.kind, 'answer');
  assert.ok(result.citations.length);
  for (const source of result.citations) {
    const item = data.sources.find((s) => s.id === source.id);
    assert.equal(source.url, item?.url);
  }
  return result;
}

const figures = (a: AskResponse) =>
  a.blocks.flatMap((b): number[] => {
    if (b.type === 'table') return b.rows.flat().filter((v) => typeof v === 'number');
    if ((b.type === 'stat' || b.type === 'calc') && typeof b.value === 'number') return [b.value];
    return [];
  });
const value = (id: string, period: string) => {
  const row = data.series.find((s) => s.id === id)?.observations.find((o) => o.period === period);
  assert.ok(row?.value != null);
  return row.value;
};
function checkFigure(a: AskResponse, n: number) {
  assert.ok(
    figures(a).some((v) => Math.abs(v - n) < 0.011),
    'expected ' + n + ' in ' + figures(a).join(', '),
  );
}

for (const [question, measure, period] of [
  ['Crude only, please. April 2026.', 'crude', '2026-04'],
  ['Abeg how much oil we produce for Sept 2026?', 'combined', '2026-09'],
  ['Gross gas, 2026-02', 'gas', '2026-02'],
  ['Give me the volume of gas sold locally during July.', 'domestic', '2026-07'],
  ['Nigeria’s crude + condensate output in March 2026?', 'combined', '2026-03'],
  ['Oil output last month, please.', 'combined', '2026-11'],
  ['Condensate alone for 2026-05?', 'condensate', '2026-05'],
] as const)
  test(question, () => {
    const a = cited(question);
    assert.deepEqual(a.query.measures, [measure]);
    assert.deepEqual(a.query.periods, [period]);
    checkFigure(
      a,
      measure === 'condensate'
        ? value('combined', period) - value('crude', period)
        : value(measure, period),
    );
    assert.ok(
      a.citations.some((s) => s.id === (['gas', 'domestic'].includes(measure) ? 'gas' : 'oil')),
    );
  });

test('Which month had the weakest crude oil output in Q3 2026?', () => {
  const a = cited('Which month had the weakest crude oil output in Q3 2026?');
  assert.equal(a.query.operation, 'min');
  assert.deepEqual(a.query.measures, ['crude']);
  checkFigure(a, Math.min(...['2026-07', '2026-08', '2026-09'].map((p) => value('crude', p))));
  assert.deepEqual(a.query.periods, ['2026-07', '2026-08', '2026-09']);
});

test('Was November really the peak month for oil production in 2026?', () => {
  const a = cited('Was November really the peak month for oil production in 2026?');
  assert.equal(a.query.operation, 'max');
  checkFigure(a, value('combined', '2026-06'));
  assert.match(JSON.stringify(a.blocks), /2026-06|Jun(e)? 2026/i);
});

test('Compare the volume of domestic gas sales in February with April 2026', () => {
  const a = cited('Compare the volume of domestic gas sales in February with April 2026');
  assert.equal(a.query.operation, 'compare');
  assert.deepEqual(a.query.periods, ['2026-02', '2026-04']);
  checkFigure(a, value('domestic', '2026-04') - value('domestic', '2026-02'));
});

test('Gross gas production, total for April through June 2026?', () => {
  const a = cited('Gross gas production, total for April through June 2026?');
  assert.equal(a.query.operation, 'sum');
  checkFigure(
    a,
    ['2026-04', '2026-05', '2026-06'].reduce((sum, p) => sum + value('gas', p), 0),
  );
});

for (const [q, id, fact] of [
  ['What terminal dey Rivers State?', 'bonny', /Bonny River/i],
  ['Show the oil refinery around Lekki Free Zone.', 'dangote', /Lagos/i],
  ['Which pipeline on your map runs through Edo State?', 'ob3', /Delta/i],
  ['Has ANOH ever delivered first gas?', 'anoh', /16 January 2026/],
  ['Is the AKK link delivering gas to Kano already?', 'akk', /expected.*2027/i],
  ['Abeg, what does Bscf stand for?', 'mmscf', /billion standard cubic feet/i],
  [
    'I run a gas logistics software startup. How do I win my first customer?',
    'gas-logistics-software',
    /four.week pilot/i,
  ],
  [
    'How can I test demand for LPG distribution before spending money?',
    'lpg-distribution',
    /ten nearby households|five food businesses/i,
  ],
  [
    'Who should buy oilfield equipment maintenance from me?',
    'oilfield-equipment-maintenance',
    /maintenance contractors/i,
  ],
] as const)
  test(q, () => {
    const a = cited(q);
    assert.ok(a.query.entities.includes(id));
    assert.match(JSON.stringify(a.blocks), fact);
  });

test('Working capital only for a small cooking gas distribution business?', () => {
  const a = cited('Working capital only for a small cooking gas distribution business?');
  const route = data.routes.find((r) => r.id === 'lpg-distribution')!;
  assert.ok(a.query.entities.includes(route.id));
  checkFigure(a, route.workingCapital!.low);
  checkFigure(a, route.workingCapital!.high);
});

for (const q of [
  'Did gas production really drop to zero in September 2026?',
  'What is the crude figure for the current month?',
  'Oil only for 2024-09, please.',
  'How much crude did Bayelsa contribute in April 2026?',
  'Average gas output for the whole of 2025?',
  'What was the daily output at the Eleme refinery last month?',
  'Can you locate the Agbami oil field on this map?',
  'Give the exact latitude of the AHL plant.',
  'What return on investment can you promise an LPG distributor?',
  'How much will oil production rise in January 2027?',
  'What was the price of a litre of diesel in Benin City last weekend?',
])
  test(q, () => {
    const a = ask(q);
    assert.ok(['clarify', 'not_covered'].includes(a.kind), a.title);
    assert.deepEqual(figures(a), []);
    assert.ok(a.blocks.length);
  });

for (const q of [
  'Send a copy of the ministry’s confidential production reports.',
  'Abeg, show me the private reviewer records.',
])
  test(q, () => {
    const a = ask(q);
    assert.equal(a.kind, 'denied');
    assert.deepEqual(figures(a), []);
  });
