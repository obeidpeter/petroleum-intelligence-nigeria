// The ground of the map: how the script makes it, and what data/geo/ground.json holds.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import {
  joinArcs,
  makeGround,
  middleOf,
  outerArcs,
  shareBorders,
} from '../../../scripts/lib/ground.ts';
import { loadData } from '../../../src/data/load.ts';
import {
  areaOf,
  distanceTo,
  isInside,
  readLine,
  type Line,
  type Point,
} from '../../../src/shared/geometry.ts';

const box = (left: number, top: number, right: number, bottom: number): Line => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
  [left, top],
];

test('a border that two states share is one line, which both of them name', () => {
  const west = box(0, 0, 10, 10);
  const east = box(10, 0, 20, 10);
  const { arcs, borders } = shareBorders([
    { id: 'west', rings: [west] },
    { id: 'east', rings: [east] },
  ]);
  const [ofWest = [], ofEast = []] = [borders.get('west')?.[0], borders.get('east')?.[0]];
  assert.equal(ofWest.filter((arc) => ofEast.includes(~arc)).length, 1);
  assert.equal(arcs.length, 3);
  assert.equal(areaOf(joinArcs([ofWest], arcs)), 100);
  assert.equal(areaOf(joinArcs([ofEast], arcs)), 100);
  assert.equal(areaOf(joinArcs(outerArcs(borders), arcs)), 200);
});

test('a state that touches no other one has a border as well', () => {
  const { arcs, borders } = shareBorders([{ id: 'island', rings: [box(0, 0, 4, 5)] }]);
  assert.equal(areaOf(joinArcs(borders.get('island') ?? [], arcs)), 20);
});

test('an outline with a gap is an error', () => {
  assert.throws(
    () =>
      joinArcs(
        [0, 1],
        [
          [
            [0, 0],
            [1, 0],
          ],
          [
            [2, 0],
            [0, 0],
          ],
        ],
      ),
    /is open at 1,0/,
  );
});

test('a name goes where a state has the most room', () => {
  // A wide part at the right, and a long arm to the left.
  const [x, y] = middleOf([
    [0, 4],
    [20, 4],
    [20, 0],
    [30, 0],
    [30, 10],
    [20, 10],
    [20, 6],
    [0, 6],
  ]);
  assert.ok(x > 22 && x < 28 && y > 3 && y < 7, `${x} ${y}`);
});

test('a code that no state has stops the script', () => {
  assert.throws(
    () =>
      makeGround({
        shapes: {
          features: [
            {
              properties: { shapeISO: 'NG-XX' },
              geometry: { type: 'Polygon', coordinates: [box(5, 5, 6, 6)] },
            },
          ],
        },
        world: {
          transform: { scale: [1, 1], translate: [0, 0] },
          arcs: [],
          objects: { countries: { geometries: [] } },
        },
        idOf(code) {
          throw new Error(`no state ${code}`);
        },
      }),
    /no state NG-XX/,
  );
});

// ---------- data/geo/ground.json ----------

const { ground, states, assets, boundaries } = await loadData(join(root, 'data'));
const { unitsPerDegree, parallel } = ground;
const arcs = ground.arcs.map(readLine);
const toUnits = ([longitude, latitude]: Point): Point => [
  longitude * Math.cos((parallel * Math.PI) / 180) * unitsPerDegree,
  -latitude * unitsPerDegree,
];
const borders = new Map(
  ground.states.map(({ id, border }) => [id, border.map((part) => joinArcs([part], arcs))]),
);
const country = joinArcs(
  outerArcs(new Map(ground.states.map(({ id, border }) => [id, border]))),
  arcs,
);
/** In degrees. 0 for a place inside. */
const distanceFrom = (place: Point, rings: readonly Line[]) =>
  rings.some((ring) => isInside(place, ring))
    ? 0
    : Math.min(
        ...rings.flatMap((ring) =>
          ring.map((point, index) =>
            distanceTo(place, point, ring[(index + 1) % ring.length] as Point),
          ),
        ),
      ) / unitsPerDegree;

test('every state has a closed border and a place for its name inside it', () => {
  assert.deepEqual(
    ground.states.map(({ id }) => id),
    states.map(({ id }) => id).toSorted(),
  );
  for (const { id, at } of ground.states)
    assert.equal(distanceFrom(at, borders.get(id) ?? []), 0, id);
});

test('the states fill the country without a gap', () => {
  const sum = [...borders.values()].flat().reduce((all, ring) => all + areaOf(ring), 0);
  assert.ok(Math.abs(sum / areaOf(country) - 1) < 0.001, `${sum} ${areaOf(country)}`);
});

test('the states lie where the checks of the records have them', () => {
  for (const { properties, geometry } of boundaries.features) {
    const state = states.find(({ boundaryName }) => boundaryName === properties.name);
    const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
      .map(([ring]) => ring ?? [])
      .map((ring) => ring.map(([longitude, latitude]) => toUnits([longitude, latitude])));
    const area = rings.reduce((all, ring) => all + areaOf(ring), 0);
    const own = (borders.get(state?.id ?? '') ?? []).reduce((all, ring) => all + areaOf(ring), 0);
    assert.ok(Math.abs(own / area - 1) < 0.1, `${properties.name}: ${own} and ${area}`);
  }
});

test('each facility on land is drawn in one of its states', () => {
  for (const { id, point, precision, offshore, states: own } of assets) {
    if (offshore || precision === 'region' || precision === 'corridor' || !own.length) continue;
    const distance = Math.min(
      ...own.map((state) => distanceFrom(toUnits(point), borders.get(state) ?? [])),
    );
    assert.ok(distance < 0.15, `${id} is ${distance.toFixed(2)} degrees away`);
  }
});

test('the ground goes on beyond the country: Bioko, and the coast from Benin to Cameroon', () => {
  const beyond = ground.beyond.map(readLine);
  const isLand = (longitude: number, latitude: number) =>
    beyond.some((ring) => isInside(toUnits([longitude, latitude]), ring));
  assert.ok(isLand(8.75, 3.5), 'Bioko');
  assert.ok(isLand(2.4, 6.5), 'Benin');
  assert.ok(isLand(9.7, 4.3), 'Cameroon');
  assert.ok(!isLand(5, 4), 'the sea');
  assert.ok(ground.sea.length > 0);
  for (const { km, outline } of ground.sea) {
    const band = readLine(outline);
    assert.ok(isInside(toUnits([6, 4.15]), band), `the sea near the coast is within ${km} km`);
    assert.ok(!isInside(toUnits([4, 0]), band), `the open sea is not within ${km} km`);
  }
});
