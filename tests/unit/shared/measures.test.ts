import assert from 'node:assert/strict';
import test from 'node:test';
import { inputsOf, listMeasures, withoutNoise } from '../../../src/shared/measures.ts';
import { formatNumber } from '../../../src/shared/format.ts';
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

test('a figure for a whole year follows from the figures of both inputs for that year', () => {
  const inReport = (year: number, value: number, locator: string) => ({
    ...{ year, value, source: 'oil', locator },
  });
  const inReports: Record<string, Entity.Series['annual']> = {
    combined: [inReport(2024, 1000, 'Table 1'), inReport(2025, 1200, 'Table 1')],
    crude: [inReport(2025, 900, 'Table 2')],
  };
  const series = small().series.map((item) => {
    const annual = inReports[item.id];
    return annual ? { ...item, annual } : item;
  });
  const measures = byId(listMeasures({ series }));
  const cites = [
    { source: 'oil', locator: 'Table 1' },
    { source: 'oil', locator: 'Table 2' },
  ];
  assert.deepEqual(measures.get('combined')?.annual?.[1], {
    ...{ year: 2025, value: 1200, cites: cites.slice(0, 1) },
  });
  // The year with only one of the two is left out.
  assert.deepEqual(measures.get('condensate')?.annual, [{ year: 2025, value: 300, cites }]);
  assert.deepEqual(measures.get('condensate-share')?.annual, [{ year: 2025, value: 25, cites }]);
  assert.equal(measures.get('domestic-share')?.annual, undefined);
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

test('a derived figure keeps the notes on its inputs, and says what they are about', () => {
  const files = makeFiles();
  const setNote = (path: string, month: number, note: Partial<Entity.Observation>) =>
    change<Entity.Series>(files, path, (series) => {
      Object.assign(series.observations[month] as Entity.Observation, note);
    });
  setNote('series/combined.json', 0, { note: 'One.' });
  setNote('series/crude.json', 0, { note: 'Two.' });
  setNote('series/combined.json', 1, { status: 'revised', revisionNote: 'It was 1.' });
  const data = siteData(validate(files));
  const [combined, crude] = data.series.map(({ name }) => name);
  const measures = byId(listMeasures(data));
  // The share is worked out from a derived measure, whose note includes the one on the total.
  for (const id of ['condensate', 'condensate-share'])
    assert.deepEqual(
      measures.get(id)?.months.map(({ note, revisionNote }) => [note, revisionNote]),
      [
        [`${combined}: One. ${crude}: Two.`, undefined],
        [undefined, `${combined}: It was 1.`],
        [undefined, undefined],
      ],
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

test('no figure is shown with a decimal place that its file does not have', () => {
  const [combined, crude] = small().series as [Entity.Series, Entity.Series];
  const digitsOf = (id: string, files: Record<string, number[]>) => {
    const observations = Object.entries(files).flatMap(([release, values]) =>
      values.map((value, index): Entity.Observation => ({
        period: `${release}-0${index + 1}`,
        value,
        status: 'reported',
        release,
      })),
    );
    const list = [combined, crude].map((series) => ({ ...series, observations }));
    return byId(listMeasures({ series: list })).get(id)?.digits;
  };
  const older = [1737.48, 1671.953, 1603.776];
  const newer = [1700.8, 1687.71, 1716.74];
  for (const id of ['combined', 'condensate'])
    assert.equal(digitsOf(id, { '2025': older, '2026': newer }), 2);
  assert.equal(digitsOf('combined', { '2025': older }), 3);
  assert.equal(
    formatNumber(1716.74, digitsOf('combined', { '2025': older, '2026': newer })),
    '1,716.74',
  );
  // A file that prints 56.0 for its only month says nothing about the others.
  assert.equal(digitsOf('combined', { '2025': older, '2026': [56] }), 3);
  assert.equal(digitsOf('combined', { '2025': [56], '2026': [55.4] }), 1);
});

test('oncePer works a result out once for each object', () => {
  let calls = 0;
  const count = oncePer((item: { value: number }) => (calls++, item.value));
  const item = { value: 0 };
  assert.deepEqual([count(item), count(item), count({ value: 2 })], [0, 0, 2]);
  assert.equal(calls, 2);
});
