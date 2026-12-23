// Checks on the real data/ folder. Nothing here depends on how many records it holds.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { publicDataset } from '../../../src/data/dataset.ts';
import { readDataFiles } from '../../../src/data/load.ts';
import { validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change } from '../../fixtures/data.ts';
import { grow } from '../../fixtures/grow.ts';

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
    (files) => change<Entity.Term>(files, paths.term, (item) => (item.sources = ['nope'])),
    `${paths.term}, sources[0]: unknown source "nope"`,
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

test('the published data is valid', () =>
  assert.deepEqual(
    problemsOf(() => {}),
    [],
  ));

for (const [name, edit, problem] of faults)
  test(`the published data cannot hold ${name}`, () => {
    const problems = problemsOf(edit);
    assert.ok(problems.includes(problem), problems.join('\n') || 'no problem was found');
  });

test('no figure of any published series can be one billion', () => {
  for (const [path, content] of Object.entries(published)) {
    if (!path.startsWith('series/')) continue;
    (content as Entity.Series).observations.forEach(({ value, period }, index) => {
      if (value === null) return;
      const problems = problemsOf((files) =>
        change<Entity.Series>(files, path, (series) => {
          (series.observations[index] as Entity.Observation).value = 1e9;
        }),
      );
      assert.ok(
        problems.some((problem) => problem.startsWith(path)),
        `${path}, ${period}: no problem was found`,
      );
    });
  }
});

test('one more route, asset and layer and another year of figures pass', () => {
  const count = (files: DataFiles) => {
    const { founders, gis, metrics } = publicDataset(validate(files));
    const months = Object.values(metrics).map((metric) => metric.rows.length);
    return [founders.routes.length, gis.assets.length, gis.layers.length, ...months];
  };
  const files = structuredClone(published);
  grow(files);
  const [routes, assets, layers, ...months] = count(structuredClone(published)) as [
    number,
    number,
    number,
    ...number[],
  ];
  assert.deepEqual(count(files), [
    routes + 1,
    assets + 1,
    layers + 1,
    ...months.map((length) => length + 12),
  ]);
});
