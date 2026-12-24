// Towns that the records speak of: the capitals of the states and the places in the location of a
// map record. A question about "a refinery in Eleme" is about those, although no record is a town.
import { oncePer } from '../../shared/once.ts';
import type { SiteData } from '../../shared/types.ts';
import { splitName } from './names.ts';
import { otherCountries } from './places.ts';

export interface Town {
  id: string;
  /** Each name as words to compare with, the usual one first. */
  names: readonly (readonly string[])[];
  states: readonly string[];
}

/** Short names, by the id of the town. "Benin" can be the country too, see taggers/places. */
const shortNames: Readonly<Record<string, readonly string[]>> = {
  'benin-city': ['benin'],
  'port-harcourt': ['ph', 'phc'],
};

/** What stands around the name of a town in a location: "near Kwale", "Umutu area". */
const leading = /^(near|to the) /;
const trailing = / (area|community|Island|State|Free Zone|Free Trade Zone)$/;

export const townsOf = oncePer((data: SiteData): ReadonlyMap<string, Town> => {
  const towns = new Map<string, { id: string; names: string[][]; states: Set<string> }>();
  const taken = new Set(
    [
      ...data.states.flatMap(({ name, boundaryName, aliases }) => [name, boundaryName, ...aliases]),
      ...Object.keys(otherCountries),
    ].map((name) => splitName(name).join('-')),
  );
  const add = (name: string, states: readonly string[], place = name) => {
    const id = splitName(name).join('-');
    if (taken.has(id)) return;
    const town = towns.get(id) ?? { id, names: [], states: new Set() };
    towns.set(id, town);
    for (const form of new Set([name, place, ...(shortNames[id] ?? [])])) {
      const words = splitName(form);
      if (!town.names.some((known) => known.join() === words.join())) town.names.push(words);
    }
    for (const state of states) town.states.add(state);
  };
  for (const { id, capital } of data.states) add(capital, [id]);
  const stateNames = new Map(data.states.map(({ id, name }) => [name, id]));
  for (const { geography, states } of data.assets) {
    const parts = geography.split(/,|\/| and /).map((part) => part.trim().replace(leading, ''));
    parts.forEach((place, index) => {
      const name = place.replace(trailing, '');
      // "Deep offshore Niger Delta" and "Coast of Akwa Ibom" are no towns, nor is a road.
      if (!/^\p{Lu}[\p{L}'-]*( \p{Lu}[\p{L}'-]*)*$/u.test(name) || notTown.test(name)) return;
      // A pipeline crosses several states. The one after the town is its own.
      const own = parts.slice(index + 1).map((part) => stateNames.get(part.replace(trailing, '')));
      const state = own.find((id) => id !== undefined);
      add(name, state ? [state] : states, place);
    });
  }
  return new Map([...towns].map(([id, town]) => [id, { ...town, states: [...town.states] }]));
});

const notTown = /^Offshore\b|\b(Road|Street|Beach|Delta)$/;
