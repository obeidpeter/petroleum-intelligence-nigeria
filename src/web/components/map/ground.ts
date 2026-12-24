// The ground of the map: its lines as they come in the data, made ready to draw and to ask.
import {
  boxOf,
  cutRing,
  doMeet,
  isIn,
  isInside,
  readLine,
  simplify,
  toPath,
  writeLine,
  type Box,
  type Line,
  type Point,
} from '../../../shared/geometry.ts';
import type { MapGround } from '../../../shared/map-records.ts';
import { oncePer } from '../../../shared/once.ts';

export interface StateShape {
  id: string;
  name: string;
  /** Where its name has the most room, in degrees. */
  at: Point;
  /** The length of a side, if it were a square, in degrees. */
  side: number;
  box: Box;
  /** In the units of the file. */
  readonly path: string;
  /** True for a place in the state, in degrees. Within 2 km of the border it can be wrong. */
  has(point: Point): boolean;
}

export interface Ground {
  /** Units of the paths in one degree. */
  units: number;
  states: StateShape[];
  beyond: string;
  borders: string;
  /** The bands of the sea, the widest first. */
  sea: { km: number; path: string; line: Line }[];
  names: { name: string; kind: 'country' | 'water'; at: Point[] }[];
  /** True for a place in the country, in degrees. Within 5 km of the border it can be wrong. */
  isLand(point: Point): boolean;
}

/** Makes the ground ready, once for each file. */
export const readGround = oncePer((file: MapGround): Ground => {
  const units = file.unitsPerDegree;
  const arcs = linesOf(file).arcs.map(({ line }) => line);
  const toDegrees = ([x, y]: Point): Point => [x / units, y / units];
  return {
    units,
    states: file.states.map(({ id, name, at, area, border }) => {
      const rings = border.map((parts) => joinRing(parts, arcs));
      const [left, top, right, bottom] = boxOf(rings.flat());
      const box: Box = [left / units, top / units, right / units, bottom / units];
      const path = later(() => rings.map((ring) => toPath(writeLine(ring), true)).join(''));
      const rough = later(() => rings.map((ring) => simplify(ring, units * 0.02).map(toDegrees)));
      return {
        id,
        name,
        at: toDegrees(at),
        side: Math.sqrt(area) / units,
        box,
        get path() {
          return path();
        },
        has: (point) => isIn(box, point) && rough().some((ring) => isInside(point, ring)),
      };
    }),
    beyond: file.beyond.map((line) => toPath(line, true)).join(''),
    borders: file.borders.map((line) => toPath(line, false)).join(''),
    sea: [...file.sea]
      .sort((a, b) => b.km - a.km)
      .map(({ km, outline }) => ({
        km,
        path: toPath(outline, true),
        line: readLine(outline).map(toDegrees),
      })),
    names: file.names.map(({ name, kind, at }) => ({ name, kind, at: at.map(toDegrees) })),
    isLand: rememberLand(
      later(() =>
        joinArcs(outerArcs(file), arcs).map((ring) => simplify(ring, units * 0.03).map(toDegrees)),
      ),
    ),
  };
});

interface MeasuredLine {
  line: Line;
  box: Box;
}

/** Every line of a file, read once for the map and for the pictures. */
const linesOf = oncePer((file: MapGround) => {
  const read = (text: string): MeasuredLine => {
    const line = readLine(text);
    return { line, box: boxOf(line) };
  };
  return {
    arcs: file.arcs.map(read),
    beyond: file.beyond.map(read),
    borders: file.borders.map(read),
    sea: [...file.sea]
      .sort((a, b) => b.km - a.km)
      .map(({ km, outline }) => ({ km, line: read(outline) })),
    /** The lines for each grid that a picture has asked for. */
    simplified: new Map<number, Map<MeasuredLine, Line>>(),
  };
});

/** Works something out when it is first asked for. The worker never needs the paths, for example. */
function later<Value>(work: () => Value): () => Value {
  let known: { value: Value } | undefined;
  return () => (known ??= { value: work() }).value;
}

/** The same places are asked for with every step of the map, so each is worked out once. */
function rememberLand(rings: () => readonly Line[]): (point: Point) => boolean {
  /** Squares of 5 km. */
  const inDegree = 20;
  const known = new Map<string, boolean>();
  return ([x, y]) => {
    const [column, row] = [Math.round(x * inDegree), Math.round(y * inDegree)];
    const key = `${column},${row}`;
    let isLand = known.get(key);
    if (isLand === undefined) {
      const middle: Point = [column / inDegree, row / inDegree];
      isLand = rings().some((ring) => isInside(middle, ring));
      known.set(key, isLand);
    }
    return isLand;
  };
}

/** The arcs that only one state has. */
function outerArcs({ states }: MapGround): number[] {
  const all = states.flatMap(({ border }) => border.flat());
  const known = new Set(all);
  return all.filter((arc) => !known.has(~arc));
}

const readArc = (arc: number, arcs: readonly Line[]): Line =>
  arc < 0 ? [...(arcs[~arc] ?? [])].reverse() : (arcs[arc] ?? []);

/** The arcs of one border follow each other. */
const joinRing = (parts: readonly number[], arcs: readonly Line[]): Line =>
  parts.flatMap((arc, index) => readArc(arc, arcs).slice(index ? 1 : 0));

/** Joins arcs in any order into rings. */
function joinArcs(parts: readonly number[], arcs: readonly Line[]): Line[] {
  const from = new Map(parts.map((arc) => [String(readArc(arc, arcs)[0]), arc]));
  const rings: Line[] = [];
  for (const [start] of from) {
    const ring: number[] = [];
    let key = start;
    for (let arc = from.get(key); arc !== undefined; arc = from.get(key)) {
      ring.push(arc);
      from.delete(key);
      const line = readArc(arc, arcs);
      key = String(line[line.length - 1]);
    }
    rings.push(joinRing(ring, arcs));
  }
  return rings;
}

// ---------- For a picture in the page ----------

/** The ground as few paths, in steps of `grid` units, for a picture that is part of a page. */
export interface GroundPicture {
  /** The box of the picture in these steps: x, y, width and height, for a viewBox. */
  box: [number, number, number, number];
  sea: { km: number; path: string }[];
  beyond: string;
  borders: string;
  country: string;
  /** Each border between states once. */
  states: string;
  /** The state that the picture is about. */
  chosen?: string;
}

/** What several pictures have in common: a line without the points that nobody would see. */
function simplifyFor(file: MapGround, measured: MeasuredLine, grid: number): Line {
  const { simplified } = linesOf(file);
  const lines = simplified.get(grid) ?? new Map<MeasuredLine, Line>();
  simplified.set(grid, lines);
  const known =
    lines.get(measured) ??
    simplify(measured.line, grid * 0.8).map(([x, y]): Point => [x / grid, y / grid]);
  lines.set(measured, known);
  return known;
}

/** The arcs round the country, and the ones between two states. */
const partsOf = oncePer((file: MapGround) => {
  const outer = outerArcs(file);
  const known = new Set(outer.map((arc) => (arc < 0 ? ~arc : arc)));
  return { outer, inner: linesOf(file).arcs.filter((_, index) => !known.has(index)) };
});

/**
 * The part of the ground inside a box in degrees, in steps of `grid` units. `more` is how much
 * more is drawn on each side, as a share of the width and of the height of the box, for a place on
 * the page that has another shape.
 */
export function drawPicture(
  file: MapGround,
  box: Box,
  {
    grid,
    more,
    chosen,
  }: {
    grid: number;
    more: readonly [across: number, down: number];
    chosen?: string | undefined;
  },
): GroundPicture {
  const steps = file.unitsPerDegree / grid;
  const [left, top, right, bottom] = box.map((value) => value * steps) as unknown as Box;
  const [width, height] = [right - left, bottom - top];
  const around: Box = [
    left - width * more[0],
    top - height * more[1],
    right + width * more[0],
    bottom + height * more[1],
  ];
  const { arcs, beyond, borders, sea } = linesOf(file);
  const { outer, inner } = partsOf(file);
  const aroundInFile = around.map((value) => value * grid) as unknown as Box;
  const isNear = ({ box: own }: MeasuredLine) => doMeet(own, aroundInFile);
  const ready = (line: MeasuredLine) => simplifyFor(file, line, grid);
  // A line that stays outside of the picture is as good as a straight one between its ends.
  const short = ({ line }: MeasuredLine): Line =>
    [line[0], line.at(-1)].flatMap((point): Point[] =>
      point ? [[point[0] / grid, point[1] / grid]] : [],
    );
  const own = arcs.map((arc) => (isNear(arc) ? ready(arc) : short(arc)));
  const closed = (rings: readonly Line[]) =>
    rings
      .map((ring) => cutRing(ring, around))
      .filter((ring) => ring.length > 2)
      .map((ring) => toPath(writeLine(ring), true))
      .join('');
  const open = (lines: readonly MeasuredLine[]) =>
    lines
      .filter((line) => line.line.length > 1 && isNear(line))
      .map((line) => toPath(writeLine(ready(line)), false))
      .join('');
  const near = (lines: readonly MeasuredLine[]) => closed(lines.filter(isNear).map(ready));
  const state = file.states.find(({ id }) => id === chosen);
  return {
    box: windowOf(box, steps),
    sea: sea.map(({ km, line }) => ({ km, path: near([line]) })),
    beyond: near(beyond),
    borders: open(borders),
    country: closed(joinArcs(outer, own)),
    states: open(inner),
    ...(state ? { chosen: closed(state.border.map((parts) => joinRing(parts, own))) } : {}),
  };
}

/** A box in degrees, for a viewBox: x, y, width and height in steps of the ground. */
export const windowOf = ([left, top, right, bottom]: Box, steps: number): GroundPicture['box'] => {
  const write = (value: number) => Math.round(value * steps * 10) / 10;
  return [write(left), write(top), write(right - left), write(bottom - top)];
};
