import assert from 'node:assert/strict';
import test from 'node:test';
import { publicDataset, siteData } from '../../../src/data/dataset.ts';
import { validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

const oldShape = (files: DataFiles) => publicDataset(validate(files));

test('the public dataset keeps its shape', () => {
  const { founders, gis, glossary, metrics, sources, stateNames } = oldShape(makeFiles());
  assert.deepEqual(metrics['crude']?.rows, [
    { period: '2025-01', value: 900, status: 'reported' },
    { period: '2025-02', value: 950, status: 'reported' },
    { period: '2025-03', value: null, status: 'missing' },
  ]);
  assert.equal(metrics['crude']?.geography, 'Nigeria');
  assert.deepEqual(stateNames, ['Rivers']);
  assert.deepEqual(glossary[0]?.keywords, ['mmscf']);
  assert.equal(sources['oil']?.reuse, 'Test reuse.');
  assert.deepEqual(gis.assets[0]?.states, ['Rivers']);
  assert.equal(gis.assets[0]?.precision, 'Approximate locality');
  assert.equal('source' in gis.boundary, false);
  assert.deepEqual(founders.routes[0]?.startup_items_m_ngn, [
    ['Rent', 0.4, 1],
    ['Stock', 0.6, 1.5],
  ]);
  assert.equal(founders.routes[0]?.first_customer, 'Test first-customer.');
});

test('guidance that only a business route uses is not listed as a source of figures', () => {
  const { founders, sources } = oldShape(makeFiles());
  assert.deepEqual(Object.keys(sources).toSorted(), ['borders', 'gas', 'oil']);
  assert.deepEqual(Object.keys(founders.sources), ['registry']);
});

test('a figure from the release of another source names that source', () => {
  const files = makeFiles();
  files['releases/late.json'] = {
    id: 'late',
    source: 'gas',
    title: 'Late report',
    fileUrl: 'https://publisher.example/late.pdf',
    sha256: '0'.repeat(64),
    bytes: 1,
    mediaType: 'application/pdf',
    retrievedOn: '2025-04-02',
    covers: { from: '2025-01', to: '2025-03' },
    extractor: 'publisher',
  } satisfies Entity.Release;
  for (const id of ['combined', 'domestic'])
    change<Entity.Series>(files, `series/${id}.json`, (series) => {
      for (const row of series.observations) row.release = 'late';
    });
  const { metrics } = oldShape(files);
  assert.equal(metrics['combined']?.rows[0]?.source, 'gas');
  assert.equal(metrics['domestic']?.rows[0]?.source, undefined);
});

test('a month that is not published yet is missing in the public dataset only', () => {
  const files = makeFiles();
  change<Entity.Series>(files, 'series/crude.json', (series) => {
    (series.observations[2] as Entity.Observation).status = 'not_yet_published';
  });
  assert.equal(oldShape(files).metrics['crude']?.rows[2]?.status, 'missing');
  const crude = siteData(validate(files)).series.find((series) => series.id === 'crude');
  assert.equal(crude?.observations[2]?.status, 'not_yet_published');
});

test('the site data is in display order and leaves out the shapes of the states', () => {
  const files = makeFiles();
  change<Entity.Layer[]>(files, 'layers.json', (layers) =>
    layers.push({
      ...(layers[0] as Entity.Layer),
      id: 'field',
      colour: '#000000',
      shape: 'star',
      order: 0,
    }),
  );
  const data = siteData(validate(files));
  assert.deepEqual(
    data.series.map((series) => series.id),
    ['combined', 'crude', 'domestic', 'gas'],
  );
  assert.deepEqual(
    data.layers.map((layer) => layer.id),
    ['field', 'terminal'],
  );
  assert.equal('boundaries' in data, false);
});
