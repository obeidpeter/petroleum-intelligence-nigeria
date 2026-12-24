// A mark for each line, which tells it apart without its colour: at the end of the line, at the month
// that is read and in the key. So a chart can be read in grey, on paper and in forced colours. A
// filled one is a reported figure and an open one a provisional figure, whatever its form.
import type { LineNumber } from './lines.ts';

type Corner = readonly [x: number, y: number];

const plus = 0.42;
/** The corners of each form, for a circle of radius 1. All of them look about as large as it. */
const corners: Readonly<Record<Exclude<LineNumber, 1>, readonly Corner[]>> = {
  2: [
    [-0.92, -0.92],
    [0.92, -0.92],
    [0.92, 0.92],
    [-0.92, 0.92],
  ],
  3: [
    [0, -1.25],
    [1.2, 0.85],
    [-1.2, 0.85],
  ],
  4: [
    [0, -1.3],
    [1.3, 0],
    [0, 1.3],
    [-1.3, 0],
  ],
  5: [
    [0, 1.25],
    [-1.2, -0.85],
    [1.2, -0.85],
  ],
  6: [
    [-plus, -1.2],
    [plus, -1.2],
    [plus, -plus],
    [1.2, -plus],
    [1.2, plus],
    [plus, plus],
    [plus, 1.2],
    [-plus, 1.2],
    [-plus, plus],
    [-1.2, plus],
    [-1.2, -plus],
    [-plus, -plus],
  ],
};

const tidy = (value: number) => Math.round(value * 100) / 100;

/** The outline of the mark of a line, as the path of an SVG image or of a canvas. */
export function markPath(line: LineNumber, [x, y]: Corner, radius: number): string {
  if (line === 1) {
    const across = tidy(2 * radius);
    const half = `a${radius} ${radius} 0 1 0`;
    return `M${tidy(x - radius)} ${tidy(y)}${half} ${across} 0${half} ${-across} 0Z`;
  }
  const points = corners[line].map(([right, down]) =>
    [tidy(x + right * radius), tidy(y + down * radius)].join(' '),
  );
  return `M${points.join('L')}Z`;
}
