import assert from 'node:assert/strict';
import test from 'node:test';
import { townsOf } from '../../../../src/assistant/lexicon/towns.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { largeData, realContext, tagged } from '../../../fixtures/assistant.ts';

const [asset] = largeData.assets as [Entity.Asset, ...Entity.Asset[]];
const townsIn = (geography: string, states: string[]) => {
  const capitals = new Set(townsOf({ ...largeData, assets: [] }).keys());
  return [...townsOf({ ...largeData, assets: [{ ...asset, geography, states }] }).values()]
    .filter(({ id }) => !capitals.has(id))
    .map((town) => `${town.id}: ${town.states.join(' ')}`);
};

test('the capital of every state is a place in it', () => {
  // As a town, or as the state when both have one name.
  for (const { id, capital } of realContext.data.states) {
    const [place] = tagged(`refineries in ${capital}`, 'place', realContext);
    assert.deepEqual(place?.value.states, [id], capital);
  }
});

test('towns are read from where the map records are', () => {
  assert.deepEqual(townsIn('near Abakatown, Delta', ['delta']), ['abakatown: delta']);
  assert.deepEqual(townsIn('Umuzuru area, Imo and Rivers', ['imo', 'rivers']), ['umuzuru: imo']);
  assert.deepEqual(townsIn('Obafield / Obatown, Rivers', ['rivers']), [
    'obafield: rivers',
    'obatown: rivers',
  ]);
});

test('the sea, roads and states are no towns', () => {
  for (const place of [
    'Deep offshore Niger Delta',
    'Offshore Akwa Ibom',
    'Coast of Akwa Ibom',
    'Old Refinery Road',
    'Rivers',
    '60 km off the coast',
  ])
    assert.deepEqual(townsIn(place, ['akwa-ibom']), [], place);
});
