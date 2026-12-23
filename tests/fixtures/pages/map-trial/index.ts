// A page that only test builds have: the map as the whole of a page, with everything in the
// address. The tests of the map use it, so that they do not depend on the page /map.
import { startMap } from '../../../../src/web/components/map/maps.ts';
import type { PageModule } from '../../../../src/web/lib/page.ts';
import { readQuery } from '../../../../src/web/lib/query.ts';
import { MapTrialPage, type MapTrialProps } from './map-trial.tsx';
import { parametersFor } from './parameters.ts';

export default {
  id: 'map-trial',
  paths: ['/map-trial'],
  load({ query, site }) {
    const lists = {
      layers: site.layers.map(({ id, label }) => ({ id, name: label })),
      states: site.states.map(({ id, name }) => ({ id, name })),
      records: site.assets.map(({ id, name }) => ({ id, name })),
    };
    const { values, notices } = readQuery(
      query,
      parametersFor(lists.layers, lists.states, lists.records),
    );
    return {
      ...lists,
      notices,
      start: values,
      still: startMap(site, {
        label: 'Map of the facilities on record',
        show: 'nigeria',
        onPhone: 'coast',
        widths: { small: 350, wide: 620 },
      }),
    };
  },
  head: () => ({
    title: 'Map for tests',
    description: 'A page that only test builds have, with the map in all of its width.',
  }),
  component: MapTrialPage,
  addresses: () => ['/map-trial'],
} satisfies PageModule<MapTrialProps>;
