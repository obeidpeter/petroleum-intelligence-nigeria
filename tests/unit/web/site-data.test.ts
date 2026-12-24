// The look-ups that pages share. Expected values are worked out from the files in data/.
import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { linkLabel } from '../../../src/web/lib/link-label.ts';
import { makeSite } from '../../../src/web/lib/site.ts';
import { nextDates } from '../../../src/shared/calendar.ts';
import { routeCosts } from '../../../src/shared/costs.ts';
import { linkAddress } from '../../../src/shared/links.ts';
import { listMeasures } from '../../../src/shared/measures.ts';

const data = siteData(await loadData(join(root, 'data')));
const site = makeSite(data);

test('a record is found by its id, and an id from an address may be anything', () => {
  assert.equal(
    site.find('series', 'crude'),
    data.series.find(({ id }) => id === 'crude'),
  );
  for (const id of ['', 'nope', 'constructor', '__proto__', undefined])
    assert.equal(site.find('series', id), undefined);
  assert.equal(site.get('states', 'rivers').name, 'Rivers');
  assert.throws(() => site.get('states', 'atlantis'), /no "atlantis" in states/);
});

/** Every "source" and "release" that a record names, wherever it stands in the record. */
function sourcesIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(sourcesIn);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, item]) => {
    if (name === 'source' && typeof item === 'string') return [item];
    if (name === 'sources' && Array.isArray(item)) return item as string[];
    if (name === 'release' && typeof item === 'string')
      return data.releases.filter(({ id }) => id === item).map(({ source }) => source);
    return sourcesIn(item);
  });
}

test('every record that relies on a source is listed with it, and links to its page', () => {
  const kinds = [
    'series',
    'tables',
    'assets',
    'routes',
    'fees',
    'guide',
    'glossary',
    'calendar',
    'blocks',
  ] as const;
  const expected = new Set<string>();
  for (const kind of kinds)
    for (const record of data[kind] as readonly { id: string }[])
      for (const source of sourcesIn(record)) {
        const { shortName, name, title, term } = record as Record<string, string | undefined>;
        const own = kind === 'series' ? shortName : (name ?? title ?? term);
        expected.add(`${source} ${kind} ${own}`);
      }
  const listed = new Set<string>();
  for (const { id } of data.sources) {
    const seen = new Set<string>();
    for (const { kind, name, to, locator } of site.citing(id)) {
      // The link leads to this record, not only to the page with all of them.
      if (kind !== 'boundary') assert.equal(linkLabel(site, to), name, to);
      assert.doesNotThrow(() => linkAddress(to), to);
      const key = `${kind} ${to} ${name} ${locator}`;
      assert.ok(!seen.has(key), `${id}: ${key} is listed twice`);
      seen.add(key);
      if (kind !== 'boundary') listed.add(`${id} ${kind} ${name}`);
    }
  }
  assert.deepEqual([...listed].sort(), [...expected].sort());
  assert.ok(site.citing(data.boundary.source).some(({ kind }) => kind === 'boundary'));
  assert.deepEqual(site.citing('nope'), []);
});

test('the records serve every request, so nothing on a page can change them', () => {
  // @ts-expect-error -- "npm run typecheck" refuses it.
  assert.equal(typeof site.series.sort, 'function');
  // @ts-expect-error -- the same for a record inside another one.
  assert.equal(typeof site.get('routes', 'lpg-distribution').costs.push, 'function');
});

test('the calculations take the records of the site as they are', () => {
  assert.ok(listMeasures(site).length >= site.series.length);
  for (const route of site.routes) assert.ok(routeCosts(route, site.fees).included.length);
  for (const event of site.calendar) assert.ok(nextDates(event, '2026-12-23').length <= 1);
});

test('a state has the map records that lie in it', () => {
  for (const { id } of data.states)
    assert.deepEqual(
      site.inState(id).map((asset) => asset.id),
      data.assets.filter(({ states }) => states.includes(id)).map((asset) => asset.id),
    );
});

test('a link without a text of its own is named after its page or record', () => {
  assert.equal(linkLabel(site, 'map'), 'Map of facilities');
  assert.equal(linkLabel(site, 'explore/crude'), site.get('series', 'crude').shortName);
  assert.equal(linkLabel(site, 'glossary/mmscf'), site.get('glossary', 'mmscf').term);
  assert.throws(() => linkLabel(site, 'glossary/nope'), RangeError);
  assert.throws(() => linkLabel(site, 'https://publisher.example/'), RangeError);
});

test('every related link in the data has a name', () => {
  for (const { related = [] } of data.guide)
    for (const link of related) assert.ok(linkLabel(site, link), link);
});
