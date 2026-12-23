// Places positions on the map. No page elements, so it can be tested by itself.
import type { Position } from '../../../shared/types.ts';

/** The size of the whole map, in the units of the SVG view box. */
export const mapSize = { width: 632, height: 507 };

/** Equal steps of longitude and latitude, which is close enough at the size of Nigeria. */
export const project = ([longitude, latitude]: Position): [x: number, y: number] => [
  (longitude - 2.48) * 48 + 17,
  (14.02 - latitude) * 48 + 9,
];

export const linePath = (positions: readonly Position[]): string =>
  positions
    .map((position, index) => {
      const [x, y] = project(position);
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

/** An area made of closed rings: its outline and any holes or islands. */
export const areaPath = (rings: readonly (readonly Position[])[]): string =>
  rings.map((ring) => linePath(ring) + 'Z').join(' ');

/** The part of the map to show, centred on a position where the edges allow it. */
export function viewBox(zoom: number, centre?: Position): string {
  const [x, y] = centre ? project(centre) : [mapSize.width / 2, mapSize.height / 2];
  const width = mapSize.width / zoom;
  const height = mapSize.height / zoom;
  const left = Math.min(mapSize.width - width, Math.max(0, x - width / 2));
  const top = Math.min(mapSize.height - height, Math.max(0, y - height / 2));
  return [left, top, width, height].join(' ');
}
