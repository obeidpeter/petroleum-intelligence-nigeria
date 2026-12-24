import { statusNames, type AssetStatus } from '../../components/layer-shape/shapes.ts';
import { mapPlace } from '../../components/map/place.ts';
import { manyOf, oneOf, words, type Values } from '../../lib/query.ts';

/** Stands for "no layer at all" in the address, because an empty list means every layer. */
export const noLayer = 'none';

/** What a facility can be reported as, for a field. */
export const statuses: Readonly<Record<AssetStatus | '', string>> = {
  '': 'Any status',
  ...statusNames,
};

type Names = Readonly<Record<string, string>>;

/** What can be chosen: the records of the site by their id, each with its name. */
export interface Choices {
  layers: Names;
  states: Names;
  facilities: Names;
}

/**
 * What the map keeps in the address. The island writes the same ones, and needs no names for that,
 * because only the worker reads the address and says what is wrong with it.
 */
export const mapParameters = ({ layers, states, facilities }: Choices) => {
  const withNone = (none: string, names: Names): Names => ({ '': none, ...names });
  const all: Names = { ...layers, [noLayer]: 'no layer' };
  return {
    layers: manyOf({ what: 'layer', options: all, usual: [] }),
    state: oneOf({ what: 'state', options: withNone('All states', states), usual: '' }),
    status: oneOf({ what: 'status', options: statuses, usual: '' }),
    q: words(),
    asset: oneOf({ what: 'facility', options: withNone('no facility', facilities), usual: '' }),
    at: mapPlace,
  };
};

export type MapValues = Values<ReturnType<typeof mapParameters>>;

/** For the page itself: beside the map there is the same as a table. */
export const viewParameter = oneOf({
  what: 'view',
  options: { map: 'Map', list: 'List' },
  usual: 'map',
});
