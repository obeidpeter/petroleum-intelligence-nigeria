import assert from 'node:assert/strict';
import test from 'node:test';
import { filterRecords, isFiltered } from '../../../../../src/web/components/map/filter.ts';
import { site } from './content.ts';

const { assets, states, layers } = site;
const words = { states, layers };
const idsFor = (filter: Parameters<typeof filterRecords>[1]) =>
  filterRecords(assets, filter, words).map(({ id }) => id);

test('without a filter all facilities are there, in their order', () => {
  assert.deepEqual(
    idsFor({}),
    assets.map(({ id }) => id),
  );
  assert.deepEqual(
    idsFor({ layers: [], state: '', q: '  ' }),
    assets.map(({ id }) => id),
  );
  assert.equal(isFiltered({ layers: [], state: '', q: '  ' }), false);
  assert.equal(isFiltered({ q: 'lng' }), true);
});

test('a facility is found by its name, another name, its operator and its state', () => {
  for (const { id, name, aliases, operator, states: own } of assets) {
    const stateName = states.find((state) => state.id === own[0])?.name;
    for (const q of [name, ...aliases, operator, stateName])
      if (q) assert.ok(idsFor({ q }).includes(id), `${name} by ${q}`);
  }
});

test('words count without capitals and accents, and from their start', () => {
  const [{ id, name }] = assets as [(typeof assets)[number]];
  assert.ok(idsFor({ q: ` ${name.toUpperCase()} ` }).includes(id));
  assert.ok(idsFor({ q: name.slice(0, 4) }).includes(id));
  assert.deepEqual(idsFor({ q: 'zzzz' }), []);
  // Signs that stand for something in a pattern are only signs here.
  assert.doesNotThrow(() => idsFor({ q: '(.*+?[\\' }));
});

test('a status leaves the facilities that have it', () => {
  for (const status of new Set(assets.map((asset) => asset.status))) {
    assert.deepEqual(
      idsFor({ status }),
      assets.filter((asset) => asset.status === status).map(({ id }) => id),
    );
    assert.equal(isFiltered({ status }), true);
  }
  assert.equal(isFiltered({ status: '' }), false);
});

test('several filters narrow each other', () => {
  const [asset] = assets as [(typeof assets)[number]];
  const both = idsFor({ layers: [asset.layer], state: asset.states[0] });
  assert.deepEqual(
    both,
    assets
      .filter(
        ({ layer, states: own }) => layer === asset.layer && own.includes(asset.states[0] ?? ''),
      )
      .map(({ id }) => id),
  );
});
