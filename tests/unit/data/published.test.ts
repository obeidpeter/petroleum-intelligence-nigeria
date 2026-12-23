// Checks on the real data/ folder. Nothing here depends on how many records it holds.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { publicDataset } from '../../../src/data/dataset.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import { validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, change } from '../../fixtures/data.ts';
import { grow } from '../../fixtures/grow.ts';
import { publicScope } from '../../fixtures/public-scope.ts';

const published = await readDataFiles(join(root, 'data'));

/** The path of the first file in a folder. */
const first = (folder: string) => {
  const path = Object.keys(published).find((item) => item.startsWith(`${folder}/`));
  assert.ok(path, `data/${folder} is empty`);
  return path;
};
const paths = {
  source: first('sources'),
  asset: first('assets'),
  route: first('routes'),
  term: first('glossary'),
};
const routeSource = (published[paths.route] as Entity.Route).sources[0];

const faults: [name: string, edit: (files: DataFiles) => void, problem: string][] = [
  [
    'a javascript: source link',
    (files) =>
      change<Entity.Source>(files, paths.source, (item) => (item.url = 'javascript:alert(1)')),
    `${paths.source}, url: is not an https address`,
  ],
  [
    'missing source gaps',
    (files) =>
      change<Entity.Source>(files, paths.source, (item) => Reflect.deleteProperty(item, 'gaps')),
    `${paths.source}, gaps: is missing`,
  ],
  [
    'a glossary entry that cites an unknown source',
    (files) =>
      change<Entity.Term>(files, paths.term, (item) => (item.cites = [{ source: 'nope' }])),
    `${paths.term}, cites[0].source: unknown source "nope"`,
  ],
  [
    'an asset with no coordinates',
    (files) =>
      change<Entity.Asset>(files, paths.asset, (item) => Reflect.deleteProperty(item, 'point')),
    `${paths.asset}, point: is missing`,
  ],
  [
    'an unknown state',
    (files) => change<Entity.Asset>(files, paths.asset, (item) => (item.states = ['atlantis'])),
    `${paths.asset}, states[0]: unknown state "atlantis"`,
  ],
  [
    'coordinates outside Nigeria',
    (files) => change<Entity.Asset>(files, paths.asset, (item) => (item.point = [900, 900])),
    `${paths.asset}, point: [900, 900] is outside Nigeria (longitude 2 to 15, latitude 2.5 to 14.2)`,
  ],
  [
    'duplicate asset ids',
    (files) => (files['assets/zz-copy.json'] = structuredClone(files[paths.asset])),
    `assets/zz-copy.json, id: the id "${(published[paths.asset] as Entity.Asset).id}" is used twice in assets`,
  ],
  [
    'a business source without https',
    (files) =>
      change<Entity.Source>(
        files,
        `sources/${routeSource}.json`,
        (item) => (item.url = 'http://business.example/'),
      ),
    `sources/${routeSource}.json, url: is not an https address`,
  ],
  [
    'HTML in a cost cell',
    (files) =>
      change<Entity.Route>(files, paths.route, (item) => {
        (item.costs[0] as { label: string }).label = '<img src=x onerror=alert(1)>';
      }),
    `${paths.route}, costs[0].label: contains an HTML tag; use plain text`,
  ],
  [
    'a state name with a regex character',
    (files) =>
      change<Entity.State[]>(files, 'states.json', (states) => {
        (states[0] as Entity.State).name = 'A(';
      }),
    'states.json, [0].name: may hold letters, spaces and hyphens only',
  ],
];

const problemsOf = (edit: (files: DataFiles) => void): string[] => {
  const files = structuredClone(published);
  edit(files);
  try {
    validate(files);
  } catch (error) {
    return (error as { problems: string[] }).problems;
  }
  return [];
};

test('no figure has an alias that hides the word "total"', () => {
  for (const [path, item] of Object.entries(published)) {
    if (!path.startsWith('series/')) continue;
    const { name, shortName, aliases } = item as Entity.Series;
    const names = [name, shortName, ...aliases].map((it) => it.toLowerCase());
    assert.deepEqual(
      names.filter((it) => names.includes(it.replace(/^total /, '')) && it.startsWith('total ')),
      [],
      path,
    );
  }
});

test('the published data is valid', () =>
  assert.deepEqual(
    problemsOf(() => {}),
    [],
  ));

test('only the first series may still wait for their releases, and only while they do', () => {
  const { awaitingRelease = [] } = published['site.json'] as Entity.Site;
  for (const id of awaitingRelease) {
    assert.ok(publicScope.series.includes(id), `load the files of "${id}"; it cannot wait`);
    const { observations } = published[`series/${id}.json`] as Entity.Series;
    assert.ok(
      observations.some(({ value, release }) => value !== null && !release),
      `take "${id}" off the list in site.json`,
    );
  }
});

for (const [name, edit, problem] of faults)
  test(`the published data cannot hold ${name}`, () => {
    const problems = problemsOf(edit);
    assert.ok(problems.includes(problem), problems.join('\n') || 'no problem was found');
  });

test('no figure of any published series can be one billion', () => {
  const lengths = Object.entries(published).map(([path, content]) =>
    path.startsWith('series/') ? (content as Entity.Series).observations.length : 0,
  );
  // The figures of one place in every series are changed together, which is much faster.
  for (let index = 0; index < Math.max(...lengths); index++) {
    const changed: string[] = [];
    const problems = problemsOf((files) => {
      for (const [path, content] of Object.entries(files)) {
        if (!path.startsWith('series/')) continue;
        const { observations } = content as Entity.Series;
        const row = observations[index];
        // A single figure cannot be compared with another one.
        if (
          typeof row?.value !== 'number' ||
          observations.filter(({ value }) => value !== null).length < 2
        )
          continue;
        row.value = 1e9;
        // A note lets a figure differ from the one before it.
        for (const item of observations) delete item.note;
        changed.push(path);
      }
    });
    for (const path of changed)
      assert.ok(
        problems.some((problem) => problem.startsWith(path)),
        `${path}, figure ${index + 1}: no problem was found`,
      );
  }
});

test('the public dataset names the source of the months it holds, not that of older years', () => {
  const files = structuredClone(published);
  const before = publicDataset(validate(structuredClone(files)));
  const { observations } = files['series/gas.json'] as Entity.Series;
  const { release } = observations.find(({ period }) => period === publicScope.month) ?? {};
  const { source } = files[`releases/${release}.json`] as Entity.Release;
  assert.equal(before.metrics['gas']?.source, source);
  // The series may name a source that covers all its years.
  const { source: another } = files['series/crude.json'] as Entity.Series;
  for (const id of [another, source]) {
    change<Entity.Series>(files, 'series/gas.json', (series) => (series.source = id));
    assert.deepEqual(publicDataset(validate(structuredClone(files))), before);
  }
});

test('the public dataset stays the same when records are added', () => {
  const dataset = (files: DataFiles) => publicDataset(validate(files));
  const before = dataset(structuredClone(published));
  const { gis, founders, glossary, metrics } = before;
  assert.deepEqual(Object.keys(metrics).toSorted(), publicScope.series);
  for (const { rows } of Object.values(metrics)) assert.equal(rows[0]?.period, publicScope.month);
  assert.deepEqual(gis.assets.map(({ id }) => id).toSorted(), publicScope.assets);
  assert.deepEqual(founders.routes.map(({ id }) => id).toSorted(), publicScope.routes);
  assert.equal(glossary.length, publicScope.glossary.length);

  // With releases, as every series has them once its files are loaded.
  const files = addReleases(structuredClone(published));
  assert.deepEqual(dataset(structuredClone(files)), before);
  grow(files);
  const add = <Content extends { id: string }>(path: string, edit: Partial<Content>) => {
    const copy = { ...(structuredClone(files[path]) as Content), ...edit };
    files[`${path.split('/')[0]}/${copy.id}.json`] = copy;
  };
  const publisher = { publisher: 'Test publisher', publisherId: 'test-publisher' };
  for (const id of ['test-cited', 'test-listed'])
    add<Entity.Source>('sources/oil.json', {
      ...publisher,
      id,
      title: `Test ${id}`,
      shortLabel: `Test ${id}`,
      url: `https://publisher.example/${id}`,
    });
  const cites = [{ source: 'test-cited' }];
  add<Entity.Term>(paths.term, { id: 'test-term', term: 'Test term', aliases: [], cites });
  const { display } = files['series/gas.json'] as Entity.Series;
  add<Entity.Series>('series/gas.json', {
    id: 'test-series',
    display: { ...display, order: 999 },
    name: 'Test series',
    shortName: 'Test series',
    aliases: [],
    source: 'test-cited',
  });
  change<Entity.Site>(files, 'site.json', (site) => site.listedSources.push('test-listed'));
  assert.deepEqual(dataset(files), before);
});
