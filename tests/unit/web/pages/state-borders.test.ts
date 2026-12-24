// Neighbours and coasts are worked out from the lines of the map. What a map of the country shows
// does not change with the records, so the names of states stand here.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasCoast, neighboursOf } from '../../../../src/web/pages/states/borders.ts';
import { openSite } from '../site.ts';

const { ground, states } = (await openSite()).data;
const neighbours = (id: string) => [...neighboursOf(ground, id)].sort();

test('a neighbour has the state as its own neighbour, and every state has one', () => {
  for (const { id } of states) {
    const found = neighbours(id);
    assert.ok(found.length, id);
    assert.ok(!found.includes(id), id);
    for (const other of found) assert.ok(neighbours(other).includes(id), `${other} and ${id}`);
  }
});

test('the neighbours are those of the map of Nigeria', () => {
  assert.deepEqual(neighbours('lagos'), ['ogun']);
  assert.deepEqual(neighbours('sokoto'), ['kebbi', 'zamfara']);
  assert.deepEqual(neighbours('fct'), ['kaduna', 'kogi', 'nasarawa', 'niger']);
});

test('the states on the sea have a coast, and a border with another country is none', () => {
  const found = states.filter(({ id }) => hasCoast(ground, id)).map(({ id }) => id);
  assert.deepEqual(found.sort(), [
    'akwa-ibom',
    'bayelsa',
    'cross-river',
    'delta',
    'lagos',
    'ogun',
    'ondo',
    'rivers',
  ]);
});
