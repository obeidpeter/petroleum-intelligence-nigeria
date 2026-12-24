// The two files that every map loads, and the one for each record.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import { publishFiles } from '../../../src/data/publish/publish.ts';
import { check, validate } from '../../../src/data/validate.ts';
import { mapFiles, type MapGround, type MapRecords } from '../../../src/shared/map-records.ts';
import { recordFile, type RecordDetails } from '../../../src/shared/record-details.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { change, makeFiles } from '../../fixtures/data.ts';

interface Credit {
  credit: string | null;
  rule?: string;
  sources?: { id: string }[];
}

const data = await loadData(join(root, 'data'));
const files = publishFiles(siteData(data));
const read = <T>(path: string) => JSON.parse(files.get(path) ?? '') as T;
const records = read<MapRecords & Credit & { checkedOn: string }>(mapFiles.records);
const ground = read<MapGround & Credit>(mapFiles.ground);

test('the records are all facilities, with what the map says about them and no more', () => {
  assert.deepEqual(
    records.records.map(({ id }) => id).toSorted(),
    data.assets.map(({ id }) => id).toSorted(),
  );
  for (const record of records.records) {
    const asset = data.assets.find(({ id }) => id === record.id) as Entity.Asset;
    assert.deepEqual(record, {
      ...record,
      name: asset.name,
      states: asset.states,
      point: asset.point,
      precision: asset.precision,
      status: asset.status,
    });
    assert.equal(record.operator, asset.operator);
    assert.deepEqual(record.route, asset.route);
    // Evidence, notes and quotations stay on the page of the record.
    for (const name of ['evidence', 'notes', 'location', 'capacity'])
      assert.ok(!(name in record), `${record.id} has ${name}`);
  }
  assert.equal(records.checkedOn, data.site.checkedOn);
});

test('the layers come in their order, and every record has one of them', () => {
  assert.deepEqual(
    records.layers.map(({ id }) => id),
    data.layers.toSorted((a, b) => a.order - b.order).map(({ id }) => id),
  );
  for (const { layer } of records.records) assert.ok(records.layers.some(({ id }) => id === layer));
});

test('both files name their sources and allow every use that the sources allow', () => {
  assert.equal(ground.credit, data.ground.credit);
  assert.deepEqual(
    ground.sources?.map(({ id }) => id).toSorted(),
    data.ground.madeFrom.map(({ source }) => source).toSorted(),
  );
  for (const file of [ground, records]) {
    assert.ok(file.credit);
    assert.equal(file.rule, 'publish');
    assert.ok(file.sources?.length);
  }
  // Only the sources whose point was taken: a place that was set by hand has no publisher.
  const used = data.assets.map(({ location }) => location.source);
  for (const { id } of records.sources ?? []) assert.ok(used.includes(id), id);
});

test('every facility has a file with what its record says, and the sources that support it', () => {
  for (const asset of data.assets) {
    const path = recordFile(asset.id);
    const file = read<RecordDetails & Credit & { id: string; name: string; checkedOn: string }>(
      path,
    );
    assert.ok(Buffer.byteLength(files.get(path) ?? '') < 10_000, path);
    assert.deepEqual(
      [file.id, file.name, file.checkedOn, file.description, file.statusAsOf, file.precisionNote],
      [
        asset.id,
        asset.name,
        asset.lastVerified,
        asset.description,
        asset.statusAsOf,
        asset.precisionNote,
      ],
    );
    assert.deepEqual(
      file.evidence.map(({ id, supports }) => [id, supports]),
      asset.evidence.map(({ source, supports }) => [source, supports]),
    );
    for (const { id, name, url } of file.evidence) {
      const source = data.sources.find((item) => item.id === id);
      assert.deepEqual([name, url], [source?.shortLabel, source?.url], id);
    }
    // The capacity is the only figure in it, so its source is the one with a credit.
    assert.equal(file.capacity?.value, asset.capacity?.value);
    assert.deepEqual(
      file.sources?.map(({ id }) => id),
      asset.capacity && [asset.capacity.source],
    );
    assert.equal(file.credit === null, !asset.capacity, asset.id);
    // What people wrote down while they checked is for the record in the repository.
    assert.ok(!('notes' in file) && !('location' in file), asset.id);
  }
});

test('each state has its name in the ground', () => {
  for (const { id, name } of ground.states)
    assert.equal(name, data.states.find((state) => state.id === id)?.name);
  assert.ok(!('madeFrom' in ground));
});

test('the files are small enough for a phone', () => {
  for (const path of Object.values(mapFiles))
    assert.ok(Buffer.byteLength(files.get(path) ?? '') < 100_000, path);
});

test('data without places from open geodata has a file without a credit', () => {
  const published = publishFiles(siteData(validate(makeFiles())));
  const { credit } = JSON.parse(published.get(mapFiles.records) ?? '') as Credit;
  assert.equal(credit, null);
});

test('a ground that does not fit the other files is a problem', () => {
  const problemsWith = (edit: (file: Entity.Ground) => unknown) => {
    const faulty = makeFiles();
    change<Entity.Ground>(faulty, 'geo/ground.json', edit);
    return check(faulty).problems.map(
      ({ file, field, message }) => `${file}, ${field}: ${message}`,
    );
  };
  assert.deepEqual(
    problemsWith(() => undefined),
    [],
  );
  const [first = ''] = problemsWith((file) => (file.states = []));
  assert.match(first, /^geo\/ground\.json, states: has no "rivers"; run npm run ground$/);
  assert.match(
    problemsWith((file) => ((file.madeFrom[0] as { source: string }).source = 'unknown')).join(
      '\n',
    ),
    /geo\/ground\.json, madeFrom\[0\]\.source: .*unknown/,
  );
  assert.match(
    problemsWith((file) => ((file.madeFrom[0] as { source: string }).source = 'registry')).join(
      '\n',
    ),
    /the terms policy of "registry" is "link", which does not allow single rows/,
  );
  assert.match(
    problemsWith((file) => (file.arcs = ['1 2 M'])).join('\n'),
    /geo\/ground\.json, arcs\[0\]: is not a line/,
  );
});
