// map/ground.json: the land, the sea and the states under the marks of the map.
// map/records.json: every facility with its place, its kind and its status.
import { mapFiles, toMapGround, toMapRecords } from '../../../shared/map-records.ts';
import type { Entity, SiteData } from '../../../shared/types.ts';
import { creditFor, publishedAt, type JsonFile, type Publication } from '../publication.ts';

const pathOf = (file: string) => file.slice(publishedAt.length);

export default ((data) => ({
  [pathOf(mapFiles.ground)]: {
    ...creditFor(
      data,
      data.ground.madeFrom.map(({ source }) => source),
      'rows',
    ),
    ...toMapGround(data.ground, data.states),
  } satisfies JsonFile,
  [pathOf(mapFiles.records)]: {
    ...creditOfPlaces(data),
    checkedOn: data.site.checkedOn,
    ...toMapRecords(data),
  } satisfies JsonFile,
})) satisfies Publication;

/** For these the point of the source itself was taken. The others were set by hand. */
const taken: readonly Entity.Asset['location']['method'][] = [
  'stated',
  'open-data-point',
  'nearest-town',
  'lga-centre',
];

/**
 * The credit is for the places, which come from open geodata. Names, kinds and status are what this
 * site says about a facility, and the page of each one names its sources.
 */
function creditOfPlaces(data: SiteData) {
  const sources = data.assets.flatMap(({ location: { source, method } }) =>
    source && taken.includes(method) ? [source] : [],
  );
  return sources.length ? creditFor(data, sources, 'rows') : { credit: null };
}
