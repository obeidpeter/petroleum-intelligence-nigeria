import { mapPlace } from '../../../../src/web/components/map/place.ts';
import { manyOf, oneOf, words } from '../../../../src/web/lib/query.ts';

interface Named {
  id: string;
  name: string;
}

/** The parameters of the address, for the worker and for the island. */
export const parametersFor = (layers: Named[], states: Named[], records: Named[]) => {
  const options = (all: Named[], none = ''): Record<string, string> =>
    Object.fromEntries([{ id: '', name: none }, ...all].map(({ id, name }) => [id, name]));
  return {
    layer: manyOf({ what: 'layer', options: options(layers), usual: [] }),
    state: oneOf({ what: 'state', options: options(states, 'All states'), usual: '' }),
    q: words(),
    record: oneOf({ what: 'facility', options: options(records, 'none'), usual: '' }),
    at: mapPlace,
  };
};
