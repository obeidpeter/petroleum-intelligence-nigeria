import assert from 'node:assert/strict';
import test from 'node:test';
import { inputsOf, listMeasures, withoutNoise } from '../../../src/shared/measures.ts';
import { oncePer } from '../../../src/shared/once.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { validate } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';
import { makeLargeSiteData } from '../../fixtures/large.ts';

const small = () => siteData(validate(makeFiles()));
const byId = (measures: ReturnType<typeof listMeasures>) =>
  new Map(measures.map((measure) => [measure.id, measure]));

test('stored and derived measures are one list with one shape', () => {
  const measures = listMeasures(small());
  assert.deepEqual(
    measures.map((measure) => measure.id),
    ['combined', 'crude', 'domestic', 'gas', 'condensate', 'condensate-share', 'domestic-share'],
  );
  assert.deepEqual(
    measures.map((measure) => measure.order),
    [1, 2, 3, 4, 5, 6, 7],
  );
  const [crude, condensate, share] = ['crude', 'condensate', 'domestic-share'].map((id) =>
    byId(measures).get(id),
  );
  assert.equal(crude?.formula, undefined);
  assert.deepEqual(condensate?.formula, { kind: 'difference', from: 'combined', minus: 'crude' });
  assert.equal(condensate?.unit, 'kb/d');
  assert.equal(condensate?.quantity, 'rate');
  assert.equal(share?.unit, '%');
  assert.equal(share?.quantity, 'share');
  assert.deepEqual(
    share?.months.map((month) => month.value),
    [25, 19.047619047619, 22.7272727272727].map((value) => withoutNoise(value)),
  );
});

test('a derived month has a figure only when both inputs do', () => {
  const condensate = byId(listMeasures(small())).get('condensate');
  assert.deepEqual(condensate?.months, [
    { period: '2025-01', value: 100, status: 'reported', sources: ['oil'] },
    { period: '2025-02', value: 150, status: 'reported', sources: ['oil'] },
    { period: '2025-03', value: null, status: 'missing', sources: ['oil'] },
  ]);
});

test('a derived figure is as final as its least final input', () => {
  const files = makeFiles();
  const setStatus = (path: string, month: number, status: Entity.Observation['status']) =>
    change<Entity.Series>(files, path, (series) => {
      (series.observations[month] as Entity.Observation).status = status;
    });
  setStatus('series/crude.json', 0, 'provisional');
  setStatus('series/combined.json', 0, 'revised');
  setStatus('series/combined.json', 1, 'revised');
  change<Entity.Series>(files, 'series/combined.json', (series) => {
    for (const row of series.observations.slice(0, 2)) row.revisionNote = 'It was 1.';
  });
  const condensate = byId(listMeasures(siteData(validate(files)))).get('condensate');
  assert.deepEqual(
    condensate?.months.map((month) => month.status),
    ['provisional', 'revised', 'missing'],
  );
});

test('a derived measure disappears with its inputs, and a series takes its place', () => {
  const data = small();
  const without = listMeasures({ series: data.series.filter(({ id }) => id !== 'crude') });
  assert.ok(!without.some((measure) => measure.id.startsWith('condensate')));

  const crude = data.series.find(({ id }) => id === 'crude') as Entity.Series;
  const stored = { ...crude, id: 'condensate', name: 'Condensate as published' };
  const condensate = byId(listMeasures({ series: [...data.series, stored] })).get('condensate');
  assert.equal(condensate?.formula, undefined);
  assert.equal(condensate?.name, 'Condensate as published');
});

test('a figure names the source of the file it comes from', () => {
  const data = small();
  const [first, ...others] = data.series as [Entity.Series, ...Entity.Series[]];
  const series = {
    ...first,
    observations: first.observations.map((row, index) => (index ? row : { ...row, release: 'a' })),
  };
  const releases = [{ id: 'a', source: 'annual' } as Entity.Release];
  const [combined] = listMeasures({ series: [series, ...others], releases });
  assert.deepEqual(
    combined?.months.map((month) => month.sources),
    [['annual'], ['oil'], ['oil']],
  );
  assert.deepEqual(combined?.sources, ['oil']);
});

test('digits follow the figures, and binary noise is taken away', () => {
  const measures = byId(listMeasures(makeLargeSiteData()));
  assert.equal(measures.size, 50);
  assert.equal(measures.get('crude')?.digits, 2);
  assert.equal(measures.get('rigs-active')?.digits, 0);
  assert.equal(measures.get('crude-cbn')?.secondary, true);
  assert.equal(withoutNoise(1716.74 - 1522.42), 194.32);
  assert.deepEqual(inputsOf({ kind: 'share', part: 'a', whole: 'b' }), ['a', 'b']);
});

test('oncePer works a result out once for each object', () => {
  let calls = 0;
  const count = oncePer((item: { value: number }) => (calls++, item.value));
  const item = { value: 0 };
  assert.deepEqual([count(item), count(item), count({ value: 2 })], [0, 0, 2]);
  assert.equal(calls, 2);
});
