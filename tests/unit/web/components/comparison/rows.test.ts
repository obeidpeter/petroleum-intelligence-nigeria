import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMeasures, figureOf } from '../../../../../src/web/components/comparison/rows.ts';
import { makeShown } from '../../../../fixtures/shown.ts';

const today = '2026-06-20';

test('each measure has its figure of both months and the change between them', () => {
  const measure = makeShown({
    from: '2025-04',
    rows: [200, ...Array.from({ length: 11 }, () => 210), { value: 250, status: 'provisional' }],
  });
  const [row] = compareMeasures([measure], { month: '2026-04', against: '2025-04', today });
  assert.ok(row);
  assert.deepEqual([row.id, row.name, row.unit, row.digits], ['test', 'Test test', 'kb/d', 0]);
  assert.deepEqual(row.now, { value: 250, status: 'provisional' });
  assert.deepEqual(row.before, { value: 200, status: 'reported' });
  assert.equal(row.change?.by, 50);
  assert.equal(row.change?.percent, 25);
});

test('without a month to compare with there is no change either', () => {
  const measure = makeShown({ from: '2026-01', rows: [1, 2] });
  const [row] = compareMeasures([measure], { month: '2026-02', today });
  assert.deepEqual(Object.keys(row ?? {}), ['id', 'name', 'unit', 'digits', 'now']);
});

test('a volume shown as a daily average also has the volume of the month', () => {
  const measure = makeShown({
    ...{ from: '2026-04', rows: [30_000], unit: 'MMSCF', quantity: 'volume', digits: 3 },
    perDay: { unit: 'Bscf/d', divisor: 1000 },
  });
  const { value, volume } = figureOf(measure, '2026-04', today);
  assert.equal(value, 1);
  assert.match(volume ?? '', /^30,000.* MMSCF in the month$/);
});

test('a month without a figure says why', () => {
  const measure = makeShown({
    from: '2026-01',
    rows: [1, null, 3, { value: null, status: 'not_yet_published' }],
  });
  const why = (period: string) => figureOf(measure, period, today).why;
  assert.equal(why('2025-12'), 'before the first month on record');
  assert.equal(why('2026-02'), 'no usable figure');
  assert.equal(why('2026-04'), 'not published yet');
  assert.equal(why('2026-05'), 'not published yet');
  assert.equal(why('2026-09'), 'still to come');
  assert.equal(why('2026-03'), undefined);
});
