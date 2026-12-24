import type { Entity } from '../../../shared/types.ts';
import { zoneNames } from '../../../shared/zones.ts';
import { oneOf, words } from '../../lib/query.ts';

type Zone = Entity.State['zone'];

export const zones = zoneNames;

export const zoneIds = Object.keys(zones) as readonly Zone[];

/** The filters of the list. */
export const filters = {
  q: words({ longest: 60 }),
  zone: oneOf<'' | Zone>({ what: 'zone', options: { '': 'All zones', ...zones }, usual: '' }),
};
