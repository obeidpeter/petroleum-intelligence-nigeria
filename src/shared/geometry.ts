// Lines and areas on a flat surface. scripts/ground.ts makes the ground of the map with these, and
// the map draws, cuts and asks it with the same ones.

export type Point = readonly [x: number, y: number];
export type Line = readonly Point[];
/** Left, top, right and bottom, or in general the lowest and the highest values of x and y. */
export type Box = readonly [minX: number, minY: number, maxX: number, maxY: number];

export function boxOf(points: Line): Box {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [minX, minY, maxX, maxY];
}

export const isIn = (box: Box, [x, y]: Point): boolean =>
  x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];

export const doMeet = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** From a point to the nearest place on the straight line between two others. */
export function distanceTo([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const along = length ? ((x - ax) * dx + (y - ay) * dy) / length : 0;
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(ax + share * dx - x, ay + share * dy - y);
}

/** Leaves out the points that lie within the tolerance of the line without them. */
export function simplify(line: Line, tolerance: number): Line {
  if (line.length < 3) return line;
  const kept = new Uint8Array(line.length);
  kept[0] = kept[line.length - 1] = 1;
  const parts: [start: number, end: number][] = [[0, line.length - 1]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [start, end] = part;
    const [first, last] = [line[start] as Point, line[end] as Point];
    let [furthest, distance] = [0, tolerance];
    for (let index = start + 1; index < end; index++) {
      const away = distanceTo(line[index] as Point, first, last);
      if (away > distance) [furthest, distance] = [index, away];
    }
    if (!furthest) continue;
    kept[furthest] = 1;
    parts.push([start, furthest], [furthest, end]);
  }
  return line.filter((_, index) => kept[index]);
}

/** The area inside a closed line, whether or not its last point repeats the first one. */
export function areaOf(ring: Line): number {
  let sum = 0;
  ring.forEach(([x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length] as Point;
    sum += x * nextY - nextX * y;
  });
  return Math.abs(sum) / 2;
}

export function isInside([x, y]: Point, ring: Line): boolean {
  let inside = false;
  let [ax, ay] = ring[ring.length - 1] ?? [0, 0];
  for (const [bx, by] of ring) {
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    [ax, ay] = [bx, by];
  }
  return inside;
}

/** Cuts a closed line at the edges of a box. */
export function cutRing(ring: Line, [minX, minY, maxX, maxY]: Box): Line {
  const sides: [axis: 0 | 1, limit: number, keeps: 1 | -1][] = [
    [0, minX, 1],
    [0, maxX, -1],
    [1, minY, 1],
    [1, maxY, -1],
  ];
  return sides.reduce<Line>((line, [axis, limit, keeps]) => {
    const isKept = (point: Point) => (point[axis] - limit) * keeps >= 0;
    const cut: Point[] = [];
    let before = line[line.length - 1];
    for (const point of line) {
      if (before && isKept(point) !== isKept(before)) {
        const share = (limit - before[axis]) / (point[axis] - before[axis]);
        cut.push([
          before[0] + share * (point[0] - before[0]),
          before[1] + share * (point[1] - before[1]),
        ]);
      }
      if (isKept(point)) cut.push(point);
      before = point;
    }
    return cut;
  }, ring);
}

/**
 * A line with whole numbers as short text: the first point and then the step to each of the others,
 * "2741-6372 5-3 12 8". A minus parts two numbers as well as a space does.
 */
export function writeLine(line: Line): string {
  const numbers: number[] = [];
  let [x, y] = [0, 0];
  for (const [exactX, exactY] of line) {
    // The sum turns -0 into 0.
    const [nextX, nextY] = [Math.round(exactX) + 0, Math.round(exactY) + 0];
    if (numbers.length && nextX === x && nextY === y) continue;
    numbers.push(nextX - x, nextY - y);
    [x, y] = [nextX, nextY];
  }
  return numbers.join(' ').replace(/ -/g, '-');
}

export function readLine(text: string): Line {
  const numbers = (text.match(/-?\d+/g) ?? []).map(Number);
  const line: Point[] = [];
  let [x, y] = [0, 0];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    x += numbers[index] as number;
    y += numbers[index + 1] as number;
    line.push([x, y]);
  }
  return line;
}

/** The same text as the path of an SVG. Its steps are what the path command "l" expects. */
export function toPath(text: string, closed: boolean): string {
  const path = text.replace(/^(-?\d+ ?-?\d+) ?/, 'M$1l').replace(/l$/, '');
  return closed ? `${path}z` : path;
}
