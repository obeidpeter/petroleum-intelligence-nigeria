import assert from 'node:assert/strict';
import test from 'node:test';
import { toMapRecords } from '../../../../src/shared/map-records.ts';
import {
  findChosen,
  listRecords,
  tickedLayers,
  writeLayers,
} from '../../../../src/web/pages/map/listing.ts';
import { noLayer } from '../../../../src/web/pages/map/parameters.ts';
import { countWords, describeSubject, titleOf } from '../../../../src/web/pages/map/words.ts';
import { site } from '../components/map/content.ts';

const records = { ...toMapRecords(site), states: site.states };
const all = records.layers.map(({ id }) => id);
const everything = listRecords(records, {});

test('the list has every facility once, by name', () => {
  assert.deepEqual(
    everything.rows.map(({ id }) => id).toSorted(),
    site.assets.map(({ id }) => id).toSorted(),
  );
  const names = everything.rows.map(({ name }) => name);
  assert.deepEqual(
    names,
    names.toSorted((a, b) => a.localeCompare(b, 'en')),
  );
  assert.equal(everything.found, everything.total);
});

test('the counts of the legend add up to the list', () => {
  const sum = (numbers: readonly number[]) => numbers.reduce((total, number) => total + number, 0);
  for (const filter of [{}, { q: 'gas' }, { state: site.assets[0]?.states[0] }]) {
    const { found, layers, forms, statuses } = listRecords(records, filter);
    assert.equal(sum(Object.values(layers)), found);
    assert.equal(forms.running + forms.stopped + forms.unknown, found);
    assert.equal(sum(statuses.map(([, count]) => count)), found);
    assert.ok(statuses.every(([, count]) => count > 0));
  }
});

test('the counts by status stay while one of them is chosen', () => {
  for (const [status, count] of everything.statuses) {
    const listing = listRecords(records, { status });
    assert.equal(listing.found, count);
    assert.deepEqual(listing.statuses, everything.statuses);
  }
});

test('a layer that is not ticked keeps its count, so that the reader knows what is hidden', () => {
  const [first = '', ...others] = all;
  const listing = listRecords(records, { layers: others });
  assert.deepEqual(listing.layers, everything.layers);
  assert.equal(listing.found, everything.found - (everything.layers[first] ?? 0));
  assert.ok(listing.rows.every(({ layer }) => layer !== first));
});

test('the address names the layers that are ticked, unless it is all of them', () => {
  const [first = '', second = ''] = all;
  assert.deepEqual(tickedLayers([], all), all);
  assert.deepEqual(writeLayers(all, all), []);
  // In the order of the legend, whatever was pressed first.
  assert.deepEqual(writeLayers([second, first], all), [first, second]);
  assert.deepEqual(tickedLayers([second, first], all), [first, second]);
  // None at all needs a word of its own, which no layer has.
  assert.deepEqual(writeLayers([], all), [noLayer]);
  assert.deepEqual(tickedLayers([noLayer], all), []);
  assert.ok(!all.includes(noLayer));
  assert.equal(listRecords(records, { layers: [noLayer] }).found, 0);
});

test('facilities on the very same point name each other', () => {
  const pointOf = (id: string) => String(site.assets.find((asset) => asset.id === id)?.point);
  for (const { id } of site.assets) {
    const { record, together } = findChosen(records.records, id) ?? {};
    assert.equal(record?.id, id);
    assert.deepEqual(
      together?.map((other) => other.id).toSorted(),
      site.assets
        .filter((other) => other.id !== id && String(other.point) === pointOf(id))
        .map((other) => other.id)
        .toSorted(),
    );
  }
  assert.equal(findChosen(records.records, 'atlantis'), undefined);
});

test('the filters are said in words, in the count and in the title', () => {
  assert.equal(countWords(1), '1 facility');
  assert.equal(countWords(0, 5), '0 of 5 facilities');
  assert.equal(countWords(5, 5), '5 facilities');
  const none = { layers: [], q: '' };
  assert.equal(describeSubject(none), 'Facilities');
  assert.equal(
    describeSubject({ layers: ['LNG plants'], state: 'Rivers', q: '' }),
    'LNG plants in Rivers',
  );
  assert.equal(
    describeSubject({ layers: ['Refineries', 'Pipelines'], state: 'Delta', q: 'gas' }),
    'Refineries and pipelines with “gas” in Delta',
  );
  assert.equal(
    describeSubject({ layers: ['Refineries', 'Fuel and LPG depots'], q: '' }),
    'Refineries, and fuel and LPG depots',
  );
  // More than two would not fit into a title.
  assert.equal(describeSubject({ layers: ['A', 'B', 'C'], q: '' }), 'Facilities');
  assert.notEqual(titleOf({ layers: ['A', 'B', 'C'], q: '' }), titleOf(none));
  assert.match(titleOf(none, 'Plant X'), /^Plant X on the map/);
});
