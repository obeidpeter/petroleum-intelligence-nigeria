// How the records of the map write their names and their place. The page of a state finds what lies
// off its coast by the name of the state in that text.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { loadData } from '../../../src/data/load.ts';

const { assets, states } = await loadData(join(root, 'data'));
const titles = new Map(
  states.map(({ id, name }) => [id, id === 'fct' ? 'Federal Capital Territory' : `${name} State`]),
);

test('a place on land names each of its states, as a state', () => {
  for (const { id, offshore, geography, states: own } of assets) {
    if (offshore) continue;
    // A pipeline names the states that its sources name, and lists the others too.
    const named = own.filter((state) => geography.includes(titles.get(state) ?? state));
    assert.ok(named.length >= Math.min(own.length, 2), `${id}: ${geography}`);
  }
});

test('a place at sea says how deep the water is, if that is known, and off which coast', () => {
  for (const { id, offshore, geography } of assets)
    if (offshore)
      assert.match(geography, /^Offshore, (in (shallow|deep) water )?off (the|[A-Z])/, id);
});

// Niger is a country too, and Lagos and Kaduna are cities.
test('a place is in a state or off it, and never in a bare name', () => {
  for (const { id, geography } of assets)
    for (const { id: state, name } of states) {
      if (state === 'fct') continue;
      const bare = new RegExp(`\\b(off|and|through) ${name}(?! State)\\b|${name}$`);
      assert.doesNotMatch(geography.replace('Niger Delta', 'delta'), bare, `${id}: ${geography}`);
    }
});

test('no name of a facility stands twice with other signs or capitals', () => {
  for (const { id, name, aliases } of assets) {
    const plain = [name, ...aliases].map((text) =>
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim(),
    );
    assert.equal(new Set(plain).size, plain.length, `${id}: ${aliases.join(', ')}`);
  }
});
