import type { ComponentChildren } from 'preact';
import { toMapRecords } from '../../../shared/map-records.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { shareOnePoint, type Placed } from './cluster.ts';
import { placeRecords } from './files.ts';
import { MapPair, MapStill, PlacedMap } from './map.tsx';
import { recordMap, startMap, stateMap, stateOutline, stillMap } from './maps.ts';
import { HiddenChoice, MapMessage, MapStack, NothingShown } from './messages.tsx';
import { Picture } from './picture.tsx';

const nothing = () => undefined;

/** A map in its first drawing, with something over it. */
const Over = ({ id, site, children }: { id: string; site: Site; children: ComponentChildren }) => (
  <div class="map-view-of-state">
    <div class="map-view">
      <div class="map-view-area">
        <Picture
          id={id}
          still={startMap(site, {
            label: 'Map of the Niger Delta',
            show: 'delta',
            widths: { small: 350, wide: 640 },
          })}
        />
        <div class="map-view-rim" />
        {children}
      </div>
    </div>
  </div>
);

/** The first facilities that have one point on record. */
function findTogether(places: readonly Placed[]): Placed[] {
  for (const place of places) {
    const members = places.filter((other) => shareOnePoint([place, other]));
    if (members.length > 1) return members;
  }
  return places.slice(0, 2);
}

export default {
  title: 'Map',
  about:
    'One map for the page of the map, for a state and for a record. MapStill is a picture that the worker writes, for the start page and for one record. PlacedMap can be moved, for a state, and is a picture until it starts. LiveMap is the same for an island that has filters and a list of its own. Every mark and every ring says in words what it stands for.',
  examples: [
    {
      name: 'Two pictures, the second one framed on the first',
      content: (site) => (
        <MapPair>
          <MapStill
            id="gallery-country"
            still={stillMap(site, { label: 'Map of Nigeria', show: 'nigeria', frame: 'delta' })}
          />
          <MapStill
            id="gallery-delta"
            still={stillMap(site, { label: 'Map of the Niger Delta', show: 'delta' })}
          />
        </MapPair>
      ),
    },
    { name: 'One state', content: (site) => <PlacedMap {...stateMap(site, 'rivers')} /> },
    {
      name: 'A state without a facility',
      content: (site) => (
        <MapStill
          id="gallery-outline"
          still={stateOutline(
            site,
            site.states.find(({ id }) => !site.assets.some(({ states }) => states.includes(id)))
              ?.id ?? 'yobe',
          )}
        />
      ),
    },
    {
      name: 'One record: a town, an area and a pipeline',
      content: (site) => {
        const ids = (['locality', 'region', 'corridor'] as const).flatMap(
          (precision) => site.assets.find((asset) => asset.precision === precision)?.id ?? [],
        );
        return (
          <MapPair>
            {ids.map((id) => (
              <MapStill id={`gallery-${id}`} still={recordMap(site, id)} key={id} />
            ))}
          </MapPair>
        );
      },
    },
    {
      name: 'The filters hide the chosen record',
      content: (site) => (
        <Over id="gallery-hidden" site={site}>
          <HiddenChoice name={site.assets[0]?.name ?? ''} onClear={nothing} />
        </Over>
      ),
    },
    {
      name: 'Nothing fits the filters',
      content: (site) => (
        <Over id="gallery-nothing" site={site}>
          <NothingShown onClear={nothing} />
        </Over>
      ),
    },
    {
      name: 'Several facilities at one point',
      content: (site) => {
        const { layers, records } = toMapRecords(site);
        return (
          <Over id="gallery-stack" site={site}>
            <MapStack
              members={findTogether(placeRecords(records))}
              layers={layers}
              onChoose={nothing}
              onClose={nothing}
            />
          </Over>
        );
      },
    },
    {
      name: 'Still loading, and not loaded',
      content: (site) => (
        <MapPair>
          <Over id="gallery-waiting" site={site}>
            <MapMessage>Loading the map</MapMessage>
          </Over>
          <Over id="gallery-failed" site={site}>
            <MapMessage action="Try again" onAction={nothing} isProblem>
              The map did not load. This picture shows the same facilities.
            </MapMessage>
          </Over>
        </MapPair>
      ),
    },
  ],
} satisfies GalleryEntry;
