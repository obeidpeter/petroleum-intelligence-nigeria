// A picture as a list of shapes. picture.tsx writes them as SVG and image.ts paints them on a
// canvas, so the chart on the page and the image that a reader saves are the same drawing.
import type { LineNumber } from '../line-key/lines.ts';

export type Point = readonly [x: number, y: number];

/** The kinds of strokes. */
export type Stroke =
  /** A quiet line behind the data. */
  | 'grid'
  /** The line at the bottom, and the one at zero or at 100. */
  | 'base'
  /** Figures that the publisher calls final, or says nothing about. */
  | 'solid'
  /** Provisional figures: a wide line with a narrow one of the colour of the page on it. */
  | 'double'
  /** Months that are still to come. */
  | 'waiting'
  /** The month that the chosen one is compared with. */
  | 'compared'
  | 'bracket';

/** How each stroke is drawn. A stroke without a colour has that of its measure. */
export const strokes: Record<Stroke, { colour?: string; width: number; dash?: string }> = {
  grid: { colour: 'rule', width: 1 },
  base: { colour: 'ink', width: 1 },
  solid: { width: 2 },
  double: { width: 4.5 },
  waiting: { colour: 'ink-2', width: 1.5, dash: '1.5 3.5' },
  compared: { colour: 'ink', width: 1.5, dash: '5 4' },
  bracket: { colour: 'ink-2', width: 1 },
};
/** The line in the middle of a double one. */
export const hollowWidth = 1.75;
export const dotRadius = 2.5;
export const markRadius = 4.5;
export const markStroke = 2.25;

export interface PathShape {
  kind: 'path';
  stroke: Stroke;
  points: readonly Point[];
  line?: LineNumber;
}
/** A month whose neighbours have no figure. */
export interface DotShape {
  kind: 'dot';
  at: Point;
  line: LineNumber;
}
/** The mark of a line at its end or at the month that is read. Open for a provisional figure. */
export interface MarkShape {
  kind: 'mark';
  at: Point;
  open: boolean;
  line: LineNumber;
}
/** A piece of a scale, or a bar when it has a line. */
export interface BlockShape {
  kind: 'block';
  at: Point;
  width: number;
  height: number;
  open: boolean;
  line?: LineNumber;
}
export interface TextShape {
  kind: 'text';
  at: Point;
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  strong?: boolean;
}
export type Shape = PathShape | DotShape | MarkShape | BlockShape | TextShape;

export const path = (stroke: Stroke, points: readonly Point[], line?: LineNumber): PathShape => ({
  kind: 'path',
  stroke,
  points,
  ...(line ? { line } : {}),
});
export const text = (
  at: Point,
  words: string,
  look: Pick<TextShape, 'anchor' | 'strong'> = {},
): TextShape => ({ kind: 'text', at, text: words, ...look });

/** The size of the text on an axis, before the reader's own setting. */
export const axisText = 12;

/** How wide a text is, in the size of the axis. A browser measures it; a test can estimate. */
export type TextWidth = (text: string, strong?: boolean) => number;

/** Splits a text into lines that fit. What is left after the last line ends with "…". */
export function wrapText(
  text: string,
  width: number,
  measure: TextWidth,
  most = Infinity,
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (!line || measure(longer) <= width) line = longer;
    else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  if (lines.length <= most) return lines;
  let last = lines.slice(most - 1).join(' ');
  while (last && measure(`${last}…`) > width) last = last.slice(0, -1).trimEnd();
  return [...lines.slice(0, most - 1), `${last}…`];
}
