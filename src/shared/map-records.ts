// What the map in the browser loads: two files that src/data/publish/map/ writes. Every map of the
// site shares them.
import type { Entity } from './types.ts';

export const mapFiles = {
  ground: '/data/v1/map/ground.json',
  records: '/data/v1/map/records.json',
} as const;

/** A facility as the map and the list beside it show it. */
export type MapRecord = Pick<
  Entity.Asset,
  | 'id'
  | 'name'
  | 'aliases'
  | 'layer'
  | 'geography'
  | 'states'
  | 'offshore'
  | 'precision'
  | 'point'
  | 'route'
  | 'operator'
  | 'status'
>;

export type MapLayer = Pick<Entity.Layer, 'id' | 'label' | 'singular' | 'group' | 'shape'>;

export interface MapRecords {
  layers: MapLayer[];
  records: MapRecord[];
}

/** A state has its name here, so that the ground alone can be labelled. */
export interface MapGround extends Omit<Entity.Ground, 'madeFrom' | 'states'> {
  states: (Entity.Ground['states'][number] & { name: string })[];
}

export const toMapRecords = ({
  assets,
  layers,
}: {
  assets: readonly Entity.Asset[];
  layers: readonly Entity.Layer[];
}): MapRecords => ({
  layers: [...layers]
    .sort((a, b) => a.order - b.order)
    .map(({ id, label, singular, group, shape }) => ({ id, label, singular, group, shape })),
  records: assets.map(
    ({ id, name, aliases, layer, geography, states, offshore, precision, point, ...rest }) => ({
      id,
      name,
      aliases,
      layer,
      geography,
      states,
      offshore,
      precision,
      point,
      ...(rest.route ? { route: rest.route } : {}),
      ...(rest.operator ? { operator: rest.operator } : {}),
      status: rest.status,
    }),
  ),
});

export function toMapGround(
  { credit, parallel, unitsPerDegree, states, arcs, beyond, borders, sea, names }: Entity.Ground,
  all: readonly Entity.State[],
): MapGround {
  const nameOf = new Map(all.map(({ id, name }) => [id, name]));
  return {
    credit,
    parallel,
    unitsPerDegree,
    states: states.map((state) => ({ ...state, name: nameOf.get(state.id) ?? state.id })),
    arcs,
    beyond,
    borders,
    sea,
    names,
  };
}
