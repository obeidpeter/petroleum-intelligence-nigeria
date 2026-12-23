// Makes data/geo/ground.json: what lies under the marks of the map. The states come from the
// publisher's file, and the neighbours and the other coasts from Natural Earth. Borders that two
// states share are simplified once, so that no gap opens between them. A point is a longitude and a
// latitude until it is written.
import type { Ground } from '../../src/data/schema.ts';
import {
  areaOf,
  boxOf,
  cutRing,
  distanceTo,
  isIn,
  isInside,
  simplify,
  writeLine,
  type Box,
  type Line,
  type Point,
} from '../../src/shared/geometry.ts';

export interface StateShapes {
  features: readonly {
    properties: { shapeISO: string };
    geometry:
      | { type: 'Polygon'; coordinates: readonly Line[] }
      | { type: 'MultiPolygon'; coordinates: readonly (readonly Line[])[] };
  }[];
}

/** The parts of a TopoJSON file that are read here: the package world-atlas has countries in it. */
export interface WorldAtlas {
  transform: { scale: Point; translate: Point };
  arcs: readonly (readonly Point[])[];
  objects: {
    countries: {
      geometries: readonly { type: string; properties: { name: string }; arcs?: unknown }[];
    };
  };
}

/** True scale lies here, in the middle of the country. The map is about 1.5% off at its edges. */
const parallel = 9.1;
const unitsPerDegree = 1000;
/** Kilometres in a degree of latitude. */
const kilometres = 111.2;

/** What a reader can see at most, zoomed out as far as it goes. The shapes end there. */
const extent: Box = [-14, -9, 31, 25];
/** Around the country the coasts have more detail than further away. */
const near: Box = [0.5, 1.5, 16, 15];
/** The largest deviation of a line, in degrees. */
const tolerance = { states: 0.0025, near: 0.005, far: 0.05, water: 0.004 };
/** Islands smaller than this are left out, in square degrees. */
const smallestIsland = 0.01;
/** Points inside the states near the coast. */
const underTheStates: Line = [
  [3.6, 7],
  [8, 5.9],
];
/** Distances are from the mainland and from Bioko, not from the small islands south of this. */
const farthestIsland = 2.5;
/** The distances from the coast that the map shows, in kilometres. */
const distances = [50, 100, 200];

/** Where a name may stand. The first place with room is taken. */
const names: Ground['names'] = [
  { name: 'Benin', kind: 'country', at: [place(2.25, 10.3), place(2.45, 7.2), place(2.3, 8.7)] },
  { name: 'Niger', kind: 'country', at: [place(8.4, 14.6), place(5.5, 14.3), place(11, 14)] },
  { name: 'Chad', kind: 'country', at: [place(15.4, 11.6), place(14.9, 12.6), place(18, 13)] },
  {
    name: 'Cameroon',
    kind: 'country',
    at: [place(12.6, 5.6), place(10.3, 5.1), place(13.5, 7.6), place(9.3, 4.75)],
  },
  { name: 'Equatorial Guinea', kind: 'country', at: [place(10.4, 1.6)] },
  { name: 'Bioko', kind: 'country', at: [place(8.7, 3.5)] },
  { name: 'Gabon', kind: 'country', at: [place(11.8, -0.7)] },
  { name: 'Togo', kind: 'country', at: [place(1.05, 8.4)] },
  { name: 'Ghana', kind: 'country', at: [place(-1.2, 7.8)] },
  { name: 'Burkina Faso', kind: 'country', at: [place(-1.7, 12.4)] },
  {
    name: 'Gulf of Guinea',
    kind: 'water',
    at: [
      place(4, 4.55),
      place(3.6, 4.9),
      place(4.6, 3.6),
      place(6.4, 3.5),
      place(3.9, 3.7),
      place(3.2, 5.6),
      place(4, 1.8),
    ],
  },
];

function place(longitude: number, latitude: number): [number, number] {
  return toUnits([longitude, latitude]);
}

/** Map units: x to the right and y down, as in a drawing. */
function toUnits([longitude, latitude]: Point): [number, number] {
  const x = longitude * Math.cos((parallel * Math.PI) / 180);
  return [Math.round(x * unitsPerDegree), Math.round(-latitude * unitsPerDegree)];
}
const write = (line: Line): string => writeLine(line.map(toUnits));

export interface GroundInput {
  shapes: StateShapes;
  world: WorldAtlas;
  /** The id of the state with an ISO code. */
  idOf: (code: string) => string;
}

export function makeGround({
  shapes,
  world,
  idOf,
}: GroundInput): Omit<Ground, 'credit' | 'madeFrom'> {
  const { arcs, borders } = shareBorders(
    shapes.features.map(({ properties, geometry }) => ({
      id: idOf(properties.shapeISO),
      rings:
        geometry.type === 'Polygon'
          ? geometry.coordinates.slice(0, 1)
          : geometry.coordinates.flatMap((polygon) => polygon.slice(0, 1)),
    })),
  );
  const simple = arcs.map((arc) => simplify(arc, tolerance.states));
  const outline = joinArcs(outerArcs(borders), simple);

  const { mainland, west, east, islands, borders: lines } = readWorld(world, outline);
  const coast = [
    ...segmentsOf(mainland.slice(0, west + 1)),
    ...segmentsOf(mainland.slice(east)),
    ...islands.filter((island) => island.some(([, y]) => y > farthestIsland)).flatMap(segmentsOf),
    ...segmentsOf(seaSide(outline, mainland[west] as Point, mainland[east] as Point)),
  ];
  const land = [mainland, outline, ...islands];

  return {
    parallel,
    unitsPerDegree,
    states: [...borders]
      .map(([id, parts]) => {
        const rings = parts.map((part) => joinArcs([part], simple));
        const largest = rings.reduce((a, b) => (areaOf(b) > areaOf(a) ? b : a));
        return {
          id,
          area: Math.round(
            rings.reduce((sum, ring) => sum + areaOf(ring), 0) * unitsPerDegree ** 2,
          ),
          at: toUnits(middleOf(largest)),
          border: parts,
        };
      })
      .sort((a, b) => (a.id < b.id ? -1 : 1)),
    arcs: simple.map(write),
    beyond: [mainland, ...islands].map((ring) => write(cutRing(ring, extent))),
    borders: lines.map(write),
    sea: distances.map((km) => ({
      km,
      outline: write(within(km, coast, land)),
    })),
    names,
  };
}

// ---------- The states ----------

const keyOf = ([x, y]: Point) => `${x},${y}`;

/**
 * Splits the outlines where more than two borders meet. A border that two states share becomes one
 * arc, which each of them names: 3 for arc 3, and -4 for the same one from its end to its start.
 */
export function shareBorders(states: readonly { id: string; rings: readonly Line[] }[]): {
  arcs: Line[];
  borders: Map<string, number[][]>;
} {
  const rings = states.flatMap(({ id, rings: own }) =>
    own.map((ring) => ({ id, ring: open(ring) })),
  );
  const beside = new Map<string, Set<string>>();
  for (const { ring } of rings)
    ring.forEach((point, index) => {
      const others = beside.get(keyOf(point)) ?? new Set();
      beside.set(keyOf(point), others);
      others.add(keyOf(ring.at(index - 1) as Point));
      others.add(keyOf(ring[(index + 1) % ring.length] as Point));
    });
  const isCorner = (point: Point) => beside.get(keyOf(point))?.size !== 2;

  const arcs: Line[] = [];
  const known = new Map<string, number>();
  const borders = new Map<string, number[][]>();
  for (const { id, ring } of rings) {
    // A ring without a corner touches no other one. It gets two, so that it can be simplified.
    const own = ring.some(isCorner)
      ? ring.flatMap((point, index) => (isCorner(point) ? [index] : []))
      : [0, ring.length >> 1];
    const parts = own.map((start, index) => {
      const end = own[index + 1] ?? (own[0] as number) + ring.length;
      const arc = Array.from(
        { length: end - start + 1 },
        (_, step) => ring[(start + step) % ring.length] as Point,
      );
      const text = arc.map(keyOf).join(' ');
      const backwards = known.get(arc.map(keyOf).reverse().join(' '));
      if (backwards !== undefined) return ~backwards;
      const same = known.get(text) ?? arcs.push(arc) - 1;
      known.set(text, same);
      return same;
    });
    borders.set(id, [...(borders.get(id) ?? []), parts]);
  }
  return { arcs, borders };
}

/** Without the last point, which repeats the first one, and without points given twice. */
const open = (ring: Line): Line =>
  ring.filter((point, index) => {
    const next = ring[(index + 1) % ring.length] as Point;
    return point[0] !== next[0] || point[1] !== next[1];
  });

/** The arcs that only one state has. Together they are the outline of the country. */
export function outerArcs(borders: ReadonlyMap<string, number[][]>): number[] {
  const all = [...borders.values()].flat(2);
  return all.filter((arc) => !all.includes(~arc));
}

/** Joins arcs into one closed line, in the order in which they follow each other. */
export function joinArcs(parts: readonly (number | number[])[], arcs: readonly Line[]): Line {
  const left = parts
    .flat()
    .map((part) => (part < 0 ? [...(arcs[~part] as Line)].reverse() : (arcs[part] as Line)));
  const ring: Point[] = [...(left.shift() ?? [])];
  while (left.length) {
    const end = keyOf(ring.at(-1) as Point);
    const next = left.findIndex((line) => keyOf(line[0] as Point) === end);
    if (next < 0) throw new Error(`The outline of the country is open at ${end}`);
    ring.push(...(left.splice(next, 1)[0] as Line).slice(1));
  }
  return ring;
}

// ---------- The neighbours ----------

const country = 'Nigeria';
const indexOf = (arc: number) => (arc < 0 ? ~arc : arc);

function readWorld({ arcs, transform, objects }: WorldAtlas, outline: Line) {
  const { scale, translate } = transform;
  const lines = arcs.map((arc) => {
    let [x, y] = [0, 0];
    return arc.map(([dx, dy]): Point => {
      [x, y] = [x + dx, y + dy];
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
  const lineOf = (arc: number): Line =>
    arc < 0 ? [...(lines[~arc] as Line)].reverse() : (lines[arc] as Line);

  // The countries on the two sides of each arc. A coast has one, and a border has two.
  const all = objects.countries.geometries.flatMap(({ properties, arcs: own }) =>
    listNumbers(own).map((arc) => ({ arc, name: properties.name })),
  );
  const sides = new Map<number, string[]>();
  for (const { arc, name } of all)
    sides.set(indexOf(arc), [...(sides.get(indexOf(arc)) ?? []), name]);
  const isOurs = (arc: number) => sides.get(indexOf(arc))?.includes(country) ?? false;

  const pieces = chain(
    all.flatMap(({ arc }) => (sides.get(indexOf(arc))?.length === 1 ? [arc] : [])),
    lineOf,
  );
  const continent = pieces
    .filter((piece) => piece.some(isOurs))
    .reduce((a, b) => (b.length > a.length ? b : a));

  const borders = [...sides]
    .filter(([, names]) => names.length === 2 && !names.includes(country))
    .map(([arc]) => lineOf(arc))
    .filter((line) => line.some((point) => isIn(near, point)));
  const atCountry = new Set(
    [...sides.keys()].filter(isOurs).flatMap((arc) => {
      const line = lineOf(arc);
      return [line[0] as Point, line.at(-1) as Point].map(keyOf);
    }),
  );
  // A border that ends at the country is led on to its outline, which is from the other source.
  const lead = (point: Point) => (atCountry.has(keyOf(point)) ? [nearestTo(point, outline)] : []);

  return {
    ...closeMainland(simplifyByPlace(coastWithout(continent, isOurs, lineOf)), outline),
    islands: pieces
      .filter((piece) => !piece.some(isOurs))
      .map((piece) => joinOpen(piece.map(lineOf)))
      .filter((ring) => isIn(extent, ring[0] as Point) && areaOf(ring) >= smallestIsland)
      .map(simplifyByPlace),
    borders: borders.map((line) => [
      ...lead(line[0] as Point),
      ...simplifyByPlace(line),
      ...lead(line.at(-1) as Point),
    ]),
  };
}

/** The numbers in lists inside lists, in any depth. */
const listNumbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.flatMap(listNumbers) : typeof value === 'number' ? [value] : [];

/** Joins arcs into rings: each starts where the one before it ends. */
function chain(arcs: readonly number[], lineOf: (arc: number) => Line): number[][] {
  const from = new Map(arcs.map((arc) => [keyOf(lineOf(arc)[0] as Point), arc]));
  const rings: number[][] = [];
  for (const [start, first] of from) {
    const ring: number[] = [];
    let [key, arc]: [string, number | undefined] = [start, first];
    while (arc !== undefined) {
      ring.push(arc);
      from.delete(key);
      key = keyOf(lineOf(arc).at(-1) as Point);
      arc = from.get(key);
    }
    rings.push(ring);
  }
  return rings;
}

/** The coast of the continent from the eastern end of the country's own coast round to the western. */
function coastWithout(
  ring: readonly number[],
  isOurs: (arc: number) => boolean,
  lineOf: (arc: number) => Line,
): Line {
  const start = ring.findIndex(
    (arc, index) => !isOurs(arc) && isOurs(ring.at(index - 1) as number),
  );
  const others = [...ring.slice(start), ...ring.slice(0, start)].filter((arc) => !isOurs(arc));
  const line = joinOpen(others.map(lineOf));
  const [first, last] = [line[0] as Point, line.at(-1) as Point];
  return first[0] > last[0] ? line : [...line].reverse();
}

/**
 * The continent as one shape. Its line runs under the country, where the states cover it, so that
 * no gap opens between two sources. `west` and `east` are where it comes back to the sea.
 */
function closeMainland(coast: Line, outline: Line) {
  const [east, west] = [coast[0] as Point, coast.at(-1) as Point];
  const ring: Line = [
    ...coast,
    nearestTo(west, outline),
    ...underTheStates,
    nearestTo(east, outline),
  ];
  // It starts at its easternmost point, far from the sea, and runs west first.
  const start = ring.reduce(
    (best, point, index) => (point[0] > (ring[best] as Point)[0] ? index : best),
    0,
  );
  const mainland = [...ring.slice(start), ...ring.slice(0, start)].reverse();
  return { mainland, west: mainland.indexOf(west), east: mainland.indexOf(east) };
}

const joinOpen = (lines: readonly Line[]): Line =>
  lines.flatMap((line, index) => (index ? line.slice(1) : line));

const nearestTo = ([x, y]: Point, line: Line): Point =>
  line.reduce((best, point) =>
    Math.hypot(point[0] - x, point[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? point : best,
  );

/** The part of the outline between two points that runs along the sea. */
function seaSide(outline: Line, west: Point, east: Point): Line {
  const ring = outline.slice(0, -1);
  const [from, to] = [ring.indexOf(nearestTo(west, ring)), ring.indexOf(nearestTo(east, ring))];
  const walk = (start: number, end: number) =>
    Array.from(
      { length: ((end - start + ring.length) % ring.length) + 1 },
      (_, step) => ring[(start + step) % ring.length] as Point,
    );
  const lowest = (line: Line) => Math.min(...line.map(([, y]) => y));
  const highest = (line: Line) => Math.max(...line.map(([, y]) => y));
  const [one, other] = [walk(from, to), walk(to, from)];
  const sea = highest(one) < highest(other) ? one : other;
  if (lowest(sea) > 4.5) throw new Error('The coast was not found');
  return sea;
}

// ---------- Lines ----------

/** Coarser far from the country. */
function simplifyByPlace(line: Line): Line {
  const parts: Point[][] = [];
  let before: boolean | undefined;
  for (const point of line) {
    const now = isIn(near, point);
    const part = parts.at(-1);
    if (part) part.push(point);
    if (now !== before) parts.push([point]);
    before = now;
  }
  return joinOpen(
    parts
      .filter((part) => part.length > 1)
      .map((part) =>
        simplify(
          part,
          isIn(near, part[part.length >> 1] as Point) ? tolerance.near : tolerance.far,
        ),
      ),
  );
}

/** The point with the most room round it, which is where a name fits best. */
export function middleOf(ring: Line): Point {
  const [west, south, east, north] = boxOf(ring);
  // A name is wider than high, so room above and below counts for more.
  const squeeze = 0.62;
  const flat = ring.map(([x, y]): Point => [x * squeeze, y]);
  const edges = segmentsOf([...flat, flat[0] as Point]);
  let [best, room]: [Point, number] = [[(west + east) / 2, (south + north) / 2], -1];
  let [stepX, stepY] = [(east - west) / 24, (north - south) / 24];
  let around: Point = best;
  for (let turn = 0; turn < 3; turn++) {
    for (let i = -12; i <= 12; i++)
      for (let j = -12; j <= 12; j++) {
        const point: Point = [around[0] + i * stepX, around[1] + j * stepY];
        if (!isInside(point, ring)) continue;
        const flatPoint: Point = [point[0] * squeeze, point[1]];
        const free = Math.min(...edges.map(([a, b]) => distanceTo(flatPoint, a, b)));
        if (free > room) [best, room] = [point, free];
      }
    around = best;
    [stepX, stepY] = [stepX / 8, stepY / 8];
  }
  return best;
}

type Segment = readonly [Point, Point];
const segmentsOf = (line: Line): Segment[] =>
  line.slice(1).map((point, index) => [line[index] as Point, point]);

// ---------- Distances from the coast ----------

/**
 * Everything that is at most so many kilometres from the coast, and the land behind it. The land is
 * drawn over it, so only the line in the sea is ever seen.
 */
function within(km: number, coast: readonly Segment[], land: readonly Line[]): Line {
  const step = 0.05;
  const columns = Math.round((14 - extent[0]) / step);
  const rows = Math.round((9 - extent[1]) / step);
  const at = (column: number, row: number): Point => [
    extent[0] + column * step,
    extent[1] + row * step,
  ];
  const reach = km / kilometres;
  const kept = coast.filter(([[ax, ay]]) => ax > extent[0] - 4 && ax < 16 && ay > -13 && ay < 16);
  const far = reach + 4 * step;
  // Close enough for a point that the land covers anyway.
  const rough = land.map((ring) => simplify(ring, step / 4));
  const distance = (point: Point) => {
    if (rough.some((ring) => isInside(point, ring))) return 0;
    const narrow = Math.cos((point[1] * Math.PI) / 180);
    let nearest = Infinity;
    for (const [[ax, ay], [bx, by]] of kept) {
      // Too far to matter, which saves most of the work.
      if (Math.min(ay, by) - point[1] > far || point[1] - Math.max(ay, by) > far) continue;
      if (Math.min(ax, bx) - point[0] > far || point[0] - Math.max(ax, bx) > far) continue;
      const away = distanceTo(
        [0, 0],
        [(ax - point[0]) * narrow, ay - point[1]],
        [(bx - point[0]) * narrow, by - point[1]],
      );
      nearest = Math.min(nearest, away);
    }
    return Math.min(nearest, far);
  };
  const field = Array.from({ length: columns + 1 }, (_, column) =>
    Array.from({ length: rows + 1 }, (_row, row) => distance(at(column, row))),
  );
  const value = (column: number, row: number) => (field[column]?.[row] ?? far) - reach;

  // Marching squares: the line crosses an edge of a square where the distance passes the reach.
  const crossing = (a: [number, number], b: [number, number]): Point | undefined => {
    const [from, to] = [value(...a), value(...b)];
    if (from < 0 === to < 0) return undefined;
    const share = from / (from - to);
    const [start, end] = [at(...a), at(...b)];
    return [start[0] + share * (end[0] - start[0]), start[1] + share * (end[1] - start[1])];
  };
  const next = new Map<string, Point[]>();
  const link = (a: Point, b: Point) => {
    next.set(keyOf(a), [...(next.get(keyOf(a)) ?? []), b]);
    next.set(keyOf(b), [...(next.get(keyOf(b)) ?? []), a]);
  };
  for (let column = 0; column < columns; column++)
    for (let row = 0; row < rows; row++) {
      const corners: [number, number][] = [
        [column, row],
        [column + 1, row],
        [column + 1, row + 1],
        [column, row + 1],
      ];
      const cuts = corners.flatMap((corner, index) => {
        // Always from the lower to the higher corner, so that two squares agree on the point.
        const other = corners[(index + 1) % 4] as [number, number];
        const [a, b] = index < 2 ? [corner, other] : [other, corner];
        const cut = crossing(a, b);
        return cut ? [cut] : [];
      });
      for (let index = 0; index + 1 < cuts.length; index += 2)
        link(cuts[index] as Point, cuts[index + 1] as Point);
    }

  const chains: Point[][] = [];
  const points = new Map([...next.values()].flat().map((point) => [keyOf(point), point]));
  const starts = [...next].filter(([, ends]) => ends.length === 1).map(([key]) => key);
  for (const start of starts) {
    if (!points.has(start)) continue;
    const chain: Point[] = [];
    let here: string | undefined = start;
    while (here !== undefined) {
      chain.push(points.get(here) as Point);
      points.delete(here);
      here = next
        .get(here)
        ?.map(keyOf)
        .find((key) => points.has(key));
    }
    chains.push(chain);
  }
  const [line = [], ...rest] = chains.sort((a, b) => b.length - a.length);
  if (rest.length) throw new Error(`The line at ${km} km has ${chains.length} parts`);
  const fromWest = (line[0] as Point)[0] < (line.at(-1) as Point)[0] ? line : [...line].reverse();
  return [
    ...simplify(fromWest, tolerance.water),
    [extent[2], extent[1]],
    [extent[2], extent[3]],
    [extent[0], extent[3]],
  ];
}
