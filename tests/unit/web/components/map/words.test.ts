import assert from 'node:assert/strict';
import test from 'node:test';
import type { MapRecord } from '../../../../../src/shared/map-records.ts';
import { gather, type Placed } from '../../../../../src/web/components/map/cluster.ts';
import {
  countWhere,
  groupLabel,
  markLabel,
  missingNames,
  precisionNote,
  stackTitle,
  type Names,
} from '../../../../../src/web/components/map/words.ts';

const names: Names = {
  layers: [
    {
      id: 'field',
      label: 'Oil and gas fields',
      singular: 'Oil and gas field',
      group: 'production',
      shape: 'circle',
    },
    { id: 'lng', label: 'LNG plants', singular: 'LNG plant', group: 'gas', shape: 'pentagon' },
  ],
  states: new Map([
    ['rivers', 'Rivers'],
    ['delta', 'Delta'],
    ['edo', 'Edo'],
  ]),
};
const place = (part: Partial<MapRecord>, x = 0): Placed => ({
  x,
  y: 0,
  record: {
    id: part.name ?? 'a',
    name: 'Alpha',
    aliases: [],
    layer: 'field',
    geography: 'Near Bonny',
    states: ['rivers'],
    offshore: false,
    precision: 'locality',
    point: [7, 4],
    status: 'operating',
    ...part,
  },
});

test('a mark says its name, its kind, its status and how exact its place is', () => {
  assert.equal(
    markLabel(place({ layer: 'lng', status: 'not-stated', precision: 'region' }), names, true),
    'Alpha, chosen, LNG plant. Status not stated. Position: approximate, an area only',
  );
});

test('a ring says how many it stands for, where they are and what Enter does', () => {
  const members = [
    place({ name: 'a' }),
    place({ name: 'b', layer: 'lng', states: ['delta'], status: 'idle' }),
    place({ name: 'c', states: ['rivers', 'edo'], status: 'planned' }),
  ];
  const [group] = gather(members, 100, { gap: 27, text: 1 });
  assert.ok(group);
  assert.equal(
    groupLabel(group, names, false),
    '3 facilities in Rivers, Delta and 1 more state: 2 oil and gas fields and 1 LNG plant. 1 reported as operating. Enter zooms in',
  );
  assert.match(groupLabel(group, names, true), /Enter lists them$/);
  assert.equal(countWhere([place({ states: [], offshore: true })], names), '1 facility offshore');
});

test('the note under a map follows from what the map shows', () => {
  const of = (...precisions: MapRecord['precision'][]) =>
    precisionNote(precisions.map((precision) => ({ precision })));
  assert.equal(of(), '');
  assert.equal(of('site', 'site'), '');
  assert.equal(of('locality'), 'The mark shows a town or an area, not a site.');
  assert.equal(of('region', 'locality'), 'The marks show a town or an area, not a site.');
  assert.equal(of('region', 'locality', 'site'), 'Most marks show a town or an area, not a site.');
  assert.equal(of('region', 'site', 'site'), 'Some marks show a town or an area, not a site.');
  assert.match(of('corridor'), /^The line is drawn through named places\./);
});

test('a list says whether the facilities share a point or stand close to each other', () => {
  assert.equal(stackTitle([place({}), place({})]), '2 facilities share this point');
  assert.equal(stackTitle([place({}), place({}, 0.001)]), '2 facilities stand close together here');
});

test('states without a name are listed in order', () => {
  assert.equal(missingNames(['Ondo', 'Edo']), 'States without a name at this scale: Edo, Ondo.');
  assert.equal(missingNames(['Edo']), 'State without a name at this scale: Edo.');
});
