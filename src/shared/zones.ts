import type { Entity } from './types.ts';

/** The geopolitical zones, in the order of the list of states. */
export const zoneNames: Readonly<Record<Entity.State['zone'], string>> = {
  'south-south': 'South-South',
  'south-west': 'South-West',
  'south-east': 'South-East',
  'north-central': 'North-Central',
  'north-west': 'North-West',
  'north-east': 'North-East',
};
