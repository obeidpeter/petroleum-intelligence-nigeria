// Makes the maps of a page from the records of the site. A page calls one of these in load() and
// gives the result to a component of map.tsx.
import { toMapGround, toMapRecords, type MapRecords } from '../../../shared/map-records.ts';
import { oncePer } from '../../../shared/once.ts';
import type { Site } from '../../lib/site.ts';
import { readGround } from './ground.ts';
import type { PlacedMapProps } from './live.island.tsx';
import { makeStill, type Still, type StillOptions } from './still.ts';
import { boxAround, boxOfState, viewBox, viewOfRecord, type Box, type ViewName } from './view.ts';

export type MapData = Pick<Site, 'ground' | 'states' | 'assets' | 'layers'>;

/**
 * So many pictures are kept. A page with filters in its address can ask for any number of them, and
 * the memory of the worker has an end.
 */
const most = 100;

/** The same two files that the browser loads, and the pictures that were made from them last. */
const filesOf = oncePer((data: MapData) => ({
  ground: toMapGround(data.ground, data.states),
  records: toMapRecords(data),
  stills: new Map<string, Still>(),
}));

/** A picture of a part of the map with every facility in it. */
export function stillMap(site: MapData, options: StillOptions): Still {
  const { ground, records, stills } = filesOf(site);
  // The same picture is asked for with many requests.
  const key = JSON.stringify(options);
  const still = stills.get(key) ?? makeStill(ground, records, options);
  // The one that nobody has asked for the longest stands first, and goes first.
  stills.delete(key);
  stills.set(key, still);
  if (stills.size > most) stills.delete(stills.keys().next().value ?? '');
  return still;
}

/** The first drawing of a map that fills its place: a LiveMap in the island of a page. */
export const startMap = (
  site: MapData,
  options: Omit<StillOptions, 'show' | 'frame' | 'isStart'> & { show: ViewName | Box },
): Still => stillMap(site, { ...options, isStart: true });

/** The width of a picture in a place of this size, when it keeps its shape. */
const widthIn = ([left, top, right, bottom]: Box, width: number, height: number): number =>
  Math.round(Math.min(width, (height * (right - left)) / (bottom - top)));

const findState = (site: MapData, state: string) => {
  const shape = readGround(filesOf(site).ground).states.find(({ id }) => id === state);
  if (!shape) throw new RangeError(`There is no state "${state}" on the map`);
  return shape;
};

/** The part of the map that shows a state, for the `show` of a map that starts with it. */
export const stateBox = (site: MapData, state: string): Box => boxOfState(findState(site, state));

/** The records as the browser loads them, for a page that works something out from both. */
export const mapRecords = (site: MapData): MapRecords => filesOf(site).records;

/** The map of one state, with the facilities in it. */
export function stateMap(site: MapData, state: string): PlacedMapProps {
  const shape = findState(site, state);
  const home = boxOfState(shape);
  const own = site.assets.filter(({ states }) => states.includes(state));
  return {
    id: `map-${state}`,
    state,
    home,
    homeLabel: `Show all of ${shape.name}`,
    ...(own.length ? {} : { nothing: `No facility in ${shape.name} is on record.` }),
    still: startMap(site, {
      label: `Map of ${shape.name} with the facilities on record`,
      show: home,
      state,
      only: own.map(({ id }) => id),
      widths: { small: widthIn(home, 358, 350), wide: widthIn(home, 980, 480) },
    }),
  };
}

/** A small map of one record, for the margin of its page. */
export function recordMap(site: MapData, id: string): PlacedMapProps {
  const record = site.assets.find((asset) => asset.id === id);
  if (!record) throw new RangeError(`There is no record "${id}" on the map`);
  const { x, y, scale } = viewOfRecord(record, { width: 260, height: 208 });
  const whole = viewBox('nigeria');
  // Wide enough for the coast or a border to say where it is, also for the line of a pipeline.
  const wide = Math.max(2.4, record.precision === 'region' ? 3 : 0, record.route ? 260 / scale : 0);
  const home = boxAround([x, y], Math.min(wide, whole[2] - whole[0]));
  return {
    id: `map-${id}`,
    record: id,
    home,
    homeLabel: 'Show the first view again',
    still: startMap(site, {
      label: `Map with the place of ${record.name}`,
      show: home,
      chosen: id,
      only: [id],
      widths: { small: 260 },
    }),
  };
}
