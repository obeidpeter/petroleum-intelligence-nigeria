import type { Entity } from '../../../shared/types.ts';
import { oneOf, words } from '../../lib/query.ts';

type Zone = Entity.State['zone'];

/** The geopolitical zones, in the order of the list. */
export const zones: Readonly<Record<Zone, string>> = {
  'south-south': 'South-South',
  'south-west': 'South-West',
  'south-east': 'South-East',
  'north-central': 'North-Central',
  'north-west': 'North-West',
  'north-east': 'North-East',
};

export const zoneIds = Object.keys(zones) as readonly Zone[];

/** The filters of the list. */
export const filters = {
  q: words({ longest: 60 }),
  zone: oneOf<'' | Zone>({ what: 'zone', options: { '': 'All zones', ...zones }, usual: '' }),
};
