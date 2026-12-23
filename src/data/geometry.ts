import type { Boundaries } from './schema.ts';

type Point = readonly [longitude: number, latitude: number];
type Geometry = Boundaries['features'][number]['geometry'];

/** A generous box around Nigeria and its waters. */
export const nigeria = { west: 2, east: 15, south: 2.5, north: 14.2 };

export const isInNigeriaBox = ([longitude, latitude]: Point): boolean =>
  longitude >= nigeria.west &&
  longitude <= nigeria.east &&
  latitude >= nigeria.south &&
  latitude <= nigeria.north;

/** Whether a point is in an area, and how far from its border it is, in degrees. */
export function locate(geometry: Geometry, [x, y]: Point): { inside: boolean; fromBorder: number } {
  const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
  let inside = false;
  let nearest = Infinity;
  for (const ring of rings)
    for (let index = 1; index < ring.length; index++) {
      const [ax, ay] = ring[index - 1] as Point;
      const [bx, by] = ring[index] as Point;
      // Crossing an odd number of edges to the right means the point is inside.
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
      const [dx, dy] = [bx - ax, by - ay];
      const length = dx * dx + dy * dy;
      const along = length ? ((x - ax) * dx + (y - ay) * dy) / length : 0;
      const t = Math.min(1, Math.max(0, along));
      nearest = Math.min(nearest, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
  return { inside, fromBorder: nearest };
}
