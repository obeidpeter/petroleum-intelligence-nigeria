import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { packMeasure, unpackMeasure } from '../../../src/shared/packed.ts';
import { shownMeasures, type ShownMeasure } from '../../../src/shared/shown.ts';
import { makeAllShown, makeShown } from '../../fixtures/shown.ts';

const sent = (measure: ShownMeasure) =>
  unpackMeasure(JSON.parse(JSON.stringify(packMeasure(measure))) as ReturnType<typeof packMeasure>);

test('every measure on record comes back as it was, and much shorter on the way', async () => {
  for (const measure of shownMeasures(siteData(await loadData(join(root, 'data')))).values()) {
    assert.deepEqual(sent(measure), measure, measure.id);
    const long = JSON.stringify(measure.months).length;
    if (measure.months.length > 24)
      assert.ok(JSON.stringify(packMeasure(measure)).length < long, measure.id);
  }
});

test('a month without a figure keeps its status and its notes', () => {
  const measure = makeShown({
    from: '2025-11',
    rows: [
      { value: 5, status: 'provisional', note: 'A chart gives another figure.' },
      null,
      { value: null, status: 'not_yet_published' },
      { value: 7, status: 'revised', revisionNote: 'First published as 6.' },
      0,
    ],
  });
  assert.deepEqual(sent(measure), measure);
  assert.deepEqual(packMeasure(measure).values, [5, null, null, 7, 0]);
});

test('a volume shown as a daily average keeps the volume as published', () => {
  const measure = makeShown({
    ...{ from: '2024-01', rows: [310, null, 620], unit: 'MMSCF', quantity: 'volume' },
    perDay: { unit: 'Bscf/d', divisor: 1000 },
  });
  assert.deepEqual(sent(measure), measure);
  assert.deepEqual(packMeasure(measure).volumes, [310, null, 620]);
});

test('a measure that this site works out keeps the weight of each month', () => {
  const all = makeAllShown([
    { id: 'combined', from: '2024-01', rows: [100, 200, null, 300] },
    { id: 'crude', from: '2024-01', rows: [90, 150, 70, 240] },
  ]);
  const derived = [...all.values()].filter(({ formula }) => formula);
  assert.ok(derived.some(({ averageKind }) => averageKind === 'total-by-total'));
  for (const measure of derived) assert.deepEqual(sent(measure), measure, measure.id);
});
