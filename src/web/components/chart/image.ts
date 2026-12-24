// The chart as an image to save. The security policy does not let a page turn its own SVG into one,
// so the shapes are painted on a canvas. The image carries what a chart needs away from its page:
// title, months, notes and source.
import { formatPeriod } from '../../../shared/periods.ts';
import type { LineNumber } from '../line-key/lines.ts';
import { markPath } from '../line-key/marks.ts';
import {
  dotRadius,
  hollowWidth,
  markRadius,
  markStroke,
  strokes,
  text,
  wrapText,
  type Point,
  type Shape,
} from './drawing.ts';
import { noteOnStatus, planBars, showBars, type BarsData } from './bars.ts';
import { citeChart, type ChartSource } from './citing.ts';
import type { ChartFigures } from './figures.ts';
import { framesOf, planFrames, type Frame } from './plan.ts';
import { fontOf, textWidthOf } from './size.ts';
import { describeRange, nameUnit, newestMonth, notesFor, sayMonth } from './words.ts';

export interface ImageOptions {
  title: string;
  /** The day on which the reader opened the page, for the citation: YYYY-MM-DD. */
  openedOn: string;
  /** All that the figures may need. */
  sources: readonly ChartSource[];
  zero?: boolean;
  compared?: string | undefined;
  panels?: boolean;
}

const width = 1000;
const margin = 32;
/** Two dots for each pixel, so that it stays sharp in a document. */
const density = 2;
/** The size of the text, compared with that on a page. */
const rem = 1.125;

/** Gives the colour of a token of tokens.css, such as "ink-2", as the page shows it now. */
type Colours = (token: string) => string;

const inner = width - 2 * margin;

type Paint = (paper: CanvasRenderingContext2D) => void;

/** An image that grows from top to bottom. Its size is known only when everything is on it. */
function startPage(root: Element) {
  const style = getComputedStyle(root);
  const colours: Colours = (token) => style.getPropertyValue(`--${token}`).trim();
  const family = style.fontFamily;
  const textWidth = textWidthOf(root, rem);
  const steps: Paint[] = [];
  let y = margin;
  return {
    textWidth,
    /** Where the next thing goes. */
    place: () => y,
    skip: (height: number) => {
      y += height;
    },
    write: (words: string, look: { size?: number; strong?: boolean; quiet?: boolean } = {}) => {
      const { size = 1, strong = false, quiet = false } = look;
      for (const line of wrapText(words, inner / size, (part) => textWidth(part, strong))) {
        const baseline = y + 13 * rem * size;
        steps.push((paper) => {
          paper.font = fontOf(family, rem * size, strong);
          paper.fillStyle = colours(quiet ? 'ink-2' : 'ink');
          paper.fillText(line, margin, baseline);
        });
        y += 18 * rem * size;
      }
    },
    draw: (shapes: readonly Shape[], left: number, top: number) => {
      steps.push((paper) => {
        paper.save();
        paper.translate(left, top);
        paintShapes(paper, shapes, { colours, family });
        paper.restore();
      });
    },
    finish: (): HTMLCanvasElement => {
      const canvas = document.createElement('canvas');
      const height = Math.ceil(y + margin - 8);
      canvas.width = width * density;
      canvas.height = height * density;
      const paper = canvas.getContext('2d');
      if (!paper) throw new Error('This browser gives no canvas to paint on');
      paper.scale(density, density);
      paper.fillStyle = colours('paper');
      paper.fillRect(0, 0, width, height);
      for (const step of steps) step(paper);
      return canvas;
    },
  };
}

/** Paints a chart as it stands on the page. `root` is an element of the page, for its colours. */
export function paintChart(
  figures: ChartFigures,
  { title, openedOn, sources, zero = false, compared, panels = false }: ImageOptions,
  root: Element,
): HTMLCanvasElement {
  const page = startPage(root);
  const frames = framesOf(figures, { zero, panels });
  const across = panels ? Math.min(4, Math.max(2, frames.length)) : 1;
  const gap = 24;
  const room = (inner - (across - 1) * gap) / across;
  const { textWidth } = page;
  const plots = planFrames(frames, figures.periods, {
    ...{ width: room, rem, textWidth, panels, compared },
  });

  page.write(title, { size: 1.5, strong: true });
  page.write([describeRange(figures), unitOf(figures)].filter(Boolean).join('. '), { quiet: true });
  page.skip(12);
  const newest = newestMonth(figures);
  const month = formatPeriod(figures.periods[newest] ?? '', 'short');
  /** The words above a plot: its unit, or the measure of a panel. */
  const headOf = ({ unit, measures: [measure] }: Frame): Shape[] => {
    if (!panels || !measure) return unit ? [text([0, 13 * rem], nameUnit(unit))] : [];
    return [
      text([0, 13 * rem], measure.shortName, { strong: true }),
      text([0, 29 * rem], `${sayMonth(measure, newest)}, ${month}`),
    ];
  };
  for (let first = 0; first < frames.length; first += across) {
    const heads = frames.slice(first, first + across).map(headOf);
    const top = page.place() + Math.max(...heads.map((head) => head.length)) * 17 * rem;
    const row = plots.slice(first, first + across);
    row.forEach((plot, column) => {
      const left = margin + column * (room + gap);
      page.draw(heads[column] ?? [], left, page.place());
      page.draw(plot.shapes, left, top);
    });
    page.skip(top - page.place() + Math.max(...row.map(({ height }) => height)) + 16);
  }
  page.write([...notesFor(figures, frames), ...explainLines(figures)].join(' '));
  if (compared) page.write(`The dashed line is the month compared: ${formatPeriod(compared)}.`);
  page.skip(4);
  for (const citation of citeChart(figures, sources, { title, openedOn }))
    page.write(citation, { quiet: true });
  return page.finish();
}

/** Paints bars in the same way. */
export function paintBars(
  data: BarsData,
  citations: readonly string[],
  root: Element,
): HTMLCanvasElement {
  const page = startPage(root);
  const { title, unit, total } = data;
  page.write(title, { size: 1.5, strong: true });
  page.write(total ? `${unit}, and the share of the total` : unit, { quiet: true });
  page.skip(12);
  const { shapes, height } = planBars(showBars(data), {
    width: inner,
    rem,
    textWidth: page.textWidth,
  });
  page.draw(shapes, margin, page.place());
  page.skip(height + 8);
  const note = noteOnStatus(data);
  if (note) page.write(note);
  page.skip(4);
  for (const citation of citations) page.write(citation, { quiet: true });
  return page.finish();
}

/** The unit of the only plot. Several plots have theirs above them. */
function unitOf({ plots }: ChartFigures): string {
  const [first, ...others] = plots;
  return first && !others.length ? first.unit : '';
}

/** What the forms of the lines mean, as far as they appear. */
function explainLines({ measures }: ChartFigures): string[] {
  const has = (status: string) =>
    measures.some(
      ({ noLine, months }) => !noLine && months.some((month) => month.status === status),
    );
  return [
    ...(has('provisional') ? ['A double line is provisional and can still change.'] : []),
    ...(has('not_yet_published')
      ? ['A dotted line stands for months that are not published yet.']
      : []),
  ];
}

/** Paints the shapes of a plot. picture.tsx does the same with elements. */
export function paintShapes(
  paper: CanvasRenderingContext2D,
  shapes: readonly Shape[],
  { colours, family }: { colours: Colours; family: string },
): void {
  const colourOf = (line: LineNumber | undefined) => colours(line ? `line-${line}` : 'ink-2');
  const stroke = (points: readonly Point[], colour: string, width: number, dash = '') => {
    paper.beginPath();
    points.forEach(([x, y], index) => (index ? paper.lineTo(x, y) : paper.moveTo(x, y)));
    paper.strokeStyle = colour;
    paper.lineWidth = width;
    paper.lineJoin = 'round';
    paper.setLineDash(dash ? dash.split(' ').map(Number) : []);
    paper.stroke();
  };
  for (const shape of shapes)
    switch (shape.kind) {
      case 'path': {
        const { colour, width, dash } = strokes[shape.stroke];
        stroke(shape.points, colour ? colours(colour) : colourOf(shape.line), width, dash);
        if (shape.stroke === 'double') stroke(shape.points, colours('paper'), hollowWidth);
        break;
      }
      case 'dot': {
        const [x, y] = shape.at;
        paper.beginPath();
        paper.arc(x, y, dotRadius, 0, 2 * Math.PI);
        paper.fillStyle = colourOf(shape.line);
        paper.fill();
        break;
      }
      case 'mark': {
        const outline = new Path2D(markPath(shape.line, shape.at, markRadius));
        paper.fillStyle = shape.open ? colours('paper') : colourOf(shape.line);
        paper.fill(outline);
        paper.setLineDash([]);
        paper.lineJoin = 'round';
        paper.strokeStyle = colourOf(shape.line);
        paper.lineWidth = markStroke;
        paper.stroke(outline);
        break;
      }
      case 'block': {
        const [x, y] = shape.at;
        const { width, height, open } = shape;
        const inset = open ? 0.5 : 0;
        const box = [x + inset, y + inset, width - 2 * inset, height - 2 * inset] as const;
        paper.setLineDash([]);
        paper.fillStyle = open ? colours('paper') : colourOf(shape.line);
        paper.fillRect(...box);
        if (!open) break;
        paper.strokeStyle = colourOf(shape.line);
        paper.lineWidth = 1;
        paper.strokeRect(...box);
        break;
      }
      case 'text': {
        const { at, text: words, anchor = 'start', strong = false } = shape;
        paper.font = fontOf(family, rem, strong);
        paper.fillStyle = colours(strong ? 'ink' : 'ink-2');
        paper.textAlign = anchor === 'middle' ? 'center' : anchor;
        paper.fillText(words, ...at);
        paper.textAlign = 'start';
        break;
      }
    }
}
