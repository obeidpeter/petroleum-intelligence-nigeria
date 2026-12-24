// A map as a picture that the worker writes into the page. Places are percentages and sizes are
// pixels, so it fits any width while its marks and names stay readable. Everything here is small
// plain JSON: a map that starts later gets it as its first drawing.
import type { Box, Point } from '../../../shared/geometry.ts';
import { doMeet, isIn } from '../../../shared/geometry.ts';
import type { MapGround, MapLayer, MapRecord, MapRecords } from '../../../shared/map-records.ts';
import {
  isApproximate,
  shapeState,
  type LayerGroup,
  type Shape,
  type ShapeState,
} from '../layer-shape/shapes.ts';
import { gaps, gather, type Group, type Placed } from './cluster.ts';
import { placeRecords } from './files.ts';
import { drawPicture, readGround, windowOf, type GroundPicture } from './ground.ts';
import { freeDegrees, placeNames, type NameKind } from './labels.ts';
import { estimateText } from './text-width.ts';
import {
  drawEdge,
  edgeStep,
  edgeWidth,
  fit,
  scaleBar,
  toMap,
  toPoint,
  toScreen,
  viewBox,
  widen,
  type Size,
  type View,
  type ViewName,
} from './view.ts';
import { precisionNote } from './words.ts';

/** One form of a mark. The picture draws it once and repeats it. */
export interface MarkForm {
  id: string;
  shape: Shape;
  group: LayerGroup;
  state: ShapeState;
  approximate: boolean;
}

/** The kinds in a ring, and how many of its members each has. */
export type RingParts = [group: LayerGroup, count: number][];

/** What stands on the ground, arranged for one width of the picture. Places are percentages. */
export interface Arrangement {
  /** The number of the form, and the place. */
  marks: [form: number, x: number, y: number][];
  rings: { at: Point; radius: number; parts: RingParts }[];
  chosen?: [form: number, x: number, y: number];
  names: { kind: NameKind; at: Point; lines: string[] }[];
  /** The states without a name. */
  missing: string[];
  degrees: { side: 'top' | 'left'; at: number; text: string }[];
  bar?: { km: number; length: number; corner: Corner };
}

type Corner = readonly [right: 0 | 1, bottom: 0 | 1];

export interface Still {
  /** What the picture shows, for readers who do not see it. */
  label: string;
  /** Width by height. */
  ratio: number;
  ground: GroundPicture;
  routes: string;
  forms: MarkForm[];
  small: Arrangement;
  /** For a wide screen. Left out when the picture is small there as well. */
  wide?: Arrangement;
  /** What the places of the marks mean. */
  precision: string;
  /** Where the shapes of the land are from. */
  credit: string;
  /** Marks the part that another map shows. x, y, width and height. */
  frame?: [number, number, number, number];
  /** The part that a phone shows, on the same ground. Its marks are the ones in `small`. */
  phone?: { ratio: number; box: GroundPicture['box'] };
  /** The filled blocks of the graduated edge, as paths of a drawing 1000 long and 1 wide. */
  edge?: { across: string; down: string };
}

export interface StillOptions {
  label: string;
  /** The part of the map: a view with a name, or a box in degrees. */
  show: ViewName | Box;
  /**
   * How wide the picture is on a phone and on a wide screen, in pixels. The marks and the names are
   * arranged for these widths. For a map that is lower than it is wide, count only the part that
   * `show` names.
   */
  widths?: { small: number; wide?: number };
  /** What a phone shows instead: a part of the same map. */
  onPhone?: ViewName | Box;
  /** A view that the picture marks with a frame, because a second map shows it. */
  frame?: ViewName;
  /** The state that the map is about. Its border is marked and its name is written first. */
  state?: string;
  /** The record that is chosen. */
  chosen?: string;
  /** The ids of the records on it. Left out: all of them. */
  only?: readonly string[];
  /** Without the edge of degrees and the scale bar. A map that starts later draws its own. */
  isStart?: true;
}

const toBox = (part: ViewName | Box): Box => (typeof part === 'string' ? viewBox(part) : part);
const ratioOf = ([left, top, right, bottom]: Box): number =>
  Math.round(((right - left) / (bottom - top)) * 1000) / 1000;
/** The highest and the widest place in which a first drawing stands, as width by height. */
const frames = { high: 0.9, wide: 2.2 };
/** How much ground is drawn round a box of this shape, so that it fills those places. */
const roundIt = (ratio: number): [across: number, down: number] => [
  Math.max(0.75, frames.wide / ratio / 2 - 0.45),
  Math.max(0.75, ratio / frames.high / 2 - 0.45),
];
const percent = (part: number, all: number) => Math.round((part / all) * 10_000) / 100;

export function makeStill(
  ground: MapGround,
  { layers, records: all }: MapRecords,
  options: StillOptions,
): Still {
  const records = options.only ? all.filter(({ id }) => options.only?.includes(id)) : all;
  const { label, show, onPhone, widths = { small: 320, wide: 450 } } = options;
  const { frame, state, isStart } = options;
  const box = toBox(show);
  const phoneBox = onPhone && toBox(onPhone);
  const [width, height] = [box[2] - box[0], box[3] - box[1]];
  const largest = widths.wide ?? widths.small;
  // A step is less than a pixel. The first drawing of a map stands there for a moment only.
  const step = isStart ? 1.2 : 0.6;
  const grid = Math.max(2, Math.round((ground.unitsPerDegree / (largest / width)) * step));
  const places = placeRecords(records);
  const forms: MarkForm[] = [];
  // The first drawing gathers its marks as the map does that takes over.
  const arrange = (pixels: number, part: Box, gap: number) =>
    arrangeFor(pixels, isStart ? gap : gaps.still, {
      ground,
      box: part,
      places,
      layers,
      forms,
      ...options,
    });
  const small = arrange(widths.small, phoneBox ?? box, gaps.finger);
  const framed = frame && viewBox(frame);
  return {
    label,
    ratio: ratioOf(box),
    ground: drawPicture(ground, box, {
      grid,
      more: isStart ? roundIt(ratioOf(box)) : [0.02, 0.02],
      chosen: state,
    }),
    routes: drawRoutes(records, ground.unitsPerDegree / grid),
    small,
    ...(widths.wide ? { wide: arrange(widths.wide, box, gaps.mouse) } : {}),
    forms,
    precision: precisionNote(
      places.filter(({ x, y }) => isIn(box, [x, y])).map(({ record }) => record),
    ),
    credit: ground.credit,
    ...(framed
      ? {
          frame: [
            percent(framed[0] - box[0], width),
            percent(framed[1] - box[1], height),
            percent(framed[2] - framed[0], width),
            percent(framed[3] - framed[1], height),
          ],
        }
      : {}),
    ...(phoneBox
      ? {
          phone: {
            ratio: ratioOf(phoneBox),
            box: windowOf(phoneBox, ground.unitsPerDegree / grid),
          },
        }
      : {}),
    ...(isStart ? {} : { edge: drawBlocks(box, edgeStep(largest / width)) }),
  };
}

interface Material extends StillOptions {
  ground: MapGround;
  box: Box;
  places: readonly Placed[];
  layers: MapRecords['layers'];
  /** The forms that are in use so far. */
  forms: MarkForm[];
}

function arrangeFor(
  width: number,
  gap: number,
  { ground, box, places, layers, forms, frame, state, chosen, isStart }: Material,
): Arrangement {
  const size: Size = { width, height: (width * (box[3] - box[1])) / (box[2] - box[0]) };
  const view = fit(box, size, 0);
  const layerOf = new Map(layers.map((layer) => [layer.id, layer]));
  const groups = gather(places, view.scale, { gap, text: 1, chosen })
    .filter(({ x, y }) => isIn(box, [x, y]))
    .map((group) => moveInside(group, view, size, isStart ? 0 : edgeWidth));
  const at = ({ x, y }: { x: number; y: number }): Point => {
    const [px, py] = toScreen(view, size, [x, y]);
    return [percent(px, size.width), percent(py, size.height)];
  };
  const mark = (group: Group): [number, number, number] => [
    formOf((group.members[0] as Placed).record, layerOf, forms),
    ...at(group),
  ];

  const taken = groups.map((group) => {
    const [x, y] = toScreen(view, size, [group.x, group.y]);
    return widen([x, y, x, y], group.radius + 2);
  });
  const bar = isStart ? undefined : placeBar(view.scale, size, taken);
  const framed = frame && viewBox(frame);
  const labels = placeNames({
    ground: readGround(ground),
    view,
    size,
    groups,
    measure: estimateText,
    text: 1,
    state,
    edge: isStart ? 0 : edgeWidth,
    withPlate: false,
    keepFree: [
      ...(framed ? sidesOf(framed).map((side) => boxOnScreen(side, view, size)) : []),
      ...(bar ? [bar.box] : []),
    ],
  });
  const degrees = isStart
    ? []
    : freeDegrees(drawEdge(view, size).labels, labels.taken, size, estimateText, 1);
  const own = groups.find(({ isChosen }) => isChosen);
  return {
    marks: groups.filter(({ members, isChosen }) => members.length === 1 && !isChosen).map(mark),
    rings: groups
      .filter(({ members }) => members.length > 1)
      .map((group) => ({
        at: at(group),
        radius: group.radius,
        parts: ringParts(group.members, layerOf),
      })),
    ...(own ? { chosen: mark(own) } : {}),
    names: labels.names.map(({ kind, x, y, lines }) => ({
      kind,
      at: [percent(x, size.width), percent(y, size.height)],
      lines,
    })),
    missing: labels.missing,
    degrees: degrees.map(({ side, x, y, text }) => ({
      side,
      at: side === 'top' ? percent(x, size.width) : percent(y, size.height),
      text,
    })),
    ...(bar ? { bar: { km: bar.km, length: percent(bar.length, width), corner: bar.corner } } : {}),
  };
}

function formOf(
  { layer, status, precision }: MapRecord,
  layers: ReadonlyMap<string, MapLayer>,
  forms: MarkForm[],
): number {
  const { shape = 'circle', group = 'production' } = layers.get(layer) ?? {};
  const approximate = isApproximate(precision);
  const state = shapeState(status);
  const id = [shape, state, ...(approximate ? ['area'] : [])].join('-');
  const known = forms.findIndex((form) => form.id === id);
  return known < 0 ? forms.push({ id, shape, group, state, approximate }) - 1 : known;
}

/** A ring at the side of the picture is not cut in two. */
function moveInside(group: Group, view: View, size: Size, edge: number): Group {
  const room = group.radius + edge + 1;
  const [x, y] = toScreen(view, size, [group.x, group.y]);
  const [insideX, insideY] = toMap(view, size, [
    Math.max(room, Math.min(size.width - room, x)),
    Math.max(room, Math.min(size.height - room, y)),
  ]);
  return { ...group, x: insideX, y: insideY };
}

/** How many members of a ring each group of layers has, in the order of the layers. */
export function ringParts(
  members: readonly Placed[],
  layers: ReadonlyMap<string, { group: LayerGroup }>,
): RingParts {
  const counts = new Map<LayerGroup, number>();
  for (const { group } of layers.values()) counts.set(group, 0);
  for (const { record } of members) {
    const group = layers.get(record.layer)?.group;
    if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 0);
}

/** The sketched lines of the pipelines, in so many steps for a degree. */
const drawRoutes = (records: readonly MapRecord[], steps: number): string =>
  records.map(({ route }) => (route ? routePath(route, steps) : '')).join('');

export const routePath = (route: readonly Point[], steps: number): string =>
  `M${route
    .map((place) =>
      toPoint(place)
        .map((value) => Math.round(value * steps))
        .join(' ')
        .replace(' -', '-'),
    )
    .join('L')}`;

// ---------- The frame and the edge ----------

/** The four sides of a frame, as boxes without a width. */
const sidesOf = ([left, top, right, bottom]: Box): Box[] => [
  [left, top, right, top],
  [left, bottom, right, bottom],
  [left, top, left, bottom],
  [right, top, right, bottom],
];

const boxOnScreen = (box: Box, view: View, size: Size): Box =>
  widen(
    [
      ...toScreen(view, size, [box[0], box[1]]),
      ...toScreen(view, size, [box[2], box[3]]),
    ] as unknown as Box,
    3,
  );

/**
 * The scale bar in a corner where it covers no mark, a shorter one if need be, or else at the lower
 * left.
 */
function placeBar(scale: number, { width, height }: Size, taken: readonly Box[]) {
  const corners: Corner[] = [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ];
  const all = [0.3, 0.15].flatMap((part) => {
    const { km, length } = scaleBar(scale, width * part);
    const [wide, high] = [edgeWidth + length + 18, edgeWidth + 30];
    return corners.map((corner) => {
      const [left, top] = [corner[0] * (width - wide), corner[1] * (height - high)];
      return { km, length, corner, box: [left, top, left + wide, top + high] as Box };
    });
  });
  return all.find(({ box }) => !taken.some((other) => doMeet(box, other))) ?? all[0];
}

/** The blocks of the edge along two sides. The other two sides repeat them. */
function drawBlocks(
  [left, top, right, bottom]: Box,
  step: number,
): { across: string; down: string } {
  const along = (side: 'across' | 'down', length: number) =>
    drawEdge(
      { x: (left + right) / 2, y: (top + bottom) / 2, scale: 1000 / length },
      { width: 1000, height: 1000 },
      step,
    )[side];
  return {
    across: along('across', right - left)
      .map(([start, end]) => `M${Math.round(start)} 0H${Math.round(end)}V1H${Math.round(start)}z`)
      .join(''),
    down: along('down', bottom - top)
      .map(([start, end]) => `M0 ${Math.round(start)}V${Math.round(end)}H1V${Math.round(start)}z`)
      .join(''),
  };
}
