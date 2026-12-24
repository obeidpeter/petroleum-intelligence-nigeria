// What a map shows: the place in its middle and its scale. Distances on the map are in degrees of
// latitude, with x to the right and y down.
import { boxOf, type Box, type Point } from '../../../shared/geometry.ts';

export type { Box, Point };

export interface Size {
  width: number;
  height: number;
}

export interface View {
  /** The place in the middle. */
  x: number;
  y: number;
  /** Pixels for a degree. */
  scale: number;
}

/** Longitude and latitude, west, south, east and north, as an atlas gives them. */
type Edges = readonly [west: number, south: number, east: number, north: number];

/** Parts of the map with a name. The first one is the whole country. */
const named = {
  nigeria: { label: 'Whole country', edges: [2.55, 2.95, 14.8, 13.95] },
  // As wide for its height as the whole country, so that both stand side by side in one height.
  delta: { label: 'Niger Delta', edges: [4.75, 3.3, 8.6, 6.75] },
  lagos: { label: 'Lagos', edges: [2.65, 6.1, 4.35, 7.2] },
  // For a phone: the south, where most of the facilities are.
  coast: { label: 'Coast', edges: [2.55, 3.05, 9.35, 6.85] },
  offshore: { label: 'Offshore', edges: [3.6, 2.9, 8.7, 5.3] },
} as const satisfies Record<string, { label: string; edges: Edges }>;

export type ViewName = keyof typeof named;

/** For the buttons of a page: each view with its name. */
export const viewNames = Object.entries(named).map(([id, { label }]) => ({
  id: id as ViewName,
  label,
}));

/** True scale lies at this latitude. data/geo/ground.json is drawn for the same one. */
export const parallel = 9.1;
const narrow = Math.cos((parallel * Math.PI) / 180);
/** Kilometres in a degree of latitude. */
const kilometres = 111.2;

export const toPoint = ([longitude, latitude]: Point): Point => [longitude * narrow, -latitude];
export const toPlace = ([x, y]: Point): [longitude: number, latitude: number] => [x / narrow, -y];

const toBox = ([west, south, east, north]: Edges): Box => [
  west * narrow,
  -north,
  east * narrow,
  -south,
];
export const viewBox = (name: ViewName): Box => toBox(named[name].edges);

/** A box round a place, so many degrees wide and high. */
export function boxAround([x, y]: Point, width: number, height = width * 0.8): Box {
  return [x - width / 2, y - height / 2, x + width / 2, y + height / 2];
}

export const widen = ([left, top, right, bottom]: Box, by: number): Box => [
  left - by,
  top - by,
  right + by,
  bottom + by,
];

// ---------- From the map to the screen and back ----------

export const toScreen = (view: View, { width, height }: Size, [x, y]: Point): Point => [
  (x - view.x) * view.scale + width / 2,
  (y - view.y) * view.scale + height / 2,
];

export const toMap = (view: View, { width, height }: Size, [x, y]: Point): Point => [
  (x - width / 2) / view.scale + view.x,
  (y - height / 2) / view.scale + view.y,
];

// ---------- Moving ----------

/** One pixel is about 46 metres then, which is finer than any position on record. */
export const largestScale = 2400;
/** The scale for a place that was chosen, and for one that stands for an area. */
const placeScale = 420;
const areaScale = 170;

/** The view that shows a box with some room round it. */
export function fit(box: Box, { width, height }: Size, room = 14): View {
  const [left, top, right, bottom] = box;
  const scale = Math.min(
    Math.max(width - room * 2, 1) / (right - left),
    Math.max(height - room * 2, 1) / (bottom - top),
    largestScale,
  );
  return { x: (left + right) / 2, y: (top + bottom) / 2, scale };
}

/** A state with some room round it. */
export const boxOfState = ({ box, side }: { box: Box; side: number }): Box =>
  widen(box, side * 0.12);

export const middleOf = ([left, top, right, bottom]: Box): Point => [
  (left + right) / 2,
  (top + bottom) / 2,
];

/** So many degrees round the marks of a picture show where on the coast or on a border they are. */
const [leastWidth, room] = [2.4, 0.3];

/** The part of the map with these records, so many times as wide as it is high. */
export function boxOfRecords(
  records: readonly { point: Point; route?: readonly Point[] }[],
  ratio: number,
): Box {
  const places = records.flatMap(({ point, route }) => route ?? [point]);
  const box = widen(boxOf(places.map(toPoint)), room);
  const width = Math.max(leastWidth, box[2] - box[0], (box[3] - box[1]) * ratio);
  return boxAround(middleOf(box), width, width / ratio);
}

/** The view for a record that was chosen: its place, or the whole line of a pipeline. */
export function viewOfRecord(
  { point, route, precision }: { point: Point; route?: readonly Point[]; precision: string },
  size: Size,
): View {
  if (route) return fit(widen(boxOf(route.map(toPoint)), 0.2), size, 30);
  const [x, y] = toPoint(point);
  // An area is shown wider than a place, so that its ring is not read as a site.
  return { x, y, scale: precision === 'region' ? areaScale : placeScale };
}

/** A little smaller than the whole country. */
const smallestScale = (size: Size) => fit(viewBox('nigeria'), size).scale * 0.8;

/** The middle stays within this box, and the ground is drawn a good way beyond it. */
const middles = toBox([1.5, 2.6, 15.6, 14.3]);

const between = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

/** The nearest view that the map can show. */
export const clamp = ({ x, y, scale }: View, size: Size): View => ({
  x: between(x, middles[0], middles[2]),
  y: between(y, middles[1], middles[3]),
  scale: between(scale, smallestScale(size), largestScale),
});

/** Zooms so that the place under a point of the screen stays there. */
export function zoomAt(view: View, size: Size, factor: number, at?: Point): View {
  const { scale } = clamp({ ...view, scale: view.scale * factor }, size);
  const [px, py] = at ?? [size.width / 2, size.height / 2];
  const [x, y] = toMap(view, size, [px, py]);
  return {
    x: x - (px - size.width / 2) / scale,
    y: y - (py - size.height / 2) / scale,
    scale,
  };
}

/** Moves the view just far enough that a place stands inside, away from the edges. */
export function bringIn(view: View, size: Size, point: Point, room = 56): View {
  const [x, y] = toScreen(view, size, point);
  const [roomX, roomY] = [Math.min(room, size.width / 3), Math.min(room, size.height / 3)];
  return {
    ...view,
    x: view.x + (x - between(x, roomX, size.width - roomX)) / view.scale,
    y: view.y + (y - between(y, roomY, size.height - roomY)) / view.scale,
  };
}

// ---------- In the address ----------

/** "7.05,4.62,420": longitude, latitude and pixels for a degree. */
export function writePlace(view: View): string {
  const [longitude, latitude] = toPlace([view.x, view.y]);
  return [longitude.toFixed(3), latitude.toFixed(3), Math.round(view.scale)].map(Number).join(',');
}

/** Reads it again. Undefined for a text that names no place on this map. */
export function readPlace(text: string): View | undefined {
  if (!/^\d{1,2}(\.\d{1,4})?,\d{1,2}(\.\d{1,4})?,\d{1,4}$/.test(text)) return undefined;
  const [longitude = 0, latitude = 0, scale = 0] = text.split(',').map(Number);
  const [x, y] = toPoint([longitude, latitude]);
  const isOnMap = x >= middles[0] && x <= middles[2] && y >= middles[1] && y <= middles[3];
  return isOnMap && scale > 0 ? { x, y, scale } : undefined;
}

// ---------- The scale bar and the edge with the degrees ----------

/** The longest round distance that the bar has room for. */
export function scaleBar(scale: number, room: number): { km: number; length: number } {
  const steps = [500, 200, 100, 50, 20, 10, 5, 2, 1];
  const km = steps.find((step) => (step * scale) / kilometres <= room) ?? 1;
  return { km, length: (km * scale) / kilometres };
}

/** The width of the edge round the map. */
export const edgeWidth = 6;

/** The start and the end of a block, in pixels from the corner at the upper left. */
export type Span = readonly [start: number, end: number];

export interface DegreeLabel {
  side: 'top' | 'left';
  x: number;
  y: number;
  text: string;
}

export interface Edge {
  /** The filled blocks. One block is one step of longitude or latitude, and so is each gap. */
  across: Span[];
  down: Span[];
  labels: DegreeLabel[];
}

/** How many degrees a block of the edge stands for. A block is at least 26 pixels long. */
export const edgeStep = (scale: number): number =>
  [0.05, 0.1, 0.25, 0.5, 1, 2].find((degrees) => degrees * scale >= 26) ?? 2;

/** The graduated edge: a real scale of degrees on all four sides. */
export function drawEdge(view: View, size: Size, step = edgeStep(view.scale)): Edge {
  const { scale } = view;
  const digits = step === 0.25 || step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const every = [1, 2, 4, 8].find((count) => count * step * scale >= 92) ?? 8;
  const [west, north] = toPlace(toMap(view, size, [0, 0]));
  const [east, south] = toPlace(toMap(view, size, [size.width, size.height]));
  const edge: Edge = { across: [], down: [], labels: [] };
  const words = (index: number, [above, below]: string) =>
    `${Number(Math.abs(index * step).toFixed(digits))}°${index < 0 ? below : above}`;
  const add = (spans: Span[], from: number, to: number, length: number) => {
    const [start, end] = [Math.max(0, from), Math.min(length, to)];
    if (end > start) spans.push([round(start), round(end)]);
  };

  for (let index = Math.floor(west / step); index * step < east; index++) {
    const at = (count: number) => toScreen(view, size, toPoint([count * step, 0]))[0];
    if (index % 2 === 0) add(edge.across, at(index), at(index + 1), size.width);
    if (index % every === 0)
      edge.labels.push({ side: 'top', x: at(index), y: 0, text: words(index, 'EW') });
  }
  for (let index = Math.floor(south / step); index * step < north; index++) {
    const at = (count: number) => toScreen(view, size, toPoint([0, count * step]))[1];
    if (index % 2 === 0) add(edge.down, at(index + 1), at(index), size.height);
    if (index % every === 0)
      edge.labels.push({ side: 'left', x: 0, y: at(index), text: words(index, 'NS') });
  }
  return edge;
}

export const round = (value: number): number => Math.round(value * 10) / 10;
