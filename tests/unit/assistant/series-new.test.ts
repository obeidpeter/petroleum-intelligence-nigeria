// Synthetic observations exercise the arithmetic independently of the monthly
// releases and the distribution of questions in the benchmark.
import assert from 'node:assert/strict';
import test from 'node:test';
import { series } from '../../../src/assistant/intents/series/index.ts';
import { makeSiteData } from '../../fixtures/data.ts';

function ask(q: string, data = makeSiteData(), now = '2025-04-20') {
  const result = series({ data, q: q.toLowerCase(), now });
  assert.ok(result);
  return result;
}

test('a point follows the release source assigned to that month', () => {
  const data = makeSiteData();
  data.releases.push({
    id: 'corrected',
    source: 'gas',
    title: 'Revised report',
    fileUrl: 'https://example.org/revised',
    sha256: 'f'.repeat(64),
    bytes: 10,
    mediaType: 'text/csv',
    retrievedOn: '2025-04-01',
    covers: { from: '2025-02', to: '2025-02' },
    extractor: 'demo',
    notes: 'Synthetic release',
  });
  const row = data.series.find((s) => s.id === 'combined')!.observations[1]!;
  row.release = 'corrected';
  row.status = 'revised';
  const point = ask('Show oil for February 2025', data);
  assert.deepEqual(
    point.citations.map((c) => c.id),
    ['gas'],
  );
  const derived = ask('Show condensate for February 2025', data);
  assert.deepEqual(derived.citations.map((c) => c.id).sort(), ['gas', 'oil']);
  assert.match(JSON.stringify(derived.blocks), /revised/);
});

test('changes from zero preserve the absolute change without infinite growth', () => {
  const data = makeSiteData();
  data.series.find((s) => s.id === 'domestic')!.observations[0]!.value = 0;
  const result = ask('Domestic gas sales change from January to February', data);
  assert.ok(result.blocks.some((b) => b.type === 'calc' && b.value === 40));
  assert.ok(result.blocks.some((b) => b.type === 'text' && b.text.includes('undefined')));
  assert.ok(!result.blocks.some((b) => b.type === 'calc' && b.unit === '%'));
});

test('shares use matched volumes, preserving the count of missing months', () => {
  const data = makeSiteData();
  const row = data.series.find((s) => s.id === 'gas')!.observations[1]!;
  row.value = null;
  row.status = 'missing';
  const result = ask('What share of gross gas was sold domestically in Q1?', data);
  assert.deepEqual(result.coverage?.missing, ['2025-02']);
  assert.ok(result.blocks.some((b) => b.type === 'calc' && b.value === (100 / 420) * 100));
  row.value = 0;
  row.status = 'reported';
  const zero = ask('Domestic share of gas production for February', data);
  assert.equal(zero.kind, 'not_covered');
});

test('rate totals are calendar-day weighted including leap years', () => {
  const data = makeSiteData();
  for (const s of data.series)
    for (const row of s.observations) row.period = row.period.replace('2025', '2024');
  const result = ask('Sum of oil production January to February 2024', data);
  const total = result.blocks.find((b) => b.type === 'calc');
  assert.ok(total?.type === 'calc');
  assert.equal(total.unit, 'million barrels');
  assert.equal(total.value, (31000 + 29 * 1100) / 1000);
});

test('a conversion to daily gas output cannot add daily rates', () => {
  const result = ask('Total gas production in Bscf/d in Q1 2025');
  assert.ok(!result.blocks.some((b) => b.type === 'calc' && b.unit === 'Bscf/d'));
});

test('gaps do not create a false change or a zero observation', () => {
  const result = ask('Did crude output fall in March 2025?');
  assert.equal(result.kind, 'not_covered');
  assert.match(result.interpretation, /missing figure is not zero/);
  const partial = ask('Compare crude oil in February and March 2025');
  assert.deepEqual(partial.coverage?.missing, ['2025-03']);
  assert.ok(!partial.blocks.some((b) => b.type === 'calc'));
});

test('relative dates are independent of the latest month of a series', () => {
  assert.equal(ask('Gas production in the current month').kind, 'not_covered');
  assert.deepEqual(ask('Gas output one month ago').query.periods, ['2025-03']);
  assert.deepEqual(ask('Gas output two months ago', makeSiteData(), '2025-03-01').query.periods, [
    '2025-01',
  ]);
});

test('month and unit ambiguities do not silently return a current figure', () => {
  for (const question of [
    'oil in 1999',
    'oil production 2025-13',
    'oil in Jnrury',
    'gas production 2025-02-02',
    'gas output in 2024',
    'how much gas was sold?',
    'gas in 05/25',
    'largest month-on-month drop in oil production',
    'compare oil in January 2000',
  ]) {
    const result = ask(question);
    assert.notEqual(result.kind, 'answer', question);
    assert.ok(result.blocks.every((b) => b.type === 'text'));
  }
  assert.equal(ask('Oil for Juny?').kind, 'clarify');
});

test('out-of-order comparisons keep the sign chronological', () => {
  const result = ask('Compare February and January crude output');
  assert.ok(result.blocks.some((b) => b.type === 'calc' && b.unit === 'kb/d' && b.value === 50));
});

test('checks a proposed peak against other months including ties', () => {
  const data = makeSiteData();
  const question = 'Did oil production peak in January?';
  assert.ok(ask(question, data).blocks.some((b) => b.type === 'text' && b.text.startsWith('No,')));
  data.series.find((s) => s.id === 'combined')!.observations[1]!.value = 1000;
  const result = ask(question, data);
  assert.equal(result.blocks.filter((b) => b.type === 'stat').length, 2);
  assert.ok(result.blocks.some((b) => b.type === 'text' && b.text.startsWith('Yes,')));
});

test('year-on-year comparisons require the corresponding month of the previous year', () => {
  const data = makeSiteData();
  const q = 'year-on-year change in gas production for February 2025';
  const unavailable = ask(q, data);
  assert.equal(unavailable.kind, 'not_covered');
  assert.match(unavailable.interpretation, /February 2024/);
  data.series
    .find((s) => s.id === 'gas')!
    .observations.unshift({ period: '2024-02', value: 110, status: 'reported' });
  const result = ask(q, data);
  assert.deepEqual(result.query.periods, ['2024-02', '2025-02']);
  assert.ok(result.blocks.some((b) => b.type === 'calc' && b.unit === 'MMSCF' && b.value === 100));
});

test('listing monthly figures returns the available history', () => {
  assert.deepEqual(ask('Show monthly gas production').query.periods, [
    '2025-01',
    '2025-02',
    '2025-03',
  ]);
});

test('monthly oil totals convert each rate by the calendar days', () => {
  const result = ask('Total oil output by month in million barrels');
  const stats = result.blocks.filter((b) => b.type === 'stat');
  assert.deepEqual(
    stats.map((b) => b.value),
    [31, 30.8],
  );
  assert.ok(stats.every((b) => b.unit === 'million barrels'));
});

test('gas daily conversion accepts a written-out day', () => {
  const result = ask('Gas production in January 2025 in Bscf/day');
  assert.ok(
    result.blocks.some(
      (b) => b.type === 'stat' && b.unit === 'Bscf/d' && Math.abs(b.value - 0.2 / 31) < 1e-9,
    ),
  );
});

test('a monthly threshold examines every reported month', () => {
  const result = ask('Which months saw oil output above 1,050 kb/d?');
  assert.ok(result.blocks.some((b) => b.type === 'text' && /1 of 2.*February/.test(b.text)));
});
