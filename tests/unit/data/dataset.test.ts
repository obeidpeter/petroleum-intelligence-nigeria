import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData, toPublicShape } from '../../../src/data/dataset.ts';
import { validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

const oldShape = (files: DataFiles) => toPublicShape(validate(files));

test('the public dataset keeps its shape', () => {
  const { founders, gis, glossary, metrics, sources, stateNames } = oldShape(makeFiles());
  assert.deepEqual(metrics['crude']?.rows, [
    { period: '2025-01', value: 900, status: 'reported' },
    { period: '2025-02', value: 950, status: 'reported' },
    { period: '2025-03', value: null, status: 'missing' },
  ]);
  assert.equal(metrics['crude']?.geography, 'Nigeria');
  assert.deepEqual(gis.layers, [
    { id: 'terminal', label: 'Terminals', singular: 'Terminal', colour: '#a16a28' },
  ]);
  assert.deepEqual(stateNames, ['Rivers']);
  assert.deepEqual(glossary[0]?.keywords, ['mmscf']);
  assert.match(sources['oil']?.reuse ?? '', /^No reuse terms were found/);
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

test('evidence is listed with its asset, under the name and address of its source', () => {
  const { gis, sources } = oldShape(makeFiles());
  assert.equal('operator' in sources, false);
  const [alpha] = gis.assets;
  assert.equal(alpha?.sourceName, 'Operator');
  assert.equal(alpha?.url, 'https://operator.example/alpha');
  assert.equal(alpha?.sourcePeriod, '2025');
  assert.equal(alpha?.sourceDate, null);
  assert.deepEqual(alpha?.sourceLinks, [
    {
      sourceName: 'Test publisher',
      url: 'https://publisher.example/registry',
      supports: 'Ownership',
    },
  ]);
});

test('a source without a citation is listed when site.json asks for it', () => {
  const files = makeFiles();
  change<Entity.Site>(files, 'site.json', (site) => site.listedSources.push('operator'));
  assert.equal('operator' in oldShape(files).sources, true);
});

test('a statutory cost takes its amount from the fee table', () => {
  const files = makeFiles();
  files['fees/registry-fees.json'] = {
    id: 'registry-fees',
    title: 'Fees',
    authority: 'Registry',
    source: 'gas',
    status: 'start-date-unconfirmed',
    retrievedOn: '2025-04-02',
    rows: [
      {
        id: 'basic',
        group: 'All',
        item: 'Registration',
        amount: 200_000,
        currency: 'NGN',
        printed: 'N200,000',
        locator: 'page 1',
      },
    ],
  } satisfies Entity.FeeTable;
  change<Entity.Route>(files, 'routes/shop.json', (route) => {
    route.costs[0] = {
      id: 'registration',
      label: 'Registration',
      basis: 'statutory',
      fee: { table: 'registry-fees', row: 'basic', quantity: 3 },
    };
    route.startup = { low: 1_200_000, high: 2_100_000 };
  });
  assert.deepEqual(oldShape(files).founders.routes[0]?.startup_items_m_ngn, [
    ['Registration', 0.6, 0.6],
    ['Stock', 0.6, 1.5],
  ]);
});

test('a route without totals comes last in the site data and is not in the public dataset', () => {
  const files = makeFiles();
  files['routes/a-yard.json'] = structuredClone(files['routes/shop.json']);
  change<Entity.Route>(files, 'routes/a-yard.json', (route) => {
    Object.assign(route, { id: 'a-yard', name: 'Repair yard' });
    route.costs = [{ id: 'yard', label: 'Yard', basis: 'quote', note: 'Ask the owner.' }];
    delete route.startup;
    delete route.workingCapital;
    delete route.workingCapitalBasis;
  });
  const data = validate(files);
  const ids = (items: { id: string }[]) => items.map((item) => item.id);
  assert.deepEqual(ids(siteData(data).routes), ['shop', 'a-yard']);
  assert.deepEqual(ids(toPublicShape(data).founders.routes), ['shop']);
});

/** A second layer, to be shown before the first one. */
const fieldLayer = ([first]: Entity.Layer[]): Entity.Layer => ({
  ...(first as Entity.Layer),
  id: 'field',
  label: 'Fields',
  singular: 'Field',
  shape: 'star',
  order: 0,
});

test('a layer without assets is not in the public dataset', () => {
  const files = makeFiles();
  change<Entity.Layer[]>(files, 'layers.json', (layers) => layers.push(fieldLayer(layers)));
  const data = validate(files);
  assert.equal(siteData(data).layers.length, 2);
  assert.deepEqual(
    toPublicShape(data).gis.layers.map((layer) => layer.id),
    ['terminal'],
  );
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

test('the site data has the words of a publisher, and no note of whoever read its terms', () => {
  const files = makeFiles();
  change<Entity.Source>(files, 'sources/registry.json', ({ terms }) => {
    Object.assign(terms, { status: 'stated', statement: 'Copying is allowed.' });
  });
  change<Entity.Source>(files, 'sources/gas.json', ({ terms }) => {
    terms.statement = 'Nothing found. Pages read: https://publisher.example/';
  });
  const { sources } = siteData(validate(files));
  const termsOf = (id: string) => sources.find((source) => source.id === id)?.terms;
  assert.equal(termsOf('registry')?.statement, 'Copying is allowed.');
  assert.equal(termsOf('gas')?.status, 'not-found');
  assert.equal('statement' in (termsOf('gas') ?? {}), false);
});

test('the site data is in display order and leaves out the shapes of the states', () => {
  const files = makeFiles();
  change<Entity.Layer[]>(files, 'layers.json', (layers) => layers.push(fieldLayer(layers)));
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
