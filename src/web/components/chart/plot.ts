// Where everything in one plot of a line chart stands. The width is that of the page, so text and
// lines have their real size on every screen.
import { formatPeriod, parsePeriod } from '../../../shared/periods.ts';
import type { ChartMonth, PlottedMeasure } from './figures.ts';
import {
  path,
  text,
  wrapText,
  type BlockShape,
  type Point,
  type Shape,
  type Stroke,
  type TextWidth,
} from './drawing.ts';
import type { Scale } from './scale.ts';

export interface PlotOptions {
  periods: readonly string[];
  /** They have one unit, and at least one of them a figure. */
  measures: readonly PlottedMeasure[];
  scale: Scale;
  width: number;
  height: number;
  /** The size of the reader's text: 1, or 2 for text of twice the usual size. */
  rem: number;
  textWidth: TextWidth;
  /** The room for the numbers of the axis. Plots below each other share the widest. */
  axisWidth: number;
  /**
   * The room for names and newest figures at the ends of the lines, from namesWidthOf(). Without it
   * there are none. Plots below each other share the widest, so that their months line up.
   */
  namesWidth?: number | undefined;
  /** Room above the plot for the word "Provisional". */
  bracket: boolean;
  /** A value with a dark line of its own: zero for a change, 100 for an index. */
  reference?: number | undefined;
  /** The month with which the chosen one is compared. */
  compared?: string | undefined;
}

export interface Plot {
  width: number;
  height: number;
  shapes: readonly Shape[];
  /** The upper and the lower end of the line that marks a month. */
  top: number;
  bottom: number;
  /** The middle of a month, by its place in the calendar. */
  x: (index: number) => number;
  y: (value: number) => number;
  /** The month below a point, also when the point is beside the plot. */
  monthAt: (x: number) => number;
}

/** The room that the numbers of an axis take, with a gap to the plot. */
export const axisWidthOf = (
  { ticks }: Scale,
  { rem, textWidth }: Pick<PlotOptions, 'rem' | 'textWidth'>,
): number => Math.ceil(Math.max(...ticks.map(({ label }) => textWidth(label))) + 10 * rem);

/** The months of one line that has figures: where its pieces run and where it ends. */
interface Trace {
  measure: PlottedMeasure;
  pieces: { provisional: boolean; points: Point[] }[];
  /** Months with a figure that have no neighbour to draw a line to. */
  alone: Point[];
  end: { index: number; month: ChartMonth; value: number; at: Point };
  /** True when every month after the end is still to come. */
  waits: boolean;
}

export function planPlot(options: PlotOptions): Plot {
  const { periods, measures, scale, width, height, rem, axisWidth } = options;
  const count = periods.length;
  const names = options.namesWidth === undefined ? undefined : namesAtEnds(options);

  const [left, right] = [axisWidth, width - (options.namesWidth ?? 8 * rem)];
  const top = (options.bracket || names ? 26 : 8) * rem;
  const bottom = Math.round(height - 28 * rem) + 0.5;
  const step = (right - left) / count;
  const x = (index: number) => tidy(left + (index + 0.5) * step);
  const y = (value: number) =>
    tidy(bottom - ((value - scale.low) / (scale.high - scale.low)) * (bottom - top));

  const traces = measures.flatMap((measure) => traceOf(measure, x, y) ?? []);
  const shapes: Shape[] = [
    ...axis(options, left, right, y),
    ...calendar(options, { left, step, top, bottom }),
    ...(options.bracket ? brackets(options, { left, right, step }) : []),
  ];
  const compared = periods.indexOf(options.compared ?? '');
  if (compared >= 0) shapes.push(upright('compared', x(compared), top, bottom));
  for (const trace of traces) shapes.push(...draw(trace, right));
  if (names) shapes.push(...names.place(traces, { left: right + 12 * rem, top, bottom }));
  return {
    ...{ width, height, shapes, top, bottom, x, y },
    monthAt: (at) => Math.max(0, Math.min(count - 1, Math.floor((at - left) / step))),
  };
}

/** A tenth of a pixel is finer than any screen. */
const tidy = (value: number) => Math.round(value * 10) / 10;
/** A line of one pixel is sharp when it runs through the middle of one. */
const crisp = (value: number) => Math.round(value) + 0.5;
const upright = (stroke: Stroke, x: number, top: number, bottom: number) =>
  path(stroke, [
    [crisp(x), top],
    [crisp(x), bottom],
  ]);

// ---------- The lines ----------

function traceOf(
  measure: PlottedMeasure,
  x: (index: number) => number,
  y: (value: number) => number,
): Trace | undefined {
  const { months } = measure;
  const pieces: Trace['pieces'] = [];
  const alone: Point[] = [];
  let end: Trace['end'] | undefined;
  for (const [index, month] of months.entries()) {
    const { value, status } = month;
    if (value === null) continue;
    const at: Point = [x(index), y(value)];
    const joins: Point | undefined = end?.index === index - 1 ? end.at : undefined;
    const isAlone = !joins && (months[index + 1]?.value ?? null) === null;
    end = { index, month, value, at };
    if (isAlone) alone.push(at);
    if (!joins) continue;
    // A step belongs to the month that it leads to.
    const provisional = status === 'provisional';
    const piece = pieces.at(-1);
    if (piece?.provisional === provisional && piece.points.at(-1) === joins) piece.points.push(at);
    else pieces.push({ provisional, points: [joins, at] });
  }
  if (!end) return undefined;
  const after = months.slice(end.index + 1);
  return {
    ...{ measure, pieces, alone, end },
    waits: after.length > 0 && after.every(({ status }) => status === 'not_yet_published'),
  };
}

function draw({ measure: { line }, pieces, alone, end, waits }: Trace, right: number): Shape[] {
  const [x, y] = end.at;
  const dot = (at: Point, radius: number, open = false): Shape => ({
    kind: 'dot',
    ...{ at, radius, open, line },
  });
  const waiting = path('waiting', [
    [x + 7, y],
    [right, y],
  ]);
  return [
    ...pieces.map(({ provisional, points }) =>
      path(provisional ? 'double' : 'solid', points, line),
    ),
    ...alone.filter((at) => at !== end.at).map((at) => dot(at, 2.5)),
    ...(waits && right - x > 12 ? [waiting] : []),
    dot(end.at, 4.5, end.month.status === 'provisional'),
  ];
}

// ---------- The axes ----------

function axis(
  { scale, rem, reference }: PlotOptions,
  left: number,
  right: number,
  y: (value: number) => number,
): Shape[] {
  return scale.ticks.flatMap(({ value, label }, index) => {
    const at = crisp(y(value));
    const isDark = index === 0 || value === reference;
    return [
      path(isDark ? 'base' : 'grid', [
        [left, at],
        [right, at],
      ]),
      text([left - 9 * rem, at + 4 * rem], label, { anchor: 'end' }),
    ];
  });
}

interface Block {
  /** The place of its first month and of the month after its last one. */
  from: number;
  to: number;
  label: string;
  /** A year with all of its months, or a month. */
  whole: boolean;
  /** Decides whether it is open, and which years get a label when only some do. */
  number: number;
}

/** A year each, or a month each in a short calendar. */
function blocksOf(periods: readonly string[]): { blocks: Block[]; byMonth: boolean } {
  const byMonth = periods.length <= 18;
  if (byMonth)
    return {
      byMonth,
      blocks: periods.map((period, index) => ({
        from: index,
        to: index + 1,
        whole: true,
        number: index,
        label:
          index === 0 || parsePeriod(period).month === 1
            ? formatPeriod(period, 'short')
            : formatPeriod(period, 'short').slice(0, 3),
      })),
    };
  const blocks: Block[] = [];
  periods.forEach((period, index) => {
    const { year } = parsePeriod(period);
    const block = blocks.at(-1);
    if (block?.number === year) {
      block.to = index + 1;
      block.whole = block.to - block.from === 12;
    } else
      blocks.push({ from: index, to: index + 1, label: `${year}`, whole: false, number: year });
  });
  return { blocks, byMonth };
}

/** The scale of the months below the plot, with a line at the start of each year. */
function calendar(
  { periods, width, height, rem, textWidth }: PlotOptions,
  { left, step, top, bottom }: { left: number; step: number; top: number; bottom: number },
): Shape[] {
  const { blocks, byMonth } = blocksOf(periods);
  const edge = (index: number) => left + index * step;
  const labelOf = (block: Block) => {
    const half = textWidth(block.label) / 2;
    const middle = (edge(block.from) + edge(block.to)) / 2;
    return { block, half, at: Math.min(width - half, Math.max(half, middle)) };
  };
  // As many names as fit beside each other: all of them, or every second, fifth or tenth year.
  let labels: ReturnType<typeof labelOf>[] = [];
  for (const every of byMonth ? [1, 2, 3, 6, 12] : [1, 2, 5, 10, 20]) {
    labels = blocks
      .filter(({ number }, index) => (every < 5 || byMonth ? index : number) % every === 0)
      .map(labelOf)
      .filter(({ block, half }) => block.whole || edge(block.to) - edge(block.from) >= 2 * half);
    const fits = labels.every(({ at, half }, index) => {
      const before = labels[index - 1];
      return !before || at - half >= before.at + before.half + 6 * rem;
    });
    if (fits) break;
  }
  const named = new Set(labels.map(({ block }) => block));
  const isDense = step * 12 < 24 * rem;
  return [
    ...blocks
      .filter((block) => !byMonth && block.from > 0 && (!isDense || named.has(block)))
      .map(({ from }) => upright('grid', edge(from), top, bottom)),
    ...blocks.map(({ from, to, number }): BlockShape => ({
      kind: 'block',
      at: [tidy(edge(from)), bottom + 2.5],
      width: tidy(edge(to) - edge(from)),
      height: 6,
      open: number % 2 === 1,
    })),
    ...labels.map(({ block, at }) =>
      text([tidy(at), height - 3], block.label, { anchor: 'middle' }),
    ),
  ];
}

// ---------- The words above and beside the lines ----------

const isProvisional = ({ value, status }: ChartMonth) => value !== null && status === 'provisional';

/** True when the lines have the same provisional months, so that one bracket is true for all. */
export function shareProvisional(measures: readonly PlottedMeasure[]): boolean {
  const [first, ...others] = measures.map(({ months }) =>
    months.flatMap((month, index) => (isProvisional(month) ? [index] : [])).join(),
  );
  return !!first && others.every((text) => text === first);
}

function brackets(
  { periods, measures, rem, textWidth }: PlotOptions,
  { left, right, step }: { left: number; right: number; step: number },
): Shape[] {
  const [measure] = measures;
  if (!measure) return [];
  const runs: { from: number; to: number }[] = [];
  measure.months.forEach((month, index) => {
    if (!isProvisional(month)) return;
    const run = runs.at(-1);
    if (run?.to === index) run.to++;
    else runs.push({ from: index, to: index + 1 });
  });
  const word = 'Provisional';
  const month = (index: number) => formatPeriod(periods[index] ?? '', 'short');
  let free = -Infinity;
  return runs.flatMap(({ from, to }): Shape[] => {
    const start = tidy(left + from * step + 2);
    const end = tidy(left + to * step - 2);
    const full =
      to - from === 1 ? `${word}, ${month(from)}` : `${word}, ${month(from)} to ${month(to - 1)}`;
    const words = textWidth(full) <= end - start ? full : word;
    const length = textWidth(words);
    const startsHere = start + length <= right;
    const place = startsHere ? start : end - length;
    const bracket = path('bracket', [
      [start, 20 * rem],
      [start, 14 * rem],
      [end, 14 * rem],
      [end, 20 * rem],
    ]);
    // One word is enough for brackets that are shorter than it.
    if (place < free || (length > end - start && free > -Infinity)) return [bracket];
    free = place + length + 8 * rem;
    return [
      bracket,
      text([startsHere ? start : end, 9 * rem], words, { anchor: startsHere ? 'start' : 'end' }),
    ];
  });
}

type Names = Pick<PlotOptions, 'periods' | 'measures' | 'rem' | 'textWidth'>;

/** The room that the names of a plot need. */
export const namesWidthOf = (options: Names): number => namesAtEnds(options).width;

/** The names and the newest figures beside the ends of the lines, and what is still to come. */
function namesAtEnds({ periods, measures, rem, textWidth }: Names) {
  const lastOf = ({ months }: PlottedMeasure) =>
    months.reduce((last, { value }, index) => (value === null ? last : index), -1);
  const newest = Math.max(...measures.map(lastOf));
  const most = 138 * rem;
  const month = (index: number) => formatPeriod(periods[index] ?? '', 'short');
  // A figure that is older than the newest one names its month.
  const figureOf = (measure: PlottedMeasure) => {
    const last = lastOf(measure);
    const value = measure.months[last]?.value ?? null;
    if (value === null) return '';
    return measure.write(value) + (last === newest ? '' : `, ${month(last)}`);
  };
  const isWaiting = measures.some(({ months }) =>
    months.slice(newest + 1).some(({ status }) => status === 'not_yet_published'),
  );
  const still = isWaiting
    ? wrapText(
        newest === periods.length - 2
          ? `${month(newest + 1)}: not published yet`
          : `After ${month(newest)}: not published yet`,
        most,
        textWidth,
      )
    : [];
  const lineHeight = 14 * rem;
  const nameLines = (measure: PlottedMeasure, lines: number) =>
    wrapText(measure.shortName, most, textWidth, lines);
  const width = Math.max(
    ...measures.flatMap((measure) => [
      textWidth(figureOf(measure), true),
      ...nameLines(measure, 2).map((text) => textWidth(text)),
    ]),
    ...still.map((text) => textWidth(text)),
  );
  return {
    width: Math.ceil(width + 14 * rem),
    place(
      traces: readonly Trace[],
      { left, top, bottom }: { left: number; top: number; bottom: number },
    ): Shape[] {
      const start = still.length ? still.length * lineHeight + 10 * rem : top;
      const labelsWith = (lines: number) =>
        traces
          .map(({ measure, end }) => {
            const name = nameLines(measure, lines);
            return {
              name,
              figure: figureOf(measure),
              // From the top of the figure to the gap below the name.
              height: (20 + name.length * 14) * rem,
              top: end.at[1] - 14 * rem,
            };
          })
          .sort((a, b) => a.top - b.top);
      let labels = labelsWith(2);
      if (labels.reduce((sum, { height }) => sum + height, 0) > bottom - start)
        labels = labelsWith(1);
      // Down from the one above, and then up from the end of the plot.
      let free = start;
      for (const label of labels) {
        label.top = Math.max(label.top, free);
        free = label.top + label.height;
      }
      let limit = bottom;
      for (const label of [...labels].reverse()) {
        label.top = Math.min(label.top, limit - label.height);
        limit = label.top;
      }
      const write = (words: string, y: number, strong = false) =>
        text([tidy(left), tidy(y)], words, { strong });
      return [
        ...still.map((words, index) => write(words, 9 * rem + index * lineHeight)),
        ...labels.flatMap(({ figure, name, top: above }) => [
          write(figure, above + 12 * rem, true),
          ...name.map((words, index) => write(words, above + 27 * rem + index * lineHeight)),
        ]),
      ];
    },
  };
}
