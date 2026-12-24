// Places the names on the map: whole names only, and none over a mark or over another name. The
// names of the states come first, the largest state first. What finds no room is listed below.
import type { Group } from './cluster.ts';
import type { Ground, StateShape } from './ground.ts';
import type { MeasureText } from './text-width.ts';
import {
  edgeWidth,
  toMap,
  toScreen,
  type Box,
  type DegreeLabel,
  type Point,
  type Size,
  type View,
} from './view.ts';

export type NameKind = 'state' | 'here' | 'country' | 'water';

export interface NameOnMap {
  kind: NameKind;
  /** The middle of the first line, on its base line. */
  x: number;
  y: number;
  lines: string[];
}

/** The name of the chosen record, on a plate beside its mark. */
export interface NamePlate {
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
}

export interface Names {
  names: NameOnMap[];
  /** Thin lines from a state to its name out at sea. */
  leads: { from: Point; to: Point }[];
  plate?: NamePlate;
  /** Names of states in view that found no room. */
  missing: string[];
  /** Everything that is taken, for what is drawn later. */
  taken: Box[];
}

export interface Labelling {
  ground: Ground;
  view: View;
  size: Size;
  groups: readonly Group[];
  measure: MeasureText;
  /** The text size of the reader: 1 for 16 pixels. */
  text: number;
  /** The id of the state that the map is about. */
  state?: string | undefined;
  /** Places on the screen that something else needs, such as the buttons. */
  keepFree?: readonly Box[];
  /** The width of the graduated edge, if there is one. */
  edge?: number;
  /** False for a map whose page says the name of the chosen record beside it. */
  withPlate?: boolean;
  /** True for a map that is about the whole country, where names may stand in the sea. */
  withLeads?: boolean;
}

/** Pixels at the usual text size. */
const nameSize = 12;
const lineHeight = 14;
const plateSize = 13;
const plateLine = 17;

/** Steps from the middle of a state, the nearest first. */
const steps: readonly Point[] = [0, 12, -12, 24, -24, 36, -36, 48, -48]
  .flatMap((dx) => [0, 9, -9, 18, -18, 27, -27, 36, -36, 45, -45].map((dy): Point => [dx, dy]))
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** So much of a name lies on its own state. The rest may reach over the border. */
const ownShare = 0.75;
/** The places along a name that are asked for, the ends first because they leave the state first. */
const along = Array.from({ length: 21 }, (_, index) => index / 20).sort(
  (a, b) => Math.abs(b - 0.5) - Math.abs(a - 0.5),
);

class Room {
  readonly taken: Box[];
  readonly #size: Size;
  constructor(size: Size, taken: readonly Box[]) {
    this.#size = size;
    this.taken = [...taken];
  }
  isFree = (box: Box): boolean =>
    this.taken.every(
      (other) =>
        box[2] <= other[0] || box[0] >= other[2] || box[3] <= other[1] || box[1] >= other[3],
    );
  /** How much of a box is taken, in square pixels. */
  covered = (box: Box): number =>
    this.taken.reduce(
      (sum, other) =>
        sum +
        Math.max(0, Math.min(box[2], other[2]) - Math.max(box[0], other[0])) *
          Math.max(0, Math.min(box[3], other[3]) - Math.max(box[1], other[1])),
      0,
    );
  isInView = (box: Box, margin: number): boolean =>
    box[0] >= margin &&
    box[1] >= margin &&
    box[2] <= this.#size.width - margin &&
    box[3] <= this.#size.height - margin;
  take(...boxes: Box[]) {
    this.taken.push(...boxes);
  }
}

export function placeNames(labelling: Labelling): Names {
  const { ground, view, size, groups, measure, text, state, keepFree = [], edge = 0 } = labelling;
  const room = new Room(size, keepFree);
  const margin = edge + 3;
  const chosen = groups.find(({ isChosen }) => isChosen);
  for (const group of groups) {
    const [x, y] = toScreen(view, size, [group.x, group.y]);
    room.take(square(x, y, group.radius + 2));
  }
  const plate =
    chosen && labelling.withPlate !== false
      ? placePlate(chosen, labelling, room, margin)
      : undefined;
  if (plate) room.take([plate.x, plate.y, plate.x + plate.width, plate.y + plate.height]);

  const names: NameOnMap[] = [];
  const missing: StateShape[] = [];
  const bySize = [...ground.states].sort(
    (a, b) => Number(b.id === state) - Number(a.id === state) || b.side - a.side,
  );
  for (const shape of bySize) {
    const [left, top] = toScreen(view, size, [shape.box[0], shape.box[1]]);
    const [right, bottom] = toScreen(view, size, [shape.box[2], shape.box[3]]);
    if (right < 10 || left > size.width - 10 || bottom < 10 || top > size.height - 10) continue;
    const isHere = shape.id === state;
    const name = nameOnLand(shape, isHere, labelling, room, margin);
    const [x, y] = toScreen(view, size, shape.at);
    if (name) names.push(name);
    else if (x > 0 && y > 0 && x < size.width && y < size.height) missing.push(shape);
  }

  const leads: Names['leads'] = [];
  if (labelling.withLeads && size.width > 560 && view.scale < 220)
    for (const shape of [...missing]) {
      const found = nameAtSea(shape, labelling, room);
      if (!found) continue;
      names.push(found.name);
      leads.push(found.lead);
      missing.splice(missing.indexOf(shape), 1);
    }

  for (const { name, kind, at } of ground.names) {
    const width = measure(name, nameSize * text) * (kind === 'country' ? 1.14 : 1);
    for (const place of at) {
      const [x, y] = toScreen(view, size, place);
      const box: Box = [x - width / 2, y - 10 * text, x + width / 2, y + 5 * text];
      if (!room.isInView(box, margin + 4) || !room.isFree(box)) continue;
      if (doesReachLand(box, y, labelling)) continue;
      room.take(box);
      names.push({ kind, x, y, lines: [name] });
      break;
    }
  }
  names.push(...distanceNames(labelling, room, margin));

  return {
    names,
    leads,
    ...(plate ? { plate } : {}),
    missing: missing.map(({ name }) => name).sort(),
    taken: room.taken,
  };
}

const square = (x: number, y: number, half: number): Box => [
  x - half,
  y - half,
  x + half,
  y + half,
];

/** Asks for a place every few pixels along a name, because a narrow tip of land can lie under it. */
function doesReachLand([left, , right]: Box, y: number, { ground, view, size }: Labelling) {
  const count = Math.ceil((right - left) / 14);
  for (let index = 0; index <= count; index++)
    if (ground.isLand(toMap(view, size, [left + ((right - left) * index) / count, y]))) return true;
  return false;
}

/** True when a line of a name lies on its state, and not on the one beside it. */
export function isOnState(
  shape: StateShape,
  { view, size }: Pick<Labelling, 'view' | 'size'>,
  [left, right, y]: readonly [left: number, right: number, y: number],
): boolean {
  let off = 0;
  return along.every((share) => {
    if (!shape.has(toMap(view, size, [left + (right - left) * share, y]))) off++;
    return off <= along.length * (1 - ownShare);
  });
}

/** On its own land, on one line or two, near the middle. */
function nameOnLand(
  shape: StateShape,
  isHere: boolean,
  { view, size, measure, text }: Labelling,
  room: Room,
  margin: number,
): NameOnMap | undefined {
  const { name, at, side } = shape;
  const [middleX, middleY] = toScreen(view, size, at);
  const reach = side * view.scale;
  for (const lines of name.includes(' ') ? [[name], name.split(' ')] : [[name]]) {
    const widths = lines.map((line) => measure(line, nameSize * text, isHere ? 600 : 400));
    const width = Math.max(...widths);
    const height = lines.length * lineHeight * text;
    // No state is so much longer than it would be as a square.
    if (width * ownShare > reach * 1.6) continue;
    for (const [dx, dy] of steps) {
      if (Math.abs(dx) > reach * 0.5 || Math.abs(dy) > reach * 0.5) continue;
      const [x, y] = [middleX + dx, middleY + dy];
      const box: Box = [
        x - width / 2 - 2,
        y - height / 2 - 1,
        x + width / 2 + 2,
        y + height / 2 + 1,
      ];
      if (!room.isInView(box, margin) || !room.isFree(box)) continue;
      const isOnOwn = widths.every((own, line) => {
        const middle = y - height / 2 + (line + 0.5) * lineHeight * text;
        return isOnState(shape, { view, size }, [x - own / 2, x + own / 2, middle]);
      });
      if (!isOnOwn) continue;
      room.take(box);
      return { kind: isHere ? 'here' : 'state', x, y: y - height / 2 + 11 * text, lines };
    }
  }
  return undefined;
}

/** Out at sea or over the border, on a thin line to the state. */
function nameAtSea(
  { name, at }: StateShape,
  labelling: Labelling,
  room: Room,
): { name: NameOnMap; lead: { from: Point; to: Point } } | undefined {
  const { view, size, measure, text } = labelling;
  const [stateX, stateY] = toScreen(view, size, at);
  const half = measure(name, nameSize * text) / 2 + 4;
  const tall = 8 * text;
  for (let away = 40; away <= 170; away += 13)
    for (let turn = 0; turn < 24; turn++) {
      const angle = (turn * Math.PI) / 12;
      const x = stateX + away * 1.25 * Math.cos(angle);
      const y = stateY + away * Math.sin(angle);
      const box: Box = [x - half, y - tall, x + half, y + tall];
      if (!room.isInView(box, 14) || !room.isFree(box) || doesReachLand(box, y, labelling))
        continue;
      const to: Point = [
        Math.max(box[0], Math.min(box[2], stateX)),
        Math.max(box[1], Math.min(box[3], stateY)),
      ];
      const line = pointsBetween([stateX, stateY], to, 5).map(([px, py]) => square(px, py, 1));
      if (!line.slice(1, -1).every(room.isFree)) continue;
      room.take(box, ...line);
      return {
        name: { kind: 'state', x, y: y + 4 * text, lines: [name] },
        lead: { from: [stateX, stateY], to },
      };
    }
  return undefined;
}

function pointsBetween([ax, ay]: Point, [bx, by]: Point, step: number): Point[] {
  const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
  return Array.from({ length: count + 1 }, (_, index): Point => [
    ax + ((bx - ax) * index) / count,
    ay + ((by - ay) * index) / count,
  ]);
}

/** "50 km" on the lines in the sea, straight south of a few places along the coast. */
function distanceNames(
  { ground, view, size, measure, text }: Labelling,
  room: Room,
  margin: number,
): NameOnMap[] {
  if (view.scale < 34) return [];
  return ground.sea.flatMap(({ km, line }) => {
    const words = `${km} km`;
    const half = measure(words, nameSize * text) / 2 + 2;
    for (const longitude of [4.5, 5.05, 3.85, 5.55, 6.5, 7.3, 3.25]) {
      const latitude = lowestCrossing(line, longitude);
      if (latitude === undefined) continue;
      const [x, y] = toScreen(view, size, [longitude, latitude]);
      const box: Box = [x - half, y - 13 * text, x + half, y + 1];
      if (!room.isInView(box, margin + 4) || !room.isFree(box)) continue;
      room.take(box);
      return [{ kind: 'water' as const, x, y: y - 3, lines: [words] }];
    }
    return [];
  });
}

/** Where a line crosses a meridian. The closing sides of the shape are far away. */
function lowestCrossing(line: readonly Point[], x: number): number | undefined {
  for (let index = 1; index < line.length; index++) {
    const [[ax, ay], [bx, by]] = [line[index - 1] as Point, line[index] as Point];
    if (ax <= x !== bx <= x) return ay + ((by - ay) * (x - ax)) / (bx - ax);
  }
  return undefined;
}

/**
 * The degrees that stand inside the edge without touching a name. The upper ones stand below the
 * edge with their middle on the line, and the others start beside it.
 */
export function freeDegrees(
  labels: readonly DegreeLabel[],
  taken: readonly Box[],
  size: Size,
  measure: MeasureText,
  text: number,
): DegreeLabel[] {
  const room = new Room(size, taken);
  return labels.flatMap(({ side, x, y, text: words }) => {
    const width = measure(words, nameSize * text) + 4;
    const placed: DegreeLabel =
      side === 'top'
        ? { side, x, y: edgeWidth + 13 * text, text: words }
        : { side, x: edgeWidth + 5, y: y + 4 * text, text: words };
    const left = side === 'top' ? x - width / 2 : edgeWidth + 3;
    const box: Box = [left, placed.y - 11 * text, left + width, placed.y + 3 * text];
    // The corners belong to the other side.
    const isClear = side === 'top' ? x > 72 && x < size.width - 40 : y > 40;
    if (!isClear || !room.isInView(box, edgeWidth) || !room.isFree(box)) return [];
    room.take(box);
    return [placed];
  });
}

// ---------- The chosen record ----------

/** Beside its mark, on the side where the plate covers least. */
function placePlate(
  { x: placeX, y: placeY, members }: Group,
  { view, size, measure, text }: Labelling,
  room: Room,
  margin: number,
): NamePlate | undefined {
  const [x, y] = toScreen(view, size, [placeX, placeY]);
  const name = members[0]?.record.name ?? '';
  const widthOf = (line: string) => measure(line, plateSize * text, 600);
  const lines = wrap(name, Math.min(190 * text, size.width * 0.5), widthOf);
  const width = Math.max(...lines.map(widthOf)) + 14;
  const height = lines.length * plateLine * text + 8;
  const places: Point[] = [
    [x + 20, y - height / 2],
    [x - 20 - width, y - height / 2],
    [x - width / 2, y - 20 - height],
    [x - width / 2, y + 20],
    [x + 16, y - 16 - height],
    [x - 16 - width, y - 16 - height],
    [x + 16, y + 16],
    [x - 16 - width, y + 16],
  ];
  let best: NamePlate | undefined;
  let least = Infinity;
  for (const [left, top] of places) {
    const box: Box = [left, top, left + width, top + height];
    if (!room.isInView(box, margin)) continue;
    const covered = room.covered(box);
    if (covered < least) [best, least] = [{ x: left, y: top, width, height, lines }, covered];
  }
  return best;
}

/** On one line, or on two of about the same length. A name that needs more is cut. */
export function wrap(name: string, most: number, widthOf: (line: string) => number): string[] {
  if (widthOf(name) <= most) return [name];
  const words = name.split(' ');
  const halves = words
    .slice(1)
    .map((_, index) => [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')]);
  const longest = (lines: readonly string[]) => Math.max(...lines.map(widthOf));
  const [first] = halves.sort((a, b) => longest(a) - longest(b));
  return (first ?? [name]).map((line) => {
    let text = line;
    while (widthOf(text) > most && text.length > 4) text = `${text.slice(0, -2).trimEnd()}…`;
    return text;
  });
}
